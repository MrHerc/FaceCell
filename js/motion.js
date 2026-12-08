// Motion system (contract C2, PLAN_v3 section 3). Owner: P2.
// follow / spring / settle / smooth / burst are the living-ui toolkit blocks copied unchanged (MIT, see below),
// wrapped for canvas use: dt arrives in seconds from clampDt(ms), and `calm` defaults to isCalm().
//
// The five blocks below adapt techniques from anatomy by Ryan (MIT License). Licence notice:
// https://github.com/wheresryan22/anatomy  (copy of the notice: living-ui/LICENSE-anatomy.md in the Kiro Crew skills).

// ---------------------------------------------------------------- living-ui blocks (unchanged)
// Adapted from anatomy by Ryan (MIT License): see living-ui/LICENSE-anatomy.md.
var LivingUI = LivingUI || {};
// Exponential follow. Each frame x covers 1 - e^(-dt / tau) of its gap to
// target, so it slows as it arrives and moves the same at any frame rate.
// tau is in seconds; 0.1 to 0.3 feels right. Returns the new x, which is
// exactly target under calm or once it is within 0.0005, so x === target
// means it has arrived.
LivingUI.follow = (x, target, dt, tau = 0.2, calm = false) => {
  const next = target + (x - target) * Math.exp(-dt / tau);
  return calm || Math.abs(target - next) < 5e-4 ? target : next;
};
// Adapted from anatomy by Ryan (MIT License): see living-ui/LICENSE-anatomy.md.
var LivingUI = LivingUI || {};
// A spring pulling s = { x, v } (position and speed) toward target, with
// stiffness k and damping c on a unit mass. The defaults overshoot once, by
// about 7%, then settle. Each frame is cut into substeps so a stiff spring
// stays stable. It lands exactly on target with v = 0 under calm, or once
// both the gap and the speed are under 0.0005. Returns true while moving.
LivingUI.spring = (s, target, dt, k = 420, c = 26, calm = false, substeps = 4) => {
  const h = dt / substeps;
  for (let i = 0; i < substeps && !calm; i++) {
    s.v += (k * (target - s.x) - c * s.v) * h;
    s.x += s.v * h;
  }
  if (calm || (Math.abs(target - s.x) < 5e-4 && Math.abs(s.v) < 5e-4)) {
    s.x = target;
    s.v = 0;
    return false;
  }
  return true;
};
// Adapted from anatomy by Ryan (MIT License): see living-ui/LICENSE-anatomy.md.
var LivingUI = LivingUI || {};
// A critically damped spring on s = { x, v }: it moves toward target and
// never passes it, for a value where an overshoot would show something
// false, such as a count or a cost. It covers about 90% of the way in
// `seconds`, and each frame is solved exactly, so any dt is stable. It lands
// exactly on target with v = 0 under calm or when `seconds` is not above 0,
// when a step would reach or cross target, or once both the gap and the
// speed are under 0.0005. Returns true while moving.
LivingUI.settle = (s, target, dt, seconds = 0.4, calm = false) => {
  const w = 4 / seconds;
  const gap = s.x - target;
  const push = (s.v + w * gap) * dt;
  const fade = Math.exp(-w * dt);
  s.x = target + (gap + push) * fade;
  s.v = (s.v - w * push) * fade;
  const crossed = (s.x - target) * gap <= 0;
  const close = Math.abs(target - s.x) < 5e-4 && Math.abs(s.v) < 5e-4;
  if (calm || !(seconds > 0) || crossed || close) {
    s.x = target;
    s.v = 0;
    return false;
  }
  return true;
};
// Adapted from anatomy by Ryan (MIT License): see living-ui/LICENSE-anatomy.md.
var LivingUI = LivingUI || {};
// Smoothstep: 0 at or below a, 1 at or above b, and between them an S-curve
// that starts and ends flat. a must be less than b.
LivingUI.smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// Adapted from anatomy by Ryan (MIT License): see living-ui/LICENSE-anatomy.md.
var LivingUI = LivingUI || {};
// The envelope of a one-shot event, such as an approval arriving or a run
// failing, read from the event's age in seconds. It is 0 before the event,
// rises over `rise` seconds from a flat start to 1, then fades with time
// constant `fall`. Once faded under 0.001 it returns exactly 0, so a value
// above 0 means the event still shows. Under calm, use 0 instead.
LivingUI.burst = (age, rise = 0.08, fall = 0.13) => {
  if (!(age > 0)) return 0;
  const t = Math.min(1, age / rise);
  const level = t * t * (3 - 2 * t) * Math.exp(Math.min(0, rise - age) / fall);
  return age > rise && level < 1e-3 ? 0 : level;
};
// ---------------------------------------------------------------- canvas wrappers
const URL_CALM = typeof location !== 'undefined' && /(?:^|[?&])calm=1(?:&|$)/.test(location.search);
const media = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const listeners = new Set();
const info = { calm: false, dtMax: 0 };      // mirrored to __nycam.motion by app.js (C6)
let mirrored = false;

