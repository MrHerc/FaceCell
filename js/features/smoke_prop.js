// v3.3 F: THE ONE FILE that defines what Santa holds out in the `smokeSanta` feature. To swap the prop (a candy cane, a gift, a sparkler ...)
// replace the body of PROP.draw and set PROP.reach; smoke_santa.js needs no other change.
//   PROP.reach : how far the prop sticks out past the hand, in figure units (Santa's body is about 128 units tall); the layout keeps this
//                much clear space between the prop and the nearest person.
//   PROP.draw(ctx, x, y, dir, u, t, a): paint the prop held in the hand at (x, y). dir = +1 / -1 points toward the people (screen side),
//                u = pixels per figure unit, t = loop clock in seconds (the loop is 2.4 s long, so t % 2.4 repeats), a = alpha 0..1.
// The prop is a plain white cigarette with a warm tip and a few faint smoke puffs, drawn small and unglamorous (no brand, no text).
export const LOOP = 2.4;
export const PROP = {
  id: 'cigarette',
  reach: 26,
  draw(ctx, x, y, dir, u, t, a) {
    if (a <= 0.01) return;
    const len = 30 * u, th = 3.6 * u;
    ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1); ctx.rotate(-0.22); ctx.globalAlpha = a;
    // paper and filter (the filter end sits in the hand, the tip points toward the people)
    ctx.fillStyle = '#f4f0fa'; ctx.fillRect(-len * 0.3, -th / 2, len * 0.85, th);
    ctx.fillStyle = '#d9a35c'; ctx.fillRect(len * 0.33, -th / 2, len * 0.22, th);
    // ember with a slow pulse (at the end that stays near Santa)
    const pulse = 0.75 + 0.25 * Math.sin(6.2832 * t / LOOP);
    ctx.fillStyle = '#ff7a2f'; ctx.globalAlpha = a * pulse; ctx.beginPath(); ctx.arc(-len * 0.3, 0, th * 0.62, 0, 6.2832); ctx.fill();
    ctx.restore();
    // smoke: three puffs on staggered phases rise from the ember, grow, drift and fade; each repeats every LOOP seconds
    const tx = x - dir * Math.cos(0.22) * len * 0.3, ty = y + Math.sin(0.22) * len * 0.3;
    ctx.save(); ctx.fillStyle = '#ffffff';
    for (let k = 0; k < 3; k++) {
      const p = ((t / LOOP) + k / 3) % 1, rise = p * 34 * u, r = (1.6 + p * 4.4) * u;
      ctx.globalAlpha = a * 0.34 * Math.sin(Math.PI * p);
      ctx.beginPath(); ctx.arc(tx - dir * (p * 6 + Math.sin(p * 5 + k * 2) * 2.4) * u, ty - rise, r, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  },
};
