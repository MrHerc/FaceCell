// Scene `dominoElves` (v3.3 S3): two elves play domino in the workshop. NOT in the idle rotation; reachable only with ?scene=dominoElves&idle=1.
// Story (loop 24 s): the elves chat and start, six turns, the right elf lays the last tile and cheers, the left elf groans, then both laugh and
// slap hands over the table. The tiles hop back to their places while the elves tidy up with sweeping hands, then they chat again.
// At T = 0 and T = 24 the table is set and both elves chat: the loop closes without a jump.
// Layer order: room raster (toy shelf, window, garland), bodies, table top, tiles, table cloth, arms, lamp light (the one bright element).
import { CO, TAU, clamp01, lerp, sstep, bump, freeCanvas, defineScene, backRaster, figure, dimsOf, dropFor } from './v33kit.js';
import { GEO, buildTiles, tileById, addKey, playTile, tileState, tileScreen, drawTile, drawTable, paintRoom, lampLight, tableRest, setHand, pose } from './domino_core.js';

const LOOP = 24, CALM_T = 12.6, SC = 1.6;
const LX = GEO.CX - 200, RX = GEO.CX + 200;
const E1 = { kind: 'elf', coat: CO.mid, arm: 1.6 }, E2 = { kind: 'elf', coat: CO.blue, arm: 1.6 };
const D1 = dropFor(E1, SC, 80), D2 = dropFor(E2, SC, 80);
const mkPose = (x, drop) => ({ x, y: GEO.FEET, s: SC, flip: 1, bob: 0, lean: 0, drop, alpha: 1, wk: 0, ph: 0, mouth: 0, brow: 0, eyes: 0, lookx: 0, blush: 0, lx: undefined, ly: undefined, rx: undefined, ry: undefined, lwx: 0, lwy: 0, rwx: 0, rwy: 0 });
const a = mkPose(LX, D1), b = mkPose(RX, D2);
a.slot = 0; b.slot = 1;                           // face swap slots (left elf, right elf)
const VALS = [6, 2, 2, 5, 0, 3, 1, 1];
const MOVES = [[-1, 'L1', 2.2], [1, 'R1', 3.9], [-1, 'L2', 5.6], [1, 'R2', 7.3], [-1, 'L3', 9.0], [1, 'R3', 10.7]];
const HOP0 = 15.0;
export function buildGame() {
  const tiles = buildTiles({ vals: VALS, leftover: [[3, 3], [4, 6]] });
  for (const [, id, t0] of MOVES) playTile(tileById(tiles, id), t0 + 0.35, t0 + 1.0, 44);
  tiles.forEach((t, k) => {                         // after the game every tile hops home, one after the other
    const e = t.keys[t.keys.length - 1], h = t.home;
    addKey(t, HOP0 + k * 0.4, e.x, e.y, e.rot, e.up, 0); addKey(t, HOP0 + k * 0.4 + 0.7, h.x, h.y, h.rot, h.up, 30);
  });
  return tiles;
}
const TILES = buildGame();
const _p = [0, 0], _q = [0, 0], _r = [0, 0];
const err = { v: 0 };

