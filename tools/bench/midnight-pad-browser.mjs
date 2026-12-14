// Standard Gamepad API journey. No synthetic DOM clicks, key events, game
// handlers, teleports or save fixtures. Keep Playwright outside the page until
// the run completes so evaluation never grants an accidental audio gesture.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

async function runController() {
  const buzz=[];
  const pad = {
    vibrationActuator:{playEffect(type,args){buzz.push({type,...args});return Promise.resolve('complete');},reset(){}},
    mapping: 'standard', index: 0, connected: true, id: 'Virtual standard gamepad',
    axes: [0, 0, 0, 0],
    buttons: Array.from({length: 17}, () => ({value: 0, pressed: false, touched: false})),
    get timestamp() { return performance.now(); },
  };
  Object.defineProperty(navigator, 'getGamepads', {value: () => [pad, null, null, null]});
  const A=0, B=1, X=2, Y=3, LT=6, RT=7, VIEW=8, LS=10, RS=11, UP=12, DOWN=13, LEFT=14, RIGHT=15;
  const frame = () => new Promise(requestAnimationFrame);
  const report = {passed: [], failures: []};
  const expect = (ok, label) => (ok ? report.passed : report.failures).push(label);
  const wait = async (test, label, timeout = 6000) => {
    const start = performance.now();
    while (!test()) {
      if (performance.now() - start > timeout) throw new Error('Timeout waiting for ' + label);
      await frame();
    }
  };
  async function button(index, down) {
    pad.buttons[index] = {pressed: down, touched: down, value: Number(down)};
    await frame();
    await frame();
  }
  async function tap(index) {
    await button(index, true);
    await button(index, false);
  }
  const focused = selector => document.activeElement?.matches(selector);
  async function moveTo(selector, key=DOWN) {
    for (let i=0; i<36 && !focused(selector); i++) await tap(key);
    if (!focused(selector)) throw new Error('Unreachable via D-pad ' + selector);
  }
  try {
    await wait(() => window.__midnight && focused('#begin'), 'title focus', 60000);
    const {runtime:r, hud} = window.__midnight;
    const {night, market, player, gear, radio, input} = r;
    await tap(DOWN);
    await tap(A);
    expect(hud.tab === 'controls' && input.mode === 'gamepad', 'Title → Controls');
    await tap(B);
    expect(!hud.tab && focused('#begin'), 'B closes title menu');
    await moveTo('#title [data-tab="options"]');
    await tap(A);
    await moveTo('input[data-pref="music"]');
    const volume = night.preferences.music;
    await tap(LEFT);
    expect(night.preferences.music === Math.round(volume*100-5)/100, 'D-pad adjusts volume');
    await tap(RIGHT);
    await tap(B);
    await tap(A);
    await wait(() => r.stage === 'roam' && !r.paused && player.isDriving, 'driving');
    expect(input.mode === 'gamepad', 'A starts shift');

    await tap(RS);
    expect(r.cockpit, 'RS cockpit');
    await tap(RS);
    expect(!r.cockpit, 'RS chase');
    const current=radio.music.index;
    await tap(5);
    expect(radio.music.index===(current+1)%12 && !r.paused,'RB changes tape while driving');
    await tap(DOWN);
    expect(radio.music.index===current && !r.paused,'D-pad down restores previous tape');
    await button(LS, true);
    await wait(() => market.snapshot().charge > .7 || r.cockpit, 'LS charge');
    expect(!r.cockpit && market.snapshot().held, 'LS bell');
    await button(LS, false);
    expect(night.has('fling') && market.snapshot().flung >= 3, 'LS release earns fling stamp');
    expect(buzz.some(b=>b.type==='dual-rumble' && b.strongMagnitude>.3),'Fling sends a short rumble');

    await tap(VIEW);
    expect(hud.tab === 'pause' && r.paused, 'View pauses');
    await tap(X);
    expect(hud.tab==='map','View then X opens map');
    await tap(B);await tap(VIEW);await tap(Y);
    expect(hud.tab==='journal','View then Y opens stamps');
    await tap(B);await tap(VIEW);
    await moveTo('#tabs [data-tab="journal"]', UP);
    await tap(A);
    expect(hud.tab === 'journal' && r.paused, 'D-pad → Stamps');
    await tap(B);
    expect(!r.paused && player.isDriving, 'B resumes without exiting truck');
    await tap(VIEW);
    await moveTo('[data-action="deck"]');
    await tap(A);
    await wait(() => radio.deck.isOpen() && radio.deck.tapeA, 'tape deck');
    const track = radio.music.index;
    await moveTo('.t-next', UP);
    await tap(A);
    await wait(() => radio.music.index !== track, 'next tape');
    await tap(B);
    expect(!r.paused && player.isDriving, 'Tape deck navigation and B close');

    await tap(B);
    await wait(() => player.mode === 'onFoot' && player.grounded, 'on foot');
    expect(gear.snapshot().selected === 'tray', 'B steps out');
    for (const id of ['umbrella', 'tow', 'tray', 'umbrella']) {
      await tap(RIGHT);
      expect(gear.snapshot().selected === id, 'Cycle to ' + id);
    }
    await tap(A);
    await button(LT, true);
    await wait(() => gear.umbrella.open, 'umbrella glide');
    expect(!player.grounded && !player.isStunting, 'A jump + LT glide');
    await button(LT, false);
    await wait(() => player.grounded, 'landing');
    const delivery = r.orders.delivery;
    pad.axes[1] = -1;
    await wait(() => delivery.snapshot().canInteract, 'stick walk to shop');
    pad.axes[1] = 0;
    await tap(X);
    expect(delivery.state === 'delivering', 'Left stick walk + X pickup');
    await tap(Y);
    expect(player.isDriving && delivery.state === 'delivering', 'Y recovery keeps supper');
    // Reset drops the truck above the road. Ignore suspension travel and
    // vertical velocity when testing acceleration or braking.
    await wait(() => r.physics.groundedWheels >= 2, 'truck landing');
    await button(RT, true);
    await wait(() => r.physics.forwardSpeed > 2, 'throttle');
    await button(RT, false);
    await tap(Y);
    await wait(() => r.physics.groundedWheels >= 2, 'truck landing');
    expect(player.isDriving && Math.abs(r.physics.forwardSpeed) < 1 && delivery.state === 'delivering', 'RT drive + Y reset');
    report.audio = {userGesture:navigator.userActivation.hasBeenActive, state:radio.music.ctx?.state,
      paused:radio.music.audio.paused, time:radio.music.audio.currentTime, error:radio.music.lastError?.name,
      wantsMusic:radio.music.wantPlaying, hint:!!document.getElementById('sound-unlock')?.getClientRects().length};
    if (report.audio.state === 'suspended' && report.audio.wantsMusic && !report.audio.userGesture)
      expect(report.audio.hint, 'Sound activation hint');
  } catch (error) {
    report.failures.push(error.message);
    const {runtime:r, hud} = window.__midnight || {};
    report.atFailure = {stage:r?.stage, mode:r?.player.mode, selected:r?.gear.snapshot().selected,
      tab:hud?.tab, focus:document.activeElement?.outerHTML.slice(0, 150)};
  }
  console.log('PAD_RESULT ' + JSON.stringify(report));
}

