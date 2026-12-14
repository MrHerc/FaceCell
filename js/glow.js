// v3.3 C1: warm golden halo over a sparse-hair / bald head + a short caption. Feature module, registered through features.js.
// Input per track: sparseHair 0..1 (tracker.estimate: forehead colour equals the hairline strip). Fires when it stays >= cfg.glow.thr for
// cfg.glow.holdMs (and the head is not turned away), shows cfg.glow.showMs, then at most once per track per cfg.glow.perTrackMs.
// The halo is drawn in onBefore (UNDER the costume layer). The caption is drawn in onFrame, above the painted costume box.
// shortcut: the per-track memory is keyed by track id; a person who leaves and returns gets a new id and can be greeted again.
import { CFG, FLAGS } from './config.js';
import { registerFeature } from './features.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Pure state machine (unit-tested in node). update(tracks, now) keeps `active` = { id -> { t0 } } for glows that are showing now. */
export class GlowState {
  constructor(cfg) { this.cfg = cfg; this.cand = new Map(); this.last = new Map(); this.active = new Map(); this.fired = 0; }
  update(tracks, now) {
    const c = this.cfg, seen = new Set();
    for (const t of tracks) {
      seen.add(t.id);
      const ok = t.sparseHair != null && t.sparseHair >= c.thr && Math.abs(t.yaw || 0) <= c.maxYaw && t.state !== 'LEAVE';
      if (!ok) { this.cand.delete(t.id); continue; }
      if (!this.cand.has(t.id)) this.cand.set(t.id, now);
      const lastAt = this.last.get(t.id);
      if (!this.active.has(t.id) && now - this.cand.get(t.id) >= c.holdMs && (lastAt === undefined || now - lastAt >= c.perTrackMs)) {
        this.active.set(t.id, { t0: now }); this.last.set(t.id, now); this.fired++;
      }
    }
    for (const id of [...this.cand.keys()]) if (!seen.has(id)) this.cand.delete(id);
    for (const [id, a] of this.active) if (now - a.t0 > c.showMs || !seen.has(id)) this.active.delete(id);
  }
  /** 0..1 envelope: 0.5 s fade in, hold, 0.9 s fade out */
  env(id, now) {
    const a = this.active.get(id); if (!a) return 0;
    const t = now - a.t0, S = this.cfg.showMs;
    return clamp(Math.min(t / 500, (S - t) / 900), 0, 1);
  }
}

function drawHalo(ctx, tr, e, now) {
  if (!tr.headTop || e <= 0.01) return;
  const w = tr.faceW, r = w * 0.95, tw = now / 1000;
  const cx = tr.headTop.x, cy = tr.headTop.y + w * 0.05, roll = ((tr.roll || 0) * Math.PI) / 180;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, `rgba(255,214,102,${0.55 * e})`); g.addColorStop(0.45, `rgba(255,176,40,${0.28 * e})`); g.addColorStop(1, 'rgba(255,150,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  // soft rays
  ctx.translate(cx, cy); ctx.rotate(roll + tw * 0.25);
  for (let i = 0; i < 10; i++) {
    ctx.rotate((Math.PI * 2) / 10);
    const rg = ctx.createLinearGradient(0, 0, 0, -r * 1.25);
    rg.addColorStop(0, `rgba(255,224,130,${0.22 * e})`); rg.addColorStop(1, 'rgba(255,200,80,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(-w * 0.035, 0); ctx.lineTo(w * 0.035, 0); ctx.lineTo(0, -r * 1.25); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // thin golden ring (the "crown") hovering above the head
  ctx.save(); ctx.translate(cx, cy - w * 0.18); ctx.rotate(roll);
  ctx.strokeStyle = `rgba(255,222,120,${0.85 * e})`; ctx.lineWidth = Math.max(2, w * 0.035); ctx.shadowColor = 'rgba(255,190,40,.9)'; ctx.shadowBlur = w * 0.12;
  ctx.beginPath(); ctx.ellipse(0, 0, w * 0.5, w * 0.12, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  // twinkles
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + tw * 0.6, k = 0.55 + 0.35 * Math.sin(tw * 3 + i * 2), px = cx + Math.cos(a) * r * 0.8, py = cy - w * 0.1 + Math.sin(a) * r * 0.5, s = w * 0.03 * (0.5 + k);
    ctx.fillStyle = `rgba(255,244,200,${0.8 * e * k})`; ctx.beginPath(); ctx.arc(px, py, s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawCaption(ctx, tr, e, W, H, text) {
  if (e <= 0.01) return;
  const fs = clamp(tr.faceW * 0.26, H * 0.022, H * 0.05);
  ctx.save(); ctx.font = `700 ${fs}px "Lota Grotesque", Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const tw = ctx.measureText(text).width, pw = tw + fs * 1.4, ph = fs * 1.7;
  const top = tr.bb && tr.bb[2] > tr.bb[0] ? tr.bb[1] : (tr.headTop ? tr.headTop.y - tr.faceW * 0.5 : 0);   // above the painted costume, never over it
  const cx = clamp(tr.headTop ? tr.headTop.x : W / 2, pw / 2 + 8, W - pw / 2 - 8);
  const cy = clamp(top - ph * 0.75, ph / 2 + H * 0.12, H * 0.9 - ph / 2);
  ctx.globalAlpha = e; ctx.fillStyle = 'rgba(92,36,131,.88)';
  ctx.beginPath(); ctx.roundRect(cx - pw / 2, cy - ph / 2, pw, ph, ph / 2); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,214,102,.95)'; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.fillText(text, cx, cy + fs * 0.04);
  ctx.restore();
}

let gs = null;
function cfgNow() {
  const c = { ...CFG.glow };
  if (typeof location !== 'undefined') { const v = Number(new URLSearchParams(location.search).get('glowThr')); if (Number.isFinite(v) && v > 0 && v <= 1) c.thr = v; }
  return c;
}
export function glowState() { return gs; }

registerFeature({
  id: 'baldglow',
  init() { gs = new GlowState(cfgNow()); if (typeof window !== 'undefined') window.__v33 = Object.assign(window.__v33 || {}, { glow: gs }); },   // QA handle: window.__v33.glow.fired
  onBefore(f) {
    if (!FLAGS.baldGlow || !gs) return;
    gs.update(f.tracks, f.now);
    for (const tr of f.tracks) { const e = gs.env(tr.id, f.now); if (e > 0) drawHalo(f.ctx, tr, e, f.now); }
  },
  onFrame(f) {
    if (!FLAGS.baldGlow || !gs || !gs.active.size) return;
    for (const tr of f.tracks) { const e = gs.env(tr.id, f.now); if (e > 0) drawCaption(f.ctx, tr, e, f.W, f.H, gs.cfg.caption); }
  },
});
