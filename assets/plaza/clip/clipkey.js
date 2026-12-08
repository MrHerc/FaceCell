// Plaza clip layer (V item). Plays the owner's clip as-is at its own frame rate and presents it in one of two ways:
//   mode 'cutout'   : vendored MediaPipe selfie segmenter removes the clip's garden background (per new video frame, 256 px mask, feathered).
//   mode 'billboard': no keying; the clip sits untouched inside a Purple/Silver screen frame with a glow and a stand.
// API: const L = createClipLayer({src, mode, ...}); await L.ready; L.play(); L.draw(ctx, x, y, w, h, now); L.pause(); L.dispose();
// Test-only pages in this folder (_probe.html, _demo.html) are not part of the product.

const ROOT = new URL('../../../', import.meta.url);               // newyear-cam/
const U = (p) => new URL(p, ROOT).href;
// Card inside the 502x566 clip: navy letterbox and the card's white rim removed (measured on frame0.png).
export const CLIP_CROP = Object.freeze({ x: 40, y: 74, w: 436, h: 434 });

let segP = null, segReady = false;
// BUGHUNT B2: creating the segmenter blocks the main thread ~3 s (wasm + graph). app.js pre-warms it during boot; scenes ask
// segmenterState() and show the billboard until it is 'ready', so no scene start ever pays for it.
export const segmenterState = () => (segReady ? 'ready' : segP ? 'loading' : 'none');
export const whenSegmenter = () => segP;
// Shared segmenter. opts: {lib, wasm, model, delegate:'auto'|'GPU'|'CPU'}. Resolves {segment(canvas)->{w,h,data(Float32)}, delegate}.
export function loadSegmenter(opts = {}) {
  if (segP) return segP;
  segP = (async () => {
    const lib = await import(opts.lib || U('vendor/tasks-vision/vision_bundle.mjs'));
    const fileset = await lib.FilesetResolver.forVisionTasks(opts.wasm || U('vendor/tasks-vision/wasm'));
    const buf = new Uint8Array(await (await fetch(opts.model || U('models/selfie_segmenter.tflite'))).arrayBuffer());
    let seg = null, delegate = '', err = null;
    for (const d of opts.delegate === 'CPU' ? ['CPU'] : opts.delegate === 'GPU' ? ['GPU'] : ['GPU', 'CPU']) {
      try { seg = await lib.ImageSegmenter.createFromOptions(fileset, { baseOptions: { modelAssetBuffer: buf, delegate: d }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false }); delegate = d; break; }
      catch (e) { err = e; }
    }
    if (!seg) throw err || new Error('segmenter unavailable');
    // warm-up inference: the first segment() compiles the GPU shaders (~1.8 s); pay it here (boot), not on the first clip frame
    try { const w = document.createElement('canvas'); w.width = w.height = 256; const r = seg.segment(w); (r.confidenceMasks || []).forEach((q) => { try { q.close(); } catch (_) { /* ignore */ } }); } catch (_) { /* warm-up only */ }
    return {
      delegate,
      segment(canvas) {
        const res = seg.segment(canvas); const m = res.confidenceMasks && res.confidenceMasks[0];
        try { return m ? { w: m.width, h: m.height, data: m.getAsFloat32Array().slice() } : null; }
        finally { (res.confidenceMasks || []).forEach((q) => { try { q.close(); } catch (_) { /* ignore */ } }); }
      },
      close() { try { seg.close(); } catch (_) { /* ignore */ } segP = null; segReady = false; },
    };
  })();
  segP.then(() => { segReady = true; }, () => { segP = null; segReady = false; });
  return segP;
}

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// fix2 (DESIGN_REVIEW_v3_rc1 N1): the cutout is PRE-CUT offline (tools/precut_clip.mjs) into clipcut.webp + clipcut.json.
// The runtime only plays the sprite sheet: no video, no segmenter, no GPU dependency, same on every machine.
// draw(ctx, cx, groundY, manH, now): frame bottom on groundY, the man's standing height = manH, feet centred on cx.
// Nothing is drawn until the sheet has decoded; then the man fades in over 400 ms with cubic-bezier(.2,.7,.2,1).
const bez = (() => {      // cubic-bezier(.2,.7,.2,1) as y(x), by bisection on x(t)
  const X = (t) => 3 * (1 - t) * (1 - t) * t * 0.2 + 3 * (1 - t) * t * t * 0.2 + t * t * t;
  const Y = (t) => 3 * (1 - t) * (1 - t) * t * 0.7 + 3 * (1 - t) * t * t * 1 + t * t * t;
  return (x) => { if (x <= 0) return 0; if (x >= 1) return 1; let a = 0, b = 1; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (X(m) < x) a = m; else b = m; } return Y((a + b) / 2); };
})();
export function createSpriteClip(opts = {}) {
  const base = opts.base || U('assets/plaza/clip/');
  let meta = null, img = null, readyAt = 0, acc = 0, since = 0, playing = false, disposed = false;
  const stats = { frames: 0, frame: -1, alpha: 0 };
  const ready = (async () => {
    meta = await (await fetch(base + 'clipcut.json')).json();
    // ImageBitmap: decoded off the main thread and ready to draw, so the first frame of the man costs no 12 MP decode/upload stall
    let im = null;
    try { im = await createImageBitmap(await (await fetch(base + 'clipcut.webp')).blob()); }
    catch (e) { im = new Image(); im.src = base + 'clipcut.webp'; await im.decode(); }    // file:// fetch refused: plain image
    if (disposed) { if (im.close) im.close(); return; } img = im; readyAt = performance.now();
  })();
  return {
    mode: 'cutout', kind: 'sprite', stats, ready, get meta() { return meta; },
    play() { if (!playing) { playing = true; since = performance.now(); } },
    pause() { if (playing) { playing = false; acc += performance.now() - since; } },
    draw(ctx, cx, groundY, manH, now = performance.now()) {
      if (disposed || !img) return false;
      const a = opts.calm ? 1 : bez((now - readyAt) / 400); stats.alpha = a;
      const tt = (acc + (playing ? now - since : 0)) / 1000;
      const i = ((Math.floor(Math.max(0, tt) * meta.fps) % meta.n) + meta.n) % meta.n; stats.frame = i; stats.frames++;
      const k = manH / meta.manH, w = meta.fw * k, h = meta.fh * k, sx = (i % meta.cols) * meta.fw, sy = Math.floor(i / meta.cols) * meta.fh;
      const ga = ctx.globalAlpha; ctx.globalAlpha = ga * a;
      ctx.drawImage(img, sx, sy, meta.fw, meta.fh, cx - meta.feetCx * k, groundY - h, w, h);
      ctx.globalAlpha = ga;
      return true;
    },
    box(cx, groundY, manH) { if (!meta) return null; const k = manH / meta.manH; return [cx - meta.feetCx * k, groundY - meta.fh * k, meta.fw * k, meta.fh * k]; },
    dispose() { disposed = true; if (img && img.close) img.close(); img = null; },
  };
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * opts: src (url), mode 'cutout'|'billboard' (default 'billboard'), crop {x,y,w,h} in clip px (default CLIP_CROP),
 *   outH (cutout working height, default 480), feather (px at outH, default 1.5), lo/hi (confidence ramp, default .35/.75),
 *   mix (temporal mask smoothing 0..1 = weight of the new mask, default .6), segEvery (segment every Nth new frame, default 1),
 *   segmenter (a loadSegmenter() result; otherwise loaded on first use), theme {purple,mid,blue,silver,white}.
 * Properties: ready (Promise), stats {segMs, compMs, frames, srcFps}, video.
 */
export function createClipLayer(opts) {
  const mode = opts.mode === 'cutout' ? 'cutout' : 'billboard';
  const crop = opts.crop || CLIP_CROP;
  const th = Object.assign({ purple: '#5C2483', mid: '#7B4BA6', blue: '#2F6BFF', silver: '#D9D9E0', white: '#FFFFFF' }, opts.theme);
  const outH = opts.outH || 480, outW = Math.round(outH * crop.w / crop.h);
  const feather = opts.feather == null ? 1.5 : opts.feather, lo = opts.lo ?? 0.35, hi = opts.hi ?? 0.75, mix = opts.mix ?? 0.6, every = opts.segEvery || 1;
  const stats = { segMs: 0, compMs: 0, frames: 0, srcFps: 0, delegate: '' };
  const v = document.createElement('video');
  v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.src = opts.src; v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
  let fresh = true, lastCT = -1, lastMT = 0, fpsN = 0, fpsT0 = 0, rvfc = false, disposed = false, seg = null, segBusy = false, n = 0;
  const onFrame = (now, meta) => {
    if (disposed) return; fresh = true; rvfc = true;
    if (!fpsT0) { fpsT0 = meta.mediaTime; fpsN = 0; } fpsN++;
    if (meta.mediaTime - fpsT0 >= 2) { stats.srcFps = fpsN / (meta.mediaTime - fpsT0); fpsT0 = 0; }
    v.requestVideoFrameCallback(onFrame);
  };
  if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(onFrame);
  const isNew = () => { if (rvfc) return fresh; const ct = v.currentTime; if (ct !== lastCT) { lastCT = ct; return true; } return false; };   // fallback: currentTime changed

  // cutout buffers
  const segIn = mk(256, 256), segCtx = segIn.getContext('2d', { willReadFrequently: true });
  const mc = mk(256, 256), mctx = mc.getContext('2d'), mimg = mctx.createImageData(256, 256), prev = new Float32Array(256 * 256);
  const out = mk(outW, outH), octx = out.getContext('2d');
  let haveOut = false, maskReady = false;

  const ready = new Promise((res, rej) => { v.addEventListener('canplay', () => res(), { once: true }); v.addEventListener('error', () => rej(new Error('clip: media error ' + (v.error && v.error.code))), { once: true }); })
    .then(async () => { if (mode === 'cutout') { seg = opts.segmenter || await loadSegmenter(opts.seg); stats.delegate = seg.delegate; } });

  function updateCutout() {
    const t0 = performance.now();
    if (!seg || segBusy || v.readyState < 2) return;
    n++;
    if (!maskReady || n % every === 0) {
      segCtx.drawImage(v, crop.x, crop.y, crop.w, crop.h, 0, 0, 256, 256);
      const t1 = performance.now(), m = seg.segment(segIn); stats.segMs += ((performance.now() - t1) - stats.segMs) * 0.2;
      if (m) {
        const d = mimg.data, k = maskReady ? mix : 1;
        for (let i = 0; i < m.data.length; i++) { const c = prev[i] = prev[i] * (1 - k) + m.data[i] * k; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = smooth(lo, hi, c) * 255; }
        mctx.putImageData(mimg, 0, 0); maskReady = true;
      }
    }
    if (!maskReady) return;
    octx.globalCompositeOperation = 'source-over'; octx.clearRect(0, 0, outW, outH);
    octx.drawImage(v, crop.x, crop.y, crop.w, crop.h, 0, 0, outW, outH);
    octx.globalCompositeOperation = 'destination-in';
    octx.filter = feather > 0 ? `blur(${feather}px)` : 'none';
    octx.drawImage(mc, 0, 0, 256, 256, 0, 0, outW, outH);
    octx.filter = 'none'; octx.globalCompositeOperation = 'source-over';
    haveOut = true; stats.compMs += ((performance.now() - t0) - stats.compMs) * 0.2;
  }

  // billboard frame, prerendered per size
  let frameCache = null, frameKey = '';
  function frameFor(sw, sh) {
    const key = sw + 'x' + sh; if (key === frameKey) return frameCache;
    const b = Math.round(sw * 0.045), r = Math.round(sw * 0.05), stand = Math.round(sh * 0.16), pad = Math.round(sw * 0.12);
    const W = sw + 2 * b, H = sh + 2 * b;
    const c = mk(W + 2 * pad, H + stand + 2 * pad), g = c.getContext('2d'); g.translate(pad, pad);
    const rr = (x, y, w, h, rad) => { g.beginPath(); g.roundRect(x, y, w, h, rad); };
    // legs + foot
    const lg = g.createLinearGradient(0, 0, W, 0); lg.addColorStop(0, '#9aa0b4'); lg.addColorStop(.5, th.silver); lg.addColorStop(1, '#9aa0b4');
    g.fillStyle = lg; g.fillRect(W * 0.28, H - 2, W * 0.07, stand + 2); g.fillRect(W * 0.65, H - 2, W * 0.07, stand + 2);
    rr(W * 0.18, H + stand - b * 0.5, W * 0.64, b * 0.6, b * 0.3); g.fill();
    // glow + body
    g.save(); g.shadowColor = th.blue; g.shadowBlur = pad * 0.8; g.fillStyle = th.purple; rr(0, 0, W, H, r + b * 0.6); g.fill(); g.restore();
    const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, th.silver); bg.addColorStop(.35, th.white); bg.addColorStop(.7, th.silver); bg.addColorStop(1, '#a9a9c4');
    g.fillStyle = bg; rr(0, 0, W, H, r + b * 0.6); g.fill();
    g.fillStyle = th.purple; rr(b * 0.35, b * 0.35, W - b * 0.7, H - b * 0.7, r + b * 0.3); g.fill();
    g.fillStyle = '#0b0718'; rr(b, b, sw, sh, r); g.fill();
    frameCache = { c, pad, b, r, W, H, stand }; frameKey = key; return frameCache;
  }

  function draw(ctx, x, y, w, h, now) {
    if (disposed || v.readyState < 2) return false;
    if (mode === 'cutout') {
      if (isNew() || !haveOut) { fresh = false; updateCutout(); stats.frames++; }
      if (!haveOut) return false;
      const s = Math.min(w / outW, h / outH), dw = outW * s, dh = outH * s;       // contain, bottom-centre anchored (feet on the ground line)
      ctx.drawImage(out, x + (w - dw) / 2, y + h - dh, dw, dh); return true;
    }
    // billboard: fit screen + bezel + stand into the box
    const aspect = crop.w / crop.h;                                                // total = (1.09 sw) x (1.16 sh + 0.09 sw), see frameFor
    const sw = Math.floor(Math.min(w / 1.09, h / (1.16 / aspect + 0.09)));
    const sh = Math.round(sw / aspect), F = frameFor(sw, sh), tx = x + (w - F.W) / 2, ty = y + h - (F.H + F.stand);
    ctx.drawImage(F.c, tx - F.pad, ty - F.pad);
    ctx.save(); ctx.beginPath(); ctx.roundRect(tx + F.b, ty + F.b, sw, sh, F.r); ctx.clip();
    ctx.drawImage(v, crop.x, crop.y, crop.w, crop.h, tx + F.b, ty + F.b, sw, sh);
    const gl = ctx.createLinearGradient(tx + F.b, ty + F.b, tx + F.b + sw * 0.7, ty + F.b + sh * 0.7);   // slight screen glass sheen
    gl.addColorStop(0, 'rgba(255,255,255,.10)'); gl.addColorStop(.35, 'rgba(255,255,255,0)'); ctx.fillStyle = gl; ctx.fillRect(tx + F.b, ty + F.b, sw, sh);
    ctx.restore();
    if (isNew()) { fresh = false; stats.frames++; }
    return true;
  }

  return {
    mode, video: v, stats, ready, outSize: [outW, outH],
    play() { return v.play().catch(() => {}); },
    pause() { v.pause(); },
    draw,
    dispose() { disposed = true; try { v.pause(); v.removeAttribute('src'); v.load(); } catch (_) { /* ignore */ } frameCache = null; out.width = out.height = 1; },
  };
}
