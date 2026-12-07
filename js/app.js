// Azercell New Year mirror. 100% client-side: camera frames never leave the browser, nothing is recorded.
import { CFG } from './config.js';
import { Tracker, pose, KEYS, LM } from './tracker.js';
import { COSTUMES, RANDOM_COUNT, loadSprites, drawCostume } from './costumes.js';
import { Snow, Sparkles, Frame, buildScene } from './effects.js';

const $ = (id) => document.getElementById(id);
const qs = new URLSearchParams(location.search);
const DEBUG = qs.get('debug') === '1';
const SRC = qs.get('src'); // ?src=<image/video url> replaces the camera (testing)

const canvas = $('fx');
const ctx = canvas.getContext('2d');
const cam = $('cam');
const still = $('still');
const det = document.createElement('canvas'); // 640-wide detection canvas
const dctx = det.getContext('2d', { willReadFrequently: true });
const tmp = document.createElement('canvas');
const tctx = tmp.getContext('2d');
const maskCanvas = document.createElement('canvas');
const mctx = maskCanvas.getContext('2d');

const state = { running: false, mirror: true, bg: false, sound: false, forced: null, capturing: false };
const tracker = new Tracker(CFG, RANDOM_COUNT);
const snow = new Snow(150);
const sparkles = new Sparkles();
const frameFx = new Frame();

let lib = null, landmarker = null, segmenter = null, segLocked = false, delegate = '?';
let src = null; // { el, w, h, video }
let stream = null;
let W = 0, H = 0, layout = { ox: 0, oy: 0, dw: 0, dh: 0 };
let sceneCanvas = null, veilGrad = null, maskImg = null, maskReady = false, personHigh = true;
let lastTs = 0, frameNo = 0, lastFrameT = 0, fps = 0, lastProcessed = 0, lastFaceT = -1e9, idle = true, idleA = 1;
const detTimes = [];
let detAvg = 0, dbgLms = [], lastDetFaces = 0;
let wakeLock = null, camRetry = null, photoBusy = false;

// ---------- helpers ----------
function toast(text, ms = 2200) {
  const t = $('toast'); t.textContent = text; t.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, ms);
}
function showMsg(title, text) {
  $('msgTitle').textContent = title; $('msgText').textContent = text; $('msg').hidden = false;
  document.body.classList.remove('running'); state.running = false;
}
function describe(e) {
  const n = e && e.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return ['Kameraya icazə verilməyib', 'Brauzerin ünvan sətrindəki kamera işarəsinə basıb "İcazə ver" seçin, sonra "Yenidən cəhd et" düyməsini sıxın.'];
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return ['Kamera tapılmadı', 'Kameranın qoşulduğunu yoxlayın, sonra "Yenidən cəhd et" düyməsini sıxın.'];
  if (n === 'NotReadableError' || n === 'AbortError') return ['Kameradan istifadə mümkün deyil', 'Kameranı başqa proqram istifadə edir. Onu bağlayıb yenidən cəhd edin.'];
  return ['Xəta baş verdi', String((e && e.message) || e)];
}

// ---------- MediaPipe ----------
async function loadModel(urls) {
  let last;
  for (const u of urls) {
    try {
      const r = await fetch(u);
      if (r.ok) return new Uint8Array(await r.arrayBuffer());
      last = new Error(u + ' -> ' + r.status);
    } catch (e) { last = e; }
  }
  throw last || new Error('model yoxdur');
}

async function ensureLandmarker() {
  if (landmarker) return;
  let lastErr;
  for (const [libUrl, wasm] of CFG.libs) {
    try {
      lib = await import(libUrl);
      const fileset = await lib.FilesetResolver.forVisionTasks(wasm);
      const buf = await loadModel(CFG.faceModels);
      for (const d of ['GPU', 'CPU']) {
        try {
          landmarker = await lib.FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetBuffer: buf, delegate: d },
            runningMode: 'VIDEO', numFaces: CFG.maxFaces, outputFaceBlendshapes: true,
          });
          delegate = d; lib.fileset = fileset;
          return;
        } catch (e) { lastErr = e; }
      }
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('MediaPipe yüklənmədi');
}

