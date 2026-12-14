// Real Mokpo/media/input smoke check against an already-running Vite server.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const baseUrl = process.env.SNACK_TEST_URL || 'http://127.0.0.1:5273';
const port = 9700 + Math.floor(Math.random() * 200);
const output = '_work/mokpo-music-qa';
const browser = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check',
  '--mute-audio', `--remote-debugging-port=${port}`,
  `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'snack-mokpo-music-'))}`, 'about:blank',
], { stdio: 'ignore', windowsHide: true });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let ws;
try {
  let tabs;
  for (let i = 0; i < 50; i++) {
    try { tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break; }
    catch { await sleep(200); }
  }
  assert.ok(tabs, 'Chrome launched');
  ws = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map(), errors = [];
  ws.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id) { pending.get(message.id)?.(message); pending.delete(message.id); }
    else if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') errors.push(message.params.args.map(arg => arg.value || arg.description).join(' '));
  };
  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const next = ++id;
      const timer = setTimeout(() => { pending.delete(next); reject(new Error(`Timed out: ${method}`)); }, 20000);
      pending.set(next, message => { clearTimeout(timer); message.error ? reject(new Error(JSON.stringify(message.error))) : resolve(message.result); });
      ws.send(JSON.stringify({ id: next, method, params }));
    });
  }
  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
  async function until(expression, label, milliseconds = 15000) {
    const end = Date.now() + milliseconds;
    while (Date.now() < end) { if (await evaluate(expression)) return; await sleep(150); }
    console.error('STATE', await evaluate(`(()=>{const s=window.__mokpoStudy;return s?{deck:s.deck.isOpen(),paused:s.paused,index:s.soundtrack.index,musicPaused:s.soundtrack.paused,time:s.soundtrack.audio.currentTime,error:s.soundtrack.lastError?.message}:document.querySelector('#error')?.textContent})()`));
    throw new Error(`Timed out: ${label}`);
  }
  async function key(code, keyName, held = 180) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: keyName });
    await sleep(held);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: keyName });
    await sleep(180);
  }
  async function click(selector) {
    // Deck opening changes its transform for 350 ms; a moving target can put
    // the actual trusted pointer hit on the neighboring tape.
    if (selector.startsWith('.tape-card')) await sleep(450);
    const point = await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
    await sleep(180);
  }
  async function screenshot(name) {
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`${output}/${name}.png`, Buffer.from(shot.data, 'base64'));
  }
  async function navigate(suffix = '') {
    await send('Page.navigate', { url: `${baseUrl}/mokpo-study.html${suffix}` });
    await until('!!window.__mokpoStudy && document.querySelector("#speed").dataset.ready === "true"', 'Mokpo boots', 40000);
  }
  await send('Runtime.enable');
  await send('Page.enable');
  // This profile is disposable. Protect regular-game preferences with sentinels
  // before Mokpo can initialize, then compare them after every reload.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    if(location.pathname.endsWith('/mokpo-study.html')&&!localStorage.getItem('mokpo-music-test-seeded')){
      localStorage.setItem('snack-attack-track','4');
      localStorage.setItem('snack-attack-playlist-v1','main playlist sentinel');
      localStorage.setItem('snack-attack-save','{"deliveries":8,"unlockedTapes":["dive.mp3"]}');
      localStorage.setItem('snack-attack-music','0.42');
      localStorage.setItem('mokpo-music-test-seeded','1');
    }` });
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await navigate();
  console.log('PASS Mokpo boots');
  mkdirSync(output, { recursive: true });
  const mainStorage = `JSON.stringify(['snack-attack-track','snack-attack-playlist-v1','snack-attack-save','snack-attack-music'].map(k=>[k,localStorage.getItem(k)]))`;
  const mainBefore = await evaluate(mainStorage);
  if (!process.argv.includes('--landscape-only')) {
  await click('#music-launcher');
  await until('__mokpoStudy.deck.isOpen() && !__mokpoStudy.soundtrack.paused && __mokpoStudy.soundtrack.audio.currentTime > .1', 'first gesture starts real MP3');
  await until('!!__mokpoStudy.deck.tapeA', 'existing 3D cassette loads');
  console.log('PASS first gesture plays real MP3 and existing cassette asset loads');
  assert.deepEqual(await evaluate(`({count:document.querySelectorAll('.tape-card').length,locked:document.querySelectorAll('.tape-card.locked').length})`), { count: 12, locked: 0 });
  assert.equal(await evaluate('document.querySelector(".rack-note").textContent.includes("deliveries")'), false, 'free-roaming rack has no delivery requirement');
  await screenshot('deck-1280x800');

  await click('.tape-card:nth-child(12)');
  await until('__mokpoStudy.soundtrack.index === 11 && !__mokpoStudy.soundtrack.paused', 'Dive plays directly from the rack');
  await click('.t-next');
  await until('__mokpoStudy.soundtrack.index === 0 && !__mokpoStudy.soundtrack.paused', 'next wraps');
  await click('.t-prev');
  await until('__mokpoStudy.soundtrack.index === 11 && !__mokpoStudy.soundtrack.paused', 'previous wraps');
  await click('.t-play');
  assert.equal(await evaluate('__mokpoStudy.soundtrack.paused'), true, 'transport pauses');
  await key('KeyQ', 'q');
  assert.equal(await evaluate('__mokpoStudy.soundtrack.paused'), true, 'another gesture preserves manual music pause');
  await click('.t-play');
  await until('!__mokpoStudy.soundtrack.paused', 'transport resumes');
  await click('.t-mute');
  assert.equal(await evaluate('__mokpoStudy.soundtrack.audio.muted'), true, 'mute reaches real media');
  await click('.t-mute');
  assert.equal(await evaluate('__mokpoStudy.soundtrack.audio.muted'), false, 'unmute reaches real media');
  await key('Escape', 'Escape');
  assert.equal(await evaluate('__mokpoStudy.deck.isOpen()'), false, 'Escape closes the deck');
  assert.equal(await evaluate('__mokpoStudy.paused'), false, 'Escape does not also pause Mokpo');
  await key('Space', ' ');
  assert.equal(await evaluate('__mokpoStudy.deck.isOpen()'), false, 'Space after launcher access does not reopen the deck');

  // Prime a live timer directly: pickup/route correctness has its own native
  // checks; this fixture specifically exercises overlay suspension.
  await evaluate(`(()=>{const d=__mokpoStudy.delivery;d.restart({timing:'timed'});d.state='delivering';})()`);
  await sleep(250);
  assert.ok(await evaluate('__mokpoStudy.delivery.elapsed > 0'), 'timer advances before opening deck');
  await key('KeyP', 'p');
  await until('__mokpoStudy.deck.isOpen()', 'P opens the deck');
  const frozen = `(()=>{const s=__mokpoStudy,g=s.gear.snapshot();return {truck:s.physics.position.toArray(),player:s.player.position.toArray(),elapsed:s.delivery.elapsed,mode:s.player.mode,gear:{selected:g.selected,tray:g.tray.active,bounces:g.tray.courierBounces,glide:g.umbrella.glideSeconds,tow:g.tow.length},paused:s.delivery.paused}})()`;
  const before = await evaluate(frozen), songBefore = await evaluate('__mokpoStudy.soundtrack.audio.currentTime');
  await key('KeyW', 'w', 650);
  assert.deepEqual(await evaluate(frozen), before, 'deck freezes vehicle, player, gear and timed delivery');
  assert.equal(before.paused, true);
  assert.ok(await evaluate('__mokpoStudy.soundtrack.audio.currentTime') > songBefore + .2, 'MP3 keeps advancing while gameplay is paused');
  await key('Escape', 'Escape');
  const truckBefore = await evaluate('__mokpoStudy.physics.position.toArray()');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w' });
  await until(`__mokpoStudy.physics.position.distanceTo({x:${truckBefore[0]},y:${truckBefore[1]},z:${truckBefore[2]}}) > .05`, 'closing deck resumes actual W driving', 7000);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w' });
  const truckAfter = await evaluate('__mokpoStudy.physics.position.toArray()');
  assert.ok(Math.hypot(...truckAfter.map((n, i) => n - truckBefore[i])) > .05, 'closing the deck resumes actual driving');
  console.log('PASS transport, mute, overlay freeze, timer, Escape/Space and resumed driving');

  await click('#pause');
  assert.equal(await evaluate('__mokpoStudy.paused'), true);
  await click('#music-launcher');
  await key('Escape', 'Escape');
  assert.equal(await evaluate('__mokpoStudy.paused'), true, 'closing deck retains an existing manual pause');
  assert.equal(await evaluate('document.querySelector("#pause").textContent'), 'Resume');
  await click('#pause');
  await click('#music-launcher');
  await click('.tape-card:nth-child(10)');
  await until('__mokpoStudy.soundtrack.index === 9 && !__mokpoStudy.soundtrack.paused', 'remembered track selected');
  await key('Escape', 'Escape');
  assert.equal(await evaluate(mainStorage), mainBefore, 'main-game storage remains unchanged');
  await screenshot('roaming-1280x800');
  await navigate();
  assert.equal(await evaluate('__mokpoStudy.soundtrack.index'), 9, 'Mokpo remembers its selected cassette after reload');
  assert.equal(await evaluate(mainStorage), mainBefore);
  console.log('PASS manual pause, remembered selection reload and unchanged main-game storage');
  }

  for (const [width, height] of (process.argv.includes('--landscape-only') ? [[844, 390]] : [[390, 844], [844, 390]])) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await navigate('?touch=on');
    assert.equal(await evaluate('document.body.classList.contains("touch-controls-active")'), true, 'touch controls are actually enabled');
    const launcher = await evaluate(`(()=>{const e=document.querySelector('#music-launcher'),r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {inside:r.left>=8&&r.top>=8&&r.right<=innerWidth-8&&r.bottom<=innerHeight-8,hit:e===hit||e.contains(hit),width:r.width,height:r.height}})()`);
    assert.ok(launcher.inside && launcher.hit && launcher.width >= 44 && launcher.height >= 44, `${width}x${height}: cassette launcher fits and receives pointer hits`);
    await screenshot(`roaming-${width}x${height}`);
    await click('#music-launcher');
    await until('__mokpoStudy.deck.isOpen()', 'mobile launcher opens deck');
    await until(`(()=>{const r=document.querySelector('.deck-unit').getBoundingClientRect();return r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1})()`, 'mobile deck opening settles inside viewport');
    const layout = await evaluate(`(()=>{const e=document.querySelector('.deck-unit'),r=e.getBoundingClientRect();return {inside:r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,bounds:[r.x,r.y,r.width,r.height],scrolling:e.scrollHeight>e.clientHeight,transform:getComputedStyle(e).transform,fit:document.querySelector('.cassette-deck').style.getPropertyValue('--deck-fit')}})()`);
    await screenshot(`deck-${width}x${height}`);
    console.log('LAYOUT', width, height, JSON.stringify(layout));
    assert.ok(layout.inside, `${width}x${height}: deck fits`);
    // Touch overlays intentionally scroll on short landscape displays, keeping
    // full-sized buttons instead of shrinking the whole player below 44px.
    const reachable = await evaluate(`(()=>{const es=[...document.querySelectorAll('.tape-card,.deck-transport button')];return es.map(e=>{e.scrollIntoView({block:'nearest',behavior:'instant'});const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {inside:r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,hit:e===hit||e.contains(hit),height:r.height}})})()`);
    assert.equal(reachable.length, 16);
    assert.ok(reachable.every(e => e.inside && e.hit && e.height >= 44), `${width}x${height}: every tape and transport remains reachable at full touch size`);
    await screenshot(`deck-controls-${width}x${height}`);
    await click('.deck-eject');
    assert.equal(await evaluate('__mokpoStudy.deck.isOpen()'), false);
    assert.equal(await evaluate(mainStorage), mainBefore);
    console.log(`PASS ${width}x${height} touch launcher/deck layout`);
  }
  assert.deepEqual(errors, [], 'no browser exceptions or console errors');
  console.log(process.argv.includes('--landscape-only') ? 'PASS Mokpo landscape touch layout' : 'PASS Mokpo real MP3 gesture, twelve tapes, transport/mute, keyboard/launcher, gameplay/timer pause, driving resume and isolated selection reload');
  console.log(`Screenshots: ${output}`);
} finally {
  ws?.close();
  browser.kill();
}
