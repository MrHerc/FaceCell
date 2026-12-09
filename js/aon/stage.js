// "Camera always on" side stage (v3.2). Framework only: layout, two canvas layers (crossfade), rotation, lazy loading, face avoidance.
// Contract for vignette modules: js/aon/CONTRACT.md. Nothing here touches the detector, tracker or costume code.
import { THEME } from '../theme.js';
import { isCalm } from '../motion.js';
import { VIGNETTES } from './manifest.js';

const HUD_IDS = ['chip', 'brand', 'status'];          // the stage keeps clear of these pills (measured from the DOM)
const FADE_S = 1.2;                                   // vignette crossfade
const SHARE = 0.26;                                   // stage share of the screen width (landscape) / height (portrait)
const MAX_PX = 3.2e6;                                 // device-pixel cap per canvas layer

export function createAon(opts = {}) {
  const side = opts.side === 'left' ? 'left' : 'right';
  const rotS = opts.rotS > 0 ? opts.rotS : 40;
  const getFaces = opts.getFaces || (() => []);
  const names = (opts.mods && opts.mods.length ? opts.mods : VIGNETTES).filter((n) => /^[a-z0-9_]+$/i.test(n));
  const slots = names.map((id) => ({ id, mod: null, st: 'new', warned: false }));
  const view = { w: 0, h: 0 };                        // what draw() receives as `rect`
  const rect = { x: 0, y: 0, w: 0, h: 0 };            // stage rect in CSS px (integers)
  const env = { dpr: 1, reducedMotion: false, palette: THEME.color, faces: [], assets: null };
  const assetCache = new Map();
  let on = false, root = null, layers = null, raf = 0, lastT = 0, lastLayout = 0, portrait = false;
  let cur = null, nxt = null, curT = 0, nxtT = 0, fadeIn = 0, faceA = 1, clearT = 9, loading = false, ms = 0, frames = 0;

  // ---- assets: env.assets('assets/aon/x.png') -> HTMLImageElement | HTMLVideoElement (path relative to the site root, cached) ----
  env.assets = (path) => {
    let a = assetCache.get(path); if (a) return a;
    const url = new URL('../../' + String(path).replace(/^\/+/, ''), import.meta.url).href;
    if (/\.(mp4|webm)(\?|$)/i.test(path)) {
      a = document.createElement('video'); a.muted = true; a.loop = true; a.playsInline = true; a.preload = 'auto'; a.src = url;
      a.play().catch(() => { /* autoplay refused: the vignette may call play() itself */ });
    } else { a = new Image(); a.decoding = 'async'; a.src = url; }
    assetCache.set(path, a); return a;
  };

  // ---- DOM ----
  function build() {
    if (root) return;
    root = document.createElement('div'); root.id = 'aonStage'; root.setAttribute('aria-hidden', 'true');
    layers = [0, 1].map(() => { const c = document.createElement('canvas'); c.style.opacity = '0'; root.appendChild(c); return { c, g: c.getContext('2d'), a: 0 }; });
    document.body.appendChild(root);
    window.addEventListener('resize', () => { if (on) layout(true); });
  }

  // ---- layout: integer CSS px, keeps clear of the HUD pills ----
  function layout(force) {
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    const unit = Math.min(vw, vh) / 24, e = Math.round(unit), gap = Math.round(unit * 0.5);
    portrait = vh >= vw;
    const hud = [];
    for (const id of HUD_IDS) { const el = document.getElementById(id); if (!el) continue; const r = el.getBoundingClientRect(); if (r.width > 0 && r.height > 0) hud.push(r); }
    let x, y, w, h;
    if (!portrait) {
      w = Math.round(vw * SHARE); x = side === 'right' ? vw - w - e : e;
      let top = e, bottom = vh - e;
      for (const r of hud) {
        if (r.right < x - gap || r.left > x + w + gap) continue;
        if ((r.top + r.bottom) / 2 < vh / 2) top = Math.max(top, Math.ceil(r.bottom + gap)); else bottom = Math.min(bottom, Math.floor(r.top - gap));
      }
      if (bottom - top < 120) { top = e; bottom = vh - e; }
      y = top; h = bottom - top;
    } else {
      x = e; w = vw - 2 * e; h = Math.round(vh * SHARE);
      let bottom = vh - e;
      for (const r of hud) if ((r.top + r.bottom) / 2 > vh / 2) bottom = Math.min(bottom, Math.floor(r.top - gap));
      y = Math.max(e, bottom - h);
    }
    x = Math.round(x); y = Math.round(y); w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    let dpr = Math.min(window.devicePixelRatio || 1, 2); if (w * h * dpr * dpr > MAX_PX) dpr = Math.sqrt(MAX_PX / (w * h));
    const changed = force || x !== rect.x || y !== rect.y || w !== rect.w || h !== rect.h || dpr !== env.dpr;
    if (!changed) return;
    rect.x = x; rect.y = y; rect.w = w; rect.h = h; env.dpr = dpr; view.w = w; view.h = h;
    const s = root.style; s.left = x + 'px'; s.top = y + 'px'; s.width = w + 'px'; s.height = h + 'px';
    for (const L of layers) { L.c.width = Math.round(w * dpr); L.c.height = Math.round(h * dpr); L.c.style.width = w + 'px'; L.c.style.height = h + 'px'; }
  }

  // ---- loading (one module at a time, lazily; a broken module is skipped) ----
  function fail(s, why) { s.st = 'failed'; if (!s.warned) { s.warned = true; console.warn('[aon] vignette "' + s.id + '" skipped: ' + why); } }
  async function loadNext() {
    const s = slots.find((q) => q.st === 'new'); if (!s || loading) return;
    loading = true; s.st = 'loading';
    try {
      const m = (await import('./' + s.id + '.js')).default;
      if (!m || typeof m.draw !== 'function') throw new Error('no default export with draw()');
      if (m.load) await m.load(env);
      s.mod = m; s.st = 'ready';
    } catch (err) { fail(s, (err && err.message) || err); }
    loading = false;
  }

  // ---- vignette lifecycle ----
  function begin(s, layer) { s.layer = layer; s.t0 = null; try { if (s.mod.start) s.mod.start(env); } catch (err) { fail(s, 'start: ' + err.message); return false; } return true; }
  function end(s) { if (!s) return; try { if (s.mod && s.mod.stop) s.mod.stop(); } catch (err) { /* ignore */ } }
  function nextReady() {
    const i = cur ? slots.indexOf(cur) : -1;
    for (let k = 1; k <= slots.length; k++) { const s = slots[(i + k + slots.length) % slots.length]; if (s.st === 'ready' && s !== cur) return s; }
    return null;
  }
  function paint(s, dt) {
    const L = layers[s.layer]; if (!L) return;
    const g = L.g; g.setTransform(env.dpr, 0, 0, env.dpr, 0, 0); g.clearRect(0, 0, view.w, view.h);
    g.save(); g.beginPath(); g.rect(0, 0, view.w, view.h); g.clip();
    try { s.mod.draw(g, s.t, dt, view, env); } catch (err) { fail(s, 'draw: ' + err.message); }
    g.restore();
  }

  function setLayerOpacity(s, a) { const L = layers[s.layer]; if (L && L.a !== a) { L.a = a; L.c.style.opacity = String(a); } }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!on || document.hidden) { lastT = 0; return; }
    const t = now / 1000, dt = lastT ? Math.min(t - lastT, 1 / 30) : 0; lastT = t;
    if (now - lastLayout > 500) { layout(false); lastLayout = now; }
    env.reducedMotion = isCalm();
    if (!loading && slots.some((q) => q.st === 'new')) loadNext();
    // face avoidance: the stage fades out while a face / costume box reaches it, and comes back 1.5 s after the area is clear
    const faces = getFaces() || [], pad = 0.1; let hit = false; env.faces.length = 0;
    for (const f of faces) {
      const fw = f.x1 - f.x0, p = fw * pad;
      env.faces.push({ x: (f.x0 + f.x1) / 2 - rect.x, y: (f.y0 + f.y1) / 2 - rect.y, w: fw });
      if (f.x1 + p > rect.x && f.x0 - p < rect.x + rect.w && f.y1 + p > rect.y && f.y0 - p < rect.y + rect.h) hit = true;
    }
    clearT = hit ? 0 : clearT + dt;
    if (hit) faceA = Math.max(0, faceA - dt / 0.35); else if (clearT > 1.5) faceA = Math.min(1, faceA + dt / 0.8);
    root.style.opacity = String(env.reducedMotion ? (faceA > 0.5 ? 1 : 0) : faceA);
    // pick the first ready vignette
    if (!cur) { const s = slots.find((q) => q.st === 'ready'); if (s && begin(s, 0)) { cur = s; s.t = 0; curT = 0; fadeIn = 0; } }
    if (!cur) return;
    // rotation
    curT += dt; if (nxt) nxtT += dt;
    if (!nxt && curT > rotS) { const s = nextReady(); if (s && begin(s, 1 - cur.layer)) { nxt = s; s.t = 0; nxtT = 0; layers[s.layer].c.style.zIndex = '2'; layers[cur.layer].c.style.zIndex = '1'; setLayerOpacity(s, 0); } else curT = 0; }
    if (nxt) {
      const p = env.reducedMotion ? 1 : Math.min(1, nxtT / FADE_S);
      if (p >= 1) { end(cur); setLayerOpacity(cur, 0); cur = nxt; nxt = null; curT = 0; setLayerOpacity(cur, 1); }
      else setLayerOpacity(nxt, p);
    }
    if (cur.st === 'failed') { end(cur); setLayerOpacity(cur, 0); if (nxt) { cur = nxt; nxt = null; curT = 0; setLayerOpacity(cur, 1); } else cur = null; }
    if (nxt && nxt.st === 'failed') { end(nxt); setLayerOpacity(nxt, 0); nxt = null; }
    if (!cur) return;
    fadeIn = Math.min(1, fadeIn + dt / 0.8); if (!nxt) setLayerOpacity(cur, env.reducedMotion ? 1 : fadeIn);
    if (faceA <= 0.01) return;                        // hidden behind a face: draw nothing
    const t0 = performance.now();
    cur.t = (cur.t || 0) + dt; paint(cur, dt);
    if (nxt) { nxt.t = (nxt.t || 0) + dt; paint(nxt, dt); }
    ms += (performance.now() - t0 - ms) * 0.1; frames++;
  }

  function set(v) {
    v = !!v; if (v === on) return;
    on = v; build();
    if (on) { root.style.display = 'block'; root.style.opacity = '0'; faceA = 1; clearT = 9; fadeIn = 0; lastT = 0; layout(true); lastLayout = performance.now(); if (!raf) raf = requestAnimationFrame(frame); }
    else {
      root.style.display = 'none'; end(cur); end(nxt); cur = nxt = null;
      for (const L of layers) { L.a = 0; L.c.style.opacity = '0'; L.g.clearRect(0, 0, L.c.width, L.c.height); }
      cancelAnimationFrame(raf); raf = 0;
    }
  }

  const api = {
    set, get on() { return on; },
    rect: () => ({ x: rect.x, y: rect.y, w: rect.w, h: rect.h }),
    info: () => ({ on, side, portrait, rect: { ...rect }, dpr: env.dpr, rotS, cur: cur && cur.id, nxt: nxt && nxt.id, curT, faceA, ms, frames,
      slots: slots.map((s) => ({ id: s.id, st: s.st })) }),
    rotate() { curT = rotS + 1; },                   // test hook: start the next crossfade now
  };
  window.__aon = api;
  return api;
}
