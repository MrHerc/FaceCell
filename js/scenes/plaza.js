// Scenes `plaza` (short, 25 s, in rotation) and `plazaFull` (special for the -60..+60 s New Year window, D9).
// Flat-vector illustration of the building, 8 original figures, purple Santa on a sleigh pulled by 8 drones, the owner's clip.
// Layer order (back to front): sky, skyline, drones+sleigh BEHIND, [fireworks], facade, lit panes, reflections, canopy lights,
// door glow, tree, figures + clip, steps/road, sleigh IN FRONT (full only), snow, HUD digits. One lit element at a time.
import { THEME } from '../theme.js';
import { buildPlaza, TREE_POS, GROUND } from '../../assets/plaza/plaza_shapes.js';
import {
  CO, FONT, clampDt, isCalm, sstep, rasterLayer, rasterBack, freeRaster, paintLogo, makeStars, makeSkyGrad, makeFigures, updateFigure, drawFigure, resetJump,
  SLEIGH, drawSleighGroup, bakeBiq, makeSnow, updateSnow, drawSnow, makeFW, fwLaunch, fwUpdate, fwDraw, fwCount, fwColor, drawTreeLights, freeCanvas, mk as mkCanvas,
} from './plaza_parts.js';

const TAU = Math.PI * 2;
const ASSET = (p) => new URL('../../assets/' + p, import.meta.url).href;
const CASCADE_STEP = 0.3, PANE_STEP = 0.035, RISE = 0.12;
const ZF = { sky: 0.3, skyline: 0.5, building: 1, front: 1.15 };      // M28 parallax factors
const q = () => (typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams());

