// Costume renderer (DESIGN_v2 section 3). Owner: W1.
// Draws COSTUMES pieces by 3-point affine fit of sprite points onto projected anchors.
// Sprites are rasterised once into 3 mip levels; nothing is created per frame.

import { THEME } from './theme.js';
import { Spring, follow, smooth, isCalm } from './motion.js';

const MIP_MAX = 1024;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export { Spring };                                   // v2 export kept; now the motion.js spring (same equation, substepped, dt <= 1/30)

// ---------- built-in enter animations (anim.js enterT overrides them when it is loaded) ----------
// Only used while anim.js is missing (fallback costumes). Alpha rises with an S-curve, never a linear ramp.
const easeOut = (t) => 1 - (1 - t) * (1 - t);
const bounce = (t) => {
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};
const enterOut = { scale: 1, dy: 0, rot: 0, alpha: 1 };   // scratch objects: nothing is allocated per piece per frame
const idleOut = { scale: 1, dy: 0, rot: 0, alpha: 1 };
function enterBuiltin(type, t) {
  const o = enterOut; o.scale = 1; o.dy = 0; o.rot = 0; o.alpha = 1;
  switch (type) {
    case 'drop-bounce': o.dy = -(1 - bounce(t)) * 1.1; o.alpha = smooth(0, 0.2, t); break;
    case 'grow': o.scale = 0.1 + 0.9 * easeOut(t) * (1 + 0.1 * Math.sin(t * Math.PI)); o.alpha = smooth(0, 0.3, t); break;
    case 'puff': o.scale = 0.2 + 0.8 * easeOut(t) + 0.15 * Math.sin(t * Math.PI); o.alpha = smooth(0, 0.3, t); break;
    case 'rise': o.dy = (1 - easeOut(t)) * 0.9; o.alpha = smooth(0, 0.3, t); break;
    case 'fade': o.alpha = smooth(0, 1, t); break;
    default: break;
  }
  return o;
}

