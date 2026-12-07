// QA driver (tester-added). Launches headless Edge once, drives the page over CDP, writes screenshots + qa_result.json.
// usage: node test/qa_cdp.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const OUT = 'C:/Users/ssafarli/.kiro/crew/workspace/newyear-cam-review';
const SHOTS = OUT + '/screenshots';
const PROFILE = OUT + '/tmp-profile';
const BASE = 'file:///C:/Users/ssafarli/.kiro/crew/workspace/newyear-cam/';
mkdirSync(SHOTS, { recursive: true }); mkdirSync(PROFILE, { recursive: true });

const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--allow-file-access-from-files', '--use-fake-ui-for-media-stream',
  '--use-fake-device-for-media-stream', '--window-size=1920,1080', '--remote-debugging-port=0', '--user-data-dir=' + PROFILE, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let portFile = PROFILE + '/DevToolsActivePort';
for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(200);
const port = readFileSync(portFile, 'utf8').split('\n')[0];
let list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(); const events = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method) events.push(d); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result && r.result.result ? r.result.result.value : r; };
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${SHOTS}/${name}.png`, Buffer.from(r.result.data, 'base64')); };
const key = async (k, code) => {
  const text = k.length === 1 ? k : undefined;
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: code || ('Key' + k.toUpperCase()), text });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: code || ('Key' + k.toUpperCase()) });
};
await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
await send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Baku' });

const result = { scenarios: {} };
function drain(tag) {
  const out = [];
  for (const e of events.splice(0)) {
    if (e.method === 'Runtime.exceptionThrown') out.push('EXC ' + JSON.stringify(e.params.exceptionDetails.exception && e.params.exceptionDetails.exception.description || e.params.exceptionDetails.text));
    else if (e.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'warn', 'assert'].includes(e.params.type)) out.push('CONSOLE.' + e.params.type + ' ' + e.params.args.map((a) => a.value || a.description || '').join(' '));
    else if (e.method === 'Log.entryAdded' && ['error', 'warning'].includes(e.params.entry.level)) out.push('LOG.' + e.params.entry.level + ' ' + e.params.entry.text + ' ' + (e.params.entry.url || ''));
    else if (e.method === 'Network.loadingFailed') out.push('NETFAIL ' + e.params.errorText + ' ' + (e.params.blockedReason || ''));
  }
  result.scenarios[tag] = result.scenarios[tag] || {}; result.scenarios[tag].problems = out; return out;
}
async function nav(url, wait = 1500) { await send('Page.navigate', { url }); await sleep(wait); }

// ---- A. idle, src=no-face.png, debug
await nav(BASE + 'index.html?src=test/no-face.png&debug=1', 14000);
await shot('01_idle_debug');
result.scenarios.A = { nycam: await ev('JSON.stringify(window.__nycam)'), count: await ev('document.getElementById("countBig").textContent'), chip: await ev('document.getElementById("chipTime").textContent'),
  fonts: await ev('[...document.fonts].map(f=>f.family+":"+f.status).join(",")'), logo: await ev('(()=>{const l=document.getElementById("logo");return l?[l.complete,l.naturalWidth,l.hidden].join("/"):"removed"})()'),
  tz: await ev('Intl.DateTimeFormat().resolvedOptions().timeZone + " " + new Date().toString()'), now: await ev('Date.now()') };
drain('A');
// nycam sample over 5s for fps/detect
const samples = [];
for (let i = 0; i < 5; i++) { samples.push(await ev('JSON.stringify(window.__nycam)')); await sleep(1000); }
result.scenarios.A.samples = samples;

// ---- B. keys (still idle page, so costume invisible; verify state via select & toast)
const keyState = {};
for (const k of ['1', '2', '3', '4', '5', '6', '7']) { await key(k, 'Digit' + k); keyState[k] = await ev('document.getElementById("costumeSel").value + "|" + document.getElementById("toast").textContent'); }
await key('0', 'Digit0'); keyState['0'] = await ev('document.getElementById("costumeSel").value + "|" + document.getElementById("toast").textContent');
await key('m'); keyState.M = await ev('document.querySelector("[data-act=mirror]").className');
await key('m'); keyState.M2 = await ev('document.querySelector("[data-act=mirror]").className');
await key('h'); await sleep(300); keyState.H = await ev('String(!document.getElementById("help").hidden)'); await shot('02_help'); await key('h');
await key('b'); await sleep(4000); keyState.B = await ev('document.querySelector("[data-act=bg]").className + "|" + document.getElementById("toast").textContent + "|" + JSON.stringify(window.__nycam)'); await shot('03_bg_toggle');
await key('b'); await sleep(500);
await key('p'); await sleep(1500); keyState.P1 = await ev('document.getElementById("countdown").textContent + "|hidden=" + document.getElementById("countdown").hidden'); await shot('04_photo_countdown');
await sleep(3500); keyState.P2 = await ev('"photo hidden=" + document.getElementById("photo").hidden'); await shot('05_photo_shown');
await key('f'); await sleep(500); keyState.F = await ev('String(!!document.fullscreenElement)');
result.scenarios.B = { keyState }; drain('B');

// ---- C. real getUserMedia path with fake device
await nav(BASE + 'index.html?debug=1', 1500);
await shot('06_start_screen');
await ev('document.getElementById("startBtn").click()');
await sleep(12000);
await shot('07_fake_camera_running');
result.scenarios.C = { nycam: await ev('JSON.stringify(window.__nycam)'), tracks: await ev('document.body.className') };
// simulate track ended -> reconnect
result.scenarios.C.trackEnd = await ev('(async()=>{const v=document.getElementById("cam");const t=v.srcObject.getVideoTracks()[0];t.stop();t.dispatchEvent(new Event("ended"));if(t.onended)t.onended();return "fired"})()');
await sleep(7000); await shot('08_after_track_end');
result.scenarios.C.afterEnd = await ev('JSON.stringify({n:window.__nycam,live:document.getElementById("cam").srcObject&&document.getElementById("cam").srcObject.getVideoTracks()[0].readyState,toast:document.getElementById("toast").textContent})');
drain('C');

// ---- D. costume sheet (synthetic poses)
await nav(BASE + 'test/costume_sheet.html', 3000);
await shot('09_costume_sheet');
result.scenarios.D = { text: await ev('document.title') }; drain('D');

// ---- E. mirror off + idle at other viewport 1280x720
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await nav(BASE + 'index.html?src=test/no-face.png', 6000); await shot('10_idle_1280x720');
drain('E');

writeFileSync(OUT + '/qa_result.json', JSON.stringify(result, null, 1));
console.log(JSON.stringify(result, null, 1));
try { await send('Browser.close'); } catch (e) { /* ignore */ }
ws.close(); setTimeout(() => process.exit(0), 500);