async function ensureSegmenter() {
  if (segmenter) return true;
  try {
    const buf = await loadModel(CFG.segModels);
    for (const d of ['GPU', 'CPU']) {
      try {
        segmenter = await lib.ImageSegmenter.createFromOptions(lib.fileset, {
          baseOptions: { modelAssetBuffer: buf, delegate: d },
          runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false,
        });
        return true;
      } catch (e) { /* try next delegate */ }
    }
  } catch (e) { /* fallthrough */ }
  return false;
}

// ---------- sources ----------
async function startSource() {
  if (SRC) {
    const url = SRC === 'test' ? 'test/face.jpg' : SRC;
    const isImg = /\.(jpe?g|png|webp|gif|bmp)(\?|#|$)/i.test(url);
    if (isImg) {
      still.src = url; await still.decode();
      src = { el: still, w: still.naturalWidth, h: still.naturalHeight, video: false };
    } else {
      try { const u = new URL(url, location.href); if (u.protocol.startsWith('http') && u.origin !== location.origin) cam.crossOrigin = 'anonymous'; } catch (e) { /* ignore */ }
      cam.srcObject = null; cam.src = url; cam.loop = true; cam.muted = true;
      await cam.play();
      await waitVideo();
      src = { el: cam, w: cam.videoWidth, h: cam.videoHeight, video: true };
    }
    return;
  }
  await startCamera();
}

function waitVideo() {
  return new Promise((res, rej) => {
    const t0 = performance.now();
    (function chk() {
      if (cam.videoWidth > 0 && cam.readyState >= 2) return res();
      if (performance.now() - t0 > 10000) return rej(new Error('Video açılmadı'));
      setTimeout(chk, 50);
    })();
  });
}

async function startCamera() {
  stopCamera();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    const e = new Error('Bu brauzer kameranı dəstəkləmir (HTTPS tələb olunur).'); throw e;
  }
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
  cam.srcObject = stream;
  await cam.play();
  await waitVideo();
  src = { el: cam, w: cam.videoWidth, h: cam.videoHeight, video: true };
  stream.getVideoTracks().forEach((t) => { t.onended = onCamLost; });
}

function stopCamera() {
  if (stream) { stream.getTracks().forEach((t) => { t.onended = null; t.stop(); }); stream = null; }
}

function onCamLost() {
  toast('Kamera əlaqəsi kəsildi, yenidən qoşulur…', 4000);
  clearInterval(camRetry);
  camRetry = setInterval(async () => {
    try { await startCamera(); clearInterval(camRetry); toast('Kamera bərpa olundu'); } catch (e) { /* keep trying */ }
  }, 3000);
}

// ---------- boot ----------
async function boot() {
  $('msg').hidden = true;
  toast('Yüklənir…', 60000);
  try {
    await Promise.all([loadSprites(), ensureLandmarker()]);
    await startSource();
  } catch (e) {
    console.error(e);
    $('toast').hidden = true;
    const [t, m] = describe(e);
    showMsg(t, m);
    return;
  }
  $('toast').hidden = true;
  document.body.classList.add('running');
  state.running = true; lastProcessed = performance.now();
  requestWake();
}

async function requestWake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.onrelease = () => { wakeLock = null; }; } } catch (e) { /* not critical */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.running) requestWake(); });

async function restart() {
  console.warn('watchdog: restarting');
  state.running = false;
  try { landmarker && landmarker.close(); } catch (e) { /* ignore */ }
  landmarker = null; stopCamera();
  await boot();
}
setInterval(() => {
  if (state.running && !document.hidden && performance.now() - lastProcessed > 10000) restart();
}, 2000);

