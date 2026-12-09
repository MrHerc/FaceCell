// v3.2 "camera off" mode: scenes only, the camera is never opened (no permission prompt, no LED, no detector).
// Source of truth for the choice: ?camera=off|on (this load only) > localStorage 'nycam.camera' ('off' | 'on') > on.
// This module owns the button (#camModeBtn), key C, its CSS and the body.camoff class. app.js owns the actual open/close work
// and passes it in as onToggle(off) (see HANDOVER_V32_CAMOFF.md for the hook points). No getUserMedia call lives here.
const KEY = 'nycam.camera';
export const LABEL = { off: 'Kamera: söndürülüb', on: 'Kamera: aktiv' };

export function initialOff(search, storage) {
  const q = new URLSearchParams(search).get('camera');
  if (q === 'off') return true;
  if (q === 'on') return false;
  try { return (storage || localStorage).getItem(KEY) === 'off'; } catch (e) { return false; }
}

const CSS = `
.cam-btn{position:fixed;left:calc(var(--az-unit) * .5);top:calc(50% + var(--edge-btn, 48px) * 4 / 3);transform:translateY(-50%);z-index:30;display:flex;align-items:center;gap:0;
  height:var(--edge-btn, 48px);padding:0;border-radius:999px;cursor:pointer;overflow:hidden;white-space:nowrap;
  color:var(--az-primary);border:var(--az-line);background:var(--az-white);opacity:.85;
  font:var(--az-w-bold) max(14px,calc(var(--az-unit) * .45)) var(--az-font);
  transition:opacity .3s var(--az-ease),background-color .12s var(--az-ease),color .12s var(--az-ease)}
.cam-btn svg{flex:none;width:calc(var(--edge-btn, 48px) - 2px);height:calc(var(--edge-btn, 48px) - 2px);padding:calc(var(--edge-btn, 48px) * .21);display:block}
@media (orientation:portrait),(max-width:700px){.cam-btn{top:calc(30% + var(--edge-btn, 48px) * 4 / 3)}}   /* follows .aon-btn (top 30% in portrait) */
.cam-btn .cam-l{max-width:0;overflow:hidden;transition:max-width .25s var(--az-ease)}
.cam-btn:hover .cam-l,.cam-btn:focus-visible .cam-l,body.camoff .cam-btn .cam-l{max-width:22em;padding-right:max(14px,calc(var(--az-unit) * .5))}
.cam-btn .cam-slash{display:none}
body.camoff .cam-btn{background:var(--az-blue);color:var(--az-white);border-color:var(--az-white)}
body.camoff .cam-btn .cam-slash{display:block}
body.aon-side-left .cam-btn{left:auto;right:calc(var(--az-unit) * .5);flex-direction:row-reverse}
body.aon-side-left .cam-btn .cam-l{padding-right:0!important;padding-left:max(14px,calc(var(--az-unit) * .5))}
body:not(.running):not([data-boot^="failed"]) .cam-btn{display:none}
body.nocursor .cam-btn{opacity:0;pointer-events:none}
.cam-btn:hover,.cam-btn:focus-visible{opacity:1}
body.camoff:not(.running) #start{display:none}
body.camoff #status{display:none}
body.camoff #aonBtn,body.camoff #aonStage{display:none!important}   /* "Camera always on" needs a camera */
`;

// onToggle(off:boolean) -> Promise|void, called after the choice is stored and body.camoff is set.
export function createCameraMode({ search = location.search, onToggle = () => {} } = {}) {
  let off = initialOff(search);
  let busy = Promise.resolve();
  const st = document.createElement('style'); st.id = 'camModeCss'; st.textContent = CSS; document.head.appendChild(st);
  const b = document.createElement('button');
  b.id = 'camModeBtn'; b.className = 'cam-btn'; b.type = 'button';
  b.innerHTML = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M6 15h9l3-5h12l3 5h9v24H6z"/><circle cx="24" cy="26" r="7"/><path class="cam-slash" d="M8 42L40 8"/></svg><span class="cam-l"></span>';
  document.body.appendChild(b);
  const paint = () => {
    document.body.classList.toggle('camoff', off);
    const t = off ? LABEL.off : LABEL.on;
    b.querySelector('.cam-l').textContent = t; b.setAttribute('aria-pressed', String(off));
    b.setAttribute('aria-label', t + ' (C)'); b.title = t + ' (C)';
  };
  paint();
  function set(v, persist = true) {
    v = !!v; if (v === off && persist) return busy;
    off = v; paint();
    if (persist) { try { localStorage.setItem(KEY, off ? 'off' : 'on'); } catch (e) { /* storage blocked: not critical */ } }
    busy = busy.then(() => onToggle(off)).catch((e) => console.warn('camera mode', e));
    return busy;
  }
  const toggle = () => set(!off);
  b.addEventListener('click', toggle);
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.code !== 'KeyC') return;
    toggle();
  });
  return { get off() { return off; }, set, toggle, button: b };
}