const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out = '_work/midnight-pad';
mkdirSync(out, {recursive:true});
const server = process.env.SNACK_TEST_URL ? null : await createServer({
  configFile:false, cacheDir:out + '/vite', optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1', port:0, hmr:false, watch:null},
});
let browser;
try {
  await server?.listen();
  const url = new URL('/midnight.html?test', process.env.SNACK_TEST_URL || server.resolvedUrls.local[0]);
  browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome', headless:true});
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  const result = page.waitForEvent('console', {predicate:m => m.text().startsWith('PAD_RESULT '), timeout:100000});
  await page.addInitScript(runController);
  await page.goto(url.href, {waitUntil:'domcontentloaded'});
  const report = JSON.parse((await result).text().slice('PAD_RESULT '.length));
  console.log(report);
  await page.screenshot({path:out + '/journey.png'});
  assert.deepEqual([...errors, ...report.failures], []);
  console.log('PASS  Standard Gamepad API · ' + report.passed.length + ' checks');
  if (report.audio.paused || report.audio.state === 'suspended') {
    // Controller-only play cannot unlock sound in some browser profiles.
    // Confirm an otherwise unbound user gesture restores the soundtrack.
    await page.keyboard.press('Shift');
    await page.waitForFunction(() => {
      const {music} = window.__midnight.runtime.radio;
      return music.ctx?.state === 'running' && !music.audio.paused && music.audio.currentTime > .1
        && document.getElementById('sound-unlock').hidden;
    }, null, {timeout:8000});
    console.log('PASS  Playback after one keyboard gesture');
  }
} finally {
  await browser?.close();
  await server?.close();
}
