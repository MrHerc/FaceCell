// Scene `yolka` (45 s, <= 1.5 ms): the decorated tree centred on a Purple night ground, lights in palette (accents 1 in 6), star, gifts, snow.
import { buildPlaza } from '../../assets/plaza/plaza_shapes.js';
import { mk, g2, CO, isCalm, clampDt, rasterLayer, freeRaster, makeSnow, updateSnow, drawSnow, drawTreeLights, makeSkyGrad, makeStars, sstep } from './plaza_parts.js';

export default function yolka(shared) {
  const rand = shared.rand, tree = buildPlaza().layers.tree;
  let W = 0, H = 0, S = 1, rt = null, rBg = null, grad = null, stars = null, snow = null, st = 0, built = false, ts = 1;
  const build = (w, h) => {
    freeRaster(rt); W = w; H = h; S = h / 1080; ts = (h * 0.74) / tree.h;      // tree height = 74 % of the screen
    rt = rasterLayer(tree, ts * 1.0); stars = makeStars(rand); snow = snow || makeSnow(120, rand);
    freeRaster(rBg); rBg = mk(W, H); const c = g2(rBg);
    c.fillStyle = makeSkyGrad(c, H); c.fillRect(0, 0, W, H);
    c.setTransform(S, 0, 0, S, (W - 1920 * S) / 2, 0); c.fillStyle = CO.white; c.globalAlpha = 0.7; c.fill(stars); c.globalAlpha = 1; c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = CO.mid; c.fillRect(0, H * 0.9, W, H * 0.1);                    // ground: Silver snow bank over a Mid Purple strip
    c.fillStyle = CO.silver; c.beginPath(); c.moveTo(0, H); c.lineTo(0, H * 0.93); c.quadraticCurveTo(W * 0.5, H * 0.87, W, H * 0.93); c.lineTo(W, H); c.closePath(); c.fill();
    built = true;
  };
  return {
    name: 'yolka', duration: 45000, warm: 0,
    init(ctx, w, h) { st = 0; build(w, h); },
    resize(w, h) { build(w, h); },
    update(dtRaw) { const dt = clampDt(dtRaw * 1000); st += dt; if (!isCalm()) updateSnow(snow, dt, st); },
    draw(ctx) {
      if (!built) return;
      const calm = isCalm();
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(rBg, 0, 0);                  // sky, stars, ground: one cached opaque layer, blitted 1:1
      // tree: slow push-in 1.00 -> 1.04 (calm: none)
      const z = calm ? 1 : 1 + 0.04 * sstep(0, 45, st), tw = tree.w * ts, th = tree.h * ts, bx = W / 2, by = H * 0.935;
      ctx.translate(bx, by); ctx.scale(z, z); ctx.drawImage(rt, -tw / 2, -th, tw, th);
      ctx.save(); ctx.translate(-tw / 2, -th); ctx.scale(ts, ts); drawTreeLights(ctx, tree.lights, st, calm, 6 * S / ts);   // fix2 N13: 12 px lights at 1080p ctx.restore();
      ctx.setTransform(S, 0, 0, S, (W - 1920 * S) / 2, 0);
      if (!calm) drawSnow(ctx, snow, 0, 1000);
      ctx.restore();
    },
    dispose() { freeRaster(rt); freeRaster(rBg); rt = rBg = null; built = false; },
  };
}
