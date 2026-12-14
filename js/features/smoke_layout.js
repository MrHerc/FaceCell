// v3.3 F: where the smoking Santa stands. Pure geometry (no DOM, no imports) so it can be checked in node: test/v33f_logic.mjs.
// Rule: the Santa is only shown for 2 or more people and uses nothing but that count. His whole body and the offered prop stay inside one
// horizontal gap that no person's face box or painted costume box touches, so he can never cover a neighbour's face or costume.
export const HEAD_D = 28;          // Santa's head diameter in figure units (v33kit figure, kind santa)
export const HEAD_Y = 110;         // head centre above the feet, figure units
export const FAR = 36;             // body half width on the side away from the people (torso 0.62 * 46 plus the sleeve)
export const MIN_SHARE = 0.5;      // below this share of the people's own height the Santa is not shown (no room)
export const MIN_COUNT = 2;        // "2 or more" (owner, 14.12.2026: one person alone gets no Santa)
export const BODY_HALF = 1.6;      // v3.3.1 M4: half width of a not-yet-drawn costume body in face widths (CFG.bodyMaxW 3.2 / 2)

/** tracks: [{ state, box: {x,y,w,h}, bb: [x0,y0,x1,y1]|null }]; near = figure units from the Santa's centre to the end of the prop, toward the people.
 *  Returns null (not enough people or no room) or { s, cx, y, dir, a, b, s0, n }: s = canvas px per figure unit, cx = body centre x, y = feet y,
 *  dir = +1 people are to his right (he looks and offers to the right), [a, b] = the free gap he is confined to. */
export function planSanta(tracks, W, H, near) {
  const list = [];
  for (const t of tracks) if (t.state !== 'LEAVE' && t.box) list.push(t);
  const n = list.length;
  if (n < MIN_COUNT) return null;
  const iv = list.map((t) => {
    const b = t.box; let x0 = b.x, x1 = b.x + b.w;
    if (t.bb) { x0 = Math.min(x0, t.bb[0]); x1 = Math.max(x1, t.bb[2]); }
    else { const cx = b.x + b.w / 2, hw = b.w * BODY_HALF; x0 = Math.min(x0, cx - hw); x1 = Math.max(x1, cx + hw); }   // v3.3.1 M4: costume not drawn yet (no bb): reserve the body width it will get
    return [x0, x1, 1, t.box.y + t.box.h / 2];
  }).sort((p, q) => p[0] - q[0]);
  const m = [iv[0].slice()];
  for (let i = 1; i < iv.length; i++) { const l = m[m.length - 1]; if (iv[i][0] <= l[1]) { l[1] = Math.max(l[1], iv[i][1]); l[2]++; l[3] += iv[i][3]; } else m.push(iv[i].slice()); }
  for (const c of m) c[3] /= c[2];                                                          // v3.3.3 D2: mean head height of that group, so he stands level with his neighbours
  let avgH = 0; for (const t of list) avgH += t.box.h; avgH /= n;
  const s0 = avgH / HEAD_D, gap = Math.max(12, avgH * 0.2), edge = Math.max(8, W * 0.015);
  const gaps = [{ a: 0, b: m[0][0], dir: 1, w: m[0][2], hy: m[0][3] }];                     // left of the first person: the people are to his right
  for (let i = 1; i < m.length; i++) { const L = m[i - 1][2] >= m[i][2]; gaps.push({ a: m[i - 1][1], b: m[i][0], dir: L ? -1 : 1, w: Math.max(m[i - 1][2], m[i][2]), hy: L ? m[i - 1][3] : m[i][3] }); }
  gaps.push({ a: m[m.length - 1][1], b: W, dir: -1, w: m[m.length - 1][2], hy: m[m.length - 1][3] });
  let best = null;
  for (let g of gaps) {
    // v3.3.3 D1: only the part of a gap that is on the visible canvas counts (a person off-screen leaves a "gap" outside the screen)
    const edgeSide = g.a <= 0 || g.b >= W;
    g = { ...g, a: Math.max(0, g.a), b: Math.min(W, g.b) };
    if (g.b <= g.a) continue;
    const far = edgeSide ? edge : gap;                                                      // canvas edge: small margin; between people: the same gap as on the near side
    const room = g.b - g.a - gap - far;
    if (room <= 0) continue;
    const s = Math.min(s0, room / (near + FAR));
    if (!best || s > best.s + 1e-6 || (Math.abs(s - best.s) < 1e-6 && g.w > best.w)) best = { s, g, far };
  }
  if (!best || best.s < MIN_SHARE * s0) return null;
  const { s, g } = best, dir = g.dir;
  const boundary = dir > 0 ? g.b - gap : g.a + gap;                                         // where the prop may reach at most
  return { s, cx: boundary - dir * near * s, y: g.hy + HEAD_Y * s, dir, a: g.a, b: g.b, s0, n };
}
