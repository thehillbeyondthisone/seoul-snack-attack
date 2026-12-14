// Isolated review of the production game loop using its existing test flag.
// Start on the marked throw box, then use the normal keyboard dispatcher.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dir = '_work/midnight-bowling';
mkdirSync(dir, { recursive: true });
const server = await createServer({ configFile: false, cacheDir: dir + '/vite',
  optimizeDeps: { exclude: ['three-mesh-bvh'] }, server: { host: '127.0.0.1', port: 0, hmr: false, watch: null } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true,
    args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const wait = fn => page.waitForFunction(fn, null, { timeout: 30000 });
  const shot = id => page.screenshot({ path: dir + '/' + id + '.png' });
  await page.goto(server.resolvedUrls.local[0] + 'midnight.html?test');
  await wait(() => window.__midnight?.runtime?.bowl);
  await page.locator('#begin').click();
  await wait(() => window.__midnight.runtime.stage === 'roam');
  await page.evaluate(() => {
    const { player, bowl } = window.__midnight.runtime;
    player._setMode('onFoot'); player.state = 'idle';
    player.position.copy(bowl.start); player.velocity.set(0, 0, 0);
    player._lastSafe.copy(player.position); player.heading = bowl.heading;
  });
  await wait(() => window.__midnight.runtime.bowl.snapshot().ready);
  await page.waitForTimeout(1100);
  await shot('ready');
  await page.keyboard.down('q');
  await wait(() => window.__midnight.runtime.bowl.snapshot().aiming);
  await page.waitForTimeout(980);
  await shot('aim');
  await page.keyboard.up('q');
  await wait(() => window.__midnight.runtime.bowl.snapshot().state === 'rolling');
  await shot('rolling');
  await wait(() => window.__midnight.runtime.bowl.snapshot().state === 'ready');
  await page.keyboard.press('q');
  await wait(() => window.__midnight.runtime.bowl.snapshot().state === 'result');
  await shot('result');
  const result = await page.evaluate(() => window.__midnight.runtime.bowl.snapshot());
  assert.equal(result.throws, 2);
  assert.equal(result.rounds, 1);
  await page.keyboard.press('e');
  await wait(() => window.__midnight.runtime.bowl.snapshot().throws === 0);
  assert.equal(await page.evaluate(() => window.__midnight.runtime.bowl.snapshot().best), result.best);
  assert.equal(await page.evaluate(() => window.__midnight.runtime.market.snapshot().flung), 0);
  assert.deepEqual(errors, []);
  console.log('PASS keyboard bowling, score, result, rerack and bell isolation', result);
} finally {
  await browser?.close(); await server.close();
}
