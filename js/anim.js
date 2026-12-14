// Easing, entrance/exit/idle pure functions (PLAN_v3 M10-M12). No allocation per call when an `out` object is passed.
// Units: scale multiplier, dy in FACE WIDTHS (positive = down, the renderer multiplies by faceW), rot in radians
// about anchor 0 of the piece, alpha 0..1. Renderer: ctx transform = translate(anchor0) rotate(rot) scale(scale) translate(0,dy*faceW).
// This module draws nothing and holds no colour: there is no palette here to move onto THEME tokens (the bulb sprites are in assets/_src).
import { smooth, isCalm } from './motion.js';

export const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInCubic = (t) => t * t * t;
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutBack = (t, s = 1.70158) => { const c = t - 1; return 1 + (s + 1) * c * c * c + s * c * c; };
export const easeOutElastic = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1);   // kept for old callers; no costume uses it any more
export function easeOutBounce(t) {                                                                                                          // kept for old callers; no costume uses it any more
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) { t -= 1.5 / d; return n * t * t + 0.75; }
  if (t < 2.5 / d) { t -= 2.25 / d; return n * t * t + 0.9375; }
  t -= 2.625 / d; return n * t * t + 0.984375;
}

const NEUTRAL = Object.freeze({ scale: 1, dy: 0, rot: 0, alpha: 1 });
export const ENTER_TYPES = ['drop-bounce', 'grow', 'puff', 'rise', 'fade', 'pop-grow'];
export const BULB_GROUPS = 6;
// v3.3 extra idles (costume polish + animals): twitch (ear flick), swing (trunk / beard / bell / flap), tip (hat tip), hop (little bounce),
// pulse (soft glow throb), blink0 / blink1 (open-eye layer / closed-lid layer, cross-switched during a blink).
export const IDLE_TYPES = ['none', 'breathe', 'wiggle', 'twinkle', 'flicker', 'twitch', 'swing', 'tip', 'hop', 'pulse', 'blink0', 'blink1', ...Array.from({ length: BULB_GROUPS }, (_, i) => 'bulbs' + i)];
// cycle position 0..1 of a periodic event: period (s) = base / hz, offset per face by phase
const cyc = (now, hz, phase, base) => { const p = base / Math.max(hz, 0.05), u = (now * 0.001 + (phase / 6.2832) * p) / p; return u - Math.floor(u); };
const pulse01 = (u, a, b) => (u <= a || u >= b ? 0 : Math.sin(Math.PI * (u - a) / (b - a)));   // 0 outside [a,b], half sine inside

// Recommended entrance duration per type (ms). costumes.js `enter.duration` should carry these (200-450 ms); enterT only sees t01.
export const ENTER_MS = Object.freeze({ 'drop-bounce': 450, grow: 450, puff: 400, 'pop-grow': 350, rise: 350, fade: 300 });
export const LEAVE_MS = 400;     // = CFG.leaveMs
export const SWAP_MS = 300;

const ALPHA_RISE = 0.18;         // alpha reaches 1 at 18 % of the entrance: 63 ms of 350, 81 ms of 450 (M10: >= 60 ms, never a jump)

// M10 drop: the critically-timed spring of SPRING.drop (k 180, c 16, one ~10 % overshoot) in closed form, starting 1.2 face widths above.
// Closed form because enterT is a pure function of t01 (the renderer does not step it).
const DROP_K = 180, DROP_C = 16, DROP_FROM = 1.2, DROP_SPAN_S = 0.45;
const DROP_W = Math.sqrt(DROP_K), DROP_Z = DROP_C / (2 * DROP_W), DROP_WD = DROP_W * Math.sqrt(1 - DROP_Z * DROP_Z);
export function dropSpring(t) {                                    // 0 -> 1 with one overshoot, exactly 1 at t = 1
  const s = t * DROP_SPAN_S;
  const x = 1 - Math.exp(-DROP_Z * DROP_W * s) * (Math.cos(DROP_WD * s) + (DROP_Z * DROP_W / DROP_WD) * Math.sin(DROP_WD * s));
  return x + (1 - x) * smooth(0.8, 1, t);                          // the last 2.7 % of the spring tail is blended out so the end is exact
}

