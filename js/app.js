// Azercell New Year mirror v2. 100% client-side: camera frames never leave the browser, nothing is recorded.
// Data flow: source -> ImageBitmap -> detector (worker | main) -> merge -> tracker -> pose/anchors -> render.js.
import { CFG, FLAGS } from './config.js';
import { Tracker, mergeDetections } from './tracker.js';
import { createRenderer, FALLBACK_COSTUMES, FALLBACK_SUN } from './render.js';
import { createDetector } from './detector.js';
import { Snow, Sparkles, Frame, buildScene } from './effects.js';
import { openCamera, explainCamera, listCameras, saved as savedCam, CAMERA_HELP } from './camera.js';
import { createDetectOverlay, toCanvas } from './detect_overlay.js';
import { clampDt, isCalm, motionInfo } from './motion.js';
import { THEME } from './theme.js';
import { ambient, ambientEnabled, createAmbient } from './ambient.js';
import { createCameraMode, LABEL as CAM_LABEL } from './camera_mode.js';
import { createHold } from './hold_mode.js';
import { createNav } from './nav_slides.js';
import { initFeatures, onFrame as featuresOnFrame, onBefore as featuresOnBefore } from './features.js';   // v3.3 hook points
import './glow.js'; import './gesture.js';   // v3.3 C: features register themselves (flags: baldGlow, gesture)
import './features/index.js';                                                // v3.3 F: registers faceswap and smokeSanta
import { setActive as setFaceSwap, advance as swapAdvance } from './features/faceswap.js';

window.__nycamLoaded = true;                        // read by the dead-page guard in index.html
const $ = (id) => document.getElementById(id);
const qs = new URLSearchParams(location.search);
let DEBUG = qs.get('debug') === '1' && qs.get('kiosk') !== '1';   // key D toggles it at run time (never under ?kiosk=1, P1 CR)
// test-only switches (qa_boot.mjs): simulate boot failures
const T_CAMFAIL = Number(qs.get('camFail') || 0), T_GPUFAIL = qs.get('forceGpuFail') === '1', T_MODEL404 = qs.get('modelFail') === '1', T_NOWORKER_MIME = qs.get('forceMime') === '1';
if (T_MODEL404) CFG.faceModels = [new URL('../models/__missing__.task', import.meta.url).href];
const SRC4K = qs.get('src') === '4k';               // ?src=4k: live camera with an extra 3840x2160 top rung (not a file source)
const SRC = SRC4K ? null : qs.get('src');
const MOCK = qs.get('mock');                        // N (1-10) | 'far'
const WORKER = qs.get('worker');                    // '0' | '1' | null (auto)
const KIOSK = qs.get('kiosk') === '1';
const FORCE_IDLE = qs.get('idle') === '1';
const SLOW = Number(qs.get('slow') || 0);
if (qs.get('ghost') != null) CFG.ghostMs = Number(qs.get('ghost')) * 1000;   // ?ghost=0 disables, ?ghost=<s>
const FAKE_OFFSET = (() => {                          // ?fakeTime=<ISO>; an unparsable value is ignored (never NaN on screen)
  const v = qs.get('fakeTime'); if (!v) return 0;
  const t = Date.parse(v); if (Number.isFinite(t)) return t - Date.now();
  console.warn('fakeTime ignored: unparsable value', v); return 0;
})();
if (qs.get('wink') === 'swap') CFG.winkSwap = true;  // F1: swap wink sides if the kiosk test shows the star on the wrong eye
const clockNow = () => Date.now() + FAKE_OFFSET;    // all clock logic uses UTC instants (Baku = UTC+4 fixed)

const canvas = $('fx'), ctx = canvas.getContext('2d');
const cam = $('cam'), still = $('still'), greetingEl = $('greeting');
const tmp = document.createElement('canvas'), tctx = tmp.getContext('2d');
const maskCanvas = document.createElement('canvas'), mctx = maskCanvas.getContext('2d');

const state = { running: false, mirror: true, bg: false, forced: null, capturing: false, elfParty: false };
const snow = new Snow(150), sparkles = new Sparkles(), frameFx = new Frame();
const renderer = createRenderer({ lockLeadMs: CFG.lockLeadMs, bodyMaxW: CFG.bodyMaxW, tagHook: (c, ff, r) => { if (reactions && reactions.drawTag) reactions.drawTag(c, ff, r); } });
const overlay = createDetectOverlay({ farFrac: CFG.farFrac, kiosk: true });   // review B3: "N nəfər" fades 2 s after lock in every mode
const pendingSparks = [];                           // M15: entrance sparkles fire when the lock has landed, not at confirm
// Ambient light layer (P3a). ?ambient=0 off, ?ambient=1 forced on; otherwise on unless the boot probe finds a slow (software) canvas.
const AMB_Q = qs.get('ambient');
const amb = { on: ambientEnabled(location.search), forced: AMB_Q === '1', probeMs: -1, reason: AMB_Q === '0' ? 'url' : '' };
function setBoot(s) { document.body.dataset.boot = s; bootState = s; }
let bootState = 'init'; document.body.dataset.boot = 'init';

let costumes = FALLBACK_COSTUMES.concat([FALLBACK_SUN]);
let tracker = null, detector = null, scenes = null, reactions = null;
let src = null, stream = null, wakeLock = null, camRetry = null, booting = false, photoBusy = false;
let W = 0, H = 0, layout = { ox: 0, oy: 0, dw: 0, dh: 0 }, dprCap = CFG.dprMax;
let sceneCanvas = null, maskImg = null, maskReady = false, personHigh = true, lastNose = null;
let lastFrameT = 0, fps = 0, frameNo = 0, lastFaceT = -1e9, idle = true, idleA = 1, lastResultT = 0;
let level = 0, cycleEma = 0, lastLevelChange = 0, lowSince = 0, renderEma = 0, renderHighSince = 0;
let rawFaces = { full: 0, tile: 0, roi: 0 }, jobCounts = { full: 0, tile: 0, roi: 0 }, lastDetectMs = 0, detKind = '-', delegate = '?', dbgFaces = [], lastRaw = null;
let backdrop = null;
// v3.2 camera-off mode (js/camera_mode.js): ?camera=off|on > localStorage > on. Off = scenes only, getUserMedia is never called.
const camMode = createCameraMode({ search: location.search, onToggle: (off) => setCameraOff(off) });

// ---------- helpers ----------
function toast(text, ms = 2200) {
  const t = $('toast'); t.textContent = text; t.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, ms);
}
function showMsg(title, text, help) {
  $('msgTitle').textContent = title; $('msgText').textContent = text; $('msg').hidden = false;
  let h = $('msgHelp');
  if (!h) { h = document.createElement('ol'); h.id = 'msgHelp'; h.style.cssText = 'text-align:left;font-size:1.15em;line-height:1.45;margin:12px 0 4px;padding-left:1.4em'; $('retryBtn').before(h); }
  h.innerHTML = ''; h.hidden = !help;
  for (const s of help || []) { const li = document.createElement('li'); li.textContent = s; li.style.margin = '6px 0'; h.appendChild(li); }
  document.body.classList.remove('running'); state.running = false;
}
// Failure stage -> [title, text, help steps, retry automatically?]
function describe(e) {
  if (e && e.stage === 'model') return ['Model yüklənmədi: ' + (e.shortMsg || 'naməlum səbəb'), 'Üz tapma modeli açılmadı. Səhifəni yeniləyin; davam edərsə models qovluğunun tam olduğunu yoxlayın.', null, true];
  const [t, m, retry] = explainCamera(e);
  return [t, m, CAMERA_HELP, retry];
}

