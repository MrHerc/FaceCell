// Brand tokens (contract C1). Values: BRAND_SPEC.md section 6, Azercell guideline p.29-p.37.
// Static import, no DOM access at import time. css/app.css mirrors the same values as --az-* variables.

const mix = (hex, pct) => {             // pct of `hex` over white; tints are for charts and tables only (p.29)
  const n = parseInt(hex.slice(1), 16), k = pct / 100;
  const ch = (s) => Math.round(255 + (((n >> s) & 255) - 255) * k).toString(16).padStart(2, '0');
  return '#' + ch(16) + ch(8) + ch(0);
};

const PRIMARY = '#5C2483';

export const THEME = Object.freeze({
  color: Object.freeze({
    primary: PRIMARY,                    // Azercell Purple
    mid: '#7C6EB0',                      // Mid Purple
    blue: '#00B0DB',                     // Electric Blue
    silver: '#EDEDED',                   // Silver
    white: '#FFFFFF',
    hlYellow: '#EBBD00',                 // highlights: sparingly, never backgrounds (p.30)
    hlOrange: '#EA5B0C',
    hlGreen: '#BCCF00',
    tint20: mix(PRIMARY, 20),
    tint40: mix(PRIMARY, 40),
    tint60: mix(PRIMARY, 60),
    tint80: mix(PRIMARY, 80),
    ink: PRIMARY,                        // body copy is always Purple (p.35)
  }),
  font: Object.freeze({
    family: '"Lota Grotesque", Arial, sans-serif',
    regular: 400, bold: 700, black: 900, lhHead: 1.15,
  }),
  logo: Object.freeze({ src: 'assets/logo.webp', minPx: 60, clearK: 0.5 }),
  unit: (H) => H / 24,                   // grid unit = short edge / 24 (p.79)
});

// True once at least one Lota Grotesque file from fonts/lota-*.woff2 has loaded; false means Arial is in use (p.37).
// Call it after startup, never at import time.
export async function lotaLoaded() {
  if (typeof document === 'undefined' || !document.fonts) return false;
  try { await Promise.all(['400', '700', '900'].map((w) => document.fonts.load(w + ' 16px "Lota Grotesque"'))); } catch (e) { /* missing file */ }
  for (const f of document.fonts) if (f.family.replace(/"/g, '') === 'Lota Grotesque' && f.status === 'loaded') return true;
  return false;
}
