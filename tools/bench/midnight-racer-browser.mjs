// WebGL complement to midnight-rally-check.mjs. Start on either approach
// to singer six and use real keys to start, accelerate, switch view and reset.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out = '_work/midnight-racer';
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
  await page.goto(url.href);
  await page.locator('#begin').click();
  await page.waitForFunction(() => window.__midnight?.runtime.stage === 'roam');
  for (const dir of [1,-1]) {
    const shot = label => page.screenshot({path:out + '/' + label + dir + '.png'});
    await page.evaluate(dir => {
      const r = window.__midnight.runtime;
      const {world, physics, street} = r;
      const singer = street.singers.find(s => s.id === 'roll');
      const {points} = world.index;
      const k = Math.round(singer.station*(points.length-1));
      let j = k;
      while (points[j].distanceTo(points[k]) < 13) j -= dir;
      const p = points[j].clone(), next = points[j+dir].clone().sub(p);
      physics.place(p.setY(p.y+2), Math.atan2(next.x,next.z));
      physics.controls = {throttle:0, brake:0, steer:0, handbrake:true};
      for (let i=0; i<140; i++) physics.step(1/120);
      r.resumeRoaming();
    }, dir);
    await page.waitForFunction(() => window.__midnight.runtime.rally.available());
    await page.waitForTimeout(550);
    assert.match(await page.locator('#interact').innerText(), /E.*Race Gimbap/);
    assert(await page.evaluate(() => {
      const {racer, player} = window.__midnight.runtime;
      return racer.group.visible && racer.group.worldToLocal(player.activePosition.clone()).z < 0;
    }), 'the resting character should face the truck');
    await shot('approach');
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => !!window.__midnight.runtime.rally.current);
    await page.keyboard.down('KeyW');
    await page.waitForFunction(() => window.__midnight.runtime.rally.current?.speed > 7.5, null, {timeout:6000});
    assert.equal(await page.evaluate(() => window.__midnight.runtime.rally.current.dir), dir);
    assert.match(await page.locator('#race-line').innerText(), /GIMBAP.*1 of 2/);
    assert.match(await page.locator('#gap').innerText(), /ahead|behind/);
    await shot('rolling');
    const drum = () => page.evaluate(() => window.__midnight.runtime.racer.group.getObjectByName('rollDrum').rotation.x);
    const first = await drum();
    const photo = await page.evaluate(() => {
      const {racer, camera, scene, renderer} = window.__midnight.runtime;
      const lens = camera.clone();
      const point = racer.group.position.clone();
      lens.position.copy(racer.group.localToWorld(point.clone().set(0,2.7,-7.34)));
      lens.lookAt(point.setY(point.y+1.45));
      lens.fov = 37;
      lens.updateProjectionMatrix();
      renderer.render(scene, lens);
      return renderer.domElement.toDataURL('image/png').split(',')[1];
    });
    writeFileSync(out + '/following' + dir + '.png', Buffer.from(photo,'base64'));
    await page.keyboard.press('KeyC');
    await page.waitForFunction(() => window.__midnight.runtime.cockpit);
    await shot('cab');
    assert.notEqual(await drum(), first, 'drum must roll with the road');
    await page.keyboard.up('KeyW');
    await page.keyboard.press('KeyR');
    await page.waitForFunction(() => !window.__midnight.runtime.rally.current);
    assert(await page.locator('#rally').isHidden());
    await page.waitForTimeout(1050);
    console.log('PASS  Gimbap on tour · approach', dir, '· face, E, progress, rolling, cockpit and R');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server?.close();
}
