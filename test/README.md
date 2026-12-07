# Test inputs

- `no-face.png` – plain image without faces. Opens the IDLE screen (snow, "2027", countdown).
  `index.html?src=test/no-face.png`
- Face samples are **not** included (nothing is downloaded from the internet). Put your own photos or clips here:
  `face.jpg` (1 face), `faces2.jpg` (2+ faces), `face.mp4` (looping clip).
  `?src=test` is a shortcut for `test/face.jpg`.

Examples (served over http(s) or localhost; Chromium blocks ES modules on `file://` unless started with
`--allow-file-access-from-files`):

```
index.html?src=test/face.jpg&debug=1
index.html?src=test/face.mp4&debug=1
index.html?src=https://example.com/photo.jpg      (CORS must allow the image)
```

`?debug=1` draws landmark dots, a bounding box per face, FPS and detect time.
`window.__nycam` exposes `{faces, tracks:[{id,costume}], idle, fps, detectMs, delegate, bg}` for automated checks.
Headless browsers have no GPU: the CPU delegate is used and the timings are not representative.
