// v3.3 F, feature `smokeSanta`: when 2 or more people are in front of the screen, a Santa in the purple suit, head at the people's head
// height, stands beside them (in a gap no face or costume touches) and offers a cigarette. Subtle 2.4 s loop: the hand nods in and out,
// the head bobs, a few smoke puffs rise. Default ON; ?smoke=0 (or ?smokeSanta=0) turns it off.
// Only the people COUNT is used. No gender or any other attribute is detected, and nothing about the count is shown (the debug handle
// holds geometry only). The prop is defined in js/features/smoke_prop.js (one file to swap).
import { figure, dimsOf } from '../scenes/v33kit.js';
import { PROP, LOOP } from './smoke_prop.js';
import { planSanta, MIN_COUNT } from './smoke_layout.js';

const P = { kind: 'santa', arm: 1.0 };
const D = dimsOf(P), SY = -D.h + 40;                  // shoulder line, figure units
const ARM_REACH = 2 * 30 * P.arm - 0.6;                 // v33kit ARM = 30
const NEAR = D.bw / 2 + ARM_REACH + PROP.reach + 4;      // centre -> end of the prop, toward the people (figure units)
const o = { x: 0, y: 0, s: 1, flip: 1, bob: 0, lean: 0, drop: 0, alpha: 0, wk: 0, ph: 0, mouth: 0, brow: 0, eyes: 0, lookx: -0.8, blush: 0, lx: 0, ly: 0, rx: 0, ry: 0, lwx: 0, lwy: 0, rwx: 0, rwy: 0 };
let showing = false, onT = 0, offT = 0, alpha = 0, cur = null, okT = 0;
const dbg = globalThis.__smokeSanta = { showing: false, alpha: 0, s: 0, cx: 0, y: 0, dir: 0, a: 0, b: 0, why: '' };

export default {
  id: 'smokeSanta',
  onFrame(c, dt) {
    const tr = c.tracks;
    let n = 0; for (let i = 0; i < tr.length; i++) if (tr[i].state !== 'LEAVE') n++;
    const want = !!c.flags.smokeSanta && !c.idle && n >= MIN_COUNT;                       // the count is used only here and in planSanta
    if (want) { onT += dt; offT = 0; if (onT > 1.0) showing = true; } else { offT += dt; onT = 0; if (offT > 1.5) showing = false; }
    const plan = want ? planSanta(tr, c.W, c.H, NEAR) : null;
    let jump = false;
    if (plan) {
      if (!cur || cur.dir !== plan.dir || alpha < 0.02) cur = { ...plan };
      else if (Math.abs(plan.cx - cur.cx) > c.W * 0.15) jump = true;       // v3.3.3 D3: a different gap: fade out there, fade in at the new place, never glide across the screen
      else { const k = Math.min(1, dt * 6); cur.s += (plan.s - cur.s) * k; cur.cx += (plan.cx - cur.cx) * k; cur.y += (plan.y - cur.y) * k; cur.a = plan.a; cur.b = plan.b; }
    }
    // v3.3.1 M5: when the gap closes (a 5th person) he leaves quickly and cleanly, and only comes back after the plan has been
    // stable for 0.8 s, so a count that flips 4 <-> 5 no longer makes him blink in and out.
    if (plan) okT += dt; else okT = 0;
    const live = showing && cur && !jump && (plan || !want) && (okT > 0.8 || alpha > 0.05 || !want);
    alpha += ((live ? 1 : 0) - alpha) * Math.min(1, dt * (live ? 4 : 8));
    dbg.showing = showing; dbg.alpha = alpha; dbg.why = want && !plan ? 'no room' : '';
    if (alpha < 0.01 || !cur) return;
    // pose: loop clock t repeats every LOOP s
    const t = (c.now / 1000) % LOOP, ph = 6.2832 * t / LOOP, laugh = t > 1.0 && t < 1.5;
    o.x = cur.cx; o.y = cur.y; o.s = cur.s; o.flip = -cur.dir; o.alpha = alpha;
    o.bob = -1.4 * (0.5 + 0.5 * Math.sin(ph - 1.57)); o.mouth = laugh ? 3 : 0; o.brow = laugh ? 1 : 0;
    o.lx = -(D.bw / 2 + 36 + 5 * Math.sin(ph)); o.ly = SY + 22 + 3 * Math.sin(2 * ph);       // offering hand: nods out and in (local left = toward the people after the flip)
    o.rx = D.bw / 2 + 4; o.ry = SY + 64 + 1.5 * Math.sin(ph);                                    // other hand rests at the belt
    const ctx = c.ctx;
    ctx.save();
    ctx.beginPath(); ctx.rect(cur.a, 0, cur.b - cur.a, c.H); ctx.clip();                       // he may only paint inside the free gap
    figure(ctx, P, o, 0);
    PROP.draw(ctx, o.lwx, o.lwy, cur.dir, cur.s, t, alpha);
    ctx.restore();
    dbg.s = cur.s; dbg.cx = cur.cx; dbg.y = cur.y; dbg.dir = cur.dir; dbg.a = cur.a; dbg.b = cur.b;
  },
};