// ---------- boot log (?debug=1 or key D): every stage with ms and result ----------
const bootLog = []; window.__bootLog = bootLog;
const bootT0 = performance.now();
function bl(stage, status, detail = '') {
  bootLog.push({ t: Math.round(performance.now() - bootT0), stage, status, detail: String(detail) });
  console.info('[boot]', stage, status, detail); renderBootLog();
}
async function timed(stage, fn) {            // run fn, log duration + result, rethrow
  const t0 = performance.now();
  try { const r = await fn(); bl(stage, 'ok', Math.round(performance.now() - t0) + ' ms'); return r; }
  catch (e) { bl(stage, 'fail', Math.round(performance.now() - t0) + ' ms ' + ((e && e.message) || e)); throw e; }
}
function renderBootLog() {
  let p = $('bootlog');
  if (!p) {
    p = document.createElement('pre'); p.id = 'bootlog';
    p.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99999;margin:0;padding:8px 10px;max-width:60vw;max-height:70vh;overflow:hidden;background:rgba(0,0,0,.78);color:#7CFF7C;font:600 13px/1.35 Consolas,monospace;border-radius:8px;pointer-events:none;white-space:pre-wrap';
    document.body.appendChild(p);
  }
  p.hidden = !DEBUG;
  if (DEBUG) p.textContent = bootLog.slice(-22).map((e) => `${String(e.t).padStart(6)} ms  ${e.status === 'ok' ? 'OK  ' : e.status === 'fail' ? 'XƏTA' : 'info'}  ${e.stage}${e.detail ? ' - ' + e.detail : ''}`).join('\n');
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nextRaf = () => new Promise((r) => requestAnimationFrame(() => r()));

// ---------- optional modules (W2/W3): the app runs without them ----------
async function loadOptional() {
  try {
    const m = await import('./costumes.js');
    if (m.COSTUMES && m.COSTUMES[0] && m.COSTUMES[0].pieces) {
      const list = m.COSTUMES.filter((c) => c.ready !== false);
      if (list.length) costumes = list;
    }
  } catch (e) { console.info('costumes.js (v2) not available, using built-in fallback'); }
  try { const a = await import('./anim.js'); renderer.setAnim(a); } catch (e) { /* optional */ }
  try {
    const m = await import('./reactions.js');
    reactions = m.createReactions({ maxParticles: 300, onGroupPhoto: () => { if (state.running) photoMoment(true); }, windImpulse: (d) => snow.windImpulse(d) });
  } catch (e) { reactions = null; }
  try {
    const m = await import('./scenes/index.js');
    scenes = m.createScenes(ctx, { target: CFG.target, dpr: 1 });
    if (qs.get('scene') && scenes.force) { try { scenes.force(qs.get('scene')); } catch (e) { console.warn('scene param ignored', e); } }   // B4: a bad ?scene never disables scenes
    document.body.classList.add('scenes-on');
  } catch (e) { scenes = null; }
  try { initFeatures({ ctx, state, flags: FLAGS, scenes }); } catch (e) { console.warn('initFeatures failed', e); }
}

function keyIndex(key, fallback) { const i = costumes.findIndex((c) => c.key === key); return i >= 0 ? i : fallback; }
const V1_KEYS = ['santa', 'reindeer', 'elf', 'snowman', 'party', 'crown', 'sun'];

function makeTracker() {
  tracker = new Tracker(CFG, costumes, { onEvent: (kind, t) => {
    if (kind === 'new') pendingSparks.push({ id: t.id, at: performance.now() + CFG.lockLeadMs + 80 });
  } });
  tracker.forced = state.forced;
  const CQ = qs.get('costume');
  if (CQ === 'all') tracker.override = (t, idx) => (idx + Math.floor(performance.now() / 2000)) % costumes.length;
  else if (CQ) { const i = costumes.findIndex((c) => c.key === CQ); if (i >= 0) { state.forced = i; tracker.forced = i; } else console.warn('costume param ignored: unknown key', CQ); }   // ?costume=<key>
  if (qs.get('elfparty') === '1') { state.elfParty = true; tracker.setElfParty(true); }
}

// ---------- sources ----------
async function startSource() {
  if (MOCK) { src = { el: null, w: 1920, h: 1080, video: false, virtual: true }; return; }
  if (SRC) {
    const url = SRC === 'test' ? 'test/face.jpg' : SRC;
    if (/\.(jpe?g|png|webp|gif|bmp)(\?|#|$)/i.test(url) || url.startsWith('data:image')) {
      still.src = url; await still.decode();
      src = { el: still, w: still.naturalWidth, h: still.naturalHeight, video: false };
    } else {
      try { const u = new URL(url, location.href); if (u.protocol.startsWith('http') && u.origin !== location.origin) cam.crossOrigin = 'anonymous'; } catch (e) { /* ignore */ }
      cam.srcObject = null; cam.src = url; cam.loop = true; cam.muted = true;
      await cam.play(); await waitVideo();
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
let camInfo = { label: '', rung: '', devices: [], deviceId: '' };
async function startCamera(deviceId, only) {
  stopCamera();
  const r = await openCamera({ cam, deviceId, only, log: bl, test: { camFail: T_CAMFAIL }, top4k: SRC4K });
  stream = r.stream; camInfo = r;
  src = { el: cam, w: cam.videoWidth, h: cam.videoHeight, video: true };
  stream.getVideoTracks().forEach((t) => { t.onended = onCamLost; t.onmute = () => { if (!camMuteT) camMuteT = setTimeout(() => { camMuteT = 0; if (t.muted) onCamLost(); }, 5000); }; });
  bl('Kamera seçildi', 'info', `${r.label || '?'} ${cam.videoWidth}x${cam.videoHeight} (${r.rung})`);
}
let camMuteT = 0;
function stopCamera() { if (stream) { stream.getTracks().forEach((t) => { t.onended = null; t.onmute = null; t.stop(); }); stream = null; } }
// v3.2 camera off: release everything that touches the camera (tracks stop -> LED off), stop the detector, clear tracks/costumes,
// and feed the render loop a virtual (flat Silver) source so only the scene rotation shows. Safe to call when nothing is open.
function leaveCamera() {
  stopCamera(); clearInterval(camRetry); camRetry = null; clearTimeout(camMuteT); camMuteT = 0; frozenT = 0;
  if (detector) { detector.close(); detector = null; }
  try { cam.pause(); } catch (_) { /* ignore */ }
  cam.srcObject = null; cam.removeAttribute('src');
  src = { el: null, w: 1920, h: 1080, video: false, virtual: true };
  if (tracker) makeTracker();                          // drops every track and costume assignment
  pendingSparks.length = 0; lastFaceT = -1e9; idle = true; state.bg = false; maskReady = false; detKind = '-'; gpuNote = '';
  syncUI();
}
async function setCameraOff(off) {                     // called by camera_mode.js after the choice is stored
  clearInterval(autoRetryT);
  setTimeout(() => { if (typeof aonSync === 'function') aonSync(); }, 0);   // merge: stop / restart the always-on stage with the camera
  if (off) {
    leaveCamera(); $('msg').hidden = true; $('toast').hidden = true;
    document.body.classList.add('running'); document.body.classList.remove('settings');
    state.running = true; lastResultT = performance.now(); setBoot('running');
    toast(CAM_LABEL.off);
  } else {
    toast(CAM_LABEL.on);
    while (booting) await sleep(100);
    if (!camMode.off) await boot();                    // existing open chain: camera ladder + detector
  }
}
function onCamLost() {
  if (camRetry) return;
  toast('Kamera əlaqəsi kəsildi, yenidən qoşulur…', 4000);
  camRetry = setInterval(async () => {
    try { await startCamera(); clearInterval(camRetry); camRetry = null; toast('Kamera bərpa olundu'); } catch (e) { /* keep trying */ }
  }, 4000);
}
// frozen picture (driver hang, another app grabbed the camera): currentTime stops while the track still says "live"
let frozenT = 0, lastCT = -1;
setInterval(() => {
  if (!state.running || !src || !src.video || SRC || camRetry || document.hidden) { frozenT = 0; return; }
  if (cam.currentTime === lastCT) { frozenT += 2; if (frozenT >= 8) { frozenT = 0; bl('Kamera donub', 'fail', 'görüntü 8 s dəyişmir'); onCamLost(); } } else frozenT = 0;
  lastCT = cam.currentTime;
}, 2000);
async function cycleCamera() {                        // key V
  if (SRC || MOCK || !state.running || camMode.off) return;
  const devs = await listCameras();
  if (devs.length < 2) return toast('Başqa kamera tapılmadı');
  const i = devs.findIndex((d) => d.deviceId === camInfo.deviceId), next = devs[(i + 1) % devs.length];
  toast('Kamera: ' + next.label, 3000);
  const prev = camInfo.deviceId;
  try { await startCamera(next.deviceId, true); }
  catch (e) { toast('Bu kamera açılmadı, əvvəlki qaytarılır'); try { await startCamera(prev, true); } catch (_) { onCamLost(); } }
}
if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', () => { if (state.running && src && src.video && stream && stream.getVideoTracks().every((t) => t.readyState === 'ended')) onCamLost(); });

// ---------- detector ----------
async function startDetector() {
  if (MOCK) { detKind = 'mock'; return; }
  if (detector) { detector.close(); detector = null; }
  const mode = WORKER === '0' ? 'main' : WORKER === '1' ? 'worker' : 'auto';
  detector = createDetector({
    libs: CFG.libs, faceModelUrls: CFG.faceModels, segModelUrls: CFG.segModels,
    options: { numFaces: CFG.maxFaces, minDet: CFG.minDet, minPres: CFG.minPres, delegate: 'GPU', bald: CFG.bald, ...CFG.detOpts, forceGpuFail: T_GPUFAIL, forceMime: T_NOWORKER_MIME },
  }, mode, (m) => bl('Detektor', 'info', m));
  const r = await detector.init();
  detKind = detector.kind; delegate = r.delegate || '?';
  bl('Detektor hazırdır', 'info', `${detKind} / ${delegate}`);
  gpuNote = r.gpuError || '';
  if (gpuNote) bl('GPU işləmir, CPU rejimi işə düşdü', 'info', gpuNote);
  if (detKind === 'main') setLevel(Math.max(level, 2), true); // main thread: hard plan cap (M4)
}

function setLevel(l, force) {
  level = Math.max(0, Math.min(CFG.levels.length - 1, l)); lastLevelChange = performance.now();
  if (detector) detector.config({ seg: CFG.levels[level].seg });
  if (reactions && reactions.setQuality) reactions.setQuality(level);   // particle cap halves per level
  if (!CFG.levels[level].seg && state.bg) { state.bg = false; syncUI(); toast('Performans üçün arxa fon dəyişimi söndürüldü'); }
}

let cycleN = 0, skipCount = 0;
async function cycle() {
  const lv = CFG.levels[level];
  if (++skipCount % lv.rafSkip !== 0) return;
  const t0 = performance.now(), n = cycleN++;
  let res;
  if (MOCK) {
    const { mockResult } = await import('../test/mock_faces.js');
    const qa = window.__qa || {};                    // QA hooks: window.__qa = { slow: ms, mockN: n }
    const slow = qa.slow != null ? qa.slow : SLOW;
    if (slow) await sleep(slow);
    const cnt = qa.mockN != null ? qa.mockN : MOCK === 'far' ? 1 : Math.max(1, Math.min(16, Number(MOCK) || 1));
    res = mockResult(cnt, t0, src.w, src.h, { far: MOCK === 'far', size: qs.get('size') ? Number(qs.get('size')) : null, yaw: qs.get('mockYaw') != null ? Number(qs.get('mockYaw')) : null, smileAll: qs.get('smile') === 'all', script: qs.get('mockScript') });
    res.ts = t0;
  } else {
    if (!detector || !src) return;
    if (src.video && cam.readyState < 2) return;
    const cw = Math.min(src.w, CFG.maxSrc[0], lv.src || CFG.maxSrc[0]), chh = Math.round(src.h * cw / src.w);
    const bitmap = await createImageBitmap(src.el, cw === src.w ? {} : { resizeWidth: cw, resizeHeight: chh, resizeQuality: 'medium' });
    const sw = bitmap.width, sh = bitmap.height;
    let plan = tracker.scheduler.next(tracker.schedulerTracks().map(trackInfo), t0, lv, sw, sh);
    if (detKind === 'main') {                       // M4: hard ~12 ms plan cap on the main thread
      const roi = plan.filter((j) => j.kind === 'roi').slice(0, 2);
      plan = roi.length ? roi : plan.filter((j) => j.kind !== 'tile' || !tracker.visible().length).slice(0, 1);
    }
    try {
      res = await detector.run({ ts: t0, srcW: sw, srcH: sh, bitmap, plan, budgetMs: detKind === 'main' ? 12 : CFG.budgetMs, seg: state.bg && lv.seg && n % 4 === 0 });
    } catch (e) { try { bitmap.close(); } catch (_) { /* ignore */ } throw e; }
    if (res.ts !== t0) return;                      // stale result
    res.sw = sw; res.sh = sh;
  }
  handleResult(res, t0, n);
}
const trackInfo = (t) => ({ id: t.id, cx: t.cx, cy: t.cy, w: t.w, h: t.h, vx: t.vx, vy: t.vy, lastHit: t.lastHit, lastFullN: t.lastFullN });

function handleResult(res, t0, n) {
  const now = performance.now();
  const sw = res.sw || src.w, sh = res.sh || src.h;
  lastResultT = now; lastDetectMs = res.detectMs;
  if (res.delegate && res.delegate !== delegate) { delegate = res.delegate; bl('GPU işləmir, CPU rejimi işə düşdü', 'info', res.gpuError || ''); toast('GPU işləmir, CPU rejimi işə düşdü', 6000); }
  jobCounts = { full: 0, tile: 0, roi: 0 }; for (const j of res.jobs) jobCounts[j.kind]++;
  rawFaces = { full: 0, tile: 0, roi: 0 }; for (const j of res.jobs) rawFaces[j.kind] += (j.faces || []).length;   // v3.1 debug line
  const dets = mergeDetections(res.jobs, sw, sh, CFG, tracker.schedulerTracks().map(trackInfo));
  lastRaw = { sw, sh, faces: res.jobs.flatMap((j) => j.faces) };
  tracker.update(dets, now, n);
  if (res.mask) applyMask(res.mask);
  const first = res.jobs.flatMap((j) => j.faces)[0]; lastNose = first && first.landmarks ? [first.landmarks[3], first.landmarks[4]] : null;
  // governor (4.4)
  if (n < 10) return;                                // warm-up cycles (wasm compile, shader build) are not representative
  // v3.1 (RCA_DETECT_v3): govern on the worker's detectMs, not the whole cycle (the 2560 px resize on the main thread is not detection cost)
  const cyc = res.detectMs > 0 ? res.detectMs : performance.now() - t0; cycleEma += (cyc - cycleEma) * (cycleEma ? 1 / 30 : 1);
  const next = (() => { let l = 0; CFG.levels.forEach((L, i) => { if (cycleEma > L.enter) l = i; }); return l; })();
  if (qs.get('level') != null) return;               // QA: ?level=N pins the governor (headless software rendering is far slower than a kiosk GPU)
  // v3.1 recovery: at level >= 2 with nobody tracked for 20 s, go back to level 1 (an empty room must not stay at the blind level)
  if (level >= 2 && detKind !== 'main' && !tracker.tracks.length && now - lastLevelChange > 20000 && now - lastFaceT > 20000) { setLevel(1); lowSince = 0; return; }
  if (next > level && now - lastLevelChange > 2000) setLevel(next);
  else if (next < level && cycleEma < 0.6 * CFG.levels[level].enter) { lowSince = lowSince || now; if (now - lowSince > 10000 && now - lastLevelChange > 10000 && !(detKind === 'main' && level <= 2)) { setLevel(level - 1); lowSince = 0; } } else lowSince = 0;
}

async function pump() {
  for (;;) {
    if (!state.running || !src || !tracker || camMode.off) { await sleep(100); continue; }
    try { await cycle(); } catch (e) { if (e && e.busy) await sleep(16); else { console.warn('cycle', e); await sleep(300); } }
    await nextRaf();
  }
}

function applyMask(m) {
  if (maskCanvas.width !== m.w || maskCanvas.height !== m.h) { maskCanvas.width = m.w; maskCanvas.height = m.h; maskImg = mctx.createImageData(m.w, m.h); maskImg.data.fill(255); }
  if (lastNose) { const ix = Math.min(m.w - 1, Math.max(0, Math.floor(lastNose[0] * m.w))), iy = Math.min(m.h - 1, Math.max(0, Math.floor(lastNose[1] * m.h))); personHigh = m.data[iy * m.w + ix] > 127; }
  const d = maskImg.data, a = m.data;
  for (let i = 0, j = 3; i < a.length; i++, j += 4) d[j] = personHigh ? 255 - a[i] : a[i];
  mctx.putImageData(maskImg, 0, 0); maskReady = true;
}

// ---------- boot ----------
async function boot() {
  if (booting) return; booting = true;
  try { await boot1(); } finally { booting = false; }
}
let gpuNote = '', autoRetryT = null;
function scheduleAutoRetry(sec) {                      // unattended kiosk: keep trying while the card is shown
  clearInterval(autoRetryT); let left = sec;
  const base = $('msgText').textContent;
  autoRetryT = setInterval(() => {
    if ($('msg').hidden) { clearInterval(autoRetryT); return; }
    if (--left <= 0) { clearInterval(autoRetryT); boot(); return; }
    $('msgText').textContent = `${base}  (Avtomatik yenidən cəhd: ${left} s)`;
  }, 1000);
}
async function boot1() {
  $('msg').hidden = true; clearInterval(autoRetryT);
  bl('Yükləmə başladı', 'info', `${location.protocol}//${location.host} secure=${window.isSecureContext}`);
  toast('Yüklənir…', 60000);
  let err = null;
  try {
    await timed('Modullar', loadOptionalOnce);
    try { await Promise.race([document.fonts.load('800 40px InterV', 'Şaxta baba ə İ ı ğ ç ö ü'), sleep(2000)]); } catch (e) { /* fallback font */ }
    if (!tracker) { makeTracker(); fillSelect(); }
    const detTry = async () => { try { return await timed('Model (detektor)', startDetector); } catch (e) { await sleep(1500); return timed('Model (2-ci cəhd)', startDetector); } };
    setBoot('camera');
    const OFF = camMode.off;                          // v3.2: camera off -> no getUserMedia, no model load
    const camP = OFF ? Promise.resolve() : timed('Kamera', startSource).then((v) => { if (bootState === 'camera') setBoot('detector'); return v; });
    const [cr, dr] = await Promise.allSettled([camP, OFF ? Promise.resolve() : detTry()]);
    if (cr.status === 'rejected') err = cr.reason;
    else if (dr.status === 'rejected') { err = dr.reason || new Error('model'); err.stage = 'model'; err.shortMsg = String(err.message || err).slice(0, 140); }
    if (!err && camMode.off) { leaveCamera(); bl('Kamera söndürülüb', 'info', 'getUserMedia çağırılmadı'); }   // also catches "C" pressed while booting
    else if (!err) await timed('Geyimlər', () => Promise.all(costumes.slice(0, 3).map((c) => renderer.prepareCostume(c))));
    // fix2 N1: the Plaza clip man is a pre-cut sprite sheet (no runtime segmenter), so nothing is pre-warmed here any more.
  } catch (e) { err = e; }
  if (err) {
    console.error(err);
    stopCamera(); $('toast').hidden = true;
    setBoot('failed:' + (err.stage === 'model' ? 'model' : (err.name || 'camera')));
    const st = $('status'); if (st) st.textContent = overlay.status();
    const [t, m, help, retry] = describe(err); showMsg(t, m, help);
    if (retry) scheduleAutoRetry(15);
    return;
  }
  $('toast').hidden = true;
  if (gpuNote) toast('GPU işləmir, CPU rejimi işə düşdü', 6000);
  document.body.classList.add('running');
  document.body.classList.remove('settings');
  state.running = true; lastResultT = performance.now();
  setBoot('running');
  probeAmbient();
  fillCamSel();                                       // no-op while the camera is off
  requestWake();
}

// Ambient auto-disable (software canvas): 60 renders into a throwaway canvas of the live size, one 1-px read-back flushes the
// raster work so the mean includes it. Mean > 2.0 ms at 1080p (3.5 ms at >= 3000 px wide) turns ambient off for the session.
// The main canvas is never read back, so Chrome's "frequent getImageData -> CPU canvas" heuristic cannot touch it.
function probeAmbient() {
  if (!amb.on || amb.forced || amb.probeMs >= 0) return;
  const w = Math.max(640, canvas.clientWidth * Math.min(window.devicePixelRatio || 1, dprCap)) | 0, h = Math.round(w * 9 / 16);
  const c = document.createElement('canvas'); c.width = Math.min(w, CFG.canvasMaxW); c.height = Math.round(c.width * h / w);
  const x = c.getContext('2d'), a = createAmbient();
  const faces = [{ x: c.width * 0.4, y: c.height * 0.45, rx: c.width * 0.05, ry: c.width * 0.065 }];
  const t0 = performance.now(); let n = 0;
  for (; n < 60; n++) { a.render(x, n / 30, { mode: n % 2 ? 'live' : 'idle', faces }); if (performance.now() - t0 > 400) { n++; break; } }
  x.getImageData(0, 0, 1, 1);
  amb.probeMs = (performance.now() - t0) / n;
  const limit = c.width >= 3000 ? 3.5 : 2.0;
  if (amb.probeMs > limit) { amb.on = false; amb.reason = `auto: ${amb.probeMs.toFixed(1)} ms > ${limit} ms`; bl('Ambient söndürüldü', 'info', amb.reason); }
  else bl('Ambient', 'info', `${amb.probeMs.toFixed(2)} ms/kadr`);
  a.dispose();
}

// gear panel camera picker (P1 added <select id="camSel">)
async function fillCamSel() {
  const s = $('camSel'); if (!s || SRC || MOCK || camMode.off) return;
  try {
    const devs = await listCameras();
    s.innerHTML = devs.map((d, i) => `<option value="${d.deviceId}">${(d.label || 'Kamera ' + (i + 1)).replace(/[<>&"]/g, '')}</option>`).join('');
    s.value = camInfo.deviceId || '';
    if (!s.dataset.wired) {
      s.dataset.wired = '1';
      s.addEventListener('change', async () => {
        const prev = camInfo.deviceId;
        try { await startCamera(s.value, true); toast('Kamera: ' + (camInfo.label || '')); } catch (e) { toast('Bu kamera açılmadı, əvvəlki qaytarılır'); try { await startCamera(prev, true); } catch (_) { onCamLost(); } s.value = camInfo.deviceId || prev; }
      });
    }
  } catch (e) { /* picker is optional */ }
}
let optLoaded = null;
function loadOptionalOnce() { return optLoaded || (optLoaded = loadOptional()); }

async function requestWake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.onrelease = () => { wakeLock = null; setTimeout(() => { if (state.running && !document.hidden) requestWake(); }, 2000); }; } } catch (e) { /* not critical */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.running) requestWake(); });

// watchdog: no result for 10 s -> restart the detector (not the page)
async function restartDetector() {
  console.warn('watchdog: restarting detector');
  state.running = false;
  if (detector) { detector.close(); detector = null; }
  lastResultT = performance.now();
  await boot();
}
setInterval(() => { if (state.running && !document.hidden && !MOCK && !camMode.off && performance.now() - lastResultT > 10000) restartDetector(); }, 2000);

// scheduled reload at 04:00 Baku (= 00:00 UTC). Not near New Year (target -10 min .. +6 h): a reload loses fullscreen.
(function scheduleReload() {
  const n = clockNow(), d = new Date(n); d.setUTCHours(24, 0, 0, 0);
  setTimeout(function fire() {
    const t = clockNow();
    if (t > CFG.target - 600000 && t < CFG.target + 6 * 3600000) return setTimeout(fire, 20 * 60000);
    location.reload();
  }, d.getTime() - n);
})();

// ---------- rendering ----------
// BUGHUNT B3: the portrait HUD stack in app.css needs the real chip and logo-pill heights
function measureHud() {
  const st = document.documentElement.style, c = $('chip'), b = $('brand');
  if (c) st.setProperty('--hud-chip-h', Math.ceil(c.getBoundingClientRect().height) + 'px');
  if (b) st.setProperty('--hud-brand-h', Math.ceil(b.getBoundingClientRect().height) + 'px');
}
window.addEventListener('resize', () => requestAnimationFrame(measureHud)); measureHud();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureHud);
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
  const k = Math.min(1, CFG.canvasMaxW / Math.max(1, canvas.clientWidth * dpr));
  const w = Math.max(2, Math.round(canvas.clientWidth * dpr * k)), h = Math.max(2, Math.round(canvas.clientHeight * dpr * k));
  if (w === W && h === H && canvas.width === w) return;
  W = canvas.width = w; H = canvas.height = h;
  tmp.width = W >> 1; tmp.height = H >> 1;
  sceneCanvas = buildScene(W >> 1, H >> 1); backdrop = null;
  if (scenes && scenes.resize) scenes.resize(W, H);
}
function computeLayout() {
  const s = Math.max(W / src.w, H / src.h), dw = src.w * s, dh = src.h * s;
  layout = { ox: (W - dw) / 2, oy: (H - dh) / 2, dw, dh };
}
function drawVideo() {
  if (src.virtual) {
    ctx.fillStyle = THEME.color.silver; ctx.fillRect(0, 0, W, H); return;   // mock source: flat Silver (p.25), no gradient
  }
  const { ox, oy, dw, dh } = layout;
  if (state.mirror) { ctx.save(); ctx.translate(ox + dw, oy); ctx.scale(-1, 1); ctx.drawImage(src.el, 0, 0, dw, dh); ctx.restore(); }
  else ctx.drawImage(src.el, ox, oy, dw, dh);
}
function drawBackgroundReplacement() {
  if (!(state.bg && maskReady && !idle && !src.virtual)) return;
  tctx.globalCompositeOperation = 'source-over'; tctx.clearRect(0, 0, tmp.width, tmp.height);
  tctx.drawImage(sceneCanvas, 0, 0);
  tctx.globalCompositeOperation = 'destination-in'; tctx.save();
  tctx.translate((state.mirror ? layout.ox + layout.dw : layout.ox) / 2, layout.oy / 2); tctx.scale(state.mirror ? -1 : 1, 1);
  tctx.drawImage(maskCanvas, 0, 0, layout.dw / 2, layout.dh / 2); tctx.restore();
  ctx.drawImage(tmp, 0, 0, W, H);
}
// Capture band (PLAN_v3 section 2, p.24/25/35): solid Purple band, white Bold text on the left, Positive logo on a white panel
// at the RIGHT end. The text is shrunk to fit left of the logo panel, so the two never overlap at any width.
function drawBrandBand() {
  const bh = H * 0.1, C = THEME.color, y0 = H - bh;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = C.primary; ctx.fillRect(0, y0, W, bh);
  const logo = $('logo'), lh = bh * 0.6, pad = bh * 0.12;
  let panelX = W;
  if (logo && logo.complete && logo.naturalWidth) {
    const lw = lh * logo.naturalWidth / logo.naturalHeight;
    panelX = W - bh * 0.3 - lw - 2 * pad;
    ctx.fillStyle = C.white; ctx.fillRect(panelX, y0 + (bh - lh) / 2 - pad, lw + 2 * pad, lh + 2 * pad);
    ctx.drawImage(logo, panelX + pad, y0 + (bh - lh) / 2, lw, lh);
  }
  const txt = 'Yeni iliniz mübarək! 2027', x0 = bh * 0.5, room = panelX - x0 - bh * 0.5;
  let fs = bh * 0.38; ctx.font = `${THEME.font.bold} ${fs}px ${THEME.font.family}`;
  const tw = ctx.measureText(txt).width; if (tw > room) { fs *= room / tw; ctx.font = `${THEME.font.bold} ${fs}px ${THEME.font.family}`; }
  ctx.fillStyle = C.white; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillText(txt, x0, y0 + bh / 2);
  ctx.restore();
  if (reactions && reactions.drawBanner) reactions.drawBanner(ctx, W, H, performance.now());
}
function drawDebug(now, ffs) {
  ctx.save();
  if (lastRaw) {
    ctx.fillStyle = '#ff2d95';
    for (const f of lastRaw.faces) {
      if (!f.landmarks) continue;
      for (let i = 0; i < f.landmarks.length; i += 3) {
        const u = f.landmarks[i], v = f.landmarks[i + 1];
        const x = layout.ox + (state.mirror ? 1 - u : u) * layout.dw, y = layout.oy + v * layout.dh; ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
    }
  }
  ctx.strokeStyle = '#00d4ff'; ctx.lineWidth = 3; ctx.fillStyle = '#00d4ff'; ctx.font = '700 16px monospace';
  for (const ff of ffs) { ctx.strokeRect(ff.box.x, ff.box.y, ff.box.w, ff.box.h); ctx.fillText(`#${ff.id} ${ff.costume ? ff.costume.key : ''} ${ff.state} yaw ${ff.yawDeg.toFixed(0)}`, ff.box.x, ff.box.y - 6); }
  const st = renderer.stats;
  const lines = [`FPS ${fps.toFixed(0)}  render ${renderEma.toFixed(1)} ms (faces ${st.ms.toFixed(1)})`, `detector ${detKind} ${delegate}  level ${level}  cycle ${cycleEma.toFixed(0)} ms (worker ${lastDetectMs.toFixed(0)})`,
    `jobs full ${jobCounts.full} tile ${jobCounts.tile} roi ${jobCounts.roi}  tracks ${tracker.tracks.length}`, `raw faces full ${rawFaces.full} tile ${rawFaces.tile} roi ${rawFaces.roi}`, `idle ${idle}  bg ${state.bg}  dpr cap ${dprCap}`, `src ${src.w}x${src.h} -> ${W}x${H}`];
  ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(10, H - 24 * lines.length - 20, 560, 24 * lines.length + 12);
  ctx.fillStyle = '#7CFF7C'; ctx.textAlign = 'left';
  lines.forEach((l, i) => ctx.fillText(l, 20, H - 24 * (lines.length - i) - 2));
  ctx.restore();
}

// Layer order (owner rule: strict order, nothing overlaps out of turn):
//   ambient (idle: only where the scene layer is not opaque) -> video -> ambient live (translucent, faces cleared)
//   -> background replacement -> scenes / idle veil -> snow -> frame rim + bulbs -> detection overlay (D6: under costumes)
//   -> costumes -> reactions -> sparkles -> capture band (photo only) -> debug.
// Ambient in idle: the scenes keep their own opaque skies (cheapest, no second full-frame blend under an opaque layer); ambient is
// drawn only while the scene layer is not fully opaque (the 1.5 s idle fade-in, the 0.5 s fade-out) or when scenes failed to load.
let veilGrad = null, ambMs = 0;
// fix2 N16: canvas y of the lowest visible top HUD pill (chip, greeting); specials over live video draw below it
function hudBottom() {
  const k = W / Math.max(1, canvas.clientWidth); let y = 0;
  for (const id of ['chip', 'greeting']) { const e = $(id); if (!e) continue; const cs = getComputedStyle(e); if (cs.display === 'none' || +cs.opacity < 0.05) continue; const r = e.getBoundingClientRect(); if (r.height && r.top < H / k / 2) y = Math.max(y, r.bottom * k); }
  return y;
}
// v3.3 I3 (m4/R4): canvas rects of the visible DOM panels over the live view; the live snow skips flakes that would touch them
const SNOW_SKIP_IDS = ['chip', 'greeting', 'status', 'aonStage', 'brand'], snowSkip = [];
function panelRects() {
  const k = W / Math.max(1, canvas.clientWidth), m = 4 * k; snowSkip.length = 0;
  for (const id of SNOW_SKIP_IDS) {
    const e = $(id); if (!e) continue; const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (+getComputedStyle(e).opacity < 0.05) continue;
    snowSkip.push([r.left * k - m, r.top * k - m, r.right * k + m, r.bottom * k + m]);
  }
  return snowSkip;
}
function ovalsOf(ffs) { return ffs.map((f) => ({ x: f.box.x + f.box.w / 2, y: f.box.y + f.box.h / 2, rx: f.box.w * 0.55, ry: f.box.h * 0.55, rot: 0 })); }
function drawAmbient(mode, ovals) {
  if (!amb.on || level >= 2) return;
  const t0 = performance.now();
  ambient.render(ctx, performance.now() / 1000, { mode, faces: ovals });
  ambMs += (performance.now() - t0 - ambMs) * 0.1;
}
const fview = { el: null, w: 0, h: 0, virtual: false, layout: null, mirror: true };
// v3.3 F: with the face swap on, the scene layer (the swap scenes) stays on screen while people are tracked, and the tracks are kept
const stageOn = () => FLAGS.faceSwap && !!scenes && !camMode.off;
function renderFrame(now, dt, ffs, dtMs = dt * 1000) {
  const ovals = ovalsOf(ffs);
  const sceneA = scenes && scenes.state ? scenes.state.alpha : 0;
  if (idle && (!scenes || sceneA < 0.99)) drawAmbient('idle', ovals);
  drawVideo();
  if (!idle) drawAmbient('live', ovals);
  drawBackgroundReplacement();
  const forcedIdle = FORCE_IDLE;
  if (scenes) {
    scenes.setIdle(idle);
    scenes.update(dt, clockNow());
    // W3 contract: ovals as {x,y,rx,ry,rot} in canvas px
    if (scenes.setFaces) scenes.setFaces(ovals);
    scenes.draw(ctx);
    if (!idle) snow.draw(ctx, W, H, now, 1.6, panelRects());       // live snow under the NYE overlay pill, never over its letters
    if (!idle && scenes.drawOverlay) { if (scenes.setSafeTop) scenes.setSafeTop(hudBottom()); scenes.drawOverlay(ctx); }   // NYE specials over live video, off the faces and below the HUD pills (N16)
  } else if (idleA > 0.01) {
    if (!veilGrad) { veilGrad = ctx.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.max(W, H) * 0.7); veilGrad.addColorStop(0, 'rgba(255,255,255,.55)'); veilGrad.addColorStop(1, 'rgba(124,110,176,.78)'); }
    ctx.globalAlpha = idleA * 0.85; ctx.fillStyle = veilGrad; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
  }
  // idle scenes bring their own snow (plaza keeps it off the sign and below the HUD row): the global snow runs over live video only
  if (!scenes) snow.draw(ctx, W, H, now, idle ? 1 : 1.6, idle ? null : panelRects());
  frameFx.draw(ctx, W, H, now, idle ? 0 : ffs.length);     // review B1: rim + bulbs UNDER overlay, costumes, reactions and banners
  // detection overlay: eased state every frame (also while capturing, so the photo frame does not reset it); never drawn in captures (D5)
  const cands = [];
  if (tracker && src && !idle) for (const c of tracker.candidates(now)) cands.push(toCanvas(c, lastRaw ? lastRaw.sw : src.w, lastRaw ? lastRaw.sh : src.h, layout, state.mirror));
  overlay.update(dtMs, { faces: idle ? [] : ffs, candidates: cands, W, H, level, idle, running: state.running, capturing: state.capturing, steps: CFG.levels[level].rafSkip });
  if (!idle) overlay.draw(ctx);
  if ((!idle || forcedIdle === false) && !stageOn()) {   // v3.3.3: no costumes over the swap scenes (the tracked face's costume used to cover the whole screen)
    featuresOnBefore({ ctx, state, flags: FLAGS }, dt, ffs, W, H, now);   // v3.3 C hook: under the costume layer
    renderer.drawFaces(ctx, ffs, now, dt, W, H, state.mirror);
    if (reactions) { reactions.update(ffs, now, dt); reactions.draw(ctx, now); }
  }
  // v3.3 features run every frame (also while the scene layer is shown); each one checks `idle` itself. view = the live source and its layout.
  fview.el = src.el; fview.w = src.w; fview.h = src.h; fview.virtual = !!src.virtual; fview.layout = layout; fview.mirror = state.mirror;
  featuresOnFrame({ ctx, state, flags: FLAGS, scenes, idle, view: fview }, dt, ffs, W, H, now);
  for (let i = pendingSparks.length - 1; i >= 0; i--) {
    const p = pendingSparks[i]; if (now < p.at) continue;
    pendingSparks.splice(i, 1);
    const ff = ffs.find((f) => f.id === p.id);
    if (ff && !idle) sparkles.burst(ff.anchors.headTop.x, ff.anchors.headTop.y, Math.max(40, ff.faceW) * 1.2);
  }
  sparkles.draw(ctx, dt);
  if (state.capturing) drawBrandBand();
  if (DEBUG) drawDebug(now, ffs);
}

