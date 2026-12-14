// v3.3 F, feature `faceswap`: the live face of the person in front of the camera replaces the face of the animated characters in the
// hidden scenes penguinChase, dominoElves and dominoSnow (a soft-oval crop painted on the character's head; hat and hair stay on top).
// ON with ?faceswap=1 (or ?faceSwap=1) or key W. OFF: scenes draw exactly as before (faceHook.fn is null).
// Privacy: crops live in small canvases in memory only. Nothing is stored, downloaded or sent; the crops are dropped when the mode is switched off.
// Zero faces: characters keep their own faces. Several faces: assigned in order of track id (slot 0, 1, ...); a character without a face keeps its own.
// While active the app shows the scene layer even though people are in front of the camera (js/app.js `stageOn`), and the feature steers the scene:
// it shows the swap scenes one after another (unless ?scene=<one of them> pins one).
import { FLAGS } from '../config.js';
import { faceHook } from '../scenes/v33kit.js';

export const SWAP_SCENES = ['penguinChase', 'dominoElves', 'dominoSnow', 'familycall'];
const HOLD_MS = { penguinChase: 19600, dominoElves: 23600, dominoSnow: 23600, familycall: 40000 };   // one loop per scene; the manager's own 45 s rotation never fires first
const CW = 128, CH = 160;                       // crop size: aspect 0.8 like the face oval box (w : 1.3 w) with a margin
const MAXF = 6;
const slots = [];                                // { cv, cx, a (0..1 fade), has, id }
let mask = null, pill = null, on = false, sceneIdx = 0, sceneT0 = -1, toastFn = null;
const pinned = (() => { try { const s = new URLSearchParams(location.search).get('scene'); return SWAP_SCENES.indexOf(s) >= 0 ? s : null; } catch (e) { return null; } })();
export const debug = { active: false, slots: 0, drawn: 0, scene: '' };

function getMask() {                              // soft oval alpha mask: opaque core, feathered edge
  if (mask) return mask;
  mask = document.createElement('canvas'); mask.width = CW; mask.height = CH;
  const m = mask.getContext('2d'); m.translate(CW / 2, CH / 2); m.scale(1, CH / CW);
  const R = CW / 2 * 0.98, g = m.createRadialGradient(0, 0, 0, 0, 0, R);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.62, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  m.fillStyle = g; m.fillRect(-CW, -CW, 2 * CW, 2 * CW);
  return mask;
}
function slotOf(i) {
  if (!slots[i]) { const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH; slots[i] = { cv, cx: cv.getContext('2d'), a: 0, has: false, id: -1 }; }
  return slots[i];
}
/** placeholder face for the virtual (mock) source, so the mode can be tested without a camera */
function drawTestFace(c, tid) {
  c.fillStyle = ['#e9b99b', '#d9a07f', '#f0c8aa'][tid % 3]; c.fillRect(0, 0, CW, CH);
  c.fillStyle = '#2a1a3a'; c.beginPath(); c.arc(CW * 0.34, CH * 0.42, 6, 0, 6.3); c.arc(CW * 0.66, CH * 0.42, 6, 0, 6.3); c.fill();
  c.strokeStyle = '#8a2a3a'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.arc(CW / 2, CH * 0.58, 20, 0.25, Math.PI - 0.25); c.stroke();
}
/** crop the face of `t` (canvas px, mirror already applied) out of the live source, as the user sees it on screen */
function crop(s, t, view) {
  const c = s.cx, b = t.box, rw = b.w * 1.35, rh = b.h * 1.3, x0 = b.x + b.w / 2 - rw / 2, y0 = b.y + b.h / 2 - rh / 2;
  c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, CW, CH);
  if (view.virtual || !view.el) drawTestFace(c, t.id);
  else {
    const L = view.layout, k = view.w / L.dw, sy = (y0 - L.oy) * k, sw = rw * k, sh = rh * k;
    const sx = view.mirror ? (L.ox + L.dw - x0 - rw) * k : (x0 - L.ox) * k;
    if (sx + sw < 0 || sy + sh < 0 || sx > view.w || sy > view.h) return false;
    c.save(); if (view.mirror) { c.translate(CW, 0); c.scale(-1, 1); }
    c.drawImage(view.el, sx, sy, sw, sh, 0, 0, CW, CH); c.restore();
  }
  c.globalCompositeOperation = 'destination-in'; c.drawImage(getMask(), 0, 0); c.globalCompositeOperation = 'source-over';
  return true;
}
function has(slot) { const s = slots[slot]; return !!s && s.a >= 0.03; }
function hook(ctx, slot, cx, cy, r, flip) {
  const s = slots[slot];
  if (!s || s.a < 0.03) return false;
  const w = r * 2.6, h = w * CH / CW;
  ctx.save(); ctx.translate(cx, cy); if (flip < 0) ctx.scale(-1, 1);
  ctx.globalAlpha *= s.a; ctx.drawImage(s.cv, -w / 2, -h / 2 - r * 0.1, w, h); ctx.restore();
  debug.drawn++;
  return true;
}
function indicator(show) {
  if (typeof document === 'undefined') return;
  if (!pill) {
    pill = document.createElement('div'); pill.id = 'swapInd'; pill.setAttribute('role', 'status');
    pill.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:30;display:flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;background:rgba(61,16,137,.86);color:#fff;font:600 13px/1.2 Arial,sans-serif;pointer-events:none;box-shadow:0 2px 10px rgba(61,16,137,.35)';
    const dot = document.createElement('span'); dot.style.cssText = 'width:9px;height:9px;border-radius:50%;background:#ff4d6d;box-shadow:0 0 6px #ff4d6d';
    pill.appendChild(dot); pill.appendChild(document.createTextNode('Üz dəyişmə aktivdir'));
    document.body.appendChild(pill);
  }
  pill.style.display = show ? 'flex' : 'none';     // v3.3.3: the `hidden` attribute lost against display:flex, so the pill showed while swap was off
}
/** turn the mode on / off at run time (key W). Returns the new state. */
export function setActive(v) {
  on = FLAGS.faceSwap = !!v;
  debug.active = on; faceHook.fn = on ? hook : null; faceHook.has = on ? has : null; faceHook.q.length = 0;
  indicator(on);
  if (!on) { slots.length = 0; mask = null; sceneT0 = -1; debug.slots = 0; }      // crops are dropped, nothing is kept
  return on;
}
export const isActive = () => on;
let lastC = null;
/** v3.3.4: a click while swap is on moves to the next swap scene (the normal queue would be pulled back by steer() at once). false = ignored. */
export function advance() {
  const c = lastC, sc = c && c.scenes;
  if (!on || pinned || !sc || !sc.state || sc.state.next || sc.state.special) return false;
  const cur = sc.state.active, i = SWAP_SCENES.indexOf(cur);
  sceneIdx = (i + 1) % SWAP_SCENES.length; sceneT0 = c.now; sc.crossfadeTo(SWAP_SCENES[sceneIdx]);
  return true;
}

