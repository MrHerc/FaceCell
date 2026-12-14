// Scene `dominoSnow` (v3.3 S3): Santa and the Snow Maiden play domino. NOT in the idle rotation; reachable only with ?scene=dominoSnow&idle=1.
// Story (loop 24 s): Santa walks in from the left and sits at the table, they play six turns, the Snow Maiden lays the last tile.
// Santa is shocked, then angry, slams his hand on the table (tiles jump and scatter), stands up and storms off to the left with steam from his head.
// The Snow Maiden is startled, watches him go, shrugs and giggles, then the tiles hop back to their places while she waits for him again.
// At T = 0 and T = 24 Santa is outside the frame and the table is set: the loop closes without a jump.
// Layer order: room raster, bodies (behind the table), table top, tiles, table cloth, arms, steam, lamp light (the one bright element).
import { CO, TAU, clamp01, lerp, sstep, bump, freeCanvas, defineScene, backRaster, figure, dimsOf, dropFor, shoulderWorld, armLen } from './v33kit.js';
import { GEO, buildTiles, tileById, addKey, playTile, tileState, tileScreen, drawTile, drawTable, paintRoom, lampLight, tableRest, setHand, pose } from './domino_core.js';

const LOOP = 24, CALM_T = 13.4, SC = 1.7, TS = 14.9;
const SX = GEO.CX - 200, MX = GEO.CX + 200;
const SANTA = { kind: 'santa', arm: 1.6 }, MAID = { kind: 'maiden', arm: 1.6 };
const DS = dropFor(SANTA, SC, 80), DM = dropFor(MAID, SC, 80);
const mkPose = (x, drop) => ({ x, y: GEO.FEET, s: SC, flip: 1, bob: 0, lean: 0, drop, alpha: 1, wk: 0, ph: 0, mouth: 0, brow: 0, eyes: 0, lookx: 0, blush: 0, lx: undefined, ly: undefined, rx: undefined, ry: undefined, lwx: 0, lwy: 0, rwx: 0, rwy: 0 });
const so = mkPose(SX, DS), mo = mkPose(MX, DM);
so.slot = 0; mo.slot = 1;                         // face swap slots (Santa, Snow Maiden)
const VALS = [3, 5, 5, 2, 1, 4, 6, 6];
// moves: [player (-1 Santa, +1 Maiden), tile id, start]: hand goes to the stock at start, the tile leaves at +0.35, lands at +1.0, hand is back at +1.35
const MOVES = [[-1, 'L1', 3.2], [1, 'R1', 4.9], [-1, 'L2', 6.6], [1, 'R2', 8.3], [-1, 'L3', 10.0], [1, 'R3', 11.7]];
const WIN_AT = 12.7;
const SCATTER = [[-180, -50], [-135, 50], [-90, -50], [-45, 50], [0, -50], [45, 50], [90, -50], [135, 50], [180, -50]];   // two rows, clear of the stock columns and the centre row

export function buildGame() {
  const tiles = buildTiles({ vals: VALS, leftover: [[0, 1], [4, 4]] });
  for (const [, id, t0] of MOVES) playTile(tileById(tiles, id), t0 + 0.35, t0 + 1.0, 44);
  tiles.forEach((t, k) => {                         // slam: every tile jumps and lands scattered; later every tile hops home
    const e = t.keys[t.keys.length - 1], home = t.home, sc = SCATTER[(k * 4) % SCATTER.length];
    addKey(t, TS, e.x, e.y, e.rot, e.up, 0);
    addKey(t, TS + 0.9, sc[0], sc[1], ((k * 37) % 11 - 5) * 0.11, 1, 70 + (k % 3) * 22);
    addKey(t, 18.4 + k * 0.28, sc[0], sc[1], ((k * 37) % 11 - 5) * 0.11, 1, 0);
    addKey(t, 18.4 + k * 0.28 + 0.7, home.x, home.y, home.rot, home.up, 28);
  });
  return tiles;
}
export const jolt = (T) => (T > TS && T < TS + 0.6 ? 7 * Math.sin((T - TS) * TAU * 3.5) * Math.exp(-(T - TS) * 8) : 0);
const TILES = buildGame();
const _p = [0, 0], _q = [0, 0], _r = [0, 0];
const err = { v: 0 };