// Design review B2/B3 (owner rulings). Group banner #greeting: top-centre lane, only for >= 2 confirmed faces, shown 6 s per group
// change. HUD pills #status, #chip, #greeting: class `covered` (fade out) when a costume's painted bbox has intersected them for
// > 300 ms, removed (fade back in 400 ms) once clear. The logo pill is never faded. Reads the bboxes render.js wrote this frame.
const HUD = ['status', 'chip', 'greeting'].map((id) => ({ id, el: null, since: 0, on: false }));
let groupN = 0, greetUntil = 0;
function hudAvoid(now, ffs) {
  const n = idle ? 0 : tracker.count(now, CFG.holdMs);
  if (n !== groupN) { if (n >= 2) greetUntil = now + 6000; groupN = n; }
  if (n < 2) greetUntil = 0;
  greetingEl.classList.toggle('show', now < greetUntil);
  const k = W / Math.max(1, canvas.clientWidth);
  if (now < greetUntil) pickGreetLane(now, ffs, k);
  for (const h of HUD) {
    if (h.id === 'greeting' && now < greetUntil) continue;          // the lane picker owns the greeting while it shows
    if (!h.el) h.el = $(h.id); if (!h.el) continue;
    const r = h.el.getBoundingClientRect();
    let hit = false;
    if (r.width) {
      const x0 = r.left * k, y0 = r.top * k, x1 = r.right * k, y1 = r.bottom * k;
      for (const f of ffs) { const b = f.bb; if (b && b[2] > x0 && b[0] < x1 && b[3] > y0 && b[1] < y1) { hit = true; break; } }
    }
    if (hit) { if (!h.since) h.since = now; } else h.since = 0;
    const on = hit && now - h.since > 300;
    if (on !== h.on) { h.on = on; h.el.classList.toggle('covered', on); }
  }
}

