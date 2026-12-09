# Side stage vignette contract (v3.2, FINAL)

The "Camera always on" mode shows a side stage (right side by default, `?aonside=left`) with looping vignettes.
Framework: `js/aon/stage.js` (owner: stage worker D). Workers write ONLY their own module file(s) in `js/aon/`
(`dance.js`, `nard.js`, `extra_*.js`) and put assets under `assets/aon/<name>/`. Do not edit app.js, css, stage.js, manifest.js.
The integrator adds the module name to `js/aon/manifest.js`. To try a module before that: `index.html?mock=3&aon=1&aonmods=dance`.

## Module shape (ES module, default export)

```js
export default {
  id: 'dance',                 // same as the file name
  title: 'Dance',
  aspect: 0.8,                 // preferred w/h, a DESIGN HINT only (see Stage size)
  async load(env) {},          // optional; called once, lazily, before the first show. Prefetch assets with env.assets(). May be slow, never blocks the camera.
  start(env) {},               // optional; called each time the vignette becomes visible (reset your timeline here)
  draw(g, t, dt, rect, env) {},// required; every frame while visible
  stop() {},                   // optional; called when it is replaced or the mode is switched off. Free per-run state, pause videos.
};
```

`draw` arguments:

| arg | meaning |
|---|---|
| `g` | `CanvasRenderingContext2D`, already clipped to the stage and in CSS-pixel units (the framework applied `setTransform(dpr...)`). Origin (0,0) = top-left of the stage. |
| `t` | seconds since this vignette's `start` (frame-accumulated, never jumps more than 1/30 s per frame). |
| `dt` | seconds since the previous frame (0 on the first frame, max 1/30). |
| `rect` | `{w, h}` stage size in CSS px (integers). Can change between frames (resize). |
| `env.dpr` | device pixel ratio actually used (1..2). |
| `env.reducedMotion` | true when the OS asks for calm or `?calm=1`. Then show a still / very slow version. |
| `env.palette` | `THEME.color`: `primary` #5C2483, `mid`, `blue` #00B0DB, `silver`, `white`, `hlYellow`, `hlOrange`, `hlGreen`, `tint20..80`, `ink`. |
| `env.assets(path)` | `HTMLImageElement` or `HTMLVideoElement` (for .mp4/.webm: muted, looping, `play()` already tried). Path relative to the site root, e.g. `assets/aon/dance/santa.png`. Cached. Returns at once; check `img.complete && img.naturalWidth` / `video.readyState >= 2` and draw nothing (or a flat Purple fill) until true. |
| `env.faces` | `[{x, y, w}]` faces/costume boxes in STAGE-local CSS px (centre x, centre y, width). Informational. The framework already fades the whole stage out while a face reaches it. |

## Rules

1. Draw inside `(0,0,rect.w,rect.h)`. Fill the whole rect with your own background (flat colour or scene). The framework paints Silver behind you.
2. No globals, no network (only `env.assets` for files inside the site), no timers, no `requestAnimationFrame`, no DOM. Do not change `g.globalAlpha` / `globalCompositeOperation` without restoring them: wrap changes in `g.save()/g.restore()`. The crossfade is done by the framework (two layers), not by alpha on `g`.
3. Pixel-snapped integer coordinates for static edges (frames, bars, text baselines). Moving things may be fractional.
4. Design in a base size and scale by ONE uniform factor so nothing is stretched. Helper: `import { fit } from './util.js'`:
   `const f = fit(rect, 480, 600, 'cover'); g.translate(f.ox, f.oy); g.scale(f.s, f.s);` then draw in base units.
   'cover' fills the rect (edges may be cut: keep important content in the middle 80 %), 'contain' shows everything (then paint your own background first).
5. Stage size: about 26 % of the screen width, height = screen height minus the logo pill and countdown chip (landscape, aspect about 0.8 at 16:9, 0.5 at 4:3 ... 1.0). On portrait screens the stage is a bottom strip, about 26 % of the height and nearly the full width (aspect about 2). So the vignette must look right from aspect 0.5 to 2.2: design a base size and let 'cover' + a background that extends (sky, floor, snow) absorb the difference, or switch layout by `rect.w > rect.h`.
6. Frame budget: <= 2.5 ms per frame at 1080p on the kiosk. Prefer pre-rendered sprites (draw images) over per-frame vector paths, no `getImageData`, no `filter`, no shadowBlur.
7. Load lazily: heavy work only in `load()`. While assets load, draw a flat Purple fill (nothing broken, no half-drawn frames).
8. Palette: Azercell brand (Purple, Mid, Blue, Silver, White; highlights sparingly). No gradients, no glow, no real photos (owner ruling).
9. Errors: if `load`, `start` or `draw` throws, the framework skips the vignette (one console.warn) and keeps the others running. Do not rely on that, and never `console.error`.
10. Loop length: a vignette is shown ~40 s (`?aonrot=<s>` to test). Make `t` loop smoothly (use `t % period`); there is a 1.2 s crossfade at both ends.

## Minimal example

```js
import { fit } from './util.js';
export default {
  id: 'demo', title: 'Demo', aspect: 0.8,
  draw(g, t, dt, rect, env) {
    g.fillStyle = env.palette.primary; g.fillRect(0, 0, rect.w, rect.h);
    const f = fit(rect, 480, 600, 'cover'); g.translate(f.ox, f.oy); g.scale(f.s, f.s);
    g.fillStyle = env.palette.white; g.fillRect(200 + Math.sin(t) * 100, 280, 40, 40);
  },
};
```

## Test hooks

`window.__aon.info()` returns `{on, rect, cur, nxt, slots:[{id,st}], ms, ...}`; `window.__aon.rotate()` starts the next crossfade now.
Lab: `index.html?mock=3&aon=1&aonmods=<your id>&aonrot=6`.