// enterT(type, t01, out?) -> {scale, dy, alpha, rot}. t01 = 0 at birth, 1 when the entrance is over.
export function enterT(type, t, out = { scale: 1, dy: 0, rot: 0, alpha: 1 }) {
  t = clamp01(t);
  out.scale = 1; out.dy = 0; out.rot = 0; out.alpha = smooth(0, ALPHA_RISE, t);
  switch (type) {
    case 'drop-bounce': out.dy = -DROP_FROM * (1 - dropSpring(t)); break;
    case 'grow': case 'puff': out.scale = Math.max(0.001, easeOutBack(t, 1.4)); break;      // one 7 % overshoot, no elastic ringing, no rotation
    case 'pop-grow': case 'pop': out.scale = Math.max(0.001, easeOutBack(clamp01(t * 1.2), 1.4)); break;
    case 'rise': out.dy = 0.9 * (1 - easeOutCubic(t)); break;
    case 'fade': default: out.alpha = smooth(0, 1, t); break;
  }
  return out;
}
// leaveT (M11): 400 ms, alpha easeInCubic, scale never above 1.1. t01 = 0 at LEAVE start, 1 at removal.
export function leaveT(type, t, out = { scale: 1, dy: 0, rot: 0, alpha: 1 }) {
  t = clamp01(t);
  out.scale = 1; out.dy = 0; out.rot = 0; out.alpha = 1 - easeInCubic(t);
  if (type === 'pop' || type === 'pop-grow' || type === 'puff' || type === 'grow') out.scale = 1 + 0.06 * easeOutCubic(t);
  return out;
}
// Costume swap crossfade (new look replaces the old one on the same face), 300 ms. Both looks are drawn while 0 < t < 1:
// the new one is fully in at 75 %, the old one only starts to go at 25 %, so the face is never left bare. t01 = 0..1.
// {inAlpha, outAlpha, inScale, outScale}: the incoming look settles from 0.96, the outgoing look grows to 1.04 (both stay inside 1.1).
export function swapT(t, out = { inAlpha: 0, outAlpha: 1, inScale: 1, outScale: 1 }) {
  t = clamp01(t);
  out.inAlpha = smooth(0, 0.75, t); out.outAlpha = 1 - smooth(0.25, 1, t);
  out.inScale = 0.96 + 0.04 * easeOutCubic(t); out.outScale = 1 + 0.04 * easeInCubic(t);
  return out;
}
// Combined entrance duration of a costume (ms): the longest piece entrance, default 700.
export function enterDuration(costume) { let d = 0; for (const p of costume.pieces) if (p.enter && p.enter.duration > d) d = p.enter.duration; return d || 700; }

// M12 tree / light bulbs. A light costume carries BULB_GROUPS overlay sprites (1-2 bulbs each) with idle 'bulbs0'..'bulbs5'.
// The groups dim one after another on a 500 ms slot: group g starts to dim at slot 2g and starts to relight at slot 2g+1 (cycle of 12 slots = 6 s),
// so one slot starts at most ONE group change = at most 2 bulbs per 500 ms. Each change is eased over 250 ms (never under 100 ms),
// the dim level is 0.3 (never off). phase (radians, per face) offsets the cycle so two faces do not twinkle in step.
export const BULB = Object.freeze({ slotMs: 500, fadeSlots: 0.5, dim: 0.7, groups: BULB_GROUPS });
export function bulbLevel(group, now, phase = 0) {
  if (isCalm()) return 1;
  const c = now / BULB.slotMs + (phase / 6.2832) * (BULB.groups * 2);
  const cyc = BULB.groups * 2;
  const u = (((c - 2 * group) % cyc) + cyc) % cyc;
  return 1 - BULB.dim * (smooth(0, BULB.fadeSlots, u) - smooth(1, 1 + BULB.fadeSlots, u));
}