// fix2 N19: the group greeting tries three lanes in turn: top-centre, top-left, top-right (under the chip). A lane is free when no
// painted costume bbox and not the logo pill intersects it. It moves only after its lane has been covered for 300 ms (no flicker);
// with all three covered it stays hidden. Lane rects are computed from the pill's own size, so nothing has to be moved to test them.
const LANES = ['', 'lane-l', 'lane-r'];
let greetLane = 0, laneCoveredSince = 0;
function pickGreetLane(now, ffs, k) {
  const g = greetingEl, r = g.getBoundingClientRect(); if (!r.width) return;
  const vw = canvas.clientWidth, unit = Math.min(innerWidth, innerHeight) / 24, m = 2 * unit, chip = $('chip');   // --az-unit / --az-margin
  const ch = chip ? chip.getBoundingClientRect() : { bottom: m };
  const rects = [[(vw - r.width) / 2, m], [m, m], [vw - m - r.width, ch.bottom + unit]].map(([x, y]) => [x * k, y * k, (x + r.width) * k, (y + r.height) * k]);
  const brand = $('brand') && $('brand').getBoundingClientRect(), bb = brand ? [brand.left * k, brand.top * k, brand.right * k, brand.bottom * k] : null;
  const free = rects.map((q) => !(bb && bb[2] > q[0] && bb[0] < q[2] && bb[3] > q[1] && bb[1] < q[3]) && !ffs.some((f) => f.bb && f.bb[2] > q[0] && f.bb[0] < q[2] && f.bb[3] > q[1] && f.bb[1] < q[3]));
  if (free[greetLane]) laneCoveredSince = 0;
  else if (!laneCoveredSince) laneCoveredSince = now;
  else if (now - laneCoveredSince > 300) { const i = free.indexOf(true); if (i >= 0) { greetLane = i; laneCoveredSince = 0; } }
  for (let i = 1; i < LANES.length; i++) g.classList.toggle(LANES[i], greetLane === i);
  g.classList.toggle('covered', !free.some(Boolean) && laneCoveredSince > 0 && now - laneCoveredSince > 300);
  g.dataset.lane = ['centre', 'left', 'right'][greetLane]; g.dataset.free = free.map(Number).join('');   // QA: lane + free lanes
}

