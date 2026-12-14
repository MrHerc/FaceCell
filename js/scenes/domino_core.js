// Shared by dominoElves and dominoSnow (v3.3 S3): the table, the domino tiles (keyframed, pure function of T) and the two room backdrops.
// Table plane: x across, y = depth (the screen shows y * SQ). Two players stand behind the far edge, shoulders just above it.
// Tiles are never "physical": every tile follows a list of keys {t, x, y, rot, up, arc}; the player's hand reads the tile position
// while it carries it. reachRatio() tells whether the arm is long enough (checked in test/s3_domino_check.mjs).
import { CO, TAU, YEL, DARK, lerp, sstep, shade, mix, putGlow, toLocal, shoulderWorld, armLen, dimsOf } from './v33kit.js';

export const GEO = {
  A: 64, B: 32, GAP: 2, SQ: 0.5, HD: 70, HW: 400,       // tile length / width / gap, depth squash, table half depth / half width (plane units)
  CX: 960, FEET: 800,                                   // table centre x, floor line of the players (world px)
  FAR: 766, NEAR: 836, TYC: 801,                        // far edge, near edge and plane-centre screen y (FEET - 84, FEET - 14, FEET - 49)
  STOCK1: 250, STOCK2: 330,                             // stock column centres (|x|)
};
const HALF = (dbl) => (dbl ? GEO.B / 2 : GEO.A / 2);

/** chain tile centres: vals has 8 values for chain positions -3..4; tile i joins vals[i+3] and vals[i+4] */
export function chain(vals) {
  const t = [];
  for (let i = -3; i <= 3; i++) t.push({ i, a: vals[i + 3], b: vals[i + 4], dbl: vals[i + 3] === vals[i + 4], x: 0 });
  const at = (i) => t[i + 3];
  at(0).x = 0;
  for (let i = 1; i <= 3; i++) at(i).x = at(i - 1).x + HALF(at(i - 1).dbl) + GEO.GAP + HALF(at(i).dbl);
  for (let i = -1; i >= -3; i--) at(i).x = at(i + 1).x - HALF(at(i + 1).dbl) - GEO.GAP - HALF(at(i).dbl);
  for (const q of t) q.rot = q.dbl ? Math.PI / 2 : 0;
  return t;
}

/** Build the nine tiles. cfg.vals: chain values; cfg.leftover: [[a,b],[a,b]] for the left player's two unused tiles.
 *  Left player stock column 1 holds the three tiles he plays (slots y -34, 0, 34), column 2 the leftovers; right player has column 1 only. */
export function buildTiles(cfg) {
  const ch = chain(cfg.vals), tiles = [];
  const slotsY = [-34, 0, 34];
  const mk = (id, a, b, home, who) => ({ id, a, b, dbl: a === b, who, home, keys: [{ t: 0, x: home.x, y: home.y, rot: home.rot, up: home.up, arc: 0 }] });
  const c = ch[3];
  tiles.push(mk('c', c.a, c.b, { x: c.x, y: 0, rot: c.rot, up: 1 }, 0));
  for (let j = 1; j <= 3; j++) {
    const L = ch[3 - j], R = ch[3 + j];
    tiles.push(mk('L' + j, L.a, L.b, { x: -GEO.STOCK1, y: slotsY[j - 1], rot: 0, up: 0 }, -1));
    tiles.push(mk('R' + j, R.a, R.b, { x: GEO.STOCK1, y: slotsY[j - 1], rot: 0, up: 0 }, 1));
    tiles[tiles.length - 2].dest = { x: L.x, y: 0, rot: L.rot, up: 1 };
    tiles[tiles.length - 1].dest = { x: R.x, y: 0, rot: R.rot, up: 1 };
  }
  cfg.leftover.forEach((p, k) => tiles.push(mk('X' + (k + 1), p[0], p[1], { x: -GEO.STOCK2, y: k ? 17 : -17, rot: 0, up: 0 }, -1)));
  return tiles;
}
export const tileById = (tiles, id) => tiles.find((t) => t.id === id);
/** append a key; keys must be added in time order */
export function addKey(tile, t, x, y, rot, up, arc) { tile.keys.push({ t, x, y, rot, up, arc: arc || 0 }); return tile; }
/** the tile goes from where it is to its chain place: keys at t0 (rest) and t1 (arrives, arc = hop height in px) */
export function playTile(tile, t0, t1, arc = 44) {
  const k = tile.keys[tile.keys.length - 1], d = tile.dest;
  addKey(tile, t0, k.x, k.y, k.rot, k.up, 0); addKey(tile, t1, d.x, d.y, d.rot, d.up, arc); return tile;
}

