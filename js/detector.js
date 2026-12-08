// Detector client (DESIGN_v2 4.1/4.2): classic worker with automatic fallback to the main thread. Owner: W1.
// The main thread fetches the model bytes once and transfers them in `init` (a worker cannot fetch on file://).
import './detector_core.js';
const Detector = self.NYDetector, loadBuf = self.NYLoadBuf;

export function createDetector(initMsg, mode = 'auto', log = () => {}) {
  let worker = null, main = null, kind = null;

  function startWorker(faceBuf, opts, timeoutMs) {
    return new Promise((resolve, reject) => {
      let w;
      try { w = new Worker(new URL('./worker.js', import.meta.url)); } catch (e) { return reject(e); }
      const kill = () => { try { w.terminate(); } catch (_) { /* ignore */ } };
      const t = setTimeout(() => { kill(); reject(new Error(`worker ${Math.round(timeoutMs / 1000)} s ərzində hazır olmadı`)); }, timeoutMs);
      w.onerror = (e) => { clearTimeout(t); kill(); reject(new Error('worker error: ' + (e.message || 'load failed'))); };
      w.onmessage = (e) => {
        const m = e.data;
        if (m.type === 'ready') { clearTimeout(t); worker = w; w.onerror = null; w.onmessage = onMsg; resolve(m); }
        else if (m.type === 'error') { clearTimeout(t); kill(); reject(new Error(m.stage + ': ' + m.message)); }
      };
      w.postMessage({ type: 'init', ...initMsg, options: opts, faceBuf }, [faceBuf]);
    });
  }
  // BUGHUNT_v3 B1 (livelock): results are matched to requests by ts. A request that timed out stays in `pending` as dead until
  // its own (late) result arrives; that result is dropped and never resolves a later request. While a dead request is still in
  // the worker, run() posts nothing (the worker queue cannot grow and every later result belongs to its own frame).
  const pending = new Map();                 // ts -> { resolve, reject, dead }
  let gotFirst = false;
  function onMsg(e) {
    const m = e.data;
    if (m.type === 'result') {
      const p = pending.get(m.ts); if (!p) return;
      pending.delete(m.ts); gotFirst = true;
      if (!p.dead) p.resolve(m);
    } else if (m.type === 'error') {
      const ts = m.ts != null && pending.has(m.ts) ? m.ts : pending.keys().next().value;
      const p = pending.get(ts); if (!p) return;
      pending.delete(ts);
      if (!p.dead) p.reject(new Error(m.message));
    }
  }

  return {
    get kind() { return kind; },
    async init() {
      const bytes = await loadBuf(initMsg.faceModelUrls);
      // ladder: worker+GPU (20 s) -> worker+CPU (30 s, a hung GPU init is the usual cause) -> main thread (GPU->CPU inside)
      let gpuError = '', opts = initMsg.options;
      if (mode !== 'main') {
        for (const [d, ms] of [['GPU', 20000], ['CPU', 30000]]) {
          if (d === 'CPU' && opts.delegate === 'CPU') break;
          try {
            const r = await startWorker(bytes.buffer.slice(0), { ...opts, delegate: d, gpuError }, ms); kind = 'worker';
            if (gpuError && !r.gpuError) r.gpuError = gpuError;
            return r;
          } catch (e) { log(`worker (${d}) açılmadı: ${e.message}`); if (d === 'GPU') gpuError = e.message.slice(0, 160); }
        }
        if (mode === 'worker') throw new Error('worker açılmadı: ' + gpuError);
        opts = { ...opts, delegate: 'CPU' };
      }
      main = new Detector(); const r = await main.init({ ...initMsg, options: opts, faceBuf: bytes.buffer.slice(0) }); kind = 'main'; return { type: 'ready', ...r, gpuError: r.gpuError || gpuError };
    },
    run(frame) {
      if (kind === 'worker') {
        if (pending.size) {                  // a timed-out frame is still being processed: skip this frame, do not queue it
          try { frame.bitmap.close(); } catch (_) { /* ignore */ }
          return Promise.reject(Object.assign(new Error('detector busy'), { busy: true }));
        }
        const ms = gotFirst ? 1000 : 5000;   // the first inference compiles shaders / warms the wasm: give it 5 s
        return new Promise((resolve, reject) => {
          const p = { dead: false, resolve: null, reject: null };
          const t = setTimeout(() => { p.dead = true; reject(new Error(`detector stall (${ms / 1000} s)`)); }, ms);
          p.resolve = (m) => { clearTimeout(t); resolve(m); }; p.reject = (e) => { clearTimeout(t); reject(e); };
          pending.set(frame.ts, p);
          worker.postMessage({ type: 'frame', ...frame }, [frame.bitmap]);
        });
      }
      return main.run(frame);
    },
    async enableSeg() { const b = (await loadBuf(initMsg.segModelUrls)).buffer; this.config({ segBuf: b }); },
    config(patch) { if (kind === 'worker') worker.postMessage({ type: 'config', patch }); else if (main) main.config(patch); },
    close() { try { if (worker) { worker.postMessage({ type: 'close' }); worker.terminate(); } if (main) main.close(); } catch (_) { /* ignore */ } worker = null; main = null; kind = null; pending.clear(); gotFirst = false; },
  };
}