function tick(now) {
  requestAnimationFrame(tick);
  if (!state.running || !src) return;
  frameNo++;
  if (CFG.levels[level].rafSkip > 1 && frameNo % CFG.levels[level].rafSkip) return;
  const t0 = performance.now();
  // time-based dt: at most 1/30 s per rAF tick this frame stands for (rafSkip), so a stalled tab never jumps (v2 clamped at 0.1 s)
  const skip = CFG.levels[level].rafSkip, raw = lastFrameT ? (now - lastFrameT) / 1000 : 1 / 60;
  const dt = Math.min(raw, skip / 30);
  lastFrameT = now; fps += (1 / Math.max(raw, 0.001) - fps) * 0.1;
  if (src.video && (cam.videoWidth !== src.w || cam.videoHeight !== src.h) && cam.videoWidth) { src.w = cam.videoWidth; src.h = cam.videoHeight; }
  resize(); computeLayout();
  tracker.step(dt, now);
  if (tracker.count(now, CFG.holdMs) > 0 && !FORCE_IDLE) lastFaceT = now;
  idle = stageOn() || (!(aonOn && !camMode.off) && (FORCE_IDLE || now - lastFaceT > CFG.idleMs));   // camera off wins over always-on (merge v32-camoff)   // v3.2: camera always on keeps the live view, never idle scenes
  document.body.classList.toggle('idle', idle);
  idleA += ((idle ? 1 : 0) - idleA) * Math.min(1, dt * (idle ? 3 : 9)); // back to the camera within ~0.4 s
  const ffs = FORCE_IDLE && !stageOn() ? [] : tracker.faceFrames(now, layout, state.mirror, 1, level);
  hold.frame(); nav.frame();
  renderFrame(now, dt, ffs, raw * 1000);
  hudAvoid(now, ffs);
  if (aonOn) { const kk = canvas.clientWidth / Math.max(1, W); aonFaces = ffs.map((f) => { const b = f.box, q = f.bb || [b.x, b.y, b.x + b.w, b.y + b.h]; return { x0: Math.min(q[0], b.x) * kk, y0: Math.min(q[1], b.y) * kk, x1: Math.max(q[2], b.x + b.w) * kk, y1: Math.max(q[3], b.y + b.h) * kk }; }); }
  const ms = performance.now() - t0;
  renderEma += (ms - renderEma) * 0.1;
  // render governor: > 12 ms for 2 s -> lower the DPR cap
  if (renderEma > 12) { renderHighSince = renderHighSince || now; if (now - renderHighSince > 2000 && dprCap > 1) { dprCap = dprCap > 1.5 ? 1.5 : 1; renderHighSince = 0; } } else renderHighSince = 0;
  window.__nycam = {
    faces: lastRaw ? lastRaw.faces.length : 0, idle, fps, detectMs: lastDetectMs, delegate, bg: state.bg, running: state.running,
    detector: detKind, level, jobs: jobCounts, renderMs: renderEma,
    tracks: ffs.map((f) => ({ id: f.id, costume: f.costumeKey, state: f.state, yaw: f.yawDeg, box: f.box, faceW: f.faceW })),
    scene: scenes && scenes.state ? scenes.state : null, mirror: state.mirror, elfParty: state.elfParty, forced: state.forced,
    // v3 C6 hooks
    boot: bootState, detect: overlay.detect, motion: { calm: isCalm(), dtMax: motionInfo.dtMax }, overlayMs: overlay.stats.overlayMs,
    ambient: { on: amb.on, forced: amb.forced, probeMs: amb.probeMs, reason: amb.reason, ms: ambMs },
    camera: camMode.off ? 'off' : 'on',
  };
  renderer.stats.overlayMs = overlay.stats.overlayMs;
  window.__nycamDbg = { tracker, renderer, state, costumes, getRaw: () => lastRaw, layout, scenes, reactions };
}