function steer(c, nowMs) {                        // keep the swap scenes on screen; cycle them unless one is pinned by ?scene=
  const sc = c.scenes; if (!sc || !sc.state || sc.state.special) return;
  const cur = sc.state.next || sc.state.active, ok = SWAP_SCENES.indexOf(cur) >= 0;
  if (pinned) { if (cur !== pinned && !sc.state.next) sc.force(pinned); return; }
  if (!ok || sceneT0 < 0) {
    sceneIdx = ok ? SWAP_SCENES.indexOf(cur) : 0; sceneT0 = nowMs;
    if (!ok) { if (sc.state.alpha < 0.5) sc.force(SWAP_SCENES[sceneIdx]); else sc.crossfadeTo(SWAP_SCENES[sceneIdx]); }
  } else if (!sc.state.next && nowMs - sceneT0 > HOLD_MS[cur]) {
    sceneIdx = (sceneIdx + 1) % SWAP_SCENES.length; sceneT0 = nowMs; sc.crossfadeTo(SWAP_SCENES[sceneIdx]);
  }
  debug.scene = cur;
}

export default {
  id: 'faceswap',
  init(c) { setActive(!!c.flags && c.flags.faceSwap); },
  onFrame(c, dt) {
    if (on !== !!c.flags.faceSwap) setActive(c.flags.faceSwap);
    if (!on) return;
    debug.drawn = 0; lastC = c;
    if (!c.idle) return;                           // scenes are not on screen (e.g. camera off or no scene layer): nothing to swap into
    steer(c, c.now);
    const list = c.tracks.filter((t) => t.state !== 'LEAVE').sort((a, b) => a.id - b.id).slice(0, MAXF);
    const n = Math.max(list.length, slots.length);
    for (let i = 0; i < n; i++) {
      const t = list[i], s = slotOf(i);
      s.has = !!t && c.view != null && crop(s, t, c.view);
      s.a += ((s.has ? 1 : 0) - s.a) * Math.min(1, dt * 8);
    }
    debug.slots = list.length;
  },
};