// scheduled reload at 04:00 local time: cheapest cure for slow leaks
(function scheduleReload() {
  const n = new Date(), t = new Date(n); t.setHours(4, 0, 0, 0);
  if (t <= n) t.setDate(t.getDate() + 1);
  setTimeout(() => location.reload(), t - n);
})();

// ---------- detection ----------
const med = (a) => { a.sort((x, y) => x - y); return a[a.length >> 1]; };

// Bald heuristic: true if the strip above the forehead looks like forehead skin; null if not measurable.
function baldCheck(lm, dw, dh) {
  const P = (i) => [lm[i].x * dw, lm[i].y * dh];
  const top = P(10), chin = P(152), fl = P(234), fr = P(454);
  const fh = Math.hypot(top[0] - chin[0], top[1] - chin[1]);
  if (!fh) return null;
  const ux = (top[0] - chin[0]) / fh, uy = (top[1] - chin[1]) / fh; // "up" unit vector
  const rx = uy, ry = -ux; // across-the-face unit vector
  const half = Math.hypot(fl[0] - fr[0], fl[1] - fr[1]) * 0.22;
  const px = (x, y) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= dw || y >= dh) return null;
    const d = dctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]];
  };
  const collect = (pts) => { const r = [], g = [], b = []; for (const p of pts) { const c = px(p[0], p[1]); if (!c) return null; r.push(c[0]); g.push(c[1]); b.push(c[2]); } return [med(r), med(g), med(b)]; };
  const fore = [];
  for (const i of [10, 151, 9]) { const p = P(i); fore.push([p[0], p[1]], [p[0] + 3, p[1] + 3]); }
  const strip = [];
  for (const f of [0.18, 0.3, 0.42, 0.54]) for (const s of [-1, -.5, 0, .5, 1]) {
    strip.push([top[0] + ux * fh * f + rx * half * s, top[1] + uy * fh * f + ry * half * s]);
  }
  const a = collect(fore), b = collect(strip);
  if (!a || !b) return null;
  const dist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  return dist < CFG.baldDist && Math.abs(lum(a) - lum(b)) < CFG.baldLum;
}

function map(lx, ly) {
  return [layout.ox + (state.mirror ? 1 - lx : lx) * layout.dw, layout.oy + ly * layout.dh];
}

function detect(now) {
  if (!src || !landmarker) return;
  if (src.video && cam.readyState < 2) return;
  const t0 = performance.now();
  const dw = 640, dh = Math.max(2, Math.round(640 * src.h / src.w));
  if (det.width !== dw || det.height !== dh) { det.width = dw; det.height = dh; }
  dctx.drawImage(src.el, 0, 0, dw, dh);
  lastTs = Math.max(lastTs + 1, t0); // strictly increasing, also for still images
  let res;
  try { res = landmarker.detectForVideo(det, lastTs); } catch (e) { console.warn('detect', e); return; }
  const faces = [];
  dbgLms = res.faceLandmarks || [];
  dbgLms.forEach((lm, i) => {
    const pts = new Float32Array(KEYS.length * 2);
    KEYS.forEach((k, j) => { const p = map(lm[LM[k]].x, lm[LM[k]].y); pts[j * 2] = p[0]; pts[j * 2 + 1] = p[1]; });
    let smile = 0;
    const bs = res.faceBlendshapes && res.faceBlendshapes[i];
    if (bs) { const g = (n) => (bs.categories.find((c) => c.categoryName === n) || { score: 0 }).score; smile = (g('mouthSmileLeft') + g('mouthSmileRight')) / 2; }
    let bald = null;
    try { bald = baldCheck(lm, dw, dh); } catch (e) { bald = null; }
    faces.push({ pts, smile, bald });
  });
  lastDetFaces = faces.length;
  if (faces.length) lastFaceT = now;
  tracker.update(faces, now, W, (tr) => {
    const P = pose(tr);
    sparkles.burst(P.top[0], P.top[1], P.fw * 1.2);
    chime();
  });
  // smile -> snow burst
  for (const tr of tracker.visible(now)) {
    if (tr.smile > 0.6 && now - tr.smileAt > 2500 && now - tr.lastSeen < 200) {
      tr.smileAt = now; const P = pose(tr); sparkles.snowBurst(P.mouth[0], P.mouth[1], P.fw * 1.5);
    }
  }
  // optional background segmentation (every 2nd detection, only with faces)
  if (state.bg && segmenter && !segLocked && faces.length && (frameNo % 4 === 0)) runSeg(dbgLms[0]);
  lastProcessed = performance.now();
  const dt = lastProcessed - t0;
  detTimes.push(dt); if (detTimes.length > 30) detTimes.shift();
  detAvg = detTimes.reduce((a, b) => a + b, 0) / detTimes.length;
  // quality governor: too slow -> drop segmentation for good
  if (detTimes.length >= 30 && detAvg > 33 && state.bg) {
    state.bg = false; segLocked = true; toast('Performans üçün arxa fon dəyişimi söndürüldü'); syncUI();
  }
}

