// QA driver 2 (tester-added): state of src-mode page after boot. usage: node test/qa_a2.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const OUT = 'C:/Users/ssafarli/.kiro/crew/workspace/newyear-cam-review';
const PROFILE = OUT + '/tmp-profile3';
const BASE = 'file:///C:/Users/ssafarli/.kiro/crew/workspace/newyear-cam/';
mkdirSync(PROFILE, { recursive: true });
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--allow-file-access-from-files', '--window-size=1920,1080', '--remote-debugging-port=0', '--user-data-dir=' + PROFILE, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pf = PROFILE + '/DevToolsActivePort';
for (let i = 0; i < 100 && !existsSync(pf); i++) await sleep(200);
const port = readFileSync(pf, 'utf8').split('\n')[0];
const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(); const events = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method) events.push(d); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true }); return r.result.result.value; };
await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate', { url: BASE + 'index.html?src=test/no-face.png&debug=1' });
await sleep(15000);
const r = { body: await ev('document.body.className'), msgHidden: await ev('String(document.getElementById("msg").hidden)'), title: await ev('document.getElementById("msgTitle").textContent'), text: await ev('document.getElementById("msgText").textContent'), nycam: await ev('JSON.stringify(window.__nycam)'),
  errs: events.filter((e) => e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error' || e.method === 'Runtime.exceptionThrown').map((e) => JSON.stringify(e.params).slice(0, 300)) };
const s = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(OUT + '/screenshots/11_src_mode_state.png', Buffer.from(s.result.data, 'base64'));
await ev('document.getElementById("retryBtn").click()'); await sleep(8000);
r.afterRetry = { body: await ev('document.body.className'), nycam: await ev('JSON.stringify(window.__nycam)'), count: await ev('document.getElementById("countBig").textContent'), chip: await ev('document.getElementById("chipTime").textContent') };
const s2 = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(OUT + '/screenshots/12_idle_after_retry.png', Buffer.from(s2.result.data, 'base64'));
const fp = [];
for (let i = 0; i < 6; i++) { fp.push(await ev('JSON.stringify([window.__nycam.fps|0, +window.__nycam.detectMs.toFixed(1)])')); await sleep(1000); }
r.perf = fp;
await send('Emulation.setDeviceMetricsOverride', { width: 3840, height: 2160, deviceScaleFactor: 1, mobile: false }); await sleep(4000);
r.perf4k = await ev('JSON.stringify([window.__nycam.fps|0, +window.__nycam.detectMs.toFixed(1)])');
const s3 = await send('Page.captureScreenshot', { format: 'jpeg', quality: 60 });
writeFileSync(OUT + '/screenshots/13_idle_4k.jpg', Buffer.from(s3.result.data, 'base64'));
await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 700, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: BASE + 'test/costume_sheet.html' }); await sleep(3000);
const s4 = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(OUT + '/screenshots/09_costume_sheet.png', Buffer.from(s4.result.data, 'base64'));
writeFileSync(OUT + '/qa_a2.json', JSON.stringify(r, null, 1)); console.log(JSON.stringify(r, null, 1));
try { await send('Browser.close'); } catch (e) { /* ignore */ }
setTimeout(() => process.exit(0), 500);
