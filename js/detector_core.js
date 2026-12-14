// Detector core (DESIGN_v2 section 4). CLASSIC script: runs inside js/worker.js (classic worker, importScripts)
// or on the main thread (imported for its side effect by detector.js). Exposes self.NYDetector and self.NYLoadBuf.
// Owner: W1. Two FaceLandmarker instances in IMAGE mode (crops would corrupt VIDEO-mode temporal state).

const nowMs = () => performance.now();
const FOV_Y_C = 63 * Math.PI / 180;
const focalPxC = (sh) => (sh / 2) / Math.tan(FOV_Y_C / 2);

async function loadBuf(urls) {
  let last;
  for (const u of urls) {
    try { const r = await fetch(u); if (r.ok) return new Uint8Array(await r.arrayBuffer()); last = new Error(u + ' -> ' + r.status); } catch (e) { last = e; }
  }
  throw last || new Error('model not found');
}

// main thread: import the ESM bundle. A server that sends .mjs as text/plain (old python http.server on Windows) makes import() fail
// the strict MIME check; then fetch the text and import it from a Blob URL typed text/javascript.
async function importLib(url, forceBlob) {
  if (!forceBlob) { try { return await import(url); } catch (e) { /* try the blob route */ } }
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' -> ' + r.status);
  const u = URL.createObjectURL(new Blob([await r.text()], { type: 'text/javascript' }));
  try { return await import(u); } finally { setTimeout(() => URL.revokeObjectURL(u), 10000); }
}

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}

class Detector {
  constructor() {
    this.lib = null; this.fileset = null; this.lmFull = null; this.lmRoi = null; this.seg = null;
    this.delegate = '?'; this.canvases = new Map(); this.opt = {}; this.buf = null;
  }

