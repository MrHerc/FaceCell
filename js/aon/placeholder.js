// Placeholder vignette 1 (framework test). Flat Purple, white "2027", Blue rings. Replaced by the real vignettes.
import { fit, phase } from './util.js';

const BW = 480, BH = 600;
export default {
  id: 'placeholder', title: 'Placeholder 1', aspect: 0.8,
  async load() {},
  start() {},
  draw(g, t, dt, rect, env) {
    const C = env.palette, f = fit(rect, BW, BH, 'cover');
    g.fillStyle = C.primary; g.fillRect(0, 0, rect.w, rect.h);
    g.save(); g.translate(f.ox, f.oy); g.scale(f.s, f.s);
    g.lineWidth = 3; g.strokeStyle = C.blue;
    for (let i = 0; i < 4; i++) {
      const p = (phase(t, 6) + i / 4) % 1;
      g.globalAlpha = 1 - p; g.beginPath(); g.arc(BW / 2, BH / 2, 40 + p * 200, 0, Math.PI * 2); g.stroke();
    }
    g.globalAlpha = 1;
    g.fillStyle = C.white; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 120px ${'Arial, sans-serif'}`; g.fillText('2027', BW / 2, BH / 2);
    g.restore();
  },
  stop() {},
};
