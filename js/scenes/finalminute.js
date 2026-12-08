// Special scene 8: FINAL MINUTE (23:59:00 to 00:01:00 +04:00). Giant countdown, firework finale, "2027" burst at 0.
// State is derived from `now` every frame (no edge events): a stalled frame across midnight still shows 2027.
import { TAU, FONT, mk, g2, freeCanvas, glowSprite, vgrad, makeClock, smooth } from './util.js';
import { createCity } from './skyline.js';
import { createFW, T_PEONY, T_WILLOW, T_CRACKLE, T_RING } from './fw.js';
import { C, bt, bta, btr } from './brand.js';

export default function create(shared) {
  const L = shared.pool.lease('finalMinute', 520);
  const rand = shared.rand, clock = makeClock(shared.target);
  let digCv = null, yrCv = null, digStr = '', yrBaked = false;
  let W = 0, H = 0, S = 1, city = null, fw = null, glow = null, grad = null, ov = false, built = false, next = 0.5, cyc = 0, volley = false, remMs = 60000;
  let fBig = '', fCap = '', fYear = '', fSmall = '', fOv = '';
  const types = [T_PEONY, T_RING, T_WILLOW, T_CRACKLE, T_PEONY, T_RING];
  const hues = [0, 1, 2, 3, 5, 6, 7, 8, 10, 11, 4, 9];

  function build(w, h) {
    free(); W = w; H = h; S = h / 1080;
    fw = createFW(L, S, rand);
    glow = glowSprite(256, ...btr(C.mid, 0.54), 0.9);
    fBig = '800 ' + Math.round(560 * S) + 'px ' + FONT; fCap = '600 ' + Math.round(38 * S) + 'px ' + FONT;
    fYear = '900 ' + Math.round(430 * S) + 'px ' + FONT; fSmall = '700 ' + Math.round(74 * S) + 'px ' + FONT; fOv = '800 ' + Math.round(150 * S) + 'px ' + FONT;
    // baked text bitmaps: the heavy stroked glyphs are rendered once (digits: once per second) and then only blitted
    digCv = mk(Math.round(H * 0.95), Math.round(H * 0.8)); yrCv = mk(Math.round(H * 1.3), Math.round(H * 0.66)); digStr = '';
    yrBaked = false;
    built = true;
  }
  function bakeText(cv, str, font, lw) {
    const x = g2(cv), w = cv.width, h = cv.height;
    x.clearRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = font; x.lineJoin = 'round';
    x.lineWidth = lw * S; x.strokeStyle = bta(C.primary, 0.15, 0.6); x.strokeText(str, w / 2, h / 2);
    const g = x.createLinearGradient(0, h * 0.2, 0, h * 0.8); g.addColorStop(0, C.white); g.addColorStop(0.5, bt(C.mid, 0.94)); g.addColorStop(1, bt(C.mid, 0.8));
    x.fillStyle = g; x.fillText(str, w / 2, h / 2);
  }
  function ensureCity() { if (!city) city = createCity(W, H, S, rand); }
  function free() { if (city) city.dispose(); if (fw) fw.dispose(); freeCanvas(glow); freeCanvas(digCv); freeCanvas(yrCv); digCv = yrCv = null; city = fw = glow = grad = null; built = false; }
  function launch(ground) {
    const type = types[cyc % types.length], hue = hues[(cyc * 3 + (rand() * 4 | 0)) % hues.length]; cyc++;
    fw.launch(W * (0.08 + rand() * 0.84), type, hue, H * (ov ? 0.15 + rand() * 0.45 : 0.1 + rand() * 0.3), ground, 0.9 + rand() * 0.3);
  }

  return {
    name: 'finalMinute', warm: 0,
    init(ctx, w, h) { build(w, h); L.clear(); },
    resize(w, h) { const o = !!city; build(w, h); L.clear(); if (o) ensureCity(); },
    setOverlay(v) { ov = !!v; },
    update(dt, now) {
      clock.tick(now); remMs = clock.remMs;
      const ground = ov ? H * 0.99 : (city ? city.waterY - 2 * S : H * 0.7);
      const age = -remMs / 1000; // seconds since midnight (negative before)
      // finale: launch rate rises toward 0, peaks after 0
      let gap = remMs > 0 ? 0.35 + (Math.min(remMs, 60000) / 60000) * 1.1 : age < 25 ? 0.22 : 0.6;
      if (remMs > 0 && remMs < 10000) gap = 0.3;
      next -= dt;
      if (next <= 0) { launch(ground); if (remMs <= 12000 && rand() < 0.5) launch(ground); next = gap * (0.7 + rand() * 0.6); }
      if (remMs <= 0 && remMs > -8000 && !volley) { volley = true; for (let k = 0; k < 7; k++) launch(ground); }
      if (remMs > 0) volley = false;
      fw.update(dt);
    },
    draw(ctx) {
      if (!built) return;
      ensureCity();
      const t = shared.time.t, now = shared.time.now();
      city.drawBg(ctx); city.drawLive(ctx, t);
      if (fw.flash > 0.02) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fw.flash * 0.18; ctx.fillStyle = bt(C.mid, 0.69); ctx.fillRect(0, 0, W, city.waterY); ctx.restore(); }
      fw.draw(ctx, city.waterY, 1);
      if (!shared.fontsReady()) return;
      if (!yrBaked) { yrBaked = true; bakeText(yrCv, '2027', fYear, 16); }
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const cx = W / 2, cy = H * 0.47, rem = remMs;
      if (rem > 0) {
        const frac = (rem % 1000) / 1000, pul = Math.pow(frac, 5);
        // ring
        ctx.lineCap = 'round'; ctx.lineWidth = 12 * S; ctx.strokeStyle = bta(C.white, 1.0, 0.25); ctx.beginPath(); ctx.arc(cx, cy, H * 0.3, 0, TAU); ctx.stroke();
        ctx.strokeStyle = bt(C.hlYellow, 0.83); ctx.beginPath(); ctx.arc(cx, cy, H * 0.3, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, rem / 60000)); ctx.stroke();
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 + 0.35 * pul; const gd = H * 1.05; ctx.drawImage(glow, cx - gd / 2, cy - gd / 2, gd, gd); ctx.restore();
        ctx.translate(cx, cy); const sc = 1 + 0.07 * pul; ctx.scale(sc, sc);
        if (digStr !== clock.big) { digStr = clock.big; bakeText(digCv, digStr, fBig, 14); }
        ctx.drawImage(digCv, -digCv.width / 2, -digCv.height / 2);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.font = fCap; ctx.fillStyle = bta(C.white, 1.0, 0.92); ctx.fillText('2027-yə qalan saniyə', cx, H * 0.1);
      } else {
        const age = -rem / 1000, k = smooth(age / 0.9);
        const sc = 0.15 + 0.85 * k + 0.16 * Math.sin(Math.min(1, age / 1.1) * Math.PI) * (1 - k * 0.4);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.6 * (age < 4 ? 1 : 0.7); const gd = H * (1.2 + 0.2 * Math.sin(t * 2)); ctx.drawImage(glow, cx - gd / 2, cy - gd / 2, gd, gd);
        if (age < 2.4) { // shock ring
          ctx.globalAlpha = 0.7 * (1 - age / 2.4); ctx.strokeStyle = bt(C.hlYellow, 0.92); ctx.lineWidth = 16 * S * (1 - age / 2.4) + 2; ctx.beginPath(); ctx.arc(cx, cy, age * H * 0.62, 0, TAU); ctx.stroke();
        }
        ctx.restore();
        ctx.translate(cx, cy); ctx.scale(sc, sc);
        ctx.drawImage(yrCv, -yrCv.width / 2, -yrCv.height / 2);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.font = fSmall; ctx.fillStyle = C.white; ctx.globalAlpha = smooth((age - 0.6) / 0.8); ctx.fillText('Yeni iliniz mübarək!', cx, H * 0.72);
      }
      ctx.restore();
    },
    /** top-centre countdown over the live video, with fireworks outside the face ovals (manager clips) */
    drawOverlay(ctx, a) {
      if (!built || !shared.fontsReady()) return;
      fw.draw(ctx, 0, 0.6 * a);
      ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      const rem = remMs;
      if (rem > 0) {
        const pul = Math.pow((rem % 1000) / 1000, 5);
        ctx.font = fCap; ctx.lineWidth = 8 * S; ctx.strokeStyle = bta(C.primary, 0.14, 0.6); ctx.strokeText('2027-yə qalan saniyə', W / 2, H * 0.045); ctx.fillStyle = C.white; ctx.fillText('2027-yə qalan saniyə', W / 2, H * 0.045);
        ctx.translate(W / 2, H * 0.13); const sc = 1 + 0.08 * pul; ctx.scale(sc, sc); ctx.font = fOv;
        ctx.lineWidth = 12 * S; ctx.strokeStyle = bta(C.primary, 0.14, 0.65); ctx.strokeText(clock.big, 0, 0); ctx.fillStyle = C.white; ctx.fillText(clock.big, 0, 0);
      } else {
        const age = -rem / 1000, sc = 0.3 + 0.7 * smooth(age / 0.8);
        ctx.translate(W / 2, H * 0.12); ctx.scale(sc, sc); ctx.font = fOv; ctx.lineWidth = 12 * S; ctx.strokeStyle = bta(C.primary, 0.14, 0.65); ctx.strokeText('2027', 0, 0); ctx.fillStyle = bt(C.hlYellow, 0.92); ctx.fillText('2027', 0, 0);
      }
      ctx.restore();
    },
    dispose() { free(); L.clear(); },
  };
}
