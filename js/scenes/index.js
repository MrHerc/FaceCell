// Scene manager (W3). See DESIGN_v2.md sections 6 and 12.5.
// All clock logic uses epoch ms (UTC) and the fixed target; never the local time zone.
import { ParticlePool, mulberry32, mk, g2, freeCanvas, smooth } from './util.js';
import torch from './torch.js';
import fireworks from './fireworks.js';
import aurora from './aurora.js';
import snowglobe from './snowglobe.js';
import skislope from './skislope.js';
import sleigh from './sleigh.js';
import windowScene from './window.js';
import finalMinute from './finalminute.js';
import celebration from './celebration.js';
import plaza, { plazaFull } from './plaza.js';
import yolka from './yolka.js';
import { FLAGS } from '../config.js';
import khinkali from './khinkali.js';   // v3.3.2: in ROTATION (36 s loop); ?scene=khinkali still works
import resilience from './resilience.js';
import infosec from './infosec.js'; import dominoElves from './dominoElves.js';
import dominoSnow from './dominoSnow.js'; import penguinChase from './penguinChase.js';
import anniv30 from './anniv30.js';   // v3.3.5: 40 s loop, in ROTATION between window and yolka
import cake30 from './cake30.js';   // v3.3.6: 40 s loop, in ROTATION after anniv30
import familycall from './familycall.js';   // v3.3.3: 40 s loop, in ROTATION after dominoSnow; ?scene=familycall still works

export { ParticlePool };
// v3 (PLAN_v3 C4): v2 seven + plaza + yolka; plazaFull replaces finalMinute as the -60..+60 s special (D9).
// finalMinute stays registered and reachable with force('finalMinute') / ?scene=finalMinute, but is no longer routed automatically.
// v3.3.2: the six former hidden scenes are in the rotation (khinkali, resilience, infosec, dominoElves, dominoSnow, penguinChase),
// interleaved so no two similar scenes (night sky, snow, domino, table/indoor) sit next to each other. ?scene=<name> still works.
export const ROTATION = ['torch', 'khinkali', 'resilience', 'infosec', 'plaza', 'fireworks', 'aurora', 'dominoElves', 'snowglobe', 'skislope', 'penguinChase', 'sleigh', 'dominoSnow', 'familycall', 'window', 'anniv30', 'cake30', 'yolka'];
export const SPECIAL = ['plazaFull', 'celebration'];
export const LEGACY = ['finalMinute'];
const FACTORY = { torch, fireworks, aurora, snowglobe, skislope, sleigh, window: windowScene, finalMinute, celebration, plaza, plazaFull, yolka, khinkali, resilience, infosec, dominoElves, dominoSnow, penguinChase, familycall, anniv30, cake30 };
/** Scene metadata. inRotation: scene is in the idle rotation. false = reachable only with ?scene=<id>&idle=1 (or force(id)).
 *  characterSlots: [{ id, x, y, size, flip }] head positions in 0..1 canvas units (x,y = head centre, size = head height / canvas height,
 *  flip = faces right-to-left); read by the face swap. Existing scenes declare none. */
export const SCENE_META = {};
for (const n in FACTORY) SCENE_META[n] = { inRotation: ROTATION.indexOf(n) >= 0, characterSlots: [] };
/** Add a scene from a new file: registerScene('cyber', createCyber, { inRotation: false, characterSlots: [...] }).
 *  Call it before createScenes(). A scene with inRotation:true joins ROTATION only when FLAGS.newScenesInRotation is on. */
export function registerScene(id, factory, meta = {}) {
  if (!id || typeof factory !== 'function' || FACTORY[id]) { console.warn('registerScene ignored:', id); return false; }
  FACTORY[id] = factory;
  const m = SCENE_META[id] = { inRotation: meta.inRotation === true, characterSlots: meta.characterSlots || [] };
  if (m.inRotation && FLAGS.newScenesInRotation) ROTATION.push(id);
  return true;
}
export const characterSlots = (id) => (SCENE_META[id] ? SCENE_META[id].characterSlots : []);
const SCENE_MS = 45000, FADE_IN = 1.5, FADE_OUT = 0.5, XFADE = 1.8, PREWARM_S = 6;
const DEFAULT_TARGET = Date.UTC(2026, 11, 31, 20, 0, 0); // 2027-01-01 00:00 +04:00

/** Which special scene is wanted at `now`: derived from the clock every frame (state, not events). */
export function specialAt(now, target = DEFAULT_TARGET) {
  const d = now - target;
  if (d >= -60000 && d < 60000) return 'plazaFull';
  if (d >= 60000 && d < 6 * 3600000) return 'celebration'; // until 06:00 +04:00
  return null;
}

