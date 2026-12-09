// Helpers for vignette modules (optional). Pure functions, no DOM.

// Fit a base design (bw x bh) into rect {w,h} with ONE uniform factor, so aspect never distorts.
//   mode 'contain' (default): whole design visible, bars on the long side. 'cover': fills the rect, design edges may be cut.
// Returns { s, ox, oy }: use g.translate(ox, oy); g.scale(s, s) and draw in base units. ox/oy are integers.
export function fit(rect, bw, bh, mode = 'contain') {
  const sx = rect.w / bw, sy = rect.h / bh;
  const s = mode === 'cover' ? Math.max(sx, sy) : Math.min(sx, sy);
  return { s, ox: Math.round((rect.w - bw * s) / 2), oy: Math.round((rect.h - bh * s) / 2) };
}

// Snap a coordinate to the device pixel grid (use for static edges, never for moving things).
export const snap = (v, dpr = 1) => Math.round(v * dpr) / dpr;

// Loop helper: 0..1 repeating ramp for period p seconds.
export const phase = (t, p) => (((t / p) % 1) + 1) % 1;
