// Camera opening (v3). getUserMedia never fails silently here: every attempt is timed, logged and mapped to an
// Azerbaijani message that names the exact stage. Fallback ladder: 2560x1440 -> 1920x1080 -> 1280x720 -> 640x480 -> bare {video:true}.
// Devices: the last used one first, then non-IR RGB cameras, then virtual cameras, then IR cameras last.

export const RUNGS = [[2560, 1440], [1920, 1080], [1280, 720], [640, 480], null];
const KEY = 'nycam.deviceId';
const IR_RE = /\b(ir|infrared|depth|hello)\b|ir camera|windows hello|face auth/i;
const VIRT_RE = /obs|virtual|manycam|snap camera|droidcam|epoccam|camo|nvidia broadcast|xsplit|ndi|teams|zoom|vcam|iriun/i;

export const saved = {
  get() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } },
  set(id) { try { localStorage.setItem(KEY, id || ''); } catch (e) { /* storage blocked: not critical */ } },
};
const tagOf = (label) => (IR_RE.test(label) ? 2 : VIRT_RE.test(label) ? 1 : 0);   // 0 RGB, 1 virtual, 2 IR

export async function listCameras() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return [];
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    return all.filter((d) => d.kind === 'videoinput').map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Kamera ${i + 1}`, tag: tagOf(d.label || '') }));
  } catch (e) { return []; }
}
// stable sort: RGB first, then virtual, then IR; the saved device always wins
export function rankCameras(devs, savedId) {
  return devs.map((d, i) => ({ d, i })).sort((a, b) => ((a.d.deviceId === savedId ? -1 : 0) - (b.d.deviceId === savedId ? -1 : 0)) || a.d.tag - b.d.tag || a.i - b.i).map((x) => x.d);
}

function gum(constraints, ms, hook) {
  return new Promise((resolve, reject) => {
    let done = false;
    const t = setTimeout(() => { done = true; reject(Object.assign(new Error(`kamera ${Math.round(ms / 1000)} s ərzində cavab vermədi`), { name: 'TimeoutError' })); }, ms);
    Promise.resolve().then(() => { if (hook) hook(constraints); return navigator.mediaDevices.getUserMedia(constraints); }).then(
      (s) => { if (done) { s.getTracks().forEach((x) => x.stop()); return; } done = true; clearTimeout(t); resolve(s); },
      (e) => { if (done) return; done = true; clearTimeout(t); reject(e); });
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// attach the stream to <video>, wait until real frames exist (videoWidth > 0, readyState >= 2)
async function attach(cam, stream, ms = 8000) {
  cam.muted = true; cam.playsInline = true; cam.srcObject = stream;
  const p = cam.play();
  if (p && p.catch) p.catch(() => { /* autoplay is allowed for muted video; real stalls are caught below */ });
  const t0 = performance.now();
  while (!(cam.videoWidth > 0 && cam.readyState >= 2)) {
    if (performance.now() - t0 > ms) throw Object.assign(new Error('kamera açıldı, amma görüntü gəlmir'), { name: 'VideoStall' });
    if (stream.getVideoTracks().every((x) => x.readyState === 'ended')) throw Object.assign(new Error('kamera dərhal bağlandı'), { name: 'NotReadableError' });
    await sleep(50);
  }
}

const WEIGHT = { NotReadableError: 6, AbortError: 6, NotAllowedError: 7, SecurityError: 7, VideoStall: 5, TimeoutError: 4, NotFoundError: 3, OverconstrainedError: 2 };
const worse = (a, b) => (!a || (WEIGHT[b.name] || 1) > (WEIGHT[a.name] || 1) ? b : a);

// opts: { cam, deviceId (explicit/saved), only (do not walk other devices), log(stage, status, detail), test: {camFail:n}, top4k }
export async function openCamera(opts) {
  const { cam, log = () => {}, only = false, test = {} } = opts;
  if (!window.isSecureContext) throw Object.assign(new Error('səhifə təhlükəsiz ünvanda deyil'), { name: 'InsecureContext' });
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('brauzer kameranı dəstəkləmir'), { name: 'NotSupported' });
  let failN = test.camFail || 0;
  const hook = () => { if (failN > 0) { failN--; throw Object.assign(new Error('test: tələb rədd edildi'), { name: 'OverconstrainedError' }); } };
  const start = opts.deviceId === undefined ? saved.get() : opts.deviceId;
  let first = true, worst = null;

  async function ladder(deviceId) {
    const dev = deviceId ? { deviceId: { exact: deviceId } } : {};
    for (const rung of opts.top4k ? [[3840, 2160], ...RUNGS] : RUNGS) {     // ?src=4k: optional top rung, default ladder unchanged
      const video = rung ? { ...dev, width: { ideal: rung[0] }, height: { ideal: rung[1] }, frameRate: { ideal: 30 } } : (deviceId ? dev : true);
      const name = rung ? `${rung[0]}x${rung[1]}` : 'sadə {video:true}';
      for (let attempt = 0; attempt < 2; attempt++) {
        const t0 = performance.now(); let stream = null;
        try {
          stream = await gum({ video, audio: false }, first ? 25000 : 10000, hook); first = false;
          await attach(cam, stream);
          log('Kamera ' + name, 'ok', `${Math.round(performance.now() - t0)} ms, ${cam.videoWidth}x${cam.videoHeight}`);
          return { stream, rung: name };
        } catch (e) {
          first = false;
          if (stream) stream.getTracks().forEach((x) => x.stop());
          cam.srcObject = null;
          log('Kamera ' + name, 'fail', `${e.name}: ${e.message}`.slice(0, 120));
          worst = worse(worst, e);
          if (e.name === 'NotAllowedError' || e.name === 'SecurityError') throw e;                // the person said no: stop
          if ((e.name === 'NotReadableError' || e.name === 'AbortError') && attempt === 0) { await sleep(800); continue; }   // busy: one retry
          break;                                                                                    // next rung
        }
      }
    }
    return null;
  }

  let got = null, usedId = start, tried = new Set();
  got = await ladder(start || '');
  if (!got && start && !only) { log('Yadda saxlanan kamera', 'fail', 'açılmadı, əsas kameraya keçid'); saved.set(''); usedId = ''; got = await ladder(''); }
  let devs = await listCameras();
  let track = got && got.stream.getVideoTracks()[0];
  let curId = track && track.getSettings ? track.getSettings().deviceId : '';
  // prefer an RGB camera over an IR one (default device can be the IR sensor)
  if (got && !only && !start && devs.length > 1) {
    const cur = devs.find((d) => d.deviceId === curId), best = rankCameras(devs, '')[0];
    if (cur && best && best.deviceId !== cur.deviceId && best.tag < cur.tag) {
      log('Kamera seçimi', 'info', `"${cur.label}" əvəzinə "${best.label}"`);
      got.stream.getTracks().forEach((x) => x.stop()); cam.srcObject = null;
      const g2 = await ladder(best.deviceId);
      if (g2) { got = g2; track = got.stream.getVideoTracks()[0]; curId = best.deviceId; } else { got = await ladder(''); if (got) { track = got.stream.getVideoTracks()[0]; } }
    }
  }
  // the default device failed at every rung: walk the other cameras (labels are unlocked only after a grant, so ids may be blank)
  if (!got && !only) {
    for (const d of rankCameras(devs, '').filter((x) => x.deviceId).slice(0, 4)) {
      if (tried.has(d.deviceId) || d.deviceId === start) continue;
      tried.add(d.deviceId); log('Başqa kamera', 'info', d.label);
      got = await ladder(d.deviceId); if (got) { track = got.stream.getVideoTracks()[0]; break; }
    }
  }
  if (!got) throw worst || new Error('kamera açılmadı');
  devs = await listCameras();
  const st = track.getSettings ? track.getSettings() : {};
  curId = st.deviceId || curId;
  if (curId) saved.set(curId);
  return { stream: got.stream, rung: got.rung, label: track.label || '', deviceId: curId, devices: devs, settings: st };
}

// -> [title, text, canRetry]. Title always names the failed stage.
export function explainCamera(e) {
  const n = e && e.name, d = String((e && e.message) || e);
  if (n === 'InsecureContext') return ['Kamera açılmadı: təhlükəsiz ünvan lazımdır', 'Kamera yalnız HTTPS və ya http://localhost ünvanında işləyir. Səhifəni http://localhost:8080 kimi açın (IP ünvanı ilə işləməz).', false];
  if (n === 'NotSupported') return ['Kamera açılmadı: brauzer dəstəkləmir', 'Bu brauzer kameranı dəstəkləmir. Microsoft Edge və ya Chrome istifadə edin.', false];
  if (n === 'NotAllowedError' || n === 'SecurityError') return ['Kamera açılmadı: icazə verilməyib', 'Brauzerin ünvan sətrindəki kilid və ya kamera işarəsinə basıb Kamera üçün "İcazə ver" seçin, sonra "Yenidən cəhd et" düyməsini sıxın.', false];
  if (n === 'NotReadableError' || n === 'AbortError') return ['Kamera açılmadı: kamera məşğuldur', 'Kameranı başqa proqram istifadə edir (Teams, Zoom, Skype, başqa brauzer pəncərəsi). Onları bağlayıb yenidən cəhd edin.', true];
  if (n === 'NotFoundError') return ['Kamera açılmadı: kamera tapılmadı', 'Kameranın USB ilə qoşulduğunu yoxlayın. Windows-da Cihaz meneceri və Gizlilik parametrlərində kameranın aktiv olduğuna baxın.', true];
  if (n === 'OverconstrainedError') return ['Kamera açılmadı: kamera tələb olunan rejimi dəstəkləmir', d, true];
  if (n === 'TimeoutError') return ['Kamera açılmadı: kamera cavab vermir', d + '. Kameranı çıxarıb yenidən qoşun və ya brauzerin icazə sorğusuna baxın.', true];
  if (n === 'VideoStall') return ['Kamera açılmadı: görüntü gəlmir', d + '. Kameranı başqa proqram tutmuş ola bilər.', true];
  return ['Kamera açılmadı: ' + (n || 'xəta'), d, true];
}

// large step list for the "no camera" card (section C)
export const CAMERA_HELP = [
  'Teams, Zoom, Skype və başqa kamera proqramlarını bağlayın.',
  'Windows: Parametrlər → Gizlilik və təhlükəsizlik → Kamera. "Kamera girişi" və "Tətbiqlərə kameradan istifadə icazəsi ver" açıq olsun.',
  'Brauzer: ünvan sətrinin solundakı kilid işarəsi → Kamera → "İcazə ver". Sonra səhifəni yeniləyin (F5).',
  'Birdən çox kamera varsa, V düyməsi ilə növbəti kameraya keçin. D düyməsi texniki jurnalı göstərir.',
];
