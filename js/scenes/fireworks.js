// Scene 2: Baku skyline fireworks (Flame Towers, Maiden Tower), reflections on the bay, 2027 countdown.
import { TAU, FONT, mk, g2, freeCanvas, glowSprite, makeClock } from './util.js';
import { createCity } from './skyline.js';
import { createFW, PAL, T_PEONY, T_WILLOW, T_CRACKLE, T_RING } from './fw.js';

export default function create(shared) {
  const L = shared.pool.lease('fireworks', 480);
  const rand = shared.rand, clock = makeClock(shared.target);
  let W = 0, H = 0, S = 1, city = null, fw = null, flashSpr = null, next = 0.4, cyc = 0, fontL = '', fontB = '';
  const types = [T_PEONY, T_WILLOW, T_CRACKLE, T_PEONY, T_RING, T_WILLOW, T_CRACKLE];
  const hues = [0, 1, 2, 3, 5, 6, 7, 8, 10, 11, 4, 9];   // 12 palette entries, the two highlights (4 yellow, 9 orange) once each

  function build(w, h) {
    free(); W = w; H = h; S = h / 1080;
    city = createCity(W, H, S, rand); fw = createFW(L, S, rand);
    flashSpr = glowSprite(64, 255, 255, 255, 0.6);
    fontL = '600 ' + Math.round(34 * S) + 'px ' + FONT; fontB = '800 ' + Math.round(86 * S) + 'px ' + FONT;
  }
  function free() { if (city) city.dispose(); if (fw) fw.dispose(); freeCanvas(flashSpr); city = fw = flashSpr = null; }
  function launch() {
    const type = types[cyc % types.length], hue = hues[(cyc * 3 + (rand() * 3 | 0)) % hues.length]; cyc++;
    const x = W * (0.12 + rand() * 0.76);
    // re-review R5: bursts below the countdown digits (y > 0.32 H), so no spark sits between the words and the numbers
    fw.launch(x, type, hue, H * (0.33 + rand() * 0.14), city.waterY - 2 * S, 1.0);
    if (rand() < 0.3) fw.launch(x + (rand() - 0.5) * W * 0.25, types[(cyc + 2) % types.length], hues[(cyc * 5) % hues.length], H * (0.34 + rand() * 0.12), city.waterY - 2 * S, 1.15);
  }

  return {
    name: 'fireworks', warm: 5,
    init(ctx, w, h) { build(w, h); L.clear(); },
    resize(w, h) { build(w, h); L.clear(); },
    update(dt, now) {
      clock.tick(now);
      next -= dt; if (next <= 0) { launch(); next = 0.55 + rand() * 0.9; }
      fw.update(dt);
    },
    draw(ctx) {
      city.drawBg(ctx);
      city.drawLive(ctx, shared.time.t);
      // sky tint from the latest burst
      if (fw.flash > 0.02) { const c = PAL[fw.flashHue | 0]; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fw.flash * 0.22; ctx.drawImage(flashSpr, 0, 0, W, city.waterY); ctx.restore(); }
      fw.draw(ctx, city.waterY, 1);
      // countdown
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.shadowColor = 'rgba(0,0,0,0)';
      if (shared.fontsReady()) {
        ctx.font = fontL; ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fillText(clock.done ? 'Yeni iliniz mübarək' : '2027-yə qalan vaxt', W / 2, H * 0.105);
        ctx.font = fontB; ctx.fillStyle = '#ffffff';
        ctx.fillText(clock.line, W / 2, H * 0.105 + 98 * S);
      }
      ctx.restore();
    },
    dispose() { free(); L.clear(); },
  };
}
