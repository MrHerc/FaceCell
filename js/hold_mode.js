// v3.3.5 "hold slide": pins the current idle scene so only that slide stays on screen (button #holdBtn, key L).
// The scene keeps animating (it is pinned through the manager's own force(), not frozen). Session-only: nothing is stored.
// js/scenes/* is not touched: while held, the manager's next/prev/crossfadeTo/force are replaced on the instance by no-ops,
// so click-to-next and the face-swap scene steering cannot move the slide. Resume restores them and calls force(null):
// the normal order goes on from the held scene (its duration starts again).
export const LABEL = { hold: 'Slaydı saxla', resume: 'Davam et' };
const NAMES = ['next', 'prev', 'crossfadeTo', 'force'];

export function createHold({ getScenes, button, onChange = () => {} }) {
  let want = false, held = false, orig = null, sc = null;
  const paint = () => {
    const t = want ? LABEL.resume : LABEL.hold;
    button.setAttribute('aria-pressed', String(want));
    button.setAttribute('aria-label', t + ' (L)'); button.title = t + ' (L)';
  };
  function engage(s) {
    sc = s; orig = {}; NAMES.forEach((n) => { orig[n] = s[n]; });
    orig.force.call(s, s.state.active);                 // pin: the rotation timer stops, the scene keeps updating and drawing
    NAMES.forEach((n) => { s[n] = () => false; });
    held = true;
  }
  function release() {
    if (!held) return;
    NAMES.forEach((n) => { sc[n] = orig[n]; });
    held = false; orig.force.call(sc, null);
  }
  function set(v) {
    want = !!v; paint();
    if (!want) release();
    onChange(want);
  }
  // called every frame by app.js: engages once a running crossfade is over, drops the hold when a clock special (New Year) takes over
  function frame() {
    if (settle) { settle--; return; }
    const s = getScenes(); if (!want || !s || !s.state) return;
    const st = s.state;
    if (held) { if (st.special) set(false); return; }
    if (st.next || st.special || /^(finalMinute|celebration)$/.test(st.active)) return;   // wait for the transition
    engage(s);
  }
  // v3.3.10: lets the prev/next buttons move while held: lifts the pin, runs fn; frame() pins the new slide when its crossfade ends
  // settle: state.next is refreshed one frame late, so frame() must not re-pin (force() would cancel the fade) for 3 frames
  let settle = 0;
  const run = (fn) => { if (held) release(); settle = 3; return fn(); };
  return { run, set, toggle: () => set(!want), frame, get on() { return want; }, get held() { return held; } };
}
