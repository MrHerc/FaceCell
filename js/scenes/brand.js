// Brand colours for the idle scenes (P3a). Every colour is THEME or a mix/shade of THEME: no hex literals in scene art.
// Skies run Purple -> Mid Purple -> Blue tints (PLAN_v3 section 2); highlights (yellow, orange, green) are accents only.
import { THEME } from '../theme.js';

export const C = THEME.color;
export const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const h2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
/** `t` of `b` over `a`. */
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + h2(x[0] + (y[0] - x[0]) * t) + h2(x[1] + (y[1] - x[1]) * t) + h2(x[2] + (y[2] - x[2]) * t); };
/** Darker shade of a token (toward black). k = 1 keeps the colour. */
export const shade = (hex, k) => mix('#000000', hex, k);
/** rgba() string of a token. */
export const rgba = (hex, a) => { const c = rgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; };

// Tone helpers: a brand token at a chosen lightness (0 black .. 1 white), so legacy art keeps its light/dark structure
// while the hue comes from the brand. lum is perceived lightness (0.2126 R + 0.7152 G + 0.0722 B) / 255.
const lumOf = (hex) => { const c = rgb(hex); return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; };
const toneCache = new Map();                                          // draw code may call bt() per frame: no new strings after the first call
export const bt = (token, lum) => {
  const key = token + lum;
  let v = toneCache.get(key);
  if (v) return v;
  const l0 = lumOf(token);
  v = lum <= l0 ? mix('#000000', token, l0 > 0 ? lum / l0 : 0) : mix(token, '#FFFFFF', (lum - l0) / (1 - l0));
  toneCache.set(key, v); return v;
};
const rgbaCache = new Map();
export const bta = (token, lum, a) => {
  const key = token + lum + '|' + a;
  let v = rgbaCache.get(key);
  if (!v) { v = rgba(bt(token, lum), a); rgbaCache.set(key, v); }
  return v;
};
export const btr = (token, lum) => rgb(bt(token, lum));              // [r,g,b] for glowSprite(d, ...btr(...), core)

export const N = {
  deep: shade(C.primary, 0.42),            // top of night skies
  dusk: shade(C.primary, 0.8),
  silhouette: shade(C.primary, 0.3),
  silhouette2: shade(C.primary, 0.45),
  horizon: mix(C.mid, C.white, 0.55),      // light edge of a sky
  haze: mix(C.blue, C.white, 0.45),
  moon: mix(C.silver, C.white, 0.6),
  star: [C.white, C.white, C.white, C.silver, mix(C.blue, C.white, 0.6)],
};
/** Night sky stops for vgrad over [0, 1]: Purple -> Mid -> light horizon. */
export const SKY = [0, N.deep, 0.4, C.primary, 0.78, C.mid, 1, N.horizon];

// Firework palette: [r,g,b] (fw.js glow sprites) in brand colours. Highlights: 2 of 12 entries (<= 1 in 6).
export const FW_PAL = [
  rgb(C.blue), rgb(mix(C.mid, C.white, 0.35)), rgb(C.white), rgb(mix(C.blue, C.white, 0.5)),
  rgb(C.hlYellow), rgb(C.silver), rgb(mix(C.primary, C.white, 0.35)), rgb(C.blue),
  rgb(C.white), rgb(C.hlOrange), rgb(mix(C.mid, C.white, 0.6)), rgb(C.silver),
];