function runSeg(lm0) {
  try {
    const res = segmenter.segmentForVideo(det, lastTs + 0.5);
    const m = res.confidenceMasks && res.confidenceMasks[0];
    if (!m) return;
    const w = m.width, h = m.height, arr = m.getAsFloat32Array();
    if (maskCanvas.width !== w || maskCanvas.height !== h) { maskCanvas.width = w; maskCanvas.height = h; maskImg = mctx.createImageData(w, h); maskImg.data.fill(255); }
    // polarity: the nose pixel must be "person"
    if (lm0) { const ix = Math.min(w - 1, Math.max(0, Math.floor(lm0[1].x * w))), iy = Math.min(h - 1, Math.max(0, Math.floor(lm0[1].y * h))); personHigh = arr[iy * w + ix] > 0.5; }
    const d = maskImg.data;
    for (let i = 0, j = 3; i < arr.length; i++, j += 4) d[j] = (personHigh ? 1 - arr[i] : arr[i]) * 255; // alpha = background
    mctx.putImageData(maskImg, 0, 0);
    maskReady = true;
    res.confidenceMasks.forEach((x) => x.close());
  } catch (e) { console.warn('seg', e); segLocked = true; state.bg = false; syncUI(); }
}

// ---------- rendering ----------
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.min(3840, Math.max(2, Math.round(canvas.clientWidth * dpr)));
  const h = Math.min(2160, Math.max(2, Math.round(canvas.clientHeight * dpr)));
  if (w === W && h === H && canvas.width === w) return;
  W = canvas.width = w; H = canvas.height = h;
  tmp.width = W >> 1; tmp.height = H >> 1;
  sceneCanvas = buildScene(W >> 1, H >> 1);
  const g = ctx.createRadialGradient(W / 2, H * .4, 0, W / 2, H * .4, Math.max(W, H) * .7);
  g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(176,130,255,.78)');
  veilGrad = g;
}

function computeLayout() {
  const s = Math.max(W / src.w, H / src.h); // cover
  const dw = src.w * s, dh = src.h * s;
  layout = { ox: (W - dw) / 2, oy: (H - dh) / 2, dw, dh };
}

function drawVideo() {
  const { ox, oy, dw, dh } = layout;
  if (state.mirror) { ctx.save(); ctx.translate(ox + dw, oy); ctx.scale(-1, 1); ctx.drawImage(src.el, 0, 0, dw, dh); ctx.restore(); }
  else ctx.drawImage(src.el, ox, oy, dw, dh);
}