function bodyManual() {                      // body.calm set by something else than this module
  return typeof document !== 'undefined' && !!document.body && document.body.classList.contains('calm') && !mirrored;
}
function recompute() {
  const next = !!((media && media.matches) || URL_CALM || bodyManual());
  if (typeof document !== 'undefined' && document.body) {
    const want = next && !bodyManual();
    if (want !== mirrored) { mirrored = want; document.body.classList.toggle('calm', want); }
  }
  if (next !== info.calm) { info.calm = next; for (const cb of listeners) cb(next); }
  return next;
}
if (media && media.addEventListener) media.addEventListener('change', recompute);
if (typeof document !== 'undefined' && typeof MutationObserver === 'function') {
  const watch = () => {
    if (!document.body) return;
    new MutationObserver(() => { recompute(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    recompute();
  };
  if (document.body) watch(); else document.addEventListener('DOMContentLoaded', watch, { once: true });
}
info.calm = !!((media && media.matches) || URL_CALM);

export const isCalm = () => info.calm;
export function onCalmChange(cb) { listeners.add(cb); return () => listeners.delete(cb); }
export const motionInfo = info;

// ms (real time between frames) -> seconds, never above 1/30, never negative or NaN. dt 0 stays 0 (grab()).
export function clampDt(ms) {
  const s = ms > 0 ? ms / 1000 : 0;
  const d = s > 1 / 30 ? 1 / 30 : s;
  if (d > info.dtMax) info.dtMax = d;
  return d;
}

export const follow = (x, target, dt, tau = 0.2, calm = info.calm) => LivingUI.follow(x, target, dt, tau, calm);
export const spring = (s, target, dt, k = 420, c = 26, calm = info.calm) => LivingUI.spring(s, target, dt, k, c, calm);
export const settle = (s, target, dt, seconds = 0.4, calm = info.calm) => LivingUI.settle(s, target, dt, seconds, calm);
export const smooth = LivingUI.smooth;
export const burst = (age, rise = 0.08, fall = 0.13, calm = info.calm) => (calm ? 0 : LivingUI.burst(age, rise, fall));

export const SPRING = Object.freeze({
  snap: Object.freeze({ k: 420, c: 26 }),    // one overshoot, ~7 %
  drop: Object.freeze({ k: 180, c: 16 }),
  arm: Object.freeze({ k: 120, c: 12 }),
});

// Object form of spring() for per-object state (sway of costume pieces; same maths as the v2 Spring class).
export class Spring {
  constructor(k = 60, d = 6) { this.k = k; this.d = d; this.x = 0; this.v = 0; }
  step(target, dt) { spring(this, target, dt > 1 / 30 ? 1 / 30 : dt, this.k, this.d); return this.x; }
}