export function createScenes(canvasCtx, opts = {}) {
  const canvas = canvasCtx && canvasCtx.canvas;
  let W = opts.width || (canvas && canvas.width) || 1920, H = opts.height || (canvas && canvas.height) || 1080;
  const target = opts.target || DEFAULT_TARGET;
  const nowFn = opts.now || Date.now;
  const pool = new ParticlePool(4096);
  const dpr = opts.dpr || (typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1);
  const seed = opts.seed || 2027;
  const faces = [];            // face ovals {x,y,rx,ry,rot} in canvas px, set by W1 each frame
  let curNow = nowFn(), frame = 0, fontsReady = false;
  const fontsPromise = (typeof document !== 'undefined' && document.fonts)
    ? Promise.all([document.fonts.load('800 60px InterV', 'Yeni iliniz mübarək 2027 əıöüçşğ ƏİÖÜÇŞĞ'), document.fonts.load('500 30px InterV', 'ə')]).then(() => { fontsReady = true; }, () => { fontsReady = true; })
    : Promise.resolve().then(() => { fontsReady = true; });

  const recs = {};
  let idx = 0;
  for (const name in FACTORY) {
    const shared = { pool, time: { now: () => curNow, t: 0 }, rand: mulberry32(seed + (idx++) * 7919), dpr, mulberry32, target, faces, fontsReady: () => fontsReady, special: SPECIAL.indexOf(name) >= 0 };
    recs[name] = { name, shared, inst: null, lastFrame: -1, overlay: false };
  }

  let active = 'torch', next = null, xf = 0, ia = 0, idle = false, rt = 0, rotIdx = 0, forced = null, prewarmed = false, hiddenT = 0, special = null, overlayName = null;
  let layer = null, lctx = null, safeTop = 0;

  function ensure(name) {
    const r = recs[name];
    if (r.inst) return r;
    r.inst = FACTORY[name](r.shared);
    r.shared.time.t = 0;
    r.inst.init(canvasCtx, W, H);
    const wm = r.inst.warm || 0;
    for (let k = 0, n = Math.round(wm * 30); k < n; k++) { r.shared.time.t += 1 / 30; r.inst.update(1 / 30, curNow); }
    return r;
  }
  function release(name) {
    const r = recs[name];
    if (!r || !r.inst) return;
    if (name === active || name === next || name === overlayName) return;
    r.inst.dispose(); r.inst = null;
  }
  function releaseAll() { for (const n in recs) release(n); }
  function tick(r, dt) {
    if (!r.inst || r.lastFrame === frame) return;
    r.lastFrame = frame; r.shared.time.t += dt; r.inst.update(dt, curNow);
  }
  function startFade(name) { if (name === active) return; ensure(name); next = name; xf = 0; }
  function step(d) {
    if (next || special || SPECIAL.indexOf(active) >= 0) return false;
    const k = ROTATION.indexOf(active), n = ROTATION.length;
    forced = null; startFade(ROTATION[((k >= 0 ? k : rotIdx) + d + n) % n]);
    return !!next;
  }
  function nextRot() { return ROTATION[(rotIdx + 1) % ROTATION.length]; }
  function finishFade() {
    const old = active; active = next; next = null; xf = 0; rt = 0; prewarmed = false;
    const k = ROTATION.indexOf(active); if (k >= 0) rotIdx = k;
    release(old);
  }
  function getLayer() {
    if (!layer || layer.width !== W || layer.height !== H) { freeCanvas(layer); layer = mk(W, H); lctx = g2(layer); }
    return lctx;
  }
  function drawScene(ctx, r, a) {
    if (!r || !r.inst || a <= 0.003) return;
    if (a >= 0.997) { ctx.save(); r.inst.draw(ctx); ctx.restore(); return; }
    const c = getLayer(); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H);
    r.inst.draw(c); c.restore();
    ctx.save(); ctx.globalAlpha = a; ctx.drawImage(layer, 0, 0); ctx.restore();
  }

  const mgr = {
    names: ROTATION.concat(SPECIAL, LEGACY, Object.keys(FACTORY).filter((n) => ROTATION.indexOf(n) < 0 && SPECIAL.indexOf(n) < 0 && LEGACY.indexOf(n) < 0)), ready: fontsPromise,
    characterSlots,
    state: { active, next, alpha: 0, idle: false, xf: 0, special: null, overlay: null },
    setIdle(v) { idle = !!v; },
    /** fix2 N16: canvas y below which a live-video special may draw its top row (bottom of the visible HUD pills, set by app.js) */
    setSafeTop(y) { safeTop = y > 0 ? y : 0; },
    setFaces(ovals) { faces.length = 0; if (ovals) for (let i = 0; i < ovals.length; i++) faces.push(ovals[i]); },
    force(name) {
      if (name && !FACTORY[name]) { console.warn('scene ignored: unknown name', name); return false; }   // BUGHUNT B4
      forced = name || null;
      if (forced) { const k = ROTATION.indexOf(forced); if (k >= 0) rotIdx = k; ensure(forced); const o = active; active = forced; next = null; xf = 0; if (o !== active) release(o); rt = 0; }
    },
    crossfadeTo(name) { if (recs[name]) { forced = null; startFade(name); } },
    // v3.3.4: a click moves exactly one step. Ignored while a crossfade is running (a second startFade used to reset xf to 0, so the
    // incoming scene popped away and the queue skipped one) and while a clock-driven special scene owns the screen. Returns true if accepted.
    next() { return step(1); },
    prev() { return step(-1); },
    update(dt, nowMs) {
      dt = dt > 0.05 ? 0.05 : dt < 0 ? 0 : dt; frame++;
      curNow = nowMs != null ? nowMs : nowFn();
      if (!(curNow > 0)) curNow = Date.now(); // NaN guard for a bad time source
      special = specialAt(curNow, target);
      ia = idle ? Math.min(1, ia + dt / FADE_IN) : Math.max(0, ia - dt / FADE_OUT);
      const visible = ia > 0;
      // overlay scene: the wanted special while faces are shown (or fading)
      const wantOverlay = special && (!idle || ia < 1) && !forced ? special : null;
      if (wantOverlay !== overlayName) { const o = overlayName; overlayName = wantOverlay; if (o) { recs[o].overlay = false; if (recs[o].inst && recs[o].inst.setOverlay) recs[o].inst.setOverlay(false); release(o); } }
      if (overlayName) { const r = ensure(overlayName); if (!r.overlay) { r.overlay = true; if (r.inst.setOverlay) r.inst.setOverlay(true); } tick(r, dt); }

      if (visible || idle) {
        hiddenT = 0;
        if (!forced) {
          if (!visible && special && active !== special) { const o = active; active = special; next = null; release(o); ensure(active); }
          else if (special) { if (active !== special && next !== special) startFade(special); }
          else if (SPECIAL.indexOf(active) >= 0 && !next) startFade(nextRot());
          else if (!next && idle) {
            rt += dt * 1000;
            const dMs = (recs[active].inst && recs[active].inst.duration) || SCENE_MS;   // per-scene duration (C4)
            if (!prewarmed && rt >= dMs - PREWARM_S * 1000) { prewarmed = true; ensure(nextRot()); }
            if (rt >= dMs) startFade(nextRot());
          }
        }
        ensure(active);
        if (next) { xf += dt / XFADE; if (xf >= 1) finishFade(); }
        if (visible) { tick(recs[active], dt); if (next) tick(recs[next], dt); }
      } else {
        hiddenT += dt;
        if (hiddenT > 20) { releaseAll(); if (layer) { freeCanvas(layer); layer = null; } }
      }
      const s = mgr.state; s.active = active; s.next = next; s.alpha = ia; s.idle = idle; s.xf = xf; s.special = special; s.overlay = overlayName;
    },
    draw(ctx) {
      if (ia <= 0.003) return;
      drawScene(ctx, recs[active], ia);
      // review M6: every scene paints an opaque sky, so the incoming scene is laid over the full old one with easeInOutCubic
      // (no milky mid-frame from two half-transparent skies); 1.8 s total.
      if (next && xf > 0) { const u = xf < 0.5 ? 4 * xf * xf * xf : 1 - Math.pow(-2 * xf + 2, 3) / 2; drawScene(ctx, recs[next], ia * u); }
    },
    /** Specials over live video: countdown at the top centre and fireworks, kept off the face ovals. */
    drawOverlay(ctx) {
      if (!overlayName) return;
      const r = recs[overlayName], a = 1 - ia;
      if (!r || !r.inst || !r.inst.drawOverlay || a <= 0.003) return;
      ctx.save();
      if (faces.length) {
        ctx.beginPath(); ctx.rect(0, 0, W, H);
        for (let i = 0; i < faces.length; i++) { const f = faces[i]; ctx.moveTo(f.x + f.rx, f.y); ctx.ellipse(f.x, f.y, f.rx, f.ry, f.rot || 0, 0, 6.2831853); }
        ctx.clip('evenodd');
      }
      r.inst.drawOverlay(ctx, a, safeTop); ctx.restore();
    },
    resize(w, h) {
      W = w; H = h;
      for (const n in recs) { const r = recs[n]; if (r.inst) r.inst.resize(W, H); }
      if (layer) { freeCanvas(layer); layer = null; }
    },
    stats() { return { particles: pool.count(), active, next, inited: Object.keys(recs).filter((n) => recs[n].inst).length }; },
    dispose() { for (const n in recs) { if (recs[n].inst) { recs[n].inst.dispose(); recs[n].inst = null; } } freeCanvas(layer); layer = null; },
  };
  return mgr;
}