function drawBackgroundReplacement() {
  if (!(state.bg && segmenter && maskReady && !idle)) return;
  tctx.globalCompositeOperation = 'source-over';
  tctx.clearRect(0, 0, tmp.width, tmp.height);
  tctx.drawImage(sceneCanvas, 0, 0);
  tctx.globalCompositeOperation = 'destination-in';
  tctx.save();
  tctx.translate((state.mirror ? layout.ox + layout.dw : layout.ox) / 2, layout.oy / 2);
  tctx.scale(state.mirror ? -1 : 1, 1);
  tctx.drawImage(maskCanvas, 0, 0, layout.dw / 2, layout.dh / 2);
  tctx.restore();
  ctx.drawImage(tmp, 0, 0, W, H);
}

const TAG_DY = { santa: .66, party: .72 };
function drawTag(P, cos, alpha) {
  const fs = Math.max(14, P.fw * .16);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `800 ${fs}px InterV, "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const tw = ctx.measureText(cos.name).width, ph = fs * 1.7, pw = tw + fs * 1.6;
  const x = P.chin[0], y = P.chin[1] + P.fw * (TAG_DY[cos.key] || .2) + ph / 2;
  ctx.shadowColor = 'rgba(180,75,224,.7)'; ctx.shadowBlur = fs * .8;
  ctx.fillStyle = 'rgba(255,255,255,.92)';
  ctx.beginPath(); ctx.roundRect(x - pw / 2, y - ph / 2, pw, ph, ph / 2); ctx.fill();
  ctx.shadowBlur = 0; ctx.lineWidth = Math.max(2, fs * .1); ctx.strokeStyle = '#9b3fd9'; ctx.stroke();
  ctx.fillStyle = '#5b2c8f'; ctx.fillText(cos.name, x, y + fs * .04);
  ctx.restore();
}

function drawBrandBand() {
  const bh = H * .1;
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, 'rgba(91,44,143,.95)'); g.addColorStop(1, 'rgba(224,72,159,.95)');
  ctx.fillStyle = g; ctx.fillRect(0, H - bh, W, bh);
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
  ctx.font = `800 ${bh * .38}px InterV, "Segoe UI", Arial, sans-serif`;
  ctx.fillText('Yeni iliniz mübarək! 2027', W - bh * .5, H - bh / 2);
  const logo = $('logo');
  const lh = bh * .8;
  if (logo && logo.complete && logo.naturalWidth) {
    const lw = lh * logo.naturalWidth / logo.naturalHeight, pad = lh * .12;
    ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.roundRect(bh * .3 - pad, H - bh / 2 - lh / 2 - pad, lw + 2 * pad, lh + 2 * pad, lh * .3); ctx.fill();
    ctx.drawImage(logo, bh * .3, H - bh / 2 - lh / 2, lw, lh);
  } else { ctx.textAlign = 'left'; ctx.fillText('Azercell', bh * .4, H - bh / 2); }
}

function drawDebug(now) {
  ctx.save();
  ctx.fillStyle = '#ff2d95';
  dbgLms.forEach((lm) => {
    for (const p of lm) { const [x, y] = map(p.x, p.y); ctx.fillRect(x - 1.5, y - 1.5, 3, 3); }
  });
  ctx.strokeStyle = '#00d4ff'; ctx.lineWidth = 3;
  tracker.visible(now).forEach((t) => {
    const P = pose(t);
    ctx.strokeRect(P.eyes[0] - P.fw * .75, P.top[1], P.fw * 1.5, P.chin[1] - P.top[1]);
    ctx.fillStyle = '#00d4ff'; ctx.font = `700 ${Math.max(14, P.fw * .1)}px monospace`;
    ctx.fillText(`#${t.id} ${COSTUMES[t.cos].key}${t.baldN ? ' bald:' + t.baldN : ''}`, P.eyes[0] - P.fw * .75, P.top[1] - 6);
  });
  const lines = [`FPS ${fps.toFixed(0)}`, `detect ${detAvg.toFixed(1)} ms (${delegate})`, `faces ${lastDetFaces}  tracks ${tracker.tracks.length}`,
    `idle ${idle}  bg ${state.bg}${segLocked ? ' (locked)' : ''}`, `src ${src.w}x${src.h} -> ${W}x${H}`];
  ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(10, H - 24 * lines.length - 20, 380, 24 * lines.length + 12);
  ctx.fillStyle = '#7CFF7C'; ctx.font = '16px monospace'; ctx.textAlign = 'left';
  lines.forEach((l, i) => ctx.fillText(l, 20, H - 24 * (lines.length - i) - 2));
  ctx.restore();
}

