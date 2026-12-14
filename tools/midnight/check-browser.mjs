// Optional post-package smoke test. Run in a temporary browser profile on a
// fresh loopback port so the real game's save, playlist and port are untouched.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { gameAssets } from './assets.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out = resolve('_work/midnight-package-qa');
mkdirSync(out, { recursive: true });
const start = performance.now();
const full=process.argv.includes('--full-book');
const campaign=process.argv.includes('--campaign');
const host = spawn(resolve('_work/Midnight-Delivery/Midnight.exe'), ['--check-server'], {
  stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true, timeout: full ? 3600000 : campaign ? 600000 : 240000,
});
const done = once(host, 'exit');
const errors = [], warnings = [], requests = new Set();
let browser, page;
try {
  let url;
  for await (const line of createInterface({ input: host.stdout })) {
    if (line.startsWith('http://127.0.0.1:')) { url = new URL(line); break; }
  }
  assert(url);
  const hostMs = Math.round(performance.now() - start);
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome',
    headless: true, args: ['--mute-audio'] });
  page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const capture = name => page.screenshot({ path: resolve(out, name + '.png'), animations: 'disabled' });
  page.on('pageerror', e => errors.push(e.stack || e.message));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
    if (msg.type() === 'warning') warnings.push(msg.text());
  });
  page.on('response', r => {
    if (!r.ok()) errors.push(`${r.status()} ${r.url()}`);
    requests.add(new URL(r.url()).pathname);
  });
  await page.route('**/*', route => {
    const target = new URL(route.request().url());
    if (target.origin === url.origin || target.protocol === 'data:') return route.continue();
    errors.push('External asset ' + target.href);
    return route.abort();
  });
  await page.goto(url.href + '?test', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('#begin:visible, #error:visible', { timeout: 60000 });
  assert.equal(await page.locator('#error').isVisible(), false, await page.locator('#why').textContent());
  const titleMs = await page.evaluate(() => Math.round(performance.now()));
  const metrics = await page.evaluate(() => {
    const { renderer, scene } = window.__midnight.runtime;
    const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    const invalid = [];
    const geo = new Set();
    scene.traverse(o => {
      if (!o.geometry || geo.has(o.geometry)) return;
      geo.add(o.geometry);
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const { min, max } = o.geometry.boundingBox;
      if (![...min.toArray(), ...max.toArray(), ...o.matrixWorld.elements].every(Number.isFinite))
        invalid.push(o.name);
    });
    return { driver: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
      geometry: geo.size, invalid, title: { ...renderer.info.render } };
  });
  console.log('Title', { hostMs, titleMs, ...metrics });
  assert.deepEqual(metrics.invalid, []);
  await capture('title');
  await page.click('#begin');
  await page.waitForFunction(() => window.__midnight.runtime.stage === 'roam'
    && window.__midnight.runtime.radio.music.audio.currentTime > .05
    && !document.getElementById('gps').hidden);
  const bounds = await page.evaluate(async () => {
    const { renderer } = window.__midnight.runtime;
    const misses = [];
    for (const btn of document.querySelectorAll('#play-hud button')) {
      const r = btn.getBoundingClientRect();
      if (r.width && (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight))
        misses.push(btn.id);
    }
    const samples = [];
    let last = performance.now();
    for (let i = 0; i < 15; i++) {
      await new Promise(requestAnimationFrame);
      const t = performance.now();
      samples.push(Math.round(t-last));
      last = t;
    }
    return { misses, roam: { ...renderer.info.render }, samples };
  });
  console.log('Roam', bounds);
  assert.deepEqual(bounds.misses, []);
  await capture('truck');
  await page.keyboard.press('KeyF');
  await page.waitForFunction(() => window.__midnight.runtime.player.mode === 'onFoot');
  await capture('courier');
  await page.keyboard.press('KeyP');
  await page.waitForFunction(() => window.__midnight.runtime.radio.deck.tapeA != null);
  await capture('tapes');
  const tapes = await page.locator('.tape-card').count();
  assert.equal(tapes, 12);
  const durations = [];
  for (let i = 0; i < tapes; i++) {
    if (i) await page.locator('.tape-card').nth(i).click();
    await page.waitForFunction(i => {
      const music = window.__midnight.runtime.radio.music;
      return music.index === i && !music.audio.paused && music.audio.currentTime > .05 && Number.isFinite(music.audio.duration);
    }, i, { timeout: 12000 });
    durations.push(await page.evaluate(() => Math.round(window.__midnight.runtime.radio.music.audio.duration)));
  }
  for (const path of gameAssets().filter(p => /\.(glb|mp3)$/.test(p))) {
    assert(requests.has('/' + path), 'Never loaded ' + path);
  }
  if (process.argv.includes('--case')) {
    const { checkUnclaimed } = await import('../bench/midnight-unclaimed-browser.mjs');
    await checkUnclaimed(page, capture);
  }
  assert.deepEqual(errors, []);
  console.log(`PASS  ${requests.size} resources · all ${tapes} MP3s playing · timings in seconds`, durations);
  console.log('Warnings', warnings);
  writeFileSync(resolve(out, 'report.json'), JSON.stringify({
    hostMs, titleMs, ...metrics, ...bounds, warnings, durations, requests: [...requests].sort(),
  }, null, 2));
  if(campaign || full) {
    await browser.close();
    browser=page=null;
    async function play(ko) {
      const args=[full?'tools/bench/midnight-full-book-browser.mjs':'tools/bench/midnight-campaign-browser.mjs'];
      if(ko)args.push('--ko');
      const drive=spawn(process.execPath,args,{stdio:'inherit',windowsHide:true,
        env:{...process.env,SNACK_TEST_URL:url.origin}});
      const [code]=await once(drive,'exit');
      assert.equal(code,0,'Packaged campaign did not finish cleanly ('+(ko?'ko':'en')+')');
    }
    const korean=process.argv.includes('--ko');
    const both=full && !korean && !process.argv.includes('--en');
    for(const ko of both?[false,true]:[korean])await play(ko);
  }
} catch (error) {
  console.error('Errors', errors, 'Warnings', warnings);
  if (page && !page.isClosed()) await page.screenshot({path:resolve(out, 'failure.png')}).catch(() => {});
  throw error;
} finally {
  await browser?.close();
  host.stdin.end('\n');
  await done;
}
