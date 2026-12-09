// Costume definitions v2 (schema: DESIGN_v2 section 3). Data only: drawing is done by W1's render.js.
// All sprites are authored in "face-plane" coordinates (assets/_src/lib.mjs) and assets/manifest.js (generated)
// gives each sprite's viewBox and scale, so `pts` below are computed exactly from the anchor names.
// Directions: "left" pieces use the subject's own left (screen-left when mirror is ON).
import { MANIFEST, PLANE } from '../assets/manifest.js';
import { ENTER_MS } from './anim.js';

const HEAD = ['leftTemple', 'rightTemple', 'headTop'];
const BODYA = ['leftShoulder', 'rightShoulder', 'chestCenter'];
const EYES = ['leftEye', 'rightEye', 'noseTip'];
const JAW = ['leftCheek', 'rightCheek', 'chin'];
const CHEEKS = ['leftCheek', 'rightCheek', 'chin'];   // not noseTip: cheeks and nose are nearly collinear (ill-conditioned fit)
const MUSTACHE = ['leftCheek', 'rightCheek', 'mouthCenter'];
const EARS = ['leftEar', 'rightEar', 'headTop'];
// Ears use a wide frontal triangle (temple, cheek, eye) instead of (ear, temple, cheek): those three lie nearly in the sagittal plane,
// so the fit explodes the ear horizontally as soon as the head turns.
const EAR_L = ['leftTemple', 'leftCheek', 'leftEye'];
const EAR_R = ['rightTemple', 'rightCheek', 'rightEye'];

// sprite pixel position of an anchor = (plane - viewBox origin) * f
function ptsFor(file, anchors) {
  const m = MANIFEST[file]; if (!m) return null;
  return anchors.map((a) => [Math.round((PLANE[a][0] - m.vb[0]) * m.f * 10) / 10, Math.round((PLANE[a][1] - m.vb[1]) * m.f * 10) / 10]);
}
function piece(id, file, anchors, o = {}) {
  const p = { id, sprite: file, anchors, pts: ptsFor(file, anchors), z: 0, visibleYaw: [-80, 80], yawFade: 15, ...o };
  if (p.enter && ENTER_MS[p.enter.type]) p.enter = { ...p.enter, duration: ENTER_MS[p.enter.type] };   // v3 M10 durations (anim.js ENTER_MS)
  return p;
}
const body = (id, file, o = {}) => piece(id, file, BODYA, { kind: 'body', z: -20, clipFace: true, visibleYaw: [-90, 90],
  sway: { k: 40, d: 7 }, enter: { type: 'rise', duration: 500 }, idle: { type: 'breathe' }, ...o });
const hat = (id, file, o = {}) => piece(id, file, HEAD, { z: 30, sway: { k: 60, d: 6 }, enter: { type: 'drop-bounce', duration: 700 }, idle: { type: 'none' }, ...o });
const BULB_ID = 'abcdef';
// v3 M12: a light piece = its bulbless base + six bulb overlays (assets/<base>-a..f.svg, same viewBox, same pts); groups twinkle in turn
const bulbs = (p, base) => [{ ...p, idle: p.kind === 'body' ? p.idle : { type: 'none' } }, ...[0, 1, 2, 3, 4, 5].map((g) =>
  ({ ...p, id: p.id + '-b' + g, sprite: `${base}-${BULB_ID[g]}.svg`, pts: p.pts, z: (p.z || 0) + 1 + g * 0.01, idle: { type: 'bulbs' + g } }))];
const face = (id, file, anchors, o = {}) => piece(id, file, anchors, { z: 12, enter: { type: 'fade', duration: 400 }, idle: { type: 'none' }, ...o });
const earL = (file, o = {}) => piece('earL', file, EAR_L, { z: -5, clipFace: true, visibleYaw: [-90, 35], enter: { type: 'fade', duration: 400 }, ...o });
const earR = (file, o = {}) => piece('earR', file, EAR_R, { z: -5, clipFace: true, visibleYaw: [-35, 90], enter: { type: 'fade', duration: 400 }, ...o });