function create() {
  let back = null, XL = -200;
  const dbg = { handErr: 0, jolt: 0, santaX: 0, steam: 0, rasters: 0 };

  function santaPose(T) {
    const o = so, D = dimsOf(SANTA), sy = -D.h + 40, bwH = D.bw * 0.5;
    const walkIn = clamp01(T / 2.6);
    o.x = T < 15.5 ? lerp(XL, SX, sstep(0, 1, walkIn)) : lerp(SX, XL, sstep(15.5, 17.9, T));
    const moving = T < 2.6 || T > 15.56, out = T > 17.9;     // after 17.9 he is outside the frame, in the pose he walks in with
    o.wk = moving ? 1 : 0; o.ph = o.x * 0.075; o.bob = moving ? -3 * Math.abs(Math.sin(o.ph)) : 0;
    const seated = sstep(2.5, 3.1, T) * (1 - sstep(15.1, 15.5, T));
    o.drop = DS * seated;
    o.mouth = 0; o.brow = 0; o.eyes = 0; o.blush = 0; o.lookx = 0; o.lx = o.ly = o.rx = o.ry = undefined;
    // lean in over the active tile
    let act = 0, think = 0;
    for (const [who, , t0] of MOVES) { const w = bump(T, t0, t0 + 0.35, t0 + 1.0, t0 + 1.35); if (who < 0) act = Math.max(act, w); else think = Math.max(think, bump(T, t0 + 0.3, t0 + 0.6, t0 + 1.0, t0 + 1.4)); }
    const slamW = sstep(14.8, 14.9, T) * (1 - sstep(15.2, 15.6, T));
    o.x += 12 * act + 24 * slamW;
    // hands: rest on the table while seated, hang while walking
    tableRest(SANTA, o, -1, _p); tableRest(SANTA, o, 1, _q);
    const hangY = sy + o.drop + 2 * 30 * 1.6 - 4;
    o.lx = lerp(-(bwH + 3), _p[0], seated); o.ly = lerp(hangY, _p[1], seated); o.rx = lerp(bwH + 3, _q[0], seated); o.ry = lerp(hangY, _q[1], seated);
    if (moving && T > 15 && !out) { const a = Math.sin(o.ph); o.lx = -(bwH + 8); o.rx = bwH + 8; o.ly = hangY - 18 + 10 * a; o.ry = hangY - 18 - 10 * a; }
    if (moving && (T < 3 || out)) { const a = Math.sin(o.ph); o.lx = -(bwH + 3); o.rx = bwH + 3; o.ly = hangY + 6 * a; o.ry = hangY - 6 * a; o.mouth = 3; o.lookx = 0.5; }
    // think: left hand strokes the beard while the Maiden plays
    if (think > 0.01) { pose(o, -1, lerp(o.lx, -5, think), lerp(o.ly, -D.h + 36 + o.drop + 6 * Math.sin(TAU * T / 0.5), think)); o.lookx = 0.7; }
    for (const [who, id, t0] of MOVES) {
      if (who > 0) continue;
      const w = bump(T, t0, t0 + 0.35, t0 + 1.0, t0 + 1.35);
      if (w > 0.001) { tileScreen(tileById(TILES, id), T, jolt(T), _r); setHand(SANTA, o, 1, _r[0], _r[1], w, err); o.lookx = 0.2; o.mouth = 3 * (w > 0.5 ? 1 : 0); }
    }
    const win = bump(T, 12.9, 13.1, 13.5, 13.7), anger = sstep(13.6, 14.2, T) * (1 - sstep(15.3, 15.7, T));
    if (win > 0.01) { o.eyes = 2; o.mouth = 1; o.brow = 1; o.bob -= 5 * win; }
    if (anger > 0.01) {
      o.brow = -1; o.mouth = 2; o.blush = anger; o.eyes = 0; o.bob += -1.5 * anger * Math.abs(Math.sin(TAU * T * 8));
      pose(o, -1, o.lx, lerp(o.ly, _p[1] - 14, anger));
      const rise = sstep(14.1, 14.7, T) * (1 - sstep(15.2, 15.6, T));
      setHand(SANTA, o, 1, o.x + bwH * SC + 24, o.y - 250, rise * (1 - slamW));
      setHand(SANTA, o, 1, GEO.CX - 50, GEO.TYC + jolt(T), slamW, err);
    }
    if (T > 15.56 && !out) { o.brow = -1; o.mouth = 2; o.blush = 1; }
    dbg.santaX = o.x;
  }

  function maidPose(T) {
    const o = mo, D = dimsOf(MAID), sy = -D.h + 40, bwH = D.bw * 0.5, hy = -D.h + 18 + o.drop;
    o.x = MX; o.bob = 0; o.mouth = 0; o.brow = 0; o.eyes = 0; o.blush = 0; o.lookx = 0; o.lx = o.ly = o.rx = o.ry = undefined; o.drop = DM;
    tableRest(MAID, o, -1, _p); tableRest(MAID, o, 1, _q);
    o.lx = _p[0]; o.ly = _p[1]; o.rx = _q[0]; o.ry = _q[1];
    let act = 0, watch = 0;
    for (const [who, , t0] of MOVES) { const w = bump(T, t0, t0 + 0.35, t0 + 1.0, t0 + 1.35); if (who > 0) act = Math.max(act, w); else watch = Math.max(watch, bump(T, t0 + 0.2, t0 + 0.5, t0 + 1.1, t0 + 1.4)); }
    o.x -= 12 * act;
    // waiting (start and end of the loop): cheek on the left hand, looks left, taps the fingers; waves at Santa when he comes in
    const wait = (1 - sstep(1.2, 1.7, T)) + sstep(21.2, 21.8, T);
    if (wait > 0.01) {
      const w = clamp01(wait), tap = 0.5 + 0.5 * Math.sin(TAU * T / 1.5);
      pose(o, -1, lerp(o.lx, -9, w), lerp(o.ly, hy + 16 + 1.5 * tap, w)); o.lookx = -0.9 * w; o.mouth = 0;
      pose(o, 1, lerp(o.rx, _q[0], w), lerp(o.ry, _q[1] - 4 * tap, w));
    }
    const wave = bump(T, 1.5, 1.9, 2.5, 2.9);
    if (wave > 0.01) { pose(o, 1, lerp(o.rx, bwH + 20, wave), lerp(o.ry, sy - 24 + 12 * Math.sin(TAU * T / 0.5), wave)); o.mouth = 3; o.lookx = -0.9; }
    if (watch > 0.01) o.lookx = -0.4 * watch;
    for (const [who, id, t0] of MOVES) {
      if (who < 0) continue;
      const w = bump(T, t0, t0 + 0.35, t0 + 1.0, t0 + 1.35);
      if (w > 0.001) { tileScreen(tileById(TILES, id), T, jolt(T), _r); setHand(MAID, o, -1, _r[0], _r[1], w, err); o.lookx = -0.2; o.mouth = (w > 0.5 ? 3 : 0); }
    }
    const cheer = bump(T, 12.8, 13.2, 14.5, 14.85);                // she has won
    if (cheer > 0.01) {
      const b = Math.sin(TAU * T / 0.5);
      pose(o, -1, lerp(o.lx, -(bwH + 18), cheer), lerp(o.ly, sy - 40 + 6 * b, cheer)); pose(o, 1, lerp(o.rx, bwH + 18, cheer), lerp(o.ry, sy - 40 - 6 * b, cheer));
      o.mouth = 3; o.brow = 1; o.lookx = -0.6; o.bob -= 14 * Math.abs(b) * cheer; o.blush = cheer * 0.7;
    }
    const startle = bump(T, 14.85, 15.0, 16.0, 16.7);              // Santa slams the table
    if (startle > 0.01) {
      o.eyes = 2; o.mouth = 1; o.brow = 1; o.lookx = -0.9; o.x += 14 * startle; o.bob -= 8 * startle * (1 - sstep(15.0, 15.4, T));
      pose(o, -1, lerp(o.lx, -12, startle), lerp(o.ly, hy + 18, startle)); pose(o, 1, lerp(o.rx, 12, startle), lerp(o.ry, hy + 18, startle));
    }
    const away = bump(T, 15.8, 16.4, 17.0, 17.4);                  // watches him leave, then shrugs
    if (away > 0.01) { o.lookx = -1; o.brow = 1; }
    const shrug = bump(T, 16.9, 17.4, 18.0, 18.5);
    if (shrug > 0.01) { pose(o, -1, lerp(o.lx, -(bwH + 34), shrug), lerp(o.ly, sy + 40, shrug)); pose(o, 1, lerp(o.rx, bwH + 34, shrug), lerp(o.ry, sy + 40, shrug)); o.brow = 1; o.mouth = 0; o.bob -= 4 * shrug; o.lookx = -0.5; }
    const giggle = bump(T, 18.0, 18.4, 19.4, 19.9);
    if (giggle > 0.01) { const b = Math.abs(Math.sin(TAU * T * 3)); pose(o, 1, lerp(o.rx, 6, giggle), lerp(o.ry, hy + 14, giggle)); o.eyes = 1; o.mouth = 3; o.bob -= 3 * b * giggle; o.blush = giggle; o.lookx = 0; }
    // tidy-up gesture while the tiles hop home
    const tidy = bump(T, 18.8, 19.2, 20.6, 21.1);
    if (tidy > 0.01) { setHand(MAID, o, -1, MX - 70 + 40 * Math.sin(TAU * (T - 18.8) / 0.75), GEO.TYC + 8, tidy, err); o.mouth = 3; o.eyes = 0; o.lookx = -0.3; }
  }

  function steam(ctx, T) {
    const a = bump(T, 13.8, 14.3, 17.2, 17.9);
    if (a <= 0.003) return;
    const D = dimsOf(SANTA), hx = so.x, hy = so.y + SC * (-D.h + 18 + so.drop) + 0;
    ctx.fillStyle = CO.white;
    for (let k = 0; k < 6; k++) {
      const ph = (T * 1.6 + k / 6) % 1, side = k % 2 ? 1 : -1;
      ctx.globalAlpha = 0.7 * a * (1 - ph) * Math.min(1, ph * 6); ctx.beginPath(); ctx.arc(hx + side * (30 + 6 * Math.sin(ph * 6 + k)), hy - 34 - ph * 70, 6 + ph * 12, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  return defineScene({
    name: 'dominoSnow', loop: LOOP, calmT: CALM_T, safe: true,
    build(L, d) { XL = L.xl - 240; back = backRaster(L, (c) => paintRoom(c, 1)); d.rasters = 1; },
    free() { freeCanvas(back); back = null; },
    compute(T, L, d) {
      err.v = 0; santaPose(T); maidPose(T);
      d.handErr = err.v; d.jolt = jolt(T); d.santaX = so.x; d.tilesUp = TILES.filter((t) => tileState(t, T).up).length;
    },
    draw(ctx, L, d) {
      ctx.drawImage(back, 0, 0); L.world(ctx);
      const T = d.T, j = jolt(T);
      figure(ctx, SANTA, so, 1); figure(ctx, MAID, mo, 1);
      drawTable(ctx, j, 0);
      for (const t of TILES) drawTile(ctx, t, tileState(t, T), j);
      drawTable(ctx, j, 1);
      figure(ctx, SANTA, so, 2); figure(ctx, MAID, mo, 2);
      steam(ctx, T); lampLight(ctx, T);
    },
    debug: dbg,
  });
}
export default function dominoSnow(shared) { return create()(shared); }