const _s = { x: 0, y: 0, rot: 0, up: 0, lift: 0 };
export function tileState(tile, T, out = _s) {
  const K = tile.keys; let j = K.length - 1;
  if (T <= K[0].t) { const k = K[0]; out.x = k.x; out.y = k.y; out.rot = k.rot; out.up = k.up; out.lift = 0; return out; }
  if (T >= K[j].t) { const k = K[j]; out.x = k.x; out.y = k.y; out.rot = k.rot; out.up = k.up; out.lift = 0; return out; }
  while (j > 0 && K[j - 1].t > T) j--;
  const k0 = K[j - 1], k1 = K[j], u = sstep(k0.t, k1.t, T);
  out.x = lerp(k0.x, k1.x, u); out.y = lerp(k0.y, k1.y, u); out.rot = lerp(k0.rot, k1.rot, u); out.up = u > 0.5 ? k1.up : k0.up; out.lift = k1.arc * Math.sin(Math.PI * u);
  return out;
}
/** screen position (world px, lift included) of a tile at T */
export function tileScreen(tile, T, jolt, out) {
  tileState(tile, T, _s); out[0] = GEO.CX + _s.x; out[1] = GEO.TYC + _s.y * GEO.SQ - _s.lift + jolt; return out;
}

/** reach check: distance from a shoulder to a target as a fraction of the arm length (<= 1 is reachable) */
export function reachRatio(shoulderX, shoulderY, tx, ty, armLen) { return Math.hypot(tx - shoulderX, ty - shoulderY) / (2 * armLen - 0.6); }

// ---------------------------------------------------------------- hands
const _l = [0, 0], _sh = [0, 0];
/** local hand target (side -1 left, +1 right) of a hand that rests on the table next to the player */
export function tableRest(P, o, side, out) {
  const D = dimsOf(P); return toLocal(o, o.x + side * (D.bw * 0.5 * (o.s || 1) + 12), GEO.TYC - 22, out);
}
export const pose = (o, side, x, y) => { if (side < 0) { o.lx = x; o.ly = y; } else { o.rx = x; o.ry = y; } };
export const handOf = (o, side, out) => { if (side < 0) { out[0] = o.lx; out[1] = o.ly; } else { out[0] = o.rx; out[1] = o.ry; } return out; };
/** blend the hand from its current target toward the world point (wx, wy) with weight w; records the reach error (px) in `err.v` when w is ~1 */
export function setHand(P, o, side, wx, wy, w, err) {
  if (w <= 0.0005) return;
  toLocal(o, wx, wy, _l); handOf(o, side, _sh);
  const cx = _sh[0] != null && !Number.isNaN(_sh[0]) ? _sh[0] : _l[0], cy = _sh[1] != null && !Number.isNaN(_sh[1]) ? _sh[1] : _l[1];
  pose(o, side, lerp(cx, _l[0], w), lerp(cy, _l[1], w));
  if (err && w > 0.95) { shoulderWorld(P, o, side, _sh); const d = Math.hypot(wx - _sh[0], wy - _sh[1]) - armLen(P, o); if (d > err.v) err.v = d; }
}

