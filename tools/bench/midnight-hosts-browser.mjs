// Inspect both actual serving counters in the game, then use each door.
// Position fixtures replace the long walk. The E handoffs are genuine.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out = '_work/midnight-hosts';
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
  await page.keyboard.press('KeyF');
  await page.waitForFunction(() => window.__midnight.runtime.player.mode === 'onFoot');
  for (const name of ['tteok', 'honey']) {
    await page.evaluate(() => {
      const r = window.__midnight.runtime;
      const {player, world, orders} = r;
      const {point, front} = orders.delivery.site;
      player.position.copy(point).addScaledVector(front, 1.45);
      const p = player.position;
      p.y = world.findGround(p.x, p.z).point.y;
      player.velocity.set(0,0,0);
      player.state = 'idle';
      player.grounded = true;
      player.heading = Math.atan2(-front.x, -front.z);
      r.resumeRoaming();
    });
    await page.waitForFunction(() => window.__midnight.runtime.orders.delivery.snapshot().canInteract);
    await page.waitForTimeout(550);
    await page.screenshot({path:out + '/' + name + '-door.png'});
    const portrait = await page.evaluate(name => {
      const {renderer, scene, camera, hosts} = window.__midnight.runtime;
      const body = scene.getObjectByName(name);
      const joint = body.getObjectByName(name + 'Wave');
      const start = joint.rotation.z;
      hosts.update(0, {beat:1});
      const paused = joint.rotation.z;
      let min = Infinity, max = -Infinity;
      for (let i=0; i<65; i++) {
        hosts.update(1/60, {beat:.4});
        min = Math.min(min, joint.rotation.z);
        max = Math.max(max, joint.rotation.z);
      }
      const shot = camera.clone();
      const stand = body.parent;
      const origin = stand.position.clone();
      shot.position.copy(stand.localToWorld(origin.clone().set(.04,.95,2.13)));
      shot.lookAt(origin.setY(origin.y+.63));
      shot.fov = 42;
      shot.updateProjectionMatrix();
      renderer.render(scene, shot);
      const image = renderer.domElement.toDataURL('image/png').split(',')[1];
      hosts.update(.02, {beat:.8, reduced:true});
      return {image, start, paused, swing:max-min, stop:joint.rotation.z, visible:stand.visible,
        colours:!!body.geometry.attributes.color};
    }, name);
    writeFileSync(out + '/' + name + '.png', Buffer.from(portrait.image,'base64'));
    assert(portrait.visible && portrait.colours);
    assert.equal(portrait.start, portrait.paused);
    assert(portrait.swing>.65 && Math.abs(portrait.stop)<1e-5);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(name => window.__midnight.runtime.scene.getObjectByName(name).position.y > .035,
      name, {timeout:4500});
    console.log('PASS ', name, '· door interaction, wave, pause, reduced motion and celebration');
  }
  assert(await page.evaluate(() => window.__midnight.runtime.night.has('supper')));
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server?.close();
}
