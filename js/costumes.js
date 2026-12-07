// Costume definitions. SVGs are rasterised once at load into offscreen canvases (never per frame).
// part: { a: asset, at: anchor point, w: width in face-widths, px/py: pivot inside the asset (0..1),
//         dy: offset along the face's down axis (face-widths), rot: extra rotation (rad) }

export const COSTUMES = [
  { key: 'santa', name: 'Şaxta baba', parts: [
    { a: 'beard', at: 'mouth', w: 1.05, px: .5, py: .294, dy: .02 },
    { a: 'santa-hat', at: 'top', w: 1.35, px: .5, py: .87, dy: .03 },
  ] },
  { key: 'reindeer', name: 'Maral', parts: [
    { a: 'antlers', at: 'top', w: 1.75, px: .5, py: .93, dy: .08 },
    { a: 'reindeer-nose', at: 'nose', w: .3, px: .5, py: .5, dy: .0 },
  ] },
  { key: 'elf', name: 'Elf', cheeks: true, parts: [
    { a: 'elf-ears', at: 'eyes', w: 1.6, px: .5, py: .5, dy: .1 },
    { a: 'elf-hat', at: 'top', w: 1.3, px: .5, py: .82, dy: .03 },
  ] },
  { key: 'snowman', name: 'Qar adamı', parts: [
    { a: 'carrot-nose', at: 'nose', w: .2, px: .5, py: .08, dy: .0 },
    { a: 'top-hat', at: 'top', w: 1.25, px: .5, py: .89, dy: .08, rot: .1 },
  ] },
  { key: 'party', name: '2027 ulduzu', parts: [
    { a: 'glasses-2027', at: 'eyes', w: 1.1, px: .5, py: .5, dy: .0 },
    { a: 'bowtie', at: 'chin', w: .55, px: .5, py: .5, dy: .4 },
  ] },
  { key: 'crown', name: 'İşıqlar şahı', sparkles: true, parts: [
    { a: 'crown', at: 'top', w: 1.2, px: .5, py: .85, dy: .1 },
  ] },
  // 7th costume: only assigned by the bald heuristic or key 7 (never picked randomly)
  { key: 'sun', name: 'Günəş kimi parlaq ☀', sun: true, parts: [] },
];
export const RANDOM_COUNT = 6;

const FILES = ['santa-hat', 'beard', 'antlers', 'reindeer-nose', 'elf-hat', 'elf-ears', 'top-hat', 'carrot-nose', 'glasses-2027', 'bowtie', 'crown'];
const SPRITES = {};

export async function loadSprites() {
  await Promise.all(FILES.map((f) => new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const s = 2; // render at 2x for crisp scaling
      const c = document.createElement('canvas');
      c.width = (img.naturalWidth || 300) * s; c.height = (img.naturalHeight || 300) * s;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      SPRITES[f] = c;
      res();
    };
    img.onerror = () => rej(new Error('Asset yüklənmədi: ' + f));
    img.src = `assets/${f}.svg`;
  })));
}

// Draw one costume for a face pose. Coordinates are canvas px; text is never mirrored.
export function drawCostume(ctx, cos, P, alpha, time) {
  const { fw, roll } = P;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (cos.cheeks) {
    for (const c of [P.cl, P.cr]) {
      const g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], fw * 0.16);
      g.addColorStop(0, 'rgba(255,90,120,.55)'); g.addColorStop(1, 'rgba(255,90,120,0)');
      ctx.fillStyle = g; ctx.fillRect(c[0] - fw * .2, c[1] - fw * .2, fw * .4, fw * .4);
    }
  }
  const sin = Math.sin(roll), cosr = Math.cos(roll);
  for (const part of cos.parts) {
    const spr = SPRITES[part.a];
    const at = P[part.at];
    const w = part.w * fw, h = w * spr.height / spr.width;
    // "down" axis of the face is (-sin, cos)
    const ax = at[0] - sin * part.dy * fw, ay = at[1] + cosr * part.dy * fw;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(roll + (part.rot || 0));
    ctx.drawImage(spr, -part.px * w, -part.py * h, w, h);
    ctx.restore();
  }
  if (cos.sun) drawSun(ctx, P, time);
  if (cos.sparkles) {
    for (let i = 0; i < 6; i++) {
      const a = time / 700 + i * 1.047, r = fw * (.72 + .08 * Math.sin(time / 300 + i));
      const x = P.eyes[0] + Math.cos(a) * r, y = P.eyes[1] + Math.sin(a) * r * .9 - fw * .1;
      star(ctx, x, y, fw * (.04 + .02 * Math.sin(time / 200 + i * 2)), i % 2 ? '#fff6b8' : '#ffffff');
    }
  }
  ctx.restore();
}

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

// "Günəş": golden halo above the head, slowly rotating rays and a lens-flare sparkle.
function drawSun(ctx, P, time) {
  const { fw, top } = P;
  const cx = top[0] - Math.sin(P.roll) * fw * .1, cy = top[1] + Math.cos(P.roll) * fw * .1 - fw * .25;
  const R = fw * 1.5;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
  g.addColorStop(0, 'rgba(255,248,200,.95)'); g.addColorStop(.25, 'rgba(255,214,90,.6)');
  g.addColorStop(.6, 'rgba(255,170,40,.22)'); g.addColorStop(1, 'rgba(255,160,40,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.283); ctx.fill();
  ctx.translate(cx, cy); ctx.rotate(time / 5000);
  const n = 16;
  for (let i = 0; i < n; i++) {
    ctx.rotate(6.283 / n);
    const len = R * (i % 2 ? .8 : 1.05) * (.92 + .08 * Math.sin(time / 400 + i));
    const rg = ctx.createLinearGradient(0, 0, len, 0);
    rg.addColorStop(0, 'rgba(255,230,140,.55)'); rg.addColorStop(1, 'rgba(255,200,60,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.moveTo(fw * .12, -fw * .035); ctx.lineTo(len, 0); ctx.lineTo(fw * .12, fw * .035); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // lens flare sparkle on the "shiny" spot
  const fx = cx + fw * .22 + Math.sin(time / 900) * fw * .05, fy = cy + fw * .18;
  ctx.save(); ctx.globalAlpha = .75 + .25 * Math.sin(time / 250);
  star(ctx, fx, fy, fw * .13, '#ffffff');
  ctx.restore();
}
