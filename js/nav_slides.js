// v3.3.10 previous / next slide buttons (#prevBtn, #nextBtn, keys Left / Right).
// Back goes to the slide shown before (history stack of the scenes that were really on screen); forward undoes a back, and when
// there is nothing to redo it takes the normal next slide. Same guard as the click-to-next: ignored mid-crossfade, during clock
// specials and while idle scenes are hidden. With hold on, hold.run() lifts the pin for the move; hold pins the new slide again
// by itself once the crossfade is over. js/scenes/* is not touched (only the public next() / crossfadeTo()).
export const LABEL = { prev: 'Əvvəlki slayd', next: 'Növbəti slayd' };
const MAX = 50;

export function createNav({ getScenes, hold, advance, canNav = () => true }) {
  const hist = [], fwd = [];
  let last = null, pending = false, lock = 0;
  // lock: mgr.state.next is only refreshed in the manager's update(), so two presses inside one frame are blocked here
  const ok = (s) => !!(s && s.state && !lock && s.state.idle && !s.state.next && !s.state.special && canNav());
  // called every frame: records the slide that was left, so a back press can return to it
  function frame() {
    if (lock) lock--;
    const s = getScenes(); if (!s || !s.state) return;
    const st = s.state, a = st.active;
    if (a === last) return;
    if (last != null && !pending && !st.special) { hist.push(last); if (hist.length > MAX) hist.shift(); fwd.length = 0; }
    pending = false; last = a;
  }
  function go(target, from, stack) {
    const s = getScenes();
    pending = true; lock = 3; stack.push(from);
    hold.run(() => s.crossfadeTo(target));
  }
  function back() {
    const s = getScenes(); if (!ok(s)) return false;
    while (hist.length && hist[hist.length - 1] === s.state.active) hist.pop();
    if (!hist.length) return false;
    go(hist[hist.length - 1], s.state.active, fwd); hist.pop(); return true;
  }
  function forward() {
    const s = getScenes(); if (!ok(s)) return false;
    while (fwd.length && fwd[fwd.length - 1] === s.state.active) fwd.pop();
    if (fwd.length) { go(fwd[fwd.length - 1], s.state.active, hist); fwd.pop(); return true; }
    lock = 3;
    return hold.run(() => advance()) !== false;
  }
  return { frame, back, forward, get depth() { return hist.length; } };
}