// ---------------------------------------------------------------- tile drawing
const PIPS = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]];
function pips(ctx, n, cx, cy, hw, hh) {
  const p = PIPS[n]; if (!p || !p.length) return;
  const sx = hw * 0.5, sy = hh * 0.5;
  ctx.beginPath(); for (let i = 0; i < p.length; i++) { const x = cx + p[i][0] * sx * (n === 6 ? 0.8 : 1), y = cy + p[i][1] * sy; ctx.moveTo(x + 3, y); ctx.arc(x, y, 3, 0, TAU); }
  ctx.fill();
}
const EDGE = shade(CO.mid, 0.7);
/** draw one tile at screen (sx, sy) (world px); the plane squash applies inside */
export function drawTile(ctx, tile, st, jolt) {
  const A = GEO.A, B = GEO.B, sx = GEO.CX + st.x, sy = GEO.TYC + st.y * GEO.SQ - st.lift + jolt;
  if (st.lift > 1) { ctx.globalAlpha = 0.18 * Math.max(0, 1 - st.lift / 90); ctx.fillStyle = DARK; ctx.beginPath(); ctx.ellipse(sx, sy + st.lift + 2, A * 0.46, B * GEO.SQ * 0.5, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
  ctx.save(); ctx.translate(sx, sy); ctx.scale(1, GEO.SQ); ctx.rotate(st.rot);
  ctx.fillStyle = EDGE; ctx.beginPath(); ctx.roundRect(-A / 2, -B / 2 + 6, A, B, 5); ctx.fill();
  if (st.up) {
    ctx.fillStyle = CO.white; ctx.beginPath(); ctx.roundRect(-A / 2, -B / 2, A, B, 5); ctx.fill(); ctx.strokeStyle = CO.silver; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.strokeStyle = CO.mid; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -B / 2 + 4); ctx.lineTo(0, B / 2 - 4); ctx.stroke();
    ctx.fillStyle = CO.primary; pips(ctx, tile.a, -A / 4, 0, A / 2 - 8, B - 8); pips(ctx, tile.b, A / 4, 0, A / 2 - 8, B - 8);
  } else {
    ctx.fillStyle = CO.primary; ctx.beginPath(); ctx.roundRect(-A / 2, -B / 2, A, B, 5); ctx.fill(); ctx.strokeStyle = CO.mid; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = CO.white; ctx.globalAlpha *= 0.5; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-A / 2 + 8, 0); ctx.lineTo(0, -B / 2 + 7); ctx.lineTo(A / 2 - 8, 0); ctx.lineTo(0, B / 2 - 7); ctx.closePath(); ctx.stroke(); ctx.globalAlpha /= 0.5;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- table
/** table top, rim, cloth. `top` = true draws the surface (before tiles), false draws the front cloth (after tiles). */
export function drawTable(ctx, jolt, part) {
  const cx = GEO.CX, far = GEO.FAR + jolt, near = GEO.NEAR + jolt, wf = 372, wn = 408, hem = near + 86;
  if (part === 0) {
    ctx.fillStyle = DARK; ctx.globalAlpha = 0.2; ctx.beginPath(); ctx.ellipse(cx, hem + 8, wn + 40, 20, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = mix(CO.silver, CO.mid, 0.35); ctx.beginPath(); ctx.moveTo(cx - wf - 8, far - 2); ctx.lineTo(cx + wf + 8, far - 2); ctx.lineTo(cx + wn + 8, near + 6); ctx.lineTo(cx - wn - 8, near + 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(CO.primary, 0.74); ctx.beginPath(); ctx.moveTo(cx - wf, far + 4); ctx.lineTo(cx + wf, far + 4); ctx.lineTo(cx + wn, near); ctx.lineTo(cx - wn, near); ctx.closePath(); ctx.fill();
    ctx.fillStyle = CO.white; ctx.globalAlpha = 0.06; ctx.beginPath(); ctx.moveTo(cx - wf, far + 4); ctx.lineTo(cx + wf, far + 4); ctx.lineTo(cx + wf - 60, far + 22); ctx.lineTo(cx - wf + 60, far + 22); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = CO.silver; ctx.beginPath(); ctx.moveTo(cx - wn - 8, near + 6);
    for (let i = 0; i <= 12; i++) { const x = cx - wn - 8 + i * (2 * wn + 16) / 12; ctx.lineTo(x, hem + (i % 2 ? 0 : 14)); }
    ctx.lineTo(cx + wn + 8, near + 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = CO.mid; ctx.globalAlpha = 0.35; ctx.fillRect(cx - wn - 8, near + 6, 2 * wn + 16, 10); ctx.globalAlpha = 1;
    ctx.fillStyle = CO.primary; ctx.globalAlpha = 0.9; ctx.fillRect(cx - wn - 8, near + 44, 2 * wn + 16, 8); ctx.globalAlpha = 1;
    ctx.fillStyle = CO.blue; for (let i = 0; i < 17; i++) { ctx.beginPath(); ctx.arc(cx - wn + 12 + i * 50, near + 28, 3.2, 0, TAU); ctx.fill(); }
  }
}

// ---------------------------------------------------------------- rooms (world coordinates; far beyond the 1920 x 1080 frame on purpose)
const rnd = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export function paintRoom(c, variant) {
  const X0 = -3000, X1 = 5000, WALL_B = 640, cx = GEO.CX;
  let g = c.createLinearGradient(0, -1600, 0, WALL_B); g.addColorStop(0, shade(CO.primary, 0.48)); g.addColorStop(0.6, shade(CO.primary, 0.78)); g.addColorStop(1, mix(CO.primary, CO.mid, 0.4));
  c.fillStyle = g; c.fillRect(X0, -4000, X1 - X0, WALL_B + 4000);
  c.fillStyle = CO.white; c.globalAlpha = 0.05; for (let i = 0; i < 44; i++) c.fillRect(-400 + i * 64, -4000, 2, WALL_B + 4000); c.globalAlpha = 1;
  // garland along the top
  for (let sw = -4; sw < 12; sw++) {
    const x0 = sw * 220, x1 = x0 + 220;
    c.strokeStyle = CO.silver; c.lineWidth = 3; c.beginPath(); c.moveTo(x0, 90); c.quadraticCurveTo((x0 + x1) / 2, 150, x1, 90); c.stroke();
    for (let k = 1; k < 6; k++) { const u = k / 6, bx = lerp(x0, x1, u), by = (1 - u) * (1 - u) * 90 + 2 * u * (1 - u) * 150 + u * u * 90 + 8; c.fillStyle = [CO.blue, CO.white, CO.mid, CO.silver, CO.blue][k % 5]; c.beginPath(); c.arc(bx, by, 6, 0, TAU); c.fill(); }
  }
  // window (snowy night) on the right for the workshop, on the left for the lounge
  const wx = variant === 0 ? 1260 : 330, wy = 230, ww = 330, wh = 300;
  c.fillStyle = CO.silver; c.fillRect(wx - 14, wy - 14, ww + 28, wh + 28);
  g = c.createLinearGradient(0, wy, 0, wy + wh); g.addColorStop(0, shade(CO.primary, 0.45)); g.addColorStop(0.7, CO.primary); g.addColorStop(1, CO.mid); c.fillStyle = g; c.fillRect(wx, wy, ww, wh);
  c.fillStyle = CO.white; for (let i = 0; i < 46; i++) { c.globalAlpha = 0.35 + rnd(i) * 0.65; const r = 1.4 + rnd(i + 90) * 2.4; c.fillRect(wx + rnd(i + 30) * ww, wy + rnd(i + 60) * wh, r, r); } c.globalAlpha = 1;
  c.fillStyle = mix(CO.primary, CO.mid, 0.5); c.beginPath(); c.moveTo(wx, wy + wh); c.lineTo(wx, wy + wh - 60); c.quadraticCurveTo(wx + ww * 0.3, wy + wh - 96, wx + ww * 0.55, wy + wh - 64); c.quadraticCurveTo(wx + ww * 0.8, wy + wh - 40, wx + ww, wy + wh - 70); c.lineTo(wx + ww, wy + wh); c.closePath(); c.fill();
  c.fillStyle = CO.white; c.globalAlpha = 0.85; c.beginPath(); c.moveTo(wx, wy + wh); c.lineTo(wx, wy + wh - 28); c.quadraticCurveTo(wx + ww * 0.4, wy + wh - 52, wx + ww * 0.7, wy + wh - 24); c.lineTo(wx + ww, wy + wh - 30); c.lineTo(wx + ww, wy + wh); c.closePath(); c.fill(); c.globalAlpha = 1;
  c.fillStyle = CO.silver; c.fillRect(wx + ww / 2 - 5, wy, 10, wh); c.fillRect(wx, wy + wh / 2 - 5, ww, 10);
  if (variant === 0) {
    // toy shelf: blocks, ball, train, drum
    const sx = 300, sy = 520;
    c.fillStyle = shade(CO.primary, 0.36); c.fillRect(sx - 10, sy - 280, 560, 296); c.fillStyle = mix(CO.silver, CO.mid, 0.3); c.fillRect(sx - 14, sy + 6, 588, 12); c.fillRect(sx - 14, sy - 130, 588, 10);
    const cols = [CO.blue, CO.white, CO.mid, CO.silver];
    for (let i = 0; i < 5; i++) { c.fillStyle = cols[i % 4]; c.fillRect(sx + 14 + i * 38, sy - 40 - (i % 2) * 38, 34, 34 + (i % 2) * 38 - (i % 2) * 38); c.fillRect(sx + 14 + i * 38, sy - 34, 34, 34); }
    c.fillStyle = CO.blue; c.beginPath(); c.arc(sx + 260, sy - 20, 22, 0, TAU); c.fill(); c.strokeStyle = CO.white; c.lineWidth = 4; c.beginPath(); c.arc(sx + 260, sy - 20, 22, 0.4, 2.6); c.stroke();
    for (let k = 0; k < 3; k++) { c.fillStyle = [CO.primary, CO.mid, CO.blue][k]; c.fillRect(sx + 330 + k * 66, sy - 40, 58, 28); c.fillStyle = CO.white; c.beginPath(); c.arc(sx + 346 + k * 66, sy - 8, 8, 0, TAU); c.arc(sx + 374 + k * 66, sy - 8, 8, 0, TAU); c.fill(); }
    for (let k = 0; k < 3; k++) { c.fillStyle = cols[(k + 1) % 4]; c.beginPath(); c.arc(sx + 60 + k * 70, sy - 156, 26, 0, TAU); c.fill(); c.fillStyle = CO.primary; c.beginPath(); c.arc(sx + 52 + k * 70, sy - 164, 4, 0, TAU); c.fill(); }
    c.fillStyle = CO.silver; c.fillRect(sx + 330, sy - 192, 54, 62); c.fillStyle = CO.blue; c.fillRect(sx + 330, sy - 192, 54, 14); c.fillRect(sx + 330, sy - 146, 54, 14);
    c.fillStyle = CO.primary; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(sx + 420 + k * 36, sy - 130); c.lineTo(sx + 438 + k * 36, sy - 190); c.lineTo(sx + 456 + k * 36, sy - 130); c.closePath(); c.fill(); }
  } else {
    // Christmas tree on the right, gifts at its foot
    const tx = 1560, ty = 640;
    c.fillStyle = shade(CO.primary, 0.3); c.fillRect(tx - 12, ty - 40, 24, 46);
    for (let k = 0; k < 4; k++) { const w = 170 - k * 34, y0 = ty - 40 - k * 90; c.fillStyle = k % 2 ? shade(CO.primary, 0.62) : shade(CO.primary, 0.44); c.beginPath(); c.moveTo(tx - w, y0); c.lineTo(tx, y0 - 150); c.lineTo(tx + w, y0); c.closePath(); c.fill(); }
    c.fillStyle = YEL; c.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 9 : 20, a = -Math.PI / 2 + k * Math.PI / 5; c.lineTo(tx + Math.cos(a) * r, ty - 40 - 3 * 90 - 160 + Math.sin(a) * r); } c.closePath(); c.fill();
    for (let i = 0; i < 26; i++) { const k = (rnd(i + 5) * 3.99) | 0, w = 170 - k * 34, y0 = ty - 40 - k * 90, f = rnd(i + 70), x = tx + (rnd(i + 30) - 0.5) * 2 * w * (1 - f * 0.9), y = y0 - f * 140 + 10; c.fillStyle = [CO.white, CO.blue, CO.silver][i % 3]; c.beginPath(); c.arc(x, y, 5, 0, TAU); c.fill(); }
    const gifts = [[tx - 150, 38, 40, CO.blue], [tx + 90, 46, 34, CO.silver], [tx - 80, 30, 26, CO.mid]];
    for (const [gx, gw, gh, col] of gifts) { c.fillStyle = col; c.fillRect(gx, ty + 6 - gh + 10, gw, gh); c.fillStyle = CO.white; c.fillRect(gx + gw / 2 - 3, ty + 16 - gh, 6, gh); c.fillRect(gx, ty + 6 + 4 - gh / 2, gw, 5); }
  }
  // floor
  g = c.createLinearGradient(0, WALL_B, 0, WALL_B + 700); g.addColorStop(0, mix(CO.silver, CO.mid, 0.55)); g.addColorStop(1, mix(CO.silver, CO.mid, 0.2)); c.fillStyle = g; c.fillRect(X0, WALL_B, X1 - X0, 4000);
  c.fillStyle = CO.primary; c.globalAlpha = 0.5; c.fillRect(X0, WALL_B - 6, X1 - X0, 8); c.globalAlpha = 0.1; for (let i = 1; i < 14; i++) c.fillRect(X0, WALL_B + 8 + i * i * 2.3, X1 - X0, 2); c.globalAlpha = 1;
  c.fillStyle = CO.blue; c.globalAlpha = 0.2; c.beginPath(); c.ellipse(cx, GEO.NEAR + 56, 620, 110, 0, 0, TAU); c.fill(); c.globalAlpha = 0.5; c.strokeStyle = CO.white; c.lineWidth = 3; c.stroke(); c.globalAlpha = 1;
  // pendant lamp (cord + shade); the light comes from lampLight() each frame
  c.strokeStyle = CO.silver; c.lineWidth = 3; c.beginPath(); c.moveTo(cx, -3000); c.lineTo(cx, 430); c.stroke();
  c.fillStyle = CO.mid; c.beginPath(); c.moveTo(cx - 54, 480); c.lineTo(cx - 20, 424); c.lineTo(cx + 20, 424); c.lineTo(cx + 54, 480); c.closePath(); c.fill(); c.fillStyle = CO.silver; c.fillRect(cx - 58, 478, 116, 6);
}
/** the one bright element: soft light cone from the lamp onto the table, with a slow breathing (period 4 s divides the loops) */
export function lampLight(ctx, T) {
  const cx = GEO.CX, k = 0.9 + 0.1 * Math.sin(TAU * T / 4);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(0, 484, 0, GEO.NEAR + 20); g.addColorStop(0, `rgba(255,236,170,${0.2 * k})`); g.addColorStop(1, 'rgba(255,236,170,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - 50, 484); ctx.lineTo(cx + 50, 484); ctx.lineTo(cx + 470, GEO.NEAR + 20); ctx.lineTo(cx - 470, GEO.NEAR + 20); ctx.closePath(); ctx.fill();
  putGlow(ctx, YEL, cx, 484, 90, 0.55 * k);
  ctx.restore();
}
