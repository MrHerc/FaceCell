// v3.3 C2: gesture photo. 3-2-1 on the canvas, flash, JPEG of the canvas (camera frame + costumes) saved through an <a download>,
// plus an on-screen thumbnail with the file name. Nothing leaves the browser. Cooldown between photos: cfg.gesture.cooldownMs.
// The canvas is read at the START of the frame in which the countdown ends (before the countdown text is drawn), so the file has no UI.
// shortcut: sparkles, the brand band and the greeting pill are drawn after the features hook and are not in the file.
import { CFG } from './config.js';

export const pad = (n) => String(n).padStart(2, '0');
export function photoName(d = new Date()) {
  return `yeni-il-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.jpg`;
}

/** Pure phase machine (unit-tested). phase: idle | count | flash. step(now) -> { phase, n, capture, flash } */
export class PhotoFlow {
  constructor(cfg) { this.cfg = cfg; this.phase = 'idle'; this.t0 = 0; this.until = 0; this.flashAt = 0; this.taken = 0; }
  trigger(now) {
    if (this.phase !== 'idle' || now < this.until) return false;
    this.phase = 'count'; this.t0 = now; return true;
  }
  step(now) {
    const c = this.cfg, out = { phase: this.phase, n: 0, capture: false, flash: 0 };
    if (this.phase === 'count') {
      const left = c.countdown - (now - this.t0) / 1000;
      if (left <= 0) { out.capture = true; this.phase = 'flash'; this.flashAt = now; this.until = now + c.cooldownMs; this.taken++; out.phase = 'flash'; }
      else out.n = Math.ceil(left);
    }
    if (this.phase === 'flash') { out.flash = Math.max(0, 1 - (now - this.flashAt) / 380); if (now - this.flashAt >= 380) this.phase = 'idle'; }
    return out;
  }
}

let flow = null, thumbEl = null, thumbTimer = 0, lastUrl = null, msg = '';

function showThumb(url, text) {
  if (typeof document === 'undefined') return;
  if (!thumbEl) {
    thumbEl = document.createElement('div'); thumbEl.id = 'gphoto';
    thumbEl.style.cssText = 'position:fixed;left:var(--az-margin,16px);bottom:calc(var(--az-margin,16px) + 9vh);z-index:17;width:18vw;padding:.8vh;border-radius:14px;background:rgba(92,36,131,.94);color:#fff;font:700 clamp(12px,1.6vh,22px) "Lota Grotesque",Arial,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);opacity:0;transition:opacity .35s;pointer-events:none';
    thumbEl.innerHTML = '<img alt="" style="display:block;width:100%;border-radius:8px;margin-bottom:.8vh"><span></span>';
    document.body.appendChild(thumbEl);
  }
  thumbEl.querySelector('img').src = url || ''; thumbEl.querySelector('img').style.display = url ? 'block' : 'none';
  thumbEl.querySelector('span').textContent = text; thumbEl.style.opacity = '1';
  clearTimeout(thumbTimer);
  thumbTimer = setTimeout(() => { thumbEl.style.opacity = '0'; setTimeout(() => { if (lastUrl) { URL.revokeObjectURL(lastUrl); lastUrl = null; } }, 500); }, 7000);
}

function save(canvas) {
  const name = photoName();
  try {
    canvas.toBlob((blob) => {
      if (!blob) { showThumb(null, 'Şəkil yadda saxlanmadı'); return; }
      if (lastUrl) URL.revokeObjectURL(lastUrl);
      lastUrl = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = lastUrl; a.download = name; a.style.display = 'none';
      document.body.appendChild(a); a.click(); a.remove();
      window.__lastPhoto = { name, bytes: blob.size, at: Date.now() };
      showThumb(lastUrl, `Şəkil yadda saxlandı: ${name} (Yükləmələr qovluğu)`);
    }, 'image/jpeg', 0.92);
  } catch (e) { console.warn('photo save failed', e); showThumb(null, 'Şəkil yadda saxlanmadı'); }
}

export function photoInit() { flow = new PhotoFlow(CFG.gesture); return flow; }
export function photoTrigger(now) { if (!flow) photoInit(); return flow.trigger(now); }
export function photoBusy(now) { return !!flow && (flow.phase !== 'idle' || now < flow.until); }

/** Call once per frame at the end of the frame (after the costumes). Draws the countdown and the flash. */
export function photoFrame(ctx, W, H, now) {
  if (!flow || (flow.phase === 'idle')) return;
  const s = flow.step(now);
  if (s.capture) save(ctx.canvas);
  if (s.n > 0) {
    const k = 1 - ((now - flow.t0) / 1000 % 1), size = H * (0.22 + 0.06 * k);
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = 0.55 + 0.45 * k;
    ctx.font = `900 ${size}px "Lota Grotesque",Arial,sans-serif`; ctx.lineWidth = size * 0.08; ctx.strokeStyle = 'rgba(92,36,131,.95)'; ctx.fillStyle = '#fff';
    ctx.strokeText(String(s.n), W / 2, H * 0.45); ctx.fillText(String(s.n), W / 2, H * 0.45);
    ctx.font = `700 ${H * 0.04}px "Lota Grotesque",Arial,sans-serif`; ctx.lineWidth = H * 0.008; ctx.strokeText('Gülümsə!', W / 2, H * 0.45 + size * 0.7); ctx.fillText('Gülümsə!', W / 2, H * 0.45 + size * 0.7);
    ctx.restore();
  }
  if (s.flash > 0) { ctx.save(); ctx.globalAlpha = s.flash * 0.9; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
}