function renderFrame(now, dt) {
  drawVideo();
  drawBackgroundReplacement();
  if (idleA > 0.01) { ctx.globalAlpha = idleA * .85; ctx.fillStyle = veilGrad; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  snow.draw(ctx, W, H, now, idle ? 1 : 1.6);
  if (!idle) {
    for (const t of tracker.visible(now)) {
      const age = now - t.lastSeen;
      const alpha = age < 600 ? 1 : Math.max(0, 1 - (age - 600) / (CFG.holdMs - 600));
      const P = pose(t);
      if (!(P.fw > 4)) continue;
      const cos = COSTUMES[state.forced != null ? state.forced : t.cos];
      drawCostume(ctx, cos, P, alpha, now);
      drawTag(P, cos, alpha);
    }
  }
  sparkles.draw(ctx, dt);
  frameFx.draw(ctx, W, H, now);
  if (state.capturing) drawBrandBand();
  if (DEBUG) drawDebug(now);
}

function tick(now) {
  requestAnimationFrame(tick);
  if (!state.running || !src) return;
  const dt = lastFrameT ? Math.min(.1, (now - lastFrameT) / 1000) : .016;
  lastFrameT = now; fps += (1 / Math.max(dt, .001) - fps) * .1;
  if (src.video && (cam.videoWidth !== src.w || cam.videoHeight !== src.h) && cam.videoWidth) { src.w = cam.videoWidth; src.h = cam.videoHeight; }
  resize(); computeLayout();
  frameNo++;
  if (frameNo % 2 === 0) detect(now);
  tracker.step();
  const wasIdle = idle;
  idle = now - lastFaceT > CFG.idleMs;
  if (idle !== wasIdle) document.body.classList.toggle('idle', idle);
  idleA += ((idle ? 1 : 0) - idleA) * Math.min(1, dt * 3);
  renderFrame(now, dt);
  window.__nycam = { faces: lastDetFaces, tracks: tracker.tracks.map((t) => ({ id: t.id, costume: COSTUMES[t.cos].key })), idle, fps, detectMs: detAvg, delegate, bg: state.bg, running: state.running };
}

// ---------- capture ----------
function download(blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `azercell-yeni-il-${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
  document.body.appendChild(a); a.click(); a.remove();
  return a.href;
}
function grab(showIt) {
  state.capturing = true;
  const now = performance.now();
  renderFrame(now, 0);
  state.capturing = false;
  try {
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = download(blob);
      if (showIt) {
        $('photoImg').src = url; $('photo').hidden = false;
        setTimeout(() => { $('photo').hidden = true; URL.revokeObjectURL(url); }, 5000);
      } else setTimeout(() => URL.revokeObjectURL(url), 4000);
    }, 'image/png');
  } catch (e) { toast('Şəkil yadda saxlanmadı: ' + e.message); }
}
async function photoMoment() {
  if (photoBusy || !state.running) return;
  photoBusy = true;
  const c = $('countdown'); c.hidden = false;
  for (const n of [3, 2, 1]) { c.textContent = n; await new Promise((r) => setTimeout(r, 1000)); }
  c.hidden = true;
  await new Promise((r) => requestAnimationFrame(() => r()));
  grab(true);
  photoBusy = false;
}

// ---------- sound (off by default) ----------
let audio = null;
function chime() {
  if (!state.sound) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    [880, 1318].forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(audio.destination);
      const t = audio.currentTime + i * .12;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.15, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .5);
      o.start(t); o.stop(t + .55);
    });
  } catch (e) { /* ignore */ }
}

// ---------- UI ----------
function fmtCount() {
  const d = CFG.target - Date.now();
  if (d <= 0) return null;
  const s = Math.floor(d / 1000), days = Math.floor(s / 86400);
  const p = (n) => String(n).padStart(2, '0');
  return `${days} gün ${p(Math.floor(s % 86400 / 3600))}:${p(Math.floor(s % 3600 / 60))}:${p(s % 60)}`;
}
function updateCount() {
  const c = fmtCount();
  $('countBig').textContent = c ? `2027-yə qalan: ${c}` : 'Yeni il gəldi! 🎆';
  $('chipTime').textContent = c ? c : '🎉';
  document.querySelector('.chip-l').textContent = c ? '2027-yə' : 'Xoş gəldin';
}
setInterval(updateCount, 250); updateCount();

function syncUI() {
  document.querySelector('[data-act=mirror]').classList.toggle('on', state.mirror);
  document.querySelector('[data-act=bg]').classList.toggle('on', state.bg);
  document.querySelector('[data-act=sound]').classList.toggle('on', state.sound);
  $('costumeSel').value = state.forced == null ? '' : String(state.forced);
}
async function toggleBg() {
  if (segLocked) return toast('Arxa fon dəyişimi bu cihazda söndürülüb');
  if (!state.bg) {
    toast('Arxa fon yüklənir…');
    if (!(await ensureSegmenter())) { segLocked = true; return toast('Arxa fon dəyişimi mümkün olmadı'); }
    detTimes.length = 0; maskReady = false;
  }
  state.bg = !state.bg; syncUI();
}
function toggleFs() {
  if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {});
}
function force(i) { state.forced = i; syncUI(); toast(i == null ? 'Geyim: təsadüfi' : 'Geyim: ' + COSTUMES[i].name); }
const actions = {
  fs: toggleFs,
  mirror: () => { state.mirror = !state.mirror; syncUI(); },
  bg: toggleBg,
  sound: () => { state.sound = !state.sound; syncUI(); if (state.sound) chime(); },
  photo: photoMoment,
  shot: () => grab(false),
  help: () => { $('help').hidden = !$('help').hidden; },
};
document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => actions[b.dataset.act]()));
const sel = $('costumeSel');
sel.innerHTML = '<option value="">Geyim: təsadüfi</option>' + COSTUMES.map((c, i) => `<option value="${i}">${i + 1}. ${c.name}</option>`).join('');
sel.addEventListener('change', () => force(sel.value === '' ? null : Number(sel.value)));
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'f') toggleFs(); else if (k === 'm') actions.mirror(); else if (k === 's') actions.shot();
  else if (k === 'b') toggleBg(); else if (k === 'h') actions.help(); else if (k === 'p') photoMoment();
  else if (k === 'a') actions.sound();
  else if (k === '0') force(null);
  else if (/^[1-7]$/.test(k)) force(Number(k) - 1);
});

// kiosk: hide cursor and UI after 3 s without mouse movement
let hideT;
function wakeUI() { document.body.classList.remove('nocursor'); clearTimeout(hideT); hideT = setTimeout(() => document.body.classList.add('nocursor'), 3000); }
window.addEventListener('mousemove', wakeUI); wakeUI();

function begin() {
  if (!document.fullscreenElement && !SRC) document.documentElement.requestFullscreen().catch(() => {});
  boot();
}
$('startBtn').addEventListener('click', begin);
$('retryBtn').addEventListener('click', boot);
syncUI();
requestAnimationFrame(tick);

// Auto-start: test mode, or when the camera permission was already granted (kiosk reload at 04:00)
if (SRC) boot();
else if (navigator.permissions && navigator.permissions.query) {
  navigator.permissions.query({ name: 'camera' }).then((p) => { if (p.state === 'granted') boot(); }).catch(() => {});
}