// ---------- v3.2 camera always on (button + key K; framework in js/aon/stage.js, docs in README.md "Kamera həmişə açıq") ----------
// ON: no idle scenes (tick forces idle=false), no scene click-advance; the side stage plays vignettes. OFF: exactly the old behaviour.
const AON_KEY = 'nycam.aon';
let aon = null, aonFaces = [];
let aonOn = (() => { const q = qs.get('aon'); if (q === '1') return true; if (q === '0') return false; try { return localStorage.getItem(AON_KEY) === '1'; } catch (e) { return false; } })();
function aonSync() {
  document.body.classList.toggle('aon', aonOn);
  $('aonBtn').setAttribute('aria-pressed', String(aonOn));
  if (aon) aon.set(aonOn && !camMode.off);           // merge: no stage while the camera is off
}
function toggleAon() {
  if (document.body.classList.contains('camoff')) return;   // merge note of v32-camoff: K / button do nothing while the camera is off
  aonOn = !aonOn; try { localStorage.setItem(AON_KEY, aonOn ? '1' : '0'); } catch (e) { /* private mode */ }
  aonSync(); toast(aonOn ? 'Kamera həmişə açıq: aktiv' : 'Kamera həmişə açıq: söndürüldü');
}
if (!KIOSK || qs.get('aon') === '1') document.body.classList.add('aon-show');
if (qs.get('aonside') === 'left') document.body.classList.add('aon-side-left');
$('aonBtn').addEventListener('click', toggleAon);
import('./aon/stage.js').then((m) => {
  aon = m.createAon({ side: qs.get('aonside') === 'left' ? 'left' : 'right', rotS: Number(qs.get('aonrot')) || 40, mods: (qs.get('aonmods') || '').split(',').filter(Boolean), getFaces: () => aonFaces });
  aonSync();
}).catch((e) => { console.warn('aon stage unavailable', e); });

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
  const ffs = tracker.faceFrames(now, layout, state.mirror, 1, level);
  renderFrame(now, 0, ffs, 0);
  state.capturing = false;
  try {
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = download(blob);
      if (showIt) { $('photoImg').src = url; $('photo').hidden = false; setTimeout(() => { $('photo').hidden = true; URL.revokeObjectURL(url); }, 5000); }
      else setTimeout(() => URL.revokeObjectURL(url), 4000);
    }, 'image/png');
  } catch (e) { toast('Şəkil yadda saxlanmadı: ' + e.message); }
}
async function photoMoment() {
  if (photoBusy || !state.running) return;
  photoBusy = true;
  const c = $('countdown'); c.hidden = false;
  for (const n of [3, 2, 1]) { c.textContent = n; await sleep(1000); }
  c.hidden = true;
  await nextRaf(); grab(true);
  photoBusy = false;
}

