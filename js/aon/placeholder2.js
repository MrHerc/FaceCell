// Placeholder vignette 2 (framework test, gives the crossfade something to blend). Flat Blue with falling dots.
import { fit, phase } from './util.js';

const BW = 480, BH = 600;
export default {
  id: 'placeholder2', title: 'Placeholder 2', aspect: 0.8,
  async load() {},
  start() {},
  draw(g, t, dt, rect, env) {
    const C = env.palette, f = fit(rect, BW, BH, 'cover');
    g.fillStyle = C.blue; g.fillRect(0, 0, rect.w, rect.h);
    g.save(); g.translate(f.ox, f.oy); g.scale(f.s, f.s);
    g.fillStyle = C.white;
    for (let i = 0; i < 24; i++) {
      const y = (phase(t, 8 + (i % 5)) + i / 24) % 1, x = (i * 97) % BW + Math.sin(t + i) * 8;
      g.beginPath(); g.arc(x, -20 + y * (BH + 40), 4 + (i % 3) * 2, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = C.primary; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 56px Arial, sans-serif'; g.fillText('Azercell', BW / 2, BH / 2);
    g.restore();
  },
  stop() {},
};
