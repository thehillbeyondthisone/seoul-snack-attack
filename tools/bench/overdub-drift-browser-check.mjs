// Isolated Chrome + actual keyboard/physics driving. QA placement only sets
// the starting point; the wake is never injected or manually marked visible.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const port = 9788;
const browser = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--no-first-run', '--no-default-browser-check',
  '--autoplay-policy=no-user-gesture-required', '--mute-audio',
  `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'snack-drift-'))}`, 'about:blank',
], { stdio: 'ignore', windowsHide: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws;
const errors = [];
try {
  let tabs;
  for (let i = 0; i < 40; i++) {
    try { tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break; }
    catch { await sleep(200); }
  }
  assert.ok(tabs, 'Chrome launched');
  ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = event => {
    const m = JSON.parse(event.data);
    if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.description || a.value).join(' '));
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => reject(new Error(`${method} timed out`)), 45000);
    pending.set(id, m => { clearTimeout(timer); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const key = (code, key, down) => send('Input.dispatchKeyEvent', { type: down ? 'keyDown' : 'keyUp', code, key });
  const shot = async name => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`_work/overdub-drift/${name}.png`, Buffer.from(r.data, 'base64'));
  };
  mkdirSync('_work/overdub-drift', { recursive: true });
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `${process.env.GAME_URL || 'http://127.0.0.1:5274/'}?world=pilot&building=stunt-block&gameplay=stunt&intro=off&overdub=review&time=dusk` });
  let ready = false;
  for (let i = 0; i < 180; i++) {
    ready = await evaluate('!!window.__seoul?.overdubVisuals && !!document.querySelector("#loading.done")');
    if (ready) break;
    await sleep(300);
  }
  assert.ok(ready, 'game loaded');
  await evaluate(`localStorage.setItem('snack-attack-stunt-overdub-v1','full')`);
  // The fresh profile defaults to Full. Start in the wide straight, away from
  // the ramp and props so a single steering/handbrake input is reproducible.
  await evaluate(`__seoul.phys.place(new __seoul.THREE.Vector3(-65,.85,-3), Math.PI/2)`);
  await evaluate(`document.querySelector('[data-overdub-activate]').click()`);
  for (let i = 0; i < 100; i++) {
    if (await evaluate('__seoul.overdub.active')) break;
    await sleep(200);
  }
  assert.equal(await evaluate('__seoul.overdub.active'), true);
  await evaluate(`window.wakeSamples=[]; const w=__seoul.overdubVisuals.driftWake; const original=w.update.bind(w);
    w.update=function(dt,s){ original(dt,s); window.wakeSamples.push({speed:s.vehicle?.speedKmh,intensity:this.intensity,vertices:this.trails[0].mesh.geometry.drawRange.count,position:s.vehicle?.position.toArray()});
      if(window.wakeSamples.length>4000) window.wakeSamples.shift(); };`);
  await key('KeyW', 'w', true);
  await sleep(3600);
  await key('KeyD', 'd', true);
  await key('Space', ' ', true);
  await sleep(500);
  await shot('drift-early');
  await sleep(400);
  await shot('drift-chase');
  await evaluate(`const s=__seoul; const render=s.renderer.render.bind(s.renderer);
    s.renderer.render=function(scene,camera){if(scene===s.scene){
      const p=s.phys.position;camera.position.set(p.x-9,p.y+6,p.z+9);camera.lookAt(p.x-3,p.y-.5,p.z);
    } return render(scene,camera); };`);
  await sleep(120);
  await shot('drift-detail');
  await key('Space', ' ', false);
  await key('KeyD', 'd', false);
  await key('KeyW', 'w', false);
  const report = await evaluate(`({samples:window.wakeSamples,frames:__seoul.overdubVisuals.frames,renderer:__seoul.renderer.getContext().getParameter(__seoul.renderer.getContext().RENDERER)})`);
  writeFileSync('_work/overdub-drift/drive.json', JSON.stringify(report, null, 2));
  console.log('Driving evidence', JSON.stringify({peak:Math.max(...report.samples.map(s=>s.intensity)),vertices:Math.max(...report.samples.map(s=>s.vertices)),speed:Math.max(...report.samples.map(s=>s.speed)),frames:report.frames}));
  assert.ok(report.samples.some(s => s.vertices > 12), 'real physics drift emits the wake');
  await sleep(2000);
  await evaluate(`document.querySelector('[data-overdub-mode]').click()`);
  assert.equal(await evaluate('__seoul.overdubVisuals.driftWake.group.visible'), false, 'Gentle clears wake');
  await shot('gentle');
  await evaluate(`document.querySelector('[data-overdub-mode]').click()`);
  await sleep(100);
  assert.equal(await evaluate('__seoul.overdubVisuals.group.visible'), false, 'Off hides effects');
  await shot('off');
  writeFileSync('_work/overdub-drift/browser-errors.json', JSON.stringify(errors,null,2));
  const actionable = errors.filter(e => !(typeof e === 'object' && e.source === 'network' && e.url?.endsWith('/favicon.ico')));
  if (errors.length !== actionable.length) console.log('Known unrelated asset warning: missing favicon.ico');
  assert.deepEqual(actionable, []);
  console.log('PASS browser: scene loaded, keyboard drift emitted tire wake, Gentle/Off clear it, no runtime/shader errors');
} finally { ws?.close(); browser.kill(); }