  async init(msg) {
    const o = this.opt = msg.options || {};
    let lastErr = null;
    this.buf = this.buf || (msg.faceBuf ? new Uint8Array(msg.faceBuf) : await loadBuf(msg.faceModelUrls));
    this.segUrls = msg.segModelUrls;
    const isWorker = typeof importScripts === 'function' && typeof WorkerGlobalScope !== 'undefined';
    for (const [libUrl, wasm, cjsUrl] of msg.libs) {
      try {
        if (isWorker) { self.exports = {}; importScripts(cjsUrl); this.lib = self.exports; }   // classic worker: CJS bundle
        else this.lib = await importLib(libUrl, !!o.forceMime);
        this.fileset = await this.lib.FilesetResolver.forVisionTasks(wasm);
        for (const d of (o.delegate === 'CPU' ? ['CPU'] : ['GPU', 'CPU'])) {
          try {
            await this.createModels(d);
            return { delegate: d, hasMatrix: true, gpuError: this.gpuError || (o.delegate === 'CPU' ? o.gpuError : '') || '' };
          } catch (e) { lastErr = e; if (d === 'GPU') this.gpuError = String((e && e.message) || e).slice(0, 160); }
        }
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('MediaPipe init failed');
  }

  // two FaceLandmarker instances (full frame: numFaces, ROI: 1) on delegate d; ?forceGpuFail=1 makes the GPU attempt fail (QA)
  async createModels(d) {
    const o = this.opt; let a = null, b = null, c = null;
    try {
      if (d === 'GPU' && o.forceGpuFail) throw new Error('GPU test: məcburi xəta');
      const base = { baseOptions: { modelAssetBuffer: this.buf, delegate: d }, runningMode: 'IMAGE', outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true, minFaceDetectionConfidence: o.minDet || 0.35, minFacePresenceConfidence: o.minPres || 0.4 };
      a = await this.lib.FaceLandmarker.createFromOptions(this.fileset, { ...base, numFaces: o.numFaces || 10 });
      b = await this.lib.FaceLandmarker.createFromOptions(this.fileset, { ...base, numFaces: 1 });
      // v3.2: second-chance instance, much lower thresholds (hair, sunglasses, tilt). Only fed brightness/contrast-normalised crops.
      c = await this.lib.FaceLandmarker.createFromOptions(this.fileset, { ...base, numFaces: 2, minFaceDetectionConfidence: o.lowDet || 0.05, minFacePresenceConfidence: o.lowPres || 0.05 });
    } catch (e) { try { a && a.close(); b && b.close(); c && c.close(); } catch (_) { /* ignore */ } throw e; }
    try { this.lmFull && this.lmFull.close(); this.lmRoi && this.lmRoi.close(); this.lmLow && this.lmLow.close(); } catch (_) { /* ignore */ }
    this.lmFull = a; this.lmRoi = b; this.lmLow = c; this.delegate = d;
  }

  // GPU worked at init but fails on a real frame (lost context, remote desktop): rebuild on CPU once
  async fallbackCpu(err) {
    if (this.delegate !== 'GPU' || this.cpuTried) throw err;
    this.cpuTried = true; this.gpuError = 'GPU kadr zamanı xəta verdi: ' + String((err && err.message) || err).slice(0, 120);
    try { this.seg && this.seg.close(); } catch (_) { /* ignore */ } this.seg = null; this.segFailed = false;
    await this.createModels('CPU');
  }

  async ensureSeg() {
    if (this.seg || this.segFailed) return !!this.seg;
    try {
      const buf = this.opt.segBuf ? new Uint8Array(this.opt.segBuf) : await loadBuf(this.segUrls);
      this.seg = await this.lib.ImageSegmenter.createFromOptions(this.fileset, {
        baseOptions: { modelAssetBuffer: buf, delegate: this.delegate }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
    } catch (e) { this.segFailed = true; }
    return !!this.seg;
  }

  config(patch) { Object.assign(this.opt, patch || {}); if (patch && patch.segBuf) this.segFailed = false; }

  canvasFor(w, h) {
    const k = w + 'x' + h; let e = this.canvases.get(k);
    if (!e) {
      if (this.canvases.size > 8) this.canvases.clear();
      const c = makeCanvas(w, h); e = { c, x: c.getContext('2d', { willReadFrequently: true }) }; this.canvases.set(k, e);
    }
    return e;
  }

  // msg: {ts, srcW, srcH, bitmap, plan, budgetMs, seg}
  async run(msg) {
    const t0 = nowMs(), bmp = msg.bitmap, sw = msg.srcW || bmp.width, sh = msg.srcH || bmp.height;
    const jobs = []; let skipped = 0;
    try {
      for (const job of msg.plan) {
        if (jobs.length && nowMs() - t0 > (msg.budgetMs || 60)) { skipped++; continue; }
        job.retryOk = nowMs() - t0 < (msg.budgetMs || 60) * 0.5;
        try { jobs.push(this.runJob(bmp, sw, sh, job)); }
        catch (e) { await this.fallbackCpu(e); jobs.push(this.runJob(bmp, sw, sh, job)); }
      }
      let mask = null;
      if (msg.seg && this.opt.seg !== false && await this.ensureSeg()) mask = this.runSeg(bmp);
      return { type: 'result', ts: msg.ts, jobs, detectMs: nowMs() - t0, skipped, mask, delegate: this.delegate, gpuError: this.cpuTried ? this.gpuError : '' };
    } finally { try { bmp.close && bmp.close(); } catch (_) { /* ignore */ } }
  }

  runSeg(bmp) {
    const w = 256, h = Math.max(2, Math.round(256 * bmp.height / bmp.width));
    const { c, x } = this.canvasFor(w, h);
    x.drawImage(bmp, 0, 0, w, h);
    const res = this.seg.segment(c);
    const m = res.confidenceMasks && res.confidenceMasks[0];
    let out = null;
    try {
      if (m) {
        const arr = m.getAsFloat32Array(), data = new Uint8Array(arr.length);
        for (let i = 0; i < arr.length; i++) data[i] = Math.max(0, Math.min(255, arr[i] * 255));
        out = { w: m.width, h: m.height, data };
      }
    } finally { if (res.confidenceMasks) res.confidenceMasks.forEach((q) => { try { q.close(); } catch (_) { /* ignore */ } }); }
    return out;
  }

  runJob(bmp, sw, sh, job) {
    const t0 = nowMs();
    const [cx, cy, cw, ch] = job.rect, [ow, oh] = job.out;
    const { c, x } = this.canvasFor(ow, oh);
    const o = this.opt, norm = o.norm && job.kind !== 'full';
    if (norm) this.drawNorm(x, bmp, job.rect, ow, oh); else x.drawImage(bmp, cx, cy, cw, ch, 0, 0, ow, oh);
    const lm = job.kind === 'roi' ? this.lmRoi : this.lmFull;
    let faces = this.collect(lm.detect(c), x, ow, oh, job, sw, sh, false);
    // v3.2 second chance: nothing found -> same crop, brightness/contrast normalised (detector input only), much lower thresholds.
    // ROI jobs (a track exists here) always; search tiles too unless the plan is out of budget (job.retryOk === false).
    if (!faces.length && o.retry !== false && this.lmLow && (job.kind === 'roi' || (job.kind === 'tile' && o.tileRetry && job.retryOk !== false))) {
      this.drawNorm(x, bmp, job.rect, ow, oh, true);
      faces = this.collect(this.lmLow.detect(c), x, ow, oh, job, sw, sh, true);
    }
    if (job.kind === 'roi' && faces.length > 1) { // keep the face nearest to the predicted centre
      const px = job.pred ? job.pred[0] : (cx + cw / 2) / sw, py = job.pred ? job.pred[1] : (cy + ch / 2) / sh;
      const dd = (f) => Math.hypot((f.box[0] + f.box[2]) / 2 - px, (f.box[1] + f.box[3]) / 2 - py);
      faces.sort((a, b) => dd(a) - dd(b)); faces.length = 1;
    }
    return { kind: job.kind, rect: job.rect, id: job.id, faces, ms: nowMs() - t0 };
  }

  collect(res, x, ow, oh, job, sw, sh, low) {
    const faces = [], L = res.faceLandmarks || [];
    for (let i = 0; i < L.length; i++) {
      const f = this.mapFace(L[i], res.facialTransformationMatrixes && res.facialTransformationMatrixes[i], res.faceBlendshapes && res.faceBlendshapes[i], job, sw, sh);
      this.foreDist = null;
      f.bald = low ? null : this.baldCheck(L[i], x, ow, oh);
      f.fore = this.foreDist;
      f.from = job.kind; f.low = !!low;
      faces.push(f);
    }
    return faces;
  }

  // Draw the crop with auto brightness/contrast (mean -> ~118, spread -> ~55) into the detector canvas. Only the detector input is changed.
  // force = stronger stretch (second chance). The statistics come from a 24x24 thumbnail of the same crop.
  drawNorm(x, bmp, rect, ow, oh, force) {
    const [cx, cy, cw, ch] = rect, { c: tc, x: tx } = this.canvasFor(24, 24);
    tx.drawImage(bmp, cx, cy, cw, ch, 0, 0, 24, 24);
    const d = tx.getImageData(0, 0, 24, 24).data; let s = 0, s2 = 0; const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) { const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; s += l; s2 += l * l; }
    const mean = s / n, sd = Math.sqrt(Math.max(1, s2 / n - mean * mean));
    const b = Math.max(0.8, Math.min(force ? 2.8 : 2.0, 118 / Math.max(20, mean))), cc = Math.max(1, Math.min(force ? 2.4 : 1.8, 55 / (sd * b)));
    try { x.filter = `brightness(${b.toFixed(2)}) contrast(${cc.toFixed(2)})`; } catch (_) { /* no filter support: raw input */ }
    x.drawImage(bmp, cx, cy, cw, ch, 0, 0, ow, oh);
    try { x.filter = 'none'; } catch (_) { /* ignore */ }
  }

  // map crop landmarks + matrix to full-source coordinates (4.3)
  mapFace(lms, matObj, bsObj, job, sw, sh) {
    const [cx, cy, cw, ch] = job.rect, [ow, oh] = job.out;
    const n = lms.length, out = new Float32Array(n * 3);
    let x0 = 9, y0 = 9, x1 = -9, y1 = -9;
    for (let i = 0; i < n; i++) {
      const p = lms[i], X = (cx + p.x * cw) / sw, Y = (cy + p.y * ch) / sh;
      out[i * 3] = X; out[i * 3 + 1] = Y; out[i * 3 + 2] = p.z * cw / sw;
      if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
    }
    let matrix = null;
    if (matObj && matObj.data && matObj.data.length >= 16) {
      let m = Float32Array.from(matObj.data);
      if (Math.abs(m[3]) + Math.abs(m[7]) + Math.abs(m[11]) > 1e-3) { // row-major -> column-major
        m = Float32Array.of(m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14], m[3], m[7], m[11], m[15]);
      }
      const dC = -m[14], fc = focalPxC(oh);
      if (dC > 1 && Number.isFinite(dC)) {
        const uc = ow / 2 + fc * m[12] / dC, vc = oh / 2 - fc * m[13] / dC;
        const u = cx + uc * cw / ow, v = cy + vc * ch / oh;
        const d = dC * (sh * ow) / (oh * cw);                 // general form (m1): exact for any crop/out aspect
        const f = focalPxC(sh);
        m[12] = (u - sw / 2) * d / f; m[13] = -(v - sh / 2) * d / f; m[14] = -d;
        matrix = m;
      }
    }
    const bs = {};
    if (bsObj && bsObj.categories) for (const c of bsObj.categories) bs[c.categoryName] = c.score;
    return { landmarks: out, matrix, blendshapes: bs, box: [x0, y0, x1, y1], bald: null, from: job.kind };
  }

  // v1 bald heuristic (strict thresholds), run on the crop canvas the face was found in
  baldCheck(lm, x, dw, dh) {
    const o = this.opt.bald; if (!o) return null;
    const P = (i) => [lm[i].x * dw, lm[i].y * dh];
    const top = P(10), chin = P(152), fl = P(234), fr = P(454);
    const fh = Math.hypot(top[0] - chin[0], top[1] - chin[1]);
    if (fh < 60) return null; // too small to sample reliably
    const ux = (top[0] - chin[0]) / fh, uy = (top[1] - chin[1]) / fh, rx = uy, ry = -ux;
    const half = Math.hypot(fl[0] - fr[0], fl[1] - fr[1]) * 0.22;
    const px = (a, b) => { a = Math.round(a); b = Math.round(b); if (a < 0 || b < 0 || a >= dw || b >= dh) return null; const d = x.getImageData(a, b, 1, 1).data; return [d[0], d[1], d[2]]; };
    const med = (a) => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
    const collect = (pts) => { const r = [], g = [], b = []; for (const p of pts) { const c = px(p[0], p[1]); if (!c) return null; r.push(c[0]); g.push(c[1]); b.push(c[2]); } return [med(r), med(g), med(b)]; };
    const fore = []; for (const i of [10, 151, 9]) { const p = P(i); fore.push([p[0], p[1]], [p[0] + 3, p[1] + 3]); }
    const strip = []; for (const f of [0.12, 0.2, 0.3, 0.4]) for (const s of [-1, -0.5, 0, 0.5, 1]) strip.push([top[0] + ux * fh * f + rx * half * s, top[1] + uy * fh * f + ry * half * s]);
    const a = collect(fore), b = collect(strip);
    if (!a || !b) return null;
    this.foreDist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);       // v3.3: forehead vs hairline-strip colour distance (RGB, 0 = same colour = bald/sparse hair), exposed as face.fore
    const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    if (!(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= o.dist && Math.abs(lum(a) - lum(b)) <= o.lum)) return false;
    const hsv = ([r, g, bb]) => { r /= 255; g /= 255; bb /= 255; const mx = Math.max(r, g, bb), mn = Math.min(r, g, bb), d = mx - mn; let h = 0;
      if (d) { if (mx === r) h = ((g - bb) / d) % 6; else if (mx === g) h = (bb - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; } return [h, mx ? d / mx : 0]; };
    const ha = hsv(a), hb = hsv(b); let hd = Math.abs(ha[0] - hb[0]); if (hd > 180) hd = 360 - hd;
    return ha[1] >= o.sat && hb[1] >= o.sat && hd <= o.hue;
  }

  close() { for (const m of [this.lmFull, this.lmRoi, this.lmLow, this.seg]) { try { m && m.close(); } catch (_) { /* ignore */ } } this.lmFull = this.lmRoi = this.lmLow = this.seg = null; this.canvases.clear(); }
}

self.NYDetector = Detector; self.NYLoadBuf = loadBuf;
