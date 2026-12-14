// Optional extension of the offline Chrome check. Spawn beside each activity
// to isolate input and event routing. Every action uses the actual keyboard.
import assert from 'node:assert/strict';

export async function checkUnclaimed(page, capture) {
  async function place(site) {
    await page.evaluate(site => {
      const { player, activities, street, world } = window.__midnight.runtime;
      const { toss, lookout } = activities.layout;
      const p = site === 'crate' ? toss.launch : site === 'view' ? lookout.view
        : street.singers.find(s => s.id === 'fish').point;
      player.position.copy(p);
      player.position.y = world.findGround(p.x, p.z).point.y;
      player.velocity.set(0, 0, 0);
      player.state = 'idle';
      player.grounded = true;
      player.heading = Math.atan2(toss.direction.x, toss.direction.z);
      // Face the camera and courier down the throw lane together.
      if (site === 'crate') window.__midnight.runtime.resumeRoaming();
    }, site);
    await page.waitForFunction(site => {
      const { player, street } = window.__midnight.runtime;
      return player.grounded && (site !== 'fish' || street.near?.id === 'fish');
    }, site);
  }
  async function stage(n) {
    await page.waitForFunction(n => window.__midnight.runtime.lost.snapshot().stage === n, n, { timeout: 12000 });
    const pin = await page.evaluate(() => window.__midnight.hud.guide.pinned?.id);
    assert.equal(pin, [null, 'crate', 'fish', 'pier', 'fish', undefined][n], 'Case 404 marker after stage ' + n);
  }

  await page.keyboard.press('KeyP');
  await page.waitForFunction(() => !window.__midnight.runtime.paused);
  await place('crate');
  await page.keyboard.press('KeyH');
  await stage(1);
  await page.waitForTimeout(800);
  await capture('mail');
  await page.keyboard.press('KeyH');
  await stage(2);
  await place('fish');
  await page.keyboard.press('KeyQ');
  await stage(3);
  await place('view');
  await page.waitForTimeout(1000);
  await page.keyboard.press('Digit2');
  await page.waitForFunction(() => window.__midnight.runtime.gear.umbrella.equipped);
  await page.keyboard.down('KeyJ');
  await page.keyboard.press('Space');
  await stage(4);
  await page.waitForTimeout(240);
  await capture('breeze');
  await page.keyboard.up('KeyJ');
  await place('fish');
  await page.keyboard.press('KeyQ');
  await stage(5);
  assert(await page.evaluate(() => window.__midnight.runtime.night.has('lost')));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__midnight, undefined, { timeout: 60000 });
  await stage(5);
  assert.equal(await page.evaluate(() => window.__midnight.runtime.night.run.job), 'supper');
  console.log('PASS  Case 404 · keyboard actions, four site fixtures, stamp and supper retained after reload');
}