// ---------- built-in fallback costumes (v1 art) so the engine runs before W2 delivers ----------
// Anchor/point pairs assume mirror ON (default): subject's left temple is drawn on the left of the sprite.
export const FALLBACK_COSTUMES = [
  { key: 'santa', name: 'Şaxta baba', tag: { anchor: 'chin', dy: 0.55 }, ready: true, pieces: [
    { id: 'beard', sprite: 'beard.svg', anchors: ['leftCheek', 'rightCheek', 'chin'], pts: [[28, 110], [272, 110], [150, 255]], z: 10, enter: { type: 'grow', duration: 600 } },
    { id: 'hat', sprite: 'santa-hat.svg', anchors: ['leftTemple', 'rightTemple', 'headTop'], pts: [[22, 217], [278, 217], [150, 41]], z: 30, sway: { k: 60, d: 6 }, enter: { type: 'drop-bounce', duration: 700 } },
  ] },
  { key: 'reindeer', name: 'Maral', tag: { anchor: 'chin', dy: 0.2 }, ready: true, pieces: [
    { id: 'antlers', sprite: 'antlers.svg', anchors: ['leftTemple', 'rightTemple', 'headTop'], pts: [[110, 206], [290, 206], [200, 85]], z: 20, sway: { k: 50, d: 6 }, enter: { type: 'grow', duration: 600 } },
    { id: 'nose', sprite: 'reindeer-nose.svg', anchors: ['noseTip', 'leftCheek', 'rightCheek'], pts: [[50, 50], [-38, 57], [138, 57]], z: 15, enter: { type: 'puff', duration: 500 } },
  ] },
  { key: 'elf', name: 'Elf', tag: { anchor: 'chin', dy: 0.2 }, ready: true, pieces: [
    { id: 'hat', sprite: 'elf-hat.svg', anchors: ['leftTemple', 'rightTemple', 'headTop'], pts: [[26, 222], [274, 222], [150, 50]], z: 30, sway: { k: 60, d: 6 }, enter: { type: 'drop-bounce', duration: 700 } },
  ] },
];
export const FALLBACK_SUN = { key: 'sun', name: 'Günəş kimi parlaq ☀', tag: { anchor: 'chin', dy: 0.2 }, ready: true, pieces: [], draw: drawSunFallback };
function drawSunFallback(ctx, ff, now) {
  const a = ff.anchors.headTop, r = ff.faceW * 0.3;
  ctx.save(); ctx.translate(a.x, a.y - r * 1.2); ctx.rotate(now / 3000);
  ctx.fillStyle = '#ffb21a'; ctx.strokeStyle = '#b86a00'; ctx.lineWidth = Math.max(2, r * 0.08);
  ctx.beginPath();
  for (let i = 0; i < 24; i++) { const rr = i % 2 ? r * 0.8 : r * 1.4, an = i * Math.PI / 12; ctx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffe36b'; ctx.beginPath(); ctx.arc(0, 0, r * 0.75, 0, 6.283); ctx.fill(); ctx.stroke();
  ctx.restore();
}

export function createRenderer(opts = {}) {
  const base = opts.assetBase || 'assets/';
  const sprites = new Map();           // file -> {state, nw, nh, mips:[{w,h,c}]}
  const springs = new Map();           // `${id}:${piece}` -> {sp, used}
  let anim = null, frameNo = 0, safeBottom = 0; // safeBottom: canvas y of the bottom banner's top edge (0 = none)
  const stats = { pieces: 0, faces: 0, ms: 0, lastMip: 0, lastDrawW: 0, spritesLoaded: 0 };

  function loadSprite(file) {
    let s = sprites.get(file);
    if (s) return s;
    s = { state: 'loading', nw: 0, nh: 0, mips: [] }; sprites.set(file, s);
    const img = new Image();
    img.onload = () => {
      const nw = img.naturalWidth || 300, nh = img.naturalHeight || 300;
      const long = Math.max(nw, nh);
      const baseL = Math.min(MIP_MAX, Math.max(long, 512));   // rasterise small SVGs up to 512 for crisp scaling
      const k = baseL / long;
      for (const f of [1, 0.5, 0.25]) {
        const w = Math.max(8, Math.round(nw * k * f)), h = Math.max(8, Math.round(nh * k * f));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h);
        s.mips.push({ w, h, c });
      }
      s.mips.sort((p, q) => p.w - q.w); // ascending: [1/4, 1/2, 1]
      s.nw = nw; s.nh = nh; s.state = 'ready'; stats.spritesLoaded++;
    };
    img.onerror = () => { s.state = 'error'; console.warn('sprite failed', file); };
    img.src = base + file;
    return s;
  }
  function prepareCostume(c) {
    if (c._sorted) return c._sorted;
    const list = [];
    for (const p of c.pieces || []) {
      const file = p.sprite || (p.variants && p.variants[p.side || 'left']);
      if (!file || !p.anchors || p.anchors.length < 3 || !p.pts) continue;
      list.push({ p, file });
      loadSprite(file);
    }
    list.sort((a, b) => (a.p.z || 0) - (b.p.z || 0));
    c._sorted = list; return list;
  }
  const spring = (key, k, d) => {
    let e = springs.get(key);
    if (!e) { e = { sp: new Spring(k, d), used: 0 }; springs.set(key, e); }
    e.used = frameNo; return e.sp;
  };

  function yawAlpha(range, yaw) {
    // default: head pieces fade out between 65 and 80 deg (m3); explicit ranges fade over the last 15 deg
    if (!range) range = [-80, 80];
    const lo = range[0], hi = range[1], ramp = 15;
    if (yaw < lo || yaw > hi) return 0;
    return Math.min(1, (yaw - lo) / ramp, (hi - yaw) / ramp);
  }

  const SWAP = { left: 'right', right: 'left' };
const swapName = (n) => n.replace(/^(left|right)/, (m) => SWAP[m]);
function drawPiece(ctx, ff, item, now, dt, ovalPath, mirror) {
    const p = item.p, spr = sprites.get(item.file);
    if (!spr || spr.state !== 'ready') return;
    let alpha = ff.alphaFace * yawAlpha(p.visibleYaw, ff.yawDeg);
    if (alpha <= 0.01) return;
    const A = ff.anchors, nm = mirror ? p.anchors : p.anchors.map(swapName); // M2: keep det > 0 when mirror is off
    const a0 = A[nm[0]], a1 = A[nm[1]], a2 = A[nm[2]];
    if (!a0 || !a1 || !a2) return;
    const P = p.pts;
    const e1x = P[1][0] - P[0][0], e1y = P[1][1] - P[0][1], e2x = P[2][0] - P[0][0], e2y = P[2][1] - P[0][1];
    const det = e1x * e2y - e1y * e2x;
    if (Math.abs(det) < 1e-6) return;
    const f1x = a1.x - a0.x, f1y = a1.y - a0.y, f2x = a2.x - a0.x, f2y = a2.y - a0.y;
    let a = (f1x * e2y - f2x * e1y) / det, c = (-f1x * e2x + f2x * e1x) / det;
    let b = (f1y * e2y - f2y * e1y) / det, d = (-f1y * e2x + f2y * e1x) / det;
    let e = a0.x - a * P[0][0] - c * P[0][1], f = a0.y - b * P[0][0] - d * P[0][1];
    const area = a * d - b * c, sc2 = (a * a + b * b + c * c + d * d) / 2;
    if (Math.abs(area) < 1e-3 * sc2) return; // edge-on

    // animation transforms about anchor 0
    let sx = 1, rot = 0, dyF = 0;
    const enter = p.enter || { type: 'fade', duration: 400 };
    const calm = isCalm(), lead = opts.lockLeadMs || 0;       // D7: the entrance starts when the lock pulse has landed (lock 0.6)
    const age = ff.age - lead;
    if (age < 0) return;                                      // alpha 0 until the lead time has passed
    if (ff.state === 'ENTER' || age < (enter.duration || 700)) {
      const t = calm ? 1 : clamp01(age / (enter.duration || 700));
      const r = anim && anim.enterT ? anim.enterT(enter.type, t, enterOut) : enterBuiltin(enter.type, t);
      if (r) { sx *= r.scale; dyF += r.dy; rot += r.rot || 0; alpha *= r.alpha; }
    }
    if (ff.state === 'LEAVE') {
      const t = calm ? 1 : ff.stateT;
      if (anim && anim.leaveT) { const r = anim.leaveT(enter.type, t, enterOut); sx *= r.scale; dyF += r.dy; rot += r.rot || 0; alpha *= r.alpha; }
      else { alpha *= 1 - smooth(0, 1, t); if (enter.type !== 'fade') sx *= 1 + 0.1 * t; }
    }
    if (!calm && p.idle && p.idle.type && p.idle.type !== 'none' && anim && anim.idleT) {   // one idle implementation: anim.js idleT
      const r = anim.idleT(p.idle.type, now, p.idle.hz || 1, ff.id * 1.7, idleOut);
      sx *= r.scale; rot += r.rot; alpha *= r.alpha; dyF += r.dy;
    }
    if (p.sway && !calm) {
      const sp = spring(ff.id + ':' + p.id, p.sway.k, p.sway.d);
      rot += Math.max(-0.5, Math.min(0.5, sp.step(-ff.vel.rollScreen * 0.04, dt)));    // dt <= 1/30 inside Spring.step, dt 0 keeps the state
    }
    if (alpha <= 0.01) return;
    if (sx !== 1 || rot !== 0 || dyF !== 0) {
      const cs = Math.cos(rot) * sx, sn = Math.sin(rot) * sx, S0x = a0.x, S0y = a0.y;
      const na = cs * a - sn * b, nc = cs * c - sn * d, nb = sn * a + cs * b, nd = sn * c + cs * d;
      const tx = S0x + cs * (e - S0x) - sn * (f - S0y), ty = S0y + sn * (e - S0x) + cs * (f - S0y) + dyF * ff.faceW;
      a = na; b = nb; c = nc; d = nd; e = tx; f = ty;
    }
    // mip choice: smallest level whose width >= naturalW * sqrt(|det|) device px
    const need = spr.nw * Math.sqrt(Math.abs(a * d - b * c));
    let mip = spr.mips[spr.mips.length - 1], lvl = spr.mips.length - 1;
    for (let i = 0; i < spr.mips.length; i++) if (spr.mips[i].w >= need) { mip = spr.mips[i]; lvl = i; break; }
    stats.lastMip = mip.w; stats.lastDrawW = need;
    // conductor bar (a): a body piece is at most opts.bodyMaxW face widths wide (sprite bbox, CFG 2.8). Wider fits are squeezed
    // horizontally about the chest centre, so the costume stays centred on the person; height is not touched.
    if (p.kind === 'body' && opts.bodyMaxW) {
      // fix2 N22: 0.5 % under the cap. Each body piece is capped on its own; the lights vest and its bulb overlays differ by a few
      // px in extent, so their union measured 2.81 at a 346 px face. The margin keeps the union <= 2.80.
      const maxW = opts.bodyMaxW * ff.faceW * 0.995, nw0 = spr.nw, nh0 = spr.nh;
      let xa = 1e9, xb = -1e9;
      for (let k = 0; k < 4; k++) { const px = a * (k & 1 ? nw0 : 0) + c * (k & 2 ? nh0 : 0) + e; if (px < xa) xa = px; if (px > xb) xb = px; }
      if (xb - xa > 1) {
        // v3.1 body fit: the garment is FITTED to opts.bodyMaxW face widths (was: only squeezed down). Uniform scale about the
        // chest centre / top edge so the sprite keeps its proportions and grows downward (length ~ 3+ faceW).
        const s = maxW / (xb - xa), cx = A.chestCenter ? A.chestCenter.x : (xa + xb) / 2;
        let top0 = 1e9; for (let k = 0; k < 4; k++) { const py = b * (k & 1 ? nw0 : 0) + d * (k & 2 ? nh0 : 0) + f; if (py < top0) top0 = py; }
        a *= s; b *= s; c *= s; d *= s; e = cx + s * (e - cx); f = top0 + s * (f - top0);
      }
    }
    // fix2 N4: the torso's top edge sits at the chin anchor + 0.1 faceW (no gap above the real collar, no float under the head)
    if (p.kind === 'body' && A.chin) {
      let top = 1e9; for (let k = 0; k < 4; k++) { const py = b * (k & 1 ? spr.nw : 0) + d * (k & 2 ? spr.nh : 0) + f; if (py < top) top = py; }
      f += A.chin.y + 0.4 * ff.faceW - top;   // v3.1: shoulder line at chin + 0.4 faceW (was 0.1)
    }
    // painted bbox of this face's pieces (canvas px): read by app.js for HUD avoidance and by the QA collision checks
    const W0 = spr.nw, H0 = spr.nh, bb = ff.bb;
    for (let k = 0; k < 4; k++) {
      const u = k & 1 ? W0 : 0, v = k & 2 ? H0 : 0, px = a * u + c * v + e, py = b * u + d * v + f;
      if (px < bb[0]) bb[0] = px; if (py < bb[1]) bb[1] = py; if (px > bb[2]) bb[2] = px; if (py > bb[3]) bb[3] = py;
      if (p.kind === 'body') { const q = ff.bbBody; if (px < q[0]) q[0] = px; if (px > q[2]) q[2] = px; }
    }
    ctx.save();
    if (p.clipFace && p.kind !== 'body' && ovalPath) ctx.clip(ovalPath, 'evenodd');
    if (p.kind === 'body') {
      // fix2 N4: torsos are not flat stickers: alpha <= .94 and a soft Purple contact shadow (rgba(92,36,131,.18), blur 0.04 faceW).
      // Shadow blur is in canvas px and ignores the transform, so it is set once per piece here.
      alpha = Math.min(alpha, 0.94);
      ctx.shadowColor = 'rgba(92,36,131,.18)'; ctx.shadowBlur = 0.04 * ff.faceW; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0.015 * ff.faceW;
    }
    ctx.globalAlpha = alpha;
    ctx.setTransform(a, b, c, d, e, f);
    ctx.drawImage(mip.c, 0, 0, spr.nw, spr.nh);
    ctx.restore();
    stats.pieces++;
  }

  // Tag pill (M14, N1). White pill, Purple Bold text, 1 px Mid Purple stroke, no shadow (BRAND_SPEC p.35, p.70).
  // The clamp offset (edge, banner) is eased with tau 0.15 so the tag never jumps when a clamp engages. N1: when the chin
  // is clamped by more than 0.5 faceW (face at the bottom edge) the tag moves above headTop instead of sitting on the face.
  // Name tags are OFF by default (owner feedback). The rect is still computed and passed to opts.tagHook, because the
  // snow-catch score pill of reactions.drawTag is placed beside it; with tags off that pill hangs under the chin.
  const TAGS = opts.tags != null ? !!opts.tags : (typeof location !== 'undefined' && /[?&]tags=1(?:&|$)/.test(location.search));
  const tagRects = [];                                           // tags drawn this frame (B6), centre-based
  const tags = new Map();                                        // face id -> { dx, dy, above, init, used }
  function drawTag(ctx, ff, alpha, dt = 0) {
    const c = ff.costume; if (!c || !c.name || alpha <= 0.004) return;
    const t = c.tag || { anchor: 'chin', dy: 0.3 };
    const anc = ff.anchors[t.anchor] || ff.anchors.chin;
    const fw = Math.max(ff.faceW, 20);
    const fs = Math.max(14, fw * 0.16);
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.font = `${THEME.font.bold} ${fs}px ${THEME.font.family}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(c.name).width, ph = fs * 1.7, pw = tw + fs * 1.6;
    const rx = anc.x, ry = anc.y + fw * (t.dy || 0.2) + ph / 2;              // raw position, before any clamp
    // F2/F3: keep the tag (and the snow-catch pill to its right, ~2 tag heights) inside the canvas and above the banner
    const cw = ctx.canvas.width, chh = ctx.canvas.height, m = ph * 0.3, pill = ph * 2.0;
    const maxY = Math.min(chh, safeBottom || chh) - m - ph / 2;
    let st = tags.get(ff.id);
    if (!st) { st = { dx: 0, dy: 0, above: false, init: false, used: 0 }; tags.set(ff.id, st); }
    st.used = frameNo;
    const over = ry - maxY;                                                   // how far the chin clamp would push the tag up
    if (!st.above && over > 0.5 * fw) st.above = true; else if (st.above && over < 0.3 * fw) st.above = false;   // hysteresis
    let gy = ry;
    if (st.above && ff.anchors.headTop) gy = ff.anchors.headTop.y - fw * 0.1 - ph / 2;
    const gx = Math.max(pw / 2 + m, Math.min(cw - m - pill - pw / 2, rx));
    gy = Math.max(ph / 2 + m, Math.min(maxY, gy));
    if (!st.init) { st.dx = gx - rx; st.dy = gy - ry; st.init = true; }
    else { st.dx = follow(st.dx, gx - rx, dt, 0.15); st.dy = follow(st.dy, gy - ry, dt, 0.15); }
    const x = rx + st.dx; let y = ry + st.dy;
    // BUGHUNT B6 (?tags=1 only): nudge a tag down (then up) past the tags already drawn this frame so two never intersect
    if (TAGS) {
      for (let k = 0; k < 2 * tagRects.length + 1; k++) {
        const hit = tagRects.find((r) => Math.abs(r.x - x) < (r.w + pw) / 2 && Math.abs(r.y - y) < (r.h + ph) / 2 + 2);
        if (!hit) break;
        y = hit.y + (k < tagRects.length ? 1 : -1) * (ph + 4);
      }
      tagRects.push({ x, y, w: pw, h: ph });
    }
    if (TAGS) {                                                               // ?tags=1 only (debug); the default screen shows no name pills
      ctx.fillStyle = THEME.color.white;
      ctx.beginPath(); ctx.roundRect(x - pw / 2, y - ph / 2, pw, ph, ph / 2); ctx.fill();
      ctx.lineWidth = Math.max(1, cw / 1920); ctx.strokeStyle = THEME.color.mid; ctx.stroke();
      ctx.fillStyle = THEME.color.primary; ctx.fillText(c.name, x, y + fs * 0.04);
    }
    ctx.restore();
    if (opts.tagHook) opts.tagHook(ctx, ff, { x: x - pw / 2, y: y - ph / 2, w: pw, h: ph });
  }

  // faces: FaceFrame[] (any order). W,H canvas size. now ms, dt s.
  // Three passes (M8): 1) all body pieces far->near under ONE clip (canvas minus every face oval),
  // 2) head/face pieces, 3) all tags.
  function drawFaces(ctx, faces, now, dt, W, H, mirror = true) {
    const t0 = performance.now();
    dt = dt > 0 ? Math.min(dt, 1 / 30) : 0;                  // dt 0 (grab()) is allowed, a stalled tab never explodes a spring
    frameNo++; stats.pieces = 0; stats.faces = faces.length;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    const ovalPath = new Path2D();
    // review M4: body pieces never paint over the frame rim (0.4 grid unit); the outer rect of the even-odd clip is the rim's inner edge
    const rim = Math.max(6, H / 24 * 0.4);
    ovalPath.rect(rim, rim, W - 2 * rim, H - 2 * rim);
    for (const ff of faces) {
      const o = ff.oval; if (!o) continue;
      ovalPath.moveTo(o[0], o[1]);
      for (let i = 2; i < o.length; i += 2) ovalPath.lineTo(o[i], o[i + 1]);
      ovalPath.closePath();
    }
    const order = faces.filter((f) => f.costume).sort((p, q) => q.depth - p.depth); // far -> near
    for (const ff of order) { ff.alphaFace = 1; ff._items = prepareCostume(ff.costume); ff.bb = [1e9, 1e9, -1e9, -1e9]; ff.bbBody = [1e9, 0, -1e9, 0]; }
    ctx.save(); ctx.clip(ovalPath, 'evenodd');
    for (const ff of order) for (const it of ff._items) if (it.p.kind === 'body') drawPiece(ctx, ff, it, now, dt, ovalPath, mirror);
    ctx.restore();
    for (const ff of order) {
      for (const it of ff._items) if (it.p.kind !== 'body') drawPiece(ctx, ff, it, now, dt, ovalPath, mirror);
      const c = ff.costume;
      if (c.draw) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); c.draw(ctx, ff, now); ctx.restore(); }
    }
    const lead = opts.lockLeadMs || 0, calm = isCalm(); tagRects.length = 0;
    for (const ff of order) {                                  // tag alpha: S-curve rise over 120 ms after the lead time (M14), never linear
      const a = ff.state === 'LEAVE' ? 1 - (calm ? 1 : smooth(0, 1, ff.stateT)) : calm ? (ff.age >= lead ? 1 : 0) : smooth(lead, lead + 120, ff.age);
      drawTag(ctx, ff, a, dt);
    }
    ctx.restore();
    if (frameNo % 120 === 0) {
      for (const [k, v] of springs) if (frameNo - v.used > 240) springs.delete(k);
      for (const [k, v] of tags) if (frameNo - v.used > 240) tags.delete(k);
    }
    stats.ms += (performance.now() - t0 - stats.ms) * 0.1;
    stats.springs = springs.size;
  }

  return { drawFaces, loadSprite, prepareCostume, stats, setAnim(m) { anim = m; }, setSafeBottom(y) { safeBottom = y; }, sprites };
}