// ---------- UI ----------
function fmtCount() {
  const d = CFG.target - clockNow();
  if (d <= 0) return null;
  const s = Math.floor(d / 1000), days = Math.floor(s / 86400), p = (n) => String(n).padStart(2, '0');
  return `${days} gün ${p(Math.floor(s % 86400 / 3600))}:${p(Math.floor(s % 3600 / 60))}:${p(s % 60)}`;
}
function updateCount() {
  const c = fmtCount();
  $('countBig').textContent = c ? `2027-yə qalan: ${c}` : 'Yeni il gəldi!';
  $('chipTime').textContent = c || 'Yeni il';
  document.querySelector('.chip-l').textContent = c ? '2027-yə' : 'Xoş gəldin';
}
setInterval(updateCount, 250); updateCount();

function syncUI() {
  const q = (a) => document.querySelector(`[data-act=${a}]`);
  q('mirror').classList.toggle('on', state.mirror); q('bg').classList.toggle('on', state.bg);
  $('costumeSel').value = state.forced == null ? '' : String(state.forced);
}
async function toggleBg() {
  if (!detector) return toast('Arxa fon dəyişimi bu rejimdə mümkün deyil');
  if (!CFG.levels[level].seg) return toast('Arxa fon dəyişimi bu cihazda söndürülüb');
  if (!state.bg) {
    toast('Arxa fon yüklənir…');
    try { await detector.enableSeg(); } catch (e) { return toast('Arxa fon dəyişimi mümkün olmadı'); }
    maskReady = false;
  }
  state.bg = !state.bg; syncUI();
}
function toggleFs() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
function force(i) {
  state.forced = i; if (tracker) { tracker.forced = i; if (i != null && state.elfParty) { state.elfParty = false; tracker.setElfParty(false); } } syncUI();
  toast(i == null ? 'Geyim: təsadüfi' : 'Geyim: ' + (costumes[i] ? costumes[i].name : i));
}
function toggleElf() {
  state.elfParty = !state.elfParty; if (state.elfParty) state.forced = null; tracker.forced = state.forced; tracker.setElfParty(state.elfParty);
  toast(state.elfParty ? 'Elflər rejimi' : 'Geyim: təsadüfi'); syncUI();
}
const actions = {
  fs: toggleFs, mirror: () => { state.mirror = !state.mirror; syncUI(); }, bg: toggleBg,
  photo: photoMoment, shot: () => grab(false), help: () => { $('help').hidden = !$('help').hidden; },
};
document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => actions[b.dataset.act]()));
const sel = $('costumeSel');
function fillSelect() { sel.innerHTML = '<option value="">Geyim: təsadüfi</option>' + costumes.map((c, i) => `<option value="${i}">${i + 1}. ${c.name}</option>`).join(''); }
fillSelect();
sel.addEventListener('change', () => force(sel.value === '' ? null : Number(sel.value)));
// v3.3.3: face swap button (#swapBtn) and key W share this; the button shows the state through aria-pressed
function swapSync() { $('swapBtn').setAttribute('aria-pressed', String(!!FLAGS.faceSwap)); }
function toggleSwap() { const on = setFaceSwap(!FLAGS.faceSwap); swapSync(); toast(on ? 'Üz dəyişmə: aktiv' : 'Üz dəyişmə: söndürüldü'); }
$('swapBtn').addEventListener('click', toggleSwap);
swapSync();
// v3.3.5: hold the current idle slide (button #holdBtn, key L; H is the help key). Session only, not stored.
const hold = createHold({ getScenes: () => scenes, button: $('holdBtn'), onChange: (on) => toast(on ? 'Slayd saxlanıldı' : 'Rotasiya davam edir') });
$('holdBtn').addEventListener('click', hold.toggle);
window.__nycamHold = hold;
// v3.3.10: previous / next slide (buttons #prevBtn / #nextBtn, keys Left / Right), also while hold is on
const nav = createNav({ getScenes: () => scenes, hold, advance: () => (FLAGS.faceSwap ? swapAdvance() : scenes.next()), canNav: () => state.running && !aonOn });
$('prevBtn').addEventListener('click', () => nav.back());
$('nextBtn').addEventListener('click', () => nav.forward());
window.__nycamNav = nav;
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  const c = e.code;
  if (c === 'KeyF') toggleFs(); else if (c === 'KeyM') actions.mirror(); else if (c === 'KeyS') actions.shot();
  else if (c === 'KeyB') toggleBg(); else if (c === 'KeyH') actions.help(); else if (c === 'KeyP') photoMoment();
  else if (c === 'KeyE') toggleElf();
  else if (c === 'KeyK') toggleAon();
  else if (c === 'KeyL') hold.toggle();
  else if (c === 'ArrowLeft' || c === 'ArrowRight') { if (/^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) return; if (c === 'ArrowLeft') nav.back(); else nav.forward(); }
  else if (c === 'KeyW') toggleSwap();   // v3.3 F
  else if (c === 'KeyD' && !KIOSK) { DEBUG = !DEBUG; renderBootLog(); }
  else if (c === 'KeyV') cycleCamera();
  else if (c === 'Digit0' || c === 'Numpad0') { if (state.elfParty) { state.elfParty = false; tracker.setElfParty(false); } force(null); }
  else if (/^(Digit|Numpad)[1-7]$/.test(c)) { const n = Number(c.slice(-1)); force(keyIndex(V1_KEYS[n - 1], n - 1)); }
  else if (c === 'Comma' || c === 'Period') {   // B5: from random mode ',' goes to the last costume and '.' to the first
    const n = costumes.length, d = c === 'Period' ? 1 : -1;
    force(state.forced == null ? (d > 0 ? 0 : n - 1) : ((state.forced + d) % n + n) % n);
  }
});