function create(shared, full) {
  const rand = shared.rand, clockTarget = shared.target;
  const lay = buildPlaza().layers;
  const B = lay.building;
  let W = 0, H = 0, S = 1, ox = 0, rs = 1, built = false, ov = false, gen = 0;
  let rSkyline = null, rBuilding = null, rFront = null, rTree = null, skyGrad = null, stars = null, glassPath = null, logoDone = false;
  let figs = null, snow = null, fw = null, biq = null, biqImg = null, logoImg = null;
  const FLOORS_N = 12;
  const hudCv = [null, null], hudKey = ['', ''];
  function bakeHud(slot, text, font, color, px) {
    const key = text + '|' + font + '|' + color + '|' + H;
    if (hudKey[slot] === key) return hudCv[slot];
    const m = mkCanvas(1, 1).getContext('2d'); m.font = font;
    const w = Math.ceil(m.measureText(text).width) + 8, h = Math.ceil(px * 1.35) + 8;
    if (!hudCv[slot]) hudCv[slot] = mkCanvas(w, h); else { hudCv[slot].width = w; hudCv[slot].height = h; }
    const c = hudCv[slot].getContext('2d'); c.font = font; c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(text, w / 2, px * 0.95 + 4);
    hudKey[slot] = key; return hudCv[slot];
  }
  let litBaked = false;
  let st = 0, tc = -99, k = 0, fwNext = 0.2, fwN = 0, jumpDone = false, clockSec = 99, digitT = 9;
  let clip = null, clipMode = 'billboard', clipReady = false, clipPlaying = false, clipDead = false, clipLoad = 0;
  const dur = full ? 120 : 25;
  const dbg = { name: full ? 'plazaFull' : 'plaza', lit: 0, sleigh: 'none', sleighX: 0, sleighY: 0, fw: 0, bursts: 0, rasters: 0, refl: 0, clip: 'none', figs: 0, digits: '', headline: 0, tc: 0, st: 0 };

  function build(w, h) {
    free(); W = w; H = h; S = h / 1080; ox = (W - 1920 * S) / 2; rs = S;
    stars = makeStars(rand);
    rSkyline = rasterBack(W, H, S, ox, lay.skyline, stars); rBuilding = rasterLayer(B, rs); rFront = rasterLayer(lay.front, rs); rTree = rasterLayer(lay.tree, rs);
    dbg.rasters = 4; logoDone = false; litBaked = false;
    const my = ++gen;
    logoImg = new Image(); logoImg.onload = () => { if (my !== gen || !rBuilding) return; paintLogo(rBuilding, B, rs, B.logoSlot, logoImg); logoDone = true; };
    logoImg.src = ASSET('logo.webp');
    biqImg = new Image(); biqImg.onload = () => { if (my !== gen) return; biq = bakeBiq(biqImg, SLEIGH.logoW * 1.3 * S * 1.1 * 1.5); };
    biqImg.src = ASSET('plaza/biq_white.svg');
    glassPath = new Path2D(B.glass.join(''));
    built = true;
  }
  function free() {
    gen++;
    freeRaster(rSkyline); freeRaster(rBuilding); freeRaster(rFront); freeRaster(rTree); freeCanvas(biq);
    rSkyline = rBuilding = rFront = rTree = biq = skyGrad = null; built = false; dbg.rasters = 0;
    if (logoImg) { logoImg.onload = null; logoImg = null; } if (biqImg) { biqImg.onload = null; biqImg = null; }
  }

  // ------------------------------------------------------------ clip (cutout default; ?clip=billboard|0)
  // fix2 N1: the cutout is the PRE-CUT sprite sheet (assets/plaza/clip/clipcut.webp, tools/precut_clip.mjs): no video, no runtime
  // segmenter, no GPU dependency. rc1 root cause of the reviewer's billboard: the cutout needed the segmenter that app.js pre-warms at
  // boot; a scene started without that pre-warm (scene lab, or the warm-up not finished) fell back to the billboard and never swapped.
  // Automatic fallback is now NOTHING (the man fades in when the sheet has decoded); the billboard is only the explicit ?clip=billboard.
  async function startClip(mode) {
    const my = ++clipLoad; clipReady = false; clipPlaying = false;
    try {
      const mod = await import('../../assets/plaza/clip/clipkey.js');
      if (clipDead || my !== clipLoad) return;
      const th = { purple: CO.primary, mid: CO.mid, blue: CO.blue, silver: CO.silver, white: CO.white };
      const L = mode === 'billboard' ? mod.createClipLayer({ src: ASSET('plaza/clip/clip.mp4'), mode, theme: th }) : mod.createSpriteClip({ calm: isCalm() });
      await L.ready;
      if (clipDead || my !== clipLoad) { L.dispose(); return; }
      if (clip) clip.dispose();
      clip = L; clipMode = mode === 'billboard' ? 'billboard' : 'cutout'; clipReady = true; dbg.clip = clipMode;
    } catch (e) { if (!clipDead && my === clipLoad) dbg.clip = 'failed'; }     // never an automatic billboard
  }
  // clip man (world px, 1080p world): feet on the employees' ground line, standing height 142 px (the employees are 118-132 px plus
  // hats), feet centred at x 1140: between the last employee (x <= 1009), the right P sign (1034-1066) and the tree (x >= 1250).
  const CLIP_CX = 1140, CLIP_MAN_H = 142;
  // billboard box (explicit ?clip=billboard only)
  const CLIP_H = 142, CLIP_W = Math.round(142 * 240 / 190), CLIP_X = CLIP_CX - Math.round(CLIP_W / 2);

  // ------------------------------------------------------------ timeline helpers
  const lerp = (a, b, t) => a + (b - a) * t;
  const SL = { m: 0, u: 0 };
  function sleighState() {      // -> {m: 0 none | 1 behind | 2 front, u}; calm: none (parked sleigh is drawn separately)
    SL.m = 0; SL.u = 0;
    if (isCalm()) return SL;
    if (full) {
      if (tc >= -45 && tc < -31) { SL.m = 1; SL.u = (tc + 45) / 14; } else if (tc >= 5 && tc < 20) { SL.m = 2; SL.u = (tc - 5) / 15; }
    } else if (st >= 6 && st < 20) { SL.m = 1; SL.u = (st - 6) / 14; }
    return SL;
  }
  function reflU() { const a = full ? tc + 27 : st - 21; return a >= 0 && a < 2.5 ? a / 2.5 : -1; }

  function setZ(ctx, f) {
    const z = 1 + k * f, ax = W / 2, ay = H * 0.92;
    ctx.setTransform(S * z, 0, 0, S * z, ax + (ox - ax) * z, ay * (1 - z));
  }

  return {
    name: full ? 'plazaFull' : 'plaza', duration: full ? undefined : 25000, warm: 0, debug: dbg,
    init(ctx, w, h) {
      clipDead = false; build(w, h);
      figs = makeFigures(rand); snow = makeSnow(150, rand); fw = makeFW(); st = 0; jumpDone = false;
      const mode = q().get('clip');
      if (mode !== '0') startClip(mode === 'billboard' ? 'billboard' : 'cutout');
      if (typeof globalThis !== 'undefined') globalThis.__plaza = dbg;
    },
    resize(w, h) { build(w, h); },
    setOverlay(v) { ov = !!v; if (ov && clip && clipPlaying) { clip.pause(); clipPlaying = false; } },
    update(dtRaw, now) {
      const dt = clampDt(dtRaw * 1000), calm = isCalm();
      st += dt; dbg.st = st;
      if (full) { tc = (now - clockTarget) / 1000; dbg.tc = tc; }
      { const s0 = sleighState(); dbg.sleigh = s0.m === 1 ? 'behind' : s0.m === 2 ? 'front' : calm ? 'parked' : 'none'; }
      k = calm ? 0 : 0.06 * sstep(0, dur, st);
      // fireworks (full only): 00:00..+4 heavy, +21..+60 gentle; never while the sleigh passes in front, never in calm (settled frame)
      if (full && !calm) {
        fwUpdate(fw, dt, S);
        let want = 0;
        if (tc >= 0 && tc < 3.8) want = 0.38; else if (tc >= 21 && tc < 58) want = 1.8;
        if (want > 0) {
          fwNext -= dt;
          if (fwNext <= 0) {
            const col = fwColor(fwN++), side = ov ? rand() * 1920 : (rand() < 0.5 ? 120 + rand() * 280 : 1140 + rand() * 640);
            fwLaunch(fw, side, ov ? 1080 : 700, 1080 * (0.36 + rand() * 0.14), col);
            fwNext = want * (0.7 + rand() * 0.6);
          }
        }
        dbg.fw = fwCount(fw); dbg.bursts = fw.bursts;
      }
      if (ov) return;
      // figures
      const jumpNow = full && tc >= 0 && tc < 1.5 && !jumpDone;
      for (let i = 0; i < figs.length; i++) updateFigure(figs[i], dt, rand, calm, jumpNow);
      if (jumpNow) jumpDone = true;
      if (full && tc < 0) { jumpDone = false; for (const f of figs) resetJump(f); }
      if (!calm) updateSnow(snow, dt, st);
      dbg.arm = figs[0].ang.x; dbg.k = k; dbg.snow = calm ? 0 : 1; let jy = 0; for (let i = 0; i < figs.length; i++) if (figs[i].jy.x < jy) jy = figs[i].jy.x; dbg.jy = jy;
      // clip: run only while this scene is active (updated), not in overlay mode, not calm; governor >= 2 -> billboard
      if (clipReady) {
        if (!calm && !clipPlaying) { clip.play(); clipPlaying = true; }
        else if (calm && clipPlaying) { clip.pause(); clipPlaying = false; }
      }
    },
    draw(ctx) {
      if (!built) return;
      const calm = isCalm(), sl = sleighState();
      dbg.sleigh = sl.m === 1 ? 'behind' : sl.m === 2 ? 'front' : calm ? 'parked' : 'none';
      ctx.save();
      // 1-2 sky + stars + skyline: one cached opaque full-frame layer blitted 1:1; parallax = slow upward shift only (no scaling, 0.5 ms)
      const backDy = -k * 60 * S;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(rSkyline, 0, backDy);
      // 3 drones + sleigh BEHIND the building (parked in calm)
      ctx.setTransform(S, 0, 0, S, ox, backDy);
      if (calm) {      // parked sleigh only; every flying pass is drawn in front of the facade (step 9b)
        dbg.sleighX = 1240; dbg.sleighY = 250;
        drawSleighGroup(ctx, 1240, 250, 0.9, 0, st, biq);
      }
      // 4 fireworks live in the sky behind the facade (full only)
      if (full && !ov && !calm) { ctx.setTransform(S, 0, 0, S, ox, backDy); fwDraw(fw, ctx, 0.95, S); }
      // 5 facade
      setZ(ctx, ZF.building); ctx.drawImage(rBuilding, B.x, B.y, B.w, B.h);
      // 6 lit panes (cascade bottom -> top, then steady); calm = all lit
      // once the cascade is done the lit state is final: bake it into the facade raster and stop drawing 144 rects per frame
      const P = B.panes; let lit = 0;
      if (litBaked) lit = P.length;
      else {
        const cascadeDone = calm || st > (FLOORS_N - 1) * CASCADE_STEP + 11 * PANE_STEP + RISE + 0.05;
        const paint = (c, dx, dy, sc, alphaOf) => {
          for (let i = 0; i < P.length; i++) {
            const p = P[i], a = alphaOf(p); if (a <= 0) continue; if (a >= 1) lit++;
            const warm = (p.f * 5 + p.n * 3) % 7 === 0;
            c.globalAlpha = a * (warm ? 0.6 : 0.42); c.fillStyle = warm ? CO.yellow : CO.white; c.fillRect(p.x, p.y, p.w, p.h);
          }
          c.globalAlpha = 1;
        };
        if (cascadeDone) {
          const bc = rBuilding.getContext('2d'); bc.save(); bc.setTransform(rs, 0, 0, rs, -B.x * rs, -B.y * rs); paint(bc, 0, 0, 1, () => 1); bc.restore(); litBaked = true;
          ctx.drawImage(rBuilding, B.x, B.y, B.w, B.h);          // redraw the facade with the lit panes in
        } else paint(ctx, 0, 0, 1, (p) => sstep(0, RISE, st - (p.f * CASCADE_STEP + p.n * PANE_STEP)));
      }
      dbg.lit = lit;
      // 7 reflections: 2.5 s diagonal band clipped to the glass, alpha <= 0.12, after the cascade and outside the sleigh pass
      const ru = calm ? -1 : reflU(); dbg.refl = ru;
      if (ru >= 0) {
        ctx.save(); ctx.clip(glassPath);
        const c = lerp(380, 1140, ru), env = Math.sin(ru * Math.PI);
        ctx.fillStyle = CO.white;
        for (let j = 0; j < 3; j++) { const w = 150 - j * 50; ctx.globalAlpha = 0.04 * env; ctx.beginPath(); ctx.moveTo(c - w + 120, 240); ctx.lineTo(c + w + 120, 240); ctx.lineTo(c + w - 120, 800); ctx.lineTo(c - w - 120, 800); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      }
      // 8 canopy lights (0.4 Hz twinkle, static in calm) and 9 door glow (breathes +-8 %)
      const cl = B.canopyLights;
      for (let i = 0; i < cl.length; i++) {
        const tw = calm ? 0.85 : 0.6 + 0.35 * Math.sin(TAU * 0.4 * st + i * 0.9);
        ctx.globalAlpha = tw; ctx.fillStyle = i % 3 === 1 ? CO.blue : CO.white; ctx.beginPath(); ctx.arc(cl[i][0], cl[i][1], 2.6, 0, TAU); ctx.fill();
      }
      const gl = calm ? 1 : 1 + 0.08 * Math.sin(TAU * 0.4 * st), dd = B.door;
      ctx.fillStyle = CO.white;
      for (let j = 0; j < 3; j++) { ctx.globalAlpha = 0.07 * gl; const e = 8 + j * 9; ctx.fillRect(dd.x - e, dd.y + 8 - e, dd.w + 2 * e, dd.h - 8 + e); }
      ctx.globalAlpha = 1;
      // 9b sleigh + drones IN FRONT of the facade for the whole pass (all passes, short and full); still behind tree, figures, clip, HUD
      if (sl.m !== 0) {
        setZ(ctx, ZF.front);
        // fix2 N3: flight line 380 while Santa passes the roof sign (his hat stays below the sign, y > 205), then climbs smoothly to 290 (v3.3 R3; was 330)
        // before the tree, so the runner (y + 104 * 1.3) stays <= 470 over the tree and never touches the lit star (top y 565)
        // v3.3 I3 (R3): climb 50 -> 90 px, so the sleigh clears the building corner at x 1060-1080 by 40 px more (y 290 there)
        const x = lerp(-800, 2300, sl.u), ph = TAU * 0.3 * st, y = 380 - 90 * sstep(760, 1060, x) + 2.4 * Math.sin(ph);
        dbg.sleighX = x; dbg.sleighY = y;
        drawSleighGroup(ctx, x, y, 1.3, 0.03 * Math.cos(ph), st, biq);
      }
      // 10 tree
      setZ(ctx, ZF.front);
      ctx.drawImage(rTree, TREE_POS.x, TREE_POS.y, lay.tree.w, lay.tree.h);
      ctx.save(); ctx.translate(TREE_POS.x, TREE_POS.y); drawTreeLights(ctx, lay.tree.lights, st, calm, 2.6); ctx.restore();
      // 11 figures + clip. Owner ruling: the clip man stands right next to the tree on its LEFT (the right side runs into the
      // logo-pill lane), feet on the figures' ground line, box CLIP_H tall so his head height matches the employees (118-132 world px),
      // between the last figure (x <= 1009) and the tree (x >= 1250); nothing is drawn over him except the steps/road strip below the feet.
      for (let i = 0; i < figs.length; i++) drawFigure(ctx, figs[i], GROUND + 2);
      if (clipReady && clip) {
        if (clip.kind === 'sprite') { clip.draw(ctx, CLIP_CX, GROUND + 2, CLIP_MAN_H, performance.now()); dbg.clipBox = clip.box(CLIP_CX, GROUND + 2, CLIP_MAN_H); dbg.clipAlpha = clip.stats.alpha; dbg.clipFrame = clip.stats.frame; }
        else { clip.draw(ctx, CLIP_X, GROUND + 2 - CLIP_H, CLIP_W, CLIP_H, performance.now()); dbg.clipBox = [CLIP_X, GROUND + 2 - CLIP_H, CLIP_W, CLIP_H]; }
        dbg.clip = clipMode;
      }
      // 12 steps / road / hedges / P signs
      setZ(ctx, ZF.front); ctx.drawImage(rFront, lay.front.x, lay.front.y, lay.front.w, lay.front.h);
      // 13 snow (none in calm, D13), then the roof sign re-blitted from the facade raster so no flake lands on the logo (review M1, p.27)
      if (!calm) {
        setZ(ctx, ZF.front); drawSnow(ctx, snow, 0, 905);
        const L = B.logoSlot, m = L.h * 0.5; setZ(ctx, ZF.building);
        ctx.drawImage(rBuilding, (L.x - m - B.x) * rs, (L.y - m - B.y) * rs, (L.w + 2 * m) * rs, (L.h + 2 * m) * rs, L.x - m, L.y - m, L.w + 2 * m, L.h + 2 * m);
      }
      // 15 HUD digits (full only)
      if (full && !ov) { ctx.setTransform(1, 0, 0, 1, 0, 0); this.hud(ctx, false, 1); }
      ctx.restore();
    },
    /** top-centre countdown readout; over live video it gets a white pill (legible on any picture) */
    hud(ctx, pill, a, safeTop = 0) {
      if (!full || !(tc > -61)) return;
      const calm = isCalm(), cx = W / 2, post = tc >= 0;
      const num = post ? '2027' : '' + Math.max(0, Math.ceil(-tc));
      const frac = post ? 1 : 1 - ((-tc) % 1), pulse = calm || post ? 1 : 1 + 0.06 * (1 - sstep(0, 0.3, frac));
      dbg.digits = num;
      ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      // both rows stay above the roof line (world y < 140) so words never sit on the drawing: row 1 caption or headline, row 2 digits
      // review B1: one row whose top sits 1.2 grid units below the edge (out of the frame-bulb lane) and whose baseline stays above
      // the roof line: caption/headline left, digits right, centred together
      const unit = H / 24, fs = Math.round(H * 0.066), r1 = Math.round(H * 0.034);
      // fix2 N16: over live video the pill row starts below the HUD pills (chip / greeting), so the two never share a pixel
      const row = Math.round(Math.max(1.2 * unit, pill ? safeTop + 0.5 * unit + fs * 0.1 : 0) + fs * 0.95);
      const txt1 = post ? 'Yeni iliniz mübarək!' : '2027-yə qalan saniyə';
      // text is baked once per string and colour (digits: once per second); each frame is two drawImage calls
      const col = pill ? CO.primary : CO.white;
      const c1 = bakeHud(0, txt1, `${THEME.font.bold} ${r1}px ${FONT}`, col, r1), c2 = bakeHud(1, num, `${THEME.font.black} ${fs}px ${FONT}`, col, fs);
      const nw = c2.width - 8, tw = c1.width - 8;
      const ha = post ? (calm ? 1 : sstep(0, 0.12, tc)) : 1; dbg.headline = post ? ha : 0;
      const gap = fs * 0.4, total = tw + gap + nw, x1 = cx - total / 2, xd = x1 + tw + gap + nw / 2;
      if (pill) { const pw = total + 48 * S, ph = fs * 1.35; ctx.fillStyle = CO.white; ctx.beginPath(); ctx.roundRect(cx - pw / 2, row - fs * 1.05, pw, ph, ph / 2); ctx.fill(); }
      dbg.hudBox = [Math.round(cx - total / 2 - (pill ? 24 * S : 0)), Math.round(row - fs * 1.05), Math.round(total + (pill ? 48 * S : 0)), Math.round(fs * 1.35)];   // QA (N16)
      ctx.globalAlpha = a * ha; ctx.drawImage(c1, x1 - 4, row - r1 * 0.95 - 4);
      ctx.globalAlpha = a; ctx.save(); ctx.translate(xd, row); ctx.scale(pulse, pulse); ctx.drawImage(c2, -c2.width / 2, -fs * 0.95 - 4); ctx.restore();
      ctx.restore();
    },
    /** specials over live video: digits pill + fireworks, off the face ovals (manager clips) */
    drawOverlay(ctx, a, safeTop = 0) {
      if (!built || !full) return;
      ctx.save();
      ctx.setTransform(S, 0, 0, S, ox, 0); if (!isCalm()) fwDraw(fw, ctx, 0.9 * a, S);
      ctx.setTransform(1, 0, 0, 1, 0, 0); this.hud(ctx, true, a, safeTop);
      ctx.restore();
    },
    dispose() {
      clipDead = true; clipLoad++; clipReady = false;
      if (clip) { clip.dispose(); clip = null; }
      free(); freeCanvas(hudCv[0]); freeCanvas(hudCv[1]); hudCv[0] = hudCv[1] = null; hudKey[0] = hudKey[1] = '';
      if (globalThis.__plaza === dbg) globalThis.__plaza = null;
    },
  };
}
export default function plaza(shared) { return create(shared, false); }
export function plazaFull(shared) { return create(shared, true); }