const R_DEFAULT = { smile: 'confetti', jaw: 'hohoho', brow: 'sparkle', wink: 'star' };
const mk = (key, name, pieces, o = {}) => ({ key, name, tag: { anchor: 'chin', dy: 0.6 }, cheeks: false, pieces, leave: { type: 'fade' }, reactions: { ...R_DEFAULT }, ...o });

export const COSTUMES = [
  // 0..5: v1 order (keys 1-6)
  mk('santa', 'Şaxta baba', [
    body('coat', 'santa-coat.svg'),
    face('beard', 'santa-beard.svg', JAW, { z: 10 }),
    hat('hat', 'santa-hat.svg', { idle: { type: 'wiggle', hz: 0.45 } }),
  ]),
  mk('reindeer', 'Maral', [
    body('sweater', 'reindeer-sweater.svg'),
    face('nose', 'reindeer-nose.svg', EYES, { enter: { type: 'pop-grow', duration: 450 }, idle: { type: 'none' } }),
    hat('antlers', 'antlers.svg', { z: 25, enter: { type: 'grow', duration: 700 }, idle: { type: 'wiggle', hz: 0.5 } }),
  ], { reactions: { ...R_DEFAULT, smile: 'hearts' } }),
  mk('elf', 'Elf', [
    body('tunic', 'elf-tunic-g.svg', { enter: { type: 'puff', duration: 500 } }),
    earL('elf-ear-l.svg'), earR('elf-ear-r.svg'),
    hat('hat', 'elf-hat-g.svg', { enter: { type: 'puff', duration: 700 }, idle: { type: 'wiggle', hz: 0.6 } }),
  ], { cheeks: true }),
  mk('snowman', 'Qar adamı', [
    body('body', 'snowman-body.svg', { enter: { type: 'grow', duration: 600 } }),
    face('nose', 'carrot-nose.svg', EYES, { z: 14, enter: { type: 'pop-grow', duration: 450 } }),
    hat('hat', 'top-hat.svg', { enter: { type: 'grow', duration: 700 }, idle: { type: 'wiggle', hz: 0.4 } }),
  ], { reactions: { ...R_DEFAULT, smile: 'snow' } }),
  mk('party', '2027', [
    body('blazer', 'blazer.svg'),
    face('glasses', 'glasses-2027.svg', EYES, { z: 14, grow: 1.12, idle: { type: 'none' } }),
    hat('hat', 'party-hat.svg', { idle: { type: 'wiggle', hz: 0.55 } }),
  ]),
  mk('crown', 'Kral', [
    body('robe', 'king-robe.svg'),
    hat('crown', 'crown.svg', { idle: { type: 'wiggle', hz: 0.4 } }),
  ], { reactions: { ...R_DEFAULT, brow: 'sparkle' }, sparkles: true }),
  // 6: Günəş, v1 slot 7 (key 7, bald heuristic target). Never in the random pool.
  mk('sun', 'Günəş', [
    body('tunic', 'sun-tunic.svg', { enter: { type: 'puff', duration: 500 }, idle: { type: 'breathe' } }),
    hat('rays', 'sun-rays.svg', { z: 26, shadow: false, enter: { type: 'puff', duration: 700 }, idle: { type: 'breathe' }, sway: { k: 30, d: 5 } }),
    hat('disc', 'sun-disc.svg', { z: 30, shadow: false, enter: { type: 'puff', duration: 700 }, idle: { type: 'none' } }),
  ], { sun: true, fx: { glow: true }, reactions: { ...R_DEFAULT, smile: 'sparks' } }),
  // 7..: new looks
  mk('snowqueen', 'Qar kraliçası', [
    body('cape', 'queen-cape.svg', { enter: { type: 'fade', duration: 600 } }),
    face('frost', 'frost-cheeks.svg', CHEEKS, { z: 8, idle: { type: 'none' } }),
    hat('crown', 'ice-crown.svg', { enter: { type: 'fade', duration: 700 }, idle: { type: 'wiggle', hz: 0.4 } }),
  ], { reactions: { ...R_DEFAULT, smile: 'snow' } }),
  mk('nutcracker', 'Fındıqqıran', [
    body('jacket', 'nut-jacket.svg'),
    face('mustache', 'nut-mustache.svg', MUSTACHE, { z: 10 }),
    hat('hat', 'nut-hat.svg', { enter: { type: 'rise', duration: 700 }, sway: { k: 90, d: 9 } }),
  ]),
  mk('gingerbread', 'Zəncəfil adam', [
    body('body', 'cookie-body.svg', { enter: { type: 'pop-grow', duration: 550 }, idle: { type: 'wiggle', hz: 0.7 } }),
    face('cheeks', 'icing-cheeks.svg', CHEEKS, { z: 8 }),
    hat('hat', 'icing-hat.svg', { enter: { type: 'pop-grow', duration: 600 }, idle: { type: 'wiggle', hz: 0.7 } }),
  ], { reactions: { ...R_DEFAULT, smile: 'hearts' } }),
  mk('penguin', 'Pinqvin', [
    body('body', 'penguin-body.svg', { enter: { type: 'puff', duration: 500 }, idle: { type: 'wiggle', hz: 0.5 } }),
    hat('hood', 'penguin-hood.svg', { z: 22, enter: { type: 'puff', duration: 600 }, idle: { type: 'wiggle', hz: 0.5 } }),
    face('beak', 'penguin-beak.svg', EYES, { z: 26, enter: { type: 'pop-grow', duration: 450 } }),
  ]),
  mk('polarbear', 'Ağ ayı', [
    body('collar', 'bear-collar.svg', { enter: { type: 'grow', duration: 600 } }),
    hat('ears', 'bear-ears.svg', { z: 24, enter: { type: 'grow', duration: 600 }, idle: { type: 'breathe' } }),
    face('nose', 'bear-nose.svg', EYES, { z: 14, enter: { type: 'pop-grow', duration: 450 } }),
  ]),
  mk('tree', 'Yolka', [
    body('sash', 'garland-sash.svg', { idle: { type: 'breathe' } }),
    ...bulbs(hat('hat', 'tree-hat.svg'), 'tree-bulbs'),
  ]),
  mk('giftbox', 'Hədiyyə', [
    body('gift', 'gift-body.svg'),
    hat('hat', 'gift-hat.svg', { idle: { type: 'wiggle', hz: 0.6 } }),
  ], { reactions: { ...R_DEFAULT, smile: 'hearts' } }),
  mk('candycane', 'Konfet', [
    body('coat', 'candy-coat.svg', { enter: { type: 'rise', duration: 500 }, idle: { type: 'wiggle', hz: 0.5 } }),
    piece('muffs', 'earmuffs.svg', EARS, { z: 20, sway: { k: 70, d: 7 }, enter: { type: 'rise', duration: 600 }, idle: { type: 'wiggle', hz: 0.6 } }),
    face('glasses', 'candy-glasses.svg', EYES, { z: 14, grow: 1.12, enter: { type: 'rise', duration: 500 } }),
  ]),
  mk('lights', 'İşıq tacı', [
    ...bulbs(body('vest', 'lights-vest.svg', { enter: { type: 'fade', duration: 300 }, idle: { type: 'breathe' } }), 'lights-vest'),
    ...bulbs(hat('crown', 'lights-crown.svg', { enter: { type: 'fade', duration: 300 } }), 'lights-crown'),
  ], { reactions: { ...R_DEFAULT, brow: 'sparkle' }, sparkles: true }),
  mk('flame', 'Alov kimi!', [
    body('jacket', 'soot-jacket.svg', { enter: { type: 'puff', duration: 500 }, idle: { type: 'none' } }),
    hat('back', 'flame-back.svg', { z: 30, shadow: false, enter: { type: 'puff', duration: 700 }, idle: { type: 'flicker', hz: 6 }, sway: { k: 45, d: 4 } }),
    hat('mid', 'flame-mid.svg', { z: 32, shadow: false, enter: { type: 'puff', duration: 700 }, idle: { type: 'flicker', hz: 8.5 }, sway: { k: 55, d: 4 } }),
    hat('core', 'flame-core.svg', { z: 34, shadow: false, enter: { type: 'puff', duration: 700 }, idle: { type: 'flicker', hz: 11 }, sway: { k: 65, d: 4 } }),
  ], { fx: { embers: true, heat: true }, reactions: { ...R_DEFAULT, smile: 'sparks' } }),
  // ORIGINAL character: orange-teal body, ONE square visor, knitted hat with a purple pom-pom, no overalls, no yellow skin.
  mk('helper', 'Qış köməkçisi', [
    body('jacket', 'helper-body.svg', { enter: { type: 'rise', duration: 500 }, idle: { type: 'wiggle', hz: 0.6 } }),
    face('visor', 'helper-visor.svg', EYES, { z: 16, grow: 1.1, enter: { type: 'pop-grow', duration: 450 } }),
    hat('hat', 'helper-hat.svg', { z: 28, idle: { type: 'wiggle', hz: 1.0 }, sway: { k: 30, d: 3 } }),
  ], { leave: { type: 'pop' } }),
  mk('gnome', 'Cırtdan', [
    body('vest', 'gnome-vest.svg'),
    face('beard', 'gnome-beard.svg', JAW, { z: 10 }),
    hat('hat', 'gnome-hat.svg', { sway: { k: 40, d: 5 } }),
  ]),
  // 18, 19: elf party only
  mk('elf2', 'Elf (qırmızı)', [
    body('tunic', 'elf-tunic-r.svg', { enter: { type: 'puff', duration: 500 } }),
    earL('elf-ear-l.svg'), earR('elf-ear-r.svg'),
    hat('hat', 'elf-hat-r.svg', { enter: { type: 'puff', duration: 700 }, idle: { type: 'wiggle', hz: 0.6 } }),
  ], { cheeks: true, elfParty: true }),
  mk('elf3', 'Elf (bənövşəyi)', [
    body('tunic', 'elf-tunic-p.svg', { enter: { type: 'puff', duration: 500 } }),
    earL('elf-ear-l.svg'), earR('elf-ear-r.svg'),
    hat('hat', 'elf-hat-p.svg', { enter: { type: 'puff', duration: 700 }, idle: { type: 'wiggle', hz: 0.6 } }),
  ], { cheeks: true, elfParty: true }),
];

// A costume is ready when every sprite exists in the generated manifest (W1 may use COSTUMES.filter(c => c.ready)).
for (const c of COSTUMES) c.ready = c.pieces.every((p) => !!p.pts);

// Look up by key, never by position (indices 0-5 = v1 random looks, 6 = sun for key 7; the rest are new).
export const indexOfKey = (k) => COSTUMES.findIndex((c) => c.key === k);
export const RANDOM_KEYS = COSTUMES.filter((c) => !c.sun && !c.elfParty).map((c) => c.key);   // random pool (ready ones: filter by .ready)
export const ELF_KEYS = ['elf', 'elf2', 'elf3'];
export const SUN_KEY = 'sun';
export const SUN = indexOfKey('sun');
export const RANDOM_COUNT = RANDOM_KEYS.length;   // informational only: the pool is a key list, not a prefix

// Shared sparkle star (used by effects.js in v1; kept as is)
export function star(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.shadowColor = '#b44be0'; ctx.shadowBlur = r * 2;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 ? r * .25 : r;
    const a = i * Math.PI / 4;
    ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// Sprite URLs for the loader (render.js rasterises mips itself)
export const SPRITE_FILES = [...new Set(COSTUMES.flatMap((c) => c.pieces.map((p) => p.sprite)))];