// kiosk: hide cursor and UI after 3 s without movement; exit-fullscreen button (section 15)
let hideT;
function wakeUI() { document.body.classList.remove('nocursor'); clearTimeout(hideT); hideT = setTimeout(() => document.body.classList.add('nocursor'), 3000); }
['mousemove', 'touchstart'].forEach((ev) => window.addEventListener(ev, wakeUI, { passive: true })); wakeUI();
document.addEventListener('fullscreenchange', () => {
  const fs = !!document.fullscreenElement;
  document.body.classList.toggle('fs', fs);
  if (!fs && state.running && !KIOSK) showSettings();
});
function showSettings() { $('startBtn').textContent = 'Davam et'; document.body.classList.add('settings'); }
if (KIOSK) document.body.classList.add('kiosk');
$('exitFs').addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); showSettings(); });
$('exitFs').addEventListener('focus', wakeUI);

function begin() {
  if (!document.fullscreenElement && !SRC && !MOCK) document.documentElement.requestFullscreen().catch(() => {});
  document.body.classList.remove('settings');
  if (!state.running) boot();
}
$('startBtn').addEventListener('click', begin);
// v3.1 owner request: a click / tap anywhere advances the idle scene queue (the manager's own 1.5 s crossfade). Clicks on buttons,
// the settings panel, cards, the X button or form controls are ignored; while faces are tracked scenes are hidden, so this only moves the queue.
// v3.3.4: one primary pointer, the press must also start on a free area, nothing happens while idle scenes are hidden (faces shown);
// the manager ignores clicks mid-fade and during clock specials.
const CLICK_SKIP = 'button, a, input, select, label, #gear, #exitFs, #swapBtn, #holdBtn, .screen, .card, #photo, #help, [data-act]';
let clickDownOk = false;
window.addEventListener('pointerdown', (e) => { clickDownOk = e.isPrimary !== false && !(e.target.closest && e.target.closest(CLICK_SKIP)); });
window.addEventListener('pointerup', (e) => {
  const ok = clickDownOk; clickDownOk = false;
  if (!ok || e.isPrimary === false || !state.running || !scenes || !scenes.next || aonOn) return;
  if (scenes.state && !scenes.state.idle) return;
  if (e.target.closest && e.target.closest(CLICK_SKIP)) return;
  if ((FLAGS.faceSwap ? swapAdvance() : scenes.next()) !== false) window.__nycamClicks = (window.__nycamClicks || 0) + 1;
});
$('retryBtn').addEventListener('click', boot);
if (KIOSK) window.addEventListener('pointerdown', () => { if (!document.fullscreenElement && state.running) document.documentElement.requestFullscreen().catch(() => {}); });
syncUI();
requestAnimationFrame(tick);
pump();

// auto-start: test/mock modes, or when the camera permission is already granted (kiosk reload)
if (SRC || MOCK || camMode.off) boot();               // camera off: no start button step, scenes show directly
else if (navigator.permissions && navigator.permissions.query) {
  navigator.permissions.query({ name: 'camera' }).then((p) => { if (p.state === 'granted') boot(); }).catch(() => {});
}