function create() {
  let back = null;
  const dbg = { handErr: 0, rasters: 0 };

  function elf(P, o, side, T) {          // side -1 = left elf (plays with the right hand), +1 = right elf (plays with the left hand)
    const D = dimsOf(P), sy = -D.h + 40, bwH = D.bw * 0.5, hy = -D.h + 18 + o.drop, mine = -side;   // hand side used for play
    let act = 0, watch = 0;
    for (const [who, , t0] of MOVES) {
      if (who === side) act = Math.max(act, bump(T, t0, t0 + 0.35, t0 + 1.0, t0 + 1.35));
      else watch = Math.max(watch, bump(T, t0 + 0.2, t0 + 0.5, t0 + 1.1, t0 + 1.4));
    }
    const hf = bump(T, 13.5, 13.9, 14.5, 14.9);               // hands slap over the table
    o.x = (side < 0 ? LX : RX) - side * (14 * act + 50 * hf);   // lean toward the middle while placing and for the slap
    o.bob = 0; o.mouth = 0; o.brow = 0; o.eyes = 0; o.blush = 0; o.lookx = -side * 0.8; o.lx = o.ly = o.rx = o.ry = undefined;
    tableRest(P, o, -1, _p); tableRest(P, o, 1, _q);
    o.lx = _p[0]; o.ly = _p[1]; o.rx = _q[0]; o.ry = _q[1];
    // chat: mouths move in turns (period 1.5 s, 24 / 1.5 = 16); the quiet one nods
    const talk = Math.sin(TAU * T / 1.5 + (side < 0 ? 0 : Math.PI));
    o.mouth = talk > 0.2 ? 3 : 0; o.bob = -1.5 * Math.max(0, -talk);
    for (const [who, id, t0] of MOVES) {
      if (who !== side) continue;
      const w = bump(T, t0, t0 + 0.35, t0 + 1.0, t0 + 1.35);
      if (w > 0.001) { tileScreen(tileById(TILES, id), T, 0, _r); setHand(P, o, mine, _r[0], _r[1], w, err); o.lookx = -side * 0.25; o.mouth = w > 0.5 ? 3 : 0; }
    }
    if (watch > 0.01) { pose(o, mine, lerp(mine < 0 ? o.lx : o.rx, mine * 8, watch), lerp(mine < 0 ? o.ly : o.ry, hy + 16, watch)); o.mouth = 0; o.eyes = 0; }  // hand on the chin
    const win = side > 0, ch = bump(T, 11.9, 12.3, 14.3, 14.8), gro = bump(T, 12.0, 12.4, 13.2, 13.6);
    if (win && ch > 0.01) {
      const s = Math.sin(TAU * T / 0.5);
      pose(o, -1, lerp(o.lx, -(bwH + 16), ch), lerp(o.ly, sy - 40 + 8 * s, ch)); pose(o, 1, lerp(o.rx, bwH + 16, ch), lerp(o.ry, sy - 40 - 8 * s, ch));
      o.mouth = 3; o.brow = 1; o.bob -= 14 * Math.abs(s) * ch; o.blush = ch;
    }
    if (!win && gro > 0.01) {
      pose(o, -1, lerp(o.lx, -12, gro), lerp(o.ly, hy - 10, gro)); pose(o, 1, lerp(o.rx, 12, gro), lerp(o.ry, hy - 10, gro));
      o.mouth = 2; o.eyes = 1; o.brow = 1; o.bob += 3 * gro * Math.sin(TAU * T * 4);
    }
    if (hf > 0.01) {
      setHand(P, o, mine, GEO.CX + side * 14, GEO.TYC - 100 - 6 * Math.sin(TAU * T / 0.5), hf, err); o.mouth = 3; o.lookx = -side * 0.5; o.eyes = 0; o.blush = Math.max(o.blush, hf);
    }
    const lf = bump(T, 14.7, 15.1, 16.4, 16.9);
    if (lf > 0.01) { const s = Math.abs(Math.sin(TAU * T * 3)); o.eyes = 1; o.mouth = 3; o.bob -= 4 * s * lf; o.blush = Math.max(o.blush, lf); pose(o, side, lerp(side < 0 ? o.lx : o.rx, side * (bwH + 2), lf), lerp(side < 0 ? o.ly : o.ry, sy + 48, lf)); }
    const tidy = bump(T, 15.4, 15.8, 18.4, 18.9);               // sweeping hands while the tiles hop home
    if (tidy > 0.01) { setHand(P, o, mine, GEO.CX + side * 110 + 40 * Math.sin(TAU * (T - 15.4) / 0.8), GEO.TYC + 6, tidy, err); o.mouth = 3; o.lookx = -side * 0.3; }
    // wave hello at the start (left elf only), after the long chat
    if (side < 0) { const wv = bump(T, 0.3, 0.7, 1.6, 2.0); if (wv > 0.01) { pose(o, -1, lerp(o.lx, -(bwH + 18), wv), lerp(o.ly, sy - 18 + 12 * Math.sin(TAU * T / 0.5), wv)); o.mouth = 3; } }
  }

  return defineScene({
    name: 'dominoElves', loop: LOOP, calmT: CALM_T,
    build(L, d) { back = backRaster(L, (c) => paintRoom(c, 0)); d.rasters = 1; },
    free() { freeCanvas(back); back = null; },
    compute(T, L, d) { err.v = 0; elf(E1, a, -1, T); elf(E2, b, 1, T); d.handErr = err.v; d.tilesUp = TILES.filter((t) => tileState(t, T).up).length; },
    draw(ctx, L, d) {
      ctx.drawImage(back, 0, 0); L.world(ctx);
      const T = d.T;
      figure(ctx, E1, a, 1); figure(ctx, E2, b, 1);
      drawTable(ctx, 0, 0);
      for (const t of TILES) drawTile(ctx, t, tileState(t, T), 0);
      drawTable(ctx, 0, 1);
      figure(ctx, E1, a, 2); figure(ctx, E2, b, 2);
      lampLight(ctx, T);
    },
    debug: dbg,
  });
}
export default function dominoElves(shared) { return create()(shared); }