// idleT(type, nowMs, hz, phase, out?) -> {scale, dy, rot, alpha}; phase = per-track random 0..6.28 so faces do not move in unison.
// Calm mode returns the neutral pose (the renderer already skips idle in calm; this is a second guard for lab and tests).
export function idleT(type, now, hz = 1, phase = 0, out = { scale: 1, dy: 0, rot: 0, alpha: 1 }) {
  out.scale = 1; out.dy = 0; out.rot = 0; out.alpha = 1;
  if (isCalm()) return out;
  const w = now * 0.001 * hz * 6.2832 + phase;
  switch (type) {
    case 'breathe': out.scale = 1 + 0.018 * Math.sin(w * 0.6); out.dy = 0.006 * Math.sin(w * 0.6); break;                 // +-1.8 % at 0.6 Hz (hz 1)
    case 'wiggle': out.rot = 0.02 * Math.sin(w) + 0.006 * Math.sin(w * 2.3); break;                                        // <= 1.49 deg (M12: <= 1.5 deg)
    case 'twinkle': out.alpha = 0.9 + 0.1 * Math.sin(w * 1.1); break;                                                      // legacy whole-piece shimmer; light pieces use bulbs0..5
    case 'flicker': {
      const f = Math.sin(w) * 0.5 + Math.sin(w * 2.31 + 1.3) * 0.3 + Math.sin(w * 4.7 + 0.4) * 0.2;
      out.scale = 1 + 0.045 * f; out.rot = 0.05 * Math.sin(w * 0.7 + 0.5) + 0.02 * f; out.alpha = 0.9 + 0.1 * f; break;
    }
    case 'twitch': {                                                  // two quick flicks (+-5 deg) every ~3.6 s, rest still
      const u = cyc(now, hz, phase, 3.6);
      out.rot = 0.09 * pulse01(u, 0, 0.05) - 0.05 * pulse01(u, 0.06, 0.11); break;
    }
    case 'swing': out.rot = 0.06 * Math.sin(w * 0.7) + 0.015 * Math.sin(w * 1.9 + 1); break;                                 // <= 4.3 deg, slow
    case 'tip': { const u = cyc(now, hz, phase, 6); out.rot = 0.13 * pulse01(u, 0, 0.14) * (1 - 0.35 * pulse01(u, 0.07, 0.14)); break; }   // hat tip: ~7 deg for 0.8 s every 6 s
    case 'hop': { const u = cyc(now, hz, phase, 4); out.dy = -0.03 * pulse01(u, 0, 0.12); out.rot = 0.015 * Math.sin(w); break; }       // small bounce every 4 s
    case 'pulse': out.scale = 1 + 0.035 * Math.sin(w * 1.3); out.alpha = 0.92 + 0.08 * Math.sin(w * 1.3 + 0.6); break;
    case 'blink0': case 'blink1': {                                   // 150 ms blink every ~4.2 s; blink0 = open layer, blink1 = closed lids
      const u = cyc(now, hz, phase, 4.2), on = u < 0.036 ? 1 : 0;
      out.alpha = type === 'blink1' ? on : 1 - on; break;
    }
    default:
      if (type && type.length === 6 && type.startsWith('bulbs')) out.alpha = bulbLevel(type.charCodeAt(5) - 48, now, phase);
      break;
  }
  return out;
}

// Spring configuration helper (renderer owns the integrator; these are the numbers by piece weight).
export const SPRINGS = Object.freeze({ light: { k: 90, d: 8 }, hat: { k: 60, d: 6 }, heavy: { k: 40, d: 7 }, flame: { k: 55, d: 4 }, body: { k: 40, d: 7 } });
// Reference semi-implicit Euler spring for tests and for reactions.js (same maths as the DESIGN_v2 Spring class).
export class Spring {
  constructor(k = 60, d = 6) { this.k = k; this.d = d; this.x = 0; this.v = 0; }
  step(target, dt) {
    const n = dt > 1 / 30 ? 4 : 2, h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (this.k * (target - this.x) - this.d * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
}
export { NEUTRAL };
