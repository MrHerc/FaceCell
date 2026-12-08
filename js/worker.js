// Classic worker wrapper around the Detector core (DESIGN_v2 4.2). Owner: W1.
// A classic worker is required: tasks-vision loads its wasm loader with importScripts(), which module workers do not have.
importScripts('detector_core.js');

let det = null;
self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      det = new self.NYDetector();
      const r = await det.init(m);
      self.postMessage({ type: 'ready', ...r });
    } else if (m.type === 'frame') {
      const r = await det.run(m);
      self.postMessage(r, r.mask ? [r.mask.data.buffer] : []);
    } else if (m.type === 'config') {
      det && det.config(m.patch);
    } else if (m.type === 'close') {
      det && det.close(); det = null;
    }
  } catch (err) {
    self.postMessage({ type: 'error', stage: m.type, ts: m.ts, message: String((err && err.message) || err) });
  }
};
