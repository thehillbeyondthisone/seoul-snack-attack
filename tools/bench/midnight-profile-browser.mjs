// Run against the release interface, using a disposable profile. Observe the
// game through ?test but change it only with keys, buttons and real reloads.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out = '_work/midnight-profile';
mkdirSync(out, {recursive:true});
const server = process.env.SNACK_TEST_URL ? null : await createServer({
  configFile:false, cacheDir:out + '/vite', optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1', port:0, hmr:false, watch:null},
});
const errors = [];
let page, browser;
const inspect = () => page.evaluate(() => {
  const {runtime:r, hud} = window.__midnight;
  const {night, radio:{music}, orders:{delivery:d}} = r;
  return {stage:r.stage, tab:hud.tab, lang:document.documentElement.lang,
    prefs:night.preferences, run:night.run, saved:night.canSave, mode:r.player.mode,
    audio:{volume:music.volume, muted:music.muted, mediaMuted:music.audio.muted, index:music.index},
    shadows:r.renderer.shadowMap.enabled, wet:r.physics.wetness,
    order:d && {state:d.state, destination:d.site?.id, dish:d.order.dish.type, models:d.order.dish.models,
      quality:d.quality, timing:d.timing, eligible:d.timedResultEligible, timer:d.order.timer}};
});

try {
  await server?.listen();
  const url = new URL('/midnight.html?test', process.env.SNACK_TEST_URL || server.resolvedUrls.local[0]);
  browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome', headless:true});
  page = await browser.newPage({viewport:{width:1280,height:720}, reducedMotion:'no-preference'});
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('response', res => { if (res.status() >= 400) errors.push(res.status() + ' ' + res.url()); });
  const key = code => page.keyboard.press(code);
  const shot = id => page.screenshot({path:out + '/' + id + '.png'});
  const wait = (predicate,arg=null) => page.waitForFunction(predicate,arg,{timeout:12000});
  const select = (scope,field,id) => page.locator(scope+' [data-'+field+'="'+id+'"]');
  const title = id => select('#title','action',id);
  const button = id => select('#page','action',id);
  const ticket = id => select('#page','order',id);
  const pref = id => select('#page','pref',id);
  const playTab = id => select('#play-hud','tab',id).click();
  const menuTab = id => select('#tabs','tab',id).click();
  const tab = id => wait(id => window.__midnight.hud.tab === id,id);
  async function ready() {
    await title('begin').waitFor({state:'visible', timeout:60000});
    assert((await inspect()).saved);
  }
  async function start() {
    await title('begin').click();
    await wait(() => window.__midnight.runtime.stage === 'roam');
  }
  async function home() {
    await playTab('pause');
    await Promise.all([page.waitForEvent('domcontentloaded'), button('home').click()]);
    await ready();
  }
  async function changeLanguage(element,lang) {
    await element.click();
    await wait(lang => document.documentElement.lang===lang,lang);
    assert.equal((await inspect()).prefs.korean,lang==='ko');
  }
  async function volume(id,high) {
    const el = pref(id);
    await el.press(high?'End':'Home');
    await el.press(high?'ArrowLeft':'ArrowRight');
    const percent = high?95:5;
    await wait(([id,value]) => window.__midnight.runtime.night.preferences[id]===value,[id,percent/100]);
    assert.equal(await el.inputValue(),String(percent));
  }
  async function toggle(id,on) {
    const el = pref(id);
    assert.equal(await el.getAttribute('aria-pressed'),String(!on));
    await el.click();
    assert.equal(await el.getAttribute('aria-pressed'),String(on));
    assert.equal((await inspect()).prefs[id],on);
  }
  async function collect() {
    const {mode} = await inspect();
    if (mode==='driving') {
      await key('KeyF');
      await wait(() => window.__midnight.runtime.player.mode==='onFoot');
    }
    if (!await page.evaluate(() => window.__midnight.runtime.orders.delivery.snapshot().canInteract)) {
      await page.keyboard.down('KeyW');
      try { await wait(() => window.__midnight.runtime.orders.delivery.snapshot().canInteract); }
      finally { await page.keyboard.up('KeyW'); }
    }
    await key('KeyE');
    await wait(() => window.__midnight.runtime.orders.delivery.state==='delivering');
    assert((await inspect()).run.carried);
  }

  await page.goto(url.href);
  await ready();
  assert(await title('new').isHidden());
  await select('#title','tab','options').click();
  await volume('music',false);
  await volume('effects',true);
  for (const id of ['muted','low','reduced','wet','assist']) await toggle(id,true);
  await toggle('directions',false);
  await changeLanguage(button('language'),'ko');
  const defaults = await inspect();
  assert.deepEqual(defaults.audio,{volume:.05, muted:true, mediaMuted:true, index:0});
  assert(!defaults.shadows && defaults.wet===1);
  assert.match(await pref('muted').textContent(), /켜짐/);
  await shot('options-ko');
  await page.reload();
  await ready();
  assert(await title('new').isHidden(), 'options alone must not create a saved shift');
  assert.deepEqual((await inspect()).prefs,defaults.prefs);
  assert.deepEqual((await inspect()).audio,defaults.audio);
  assert.equal((await inspect()).lang,'ko');
  await changeLanguage(title('language'),'en');
  await changeLanguage(title('language'),'ko');
  console.log('PASS  Options before start · keyboard sliders, toggles, audio and language restore');

  await start();
  await page.keyboard.down('KeyQ');
  await wait(() => window.__midnight.runtime.market.snapshot().charge>.7);
  await page.keyboard.up('KeyQ');
  await wait(() => window.__midnight.runtime.night.has('fling'));
  await wait(() => window.__midnight.runtime.radio.master?.gain.value<.001);
  await playTab('orders');
  assert(await ticket('return').isDisabled());
  assert.match(await ticket('level').innerText(),/순대/);
  await ticket('level').click();
  await tab('');
  const tray = await inspect();
  assert.equal(tray.order.dish,'level');
  assert.deepEqual(tray.order.models,['soondae-platter']);
  await collect();
  await wait(() => document.getElementById('details').textContent.includes('100%'));
  await playTab('orders');
  for (const id of ['supper','level','express','return']) assert(await ticket(id).isDisabled());
  await button('cancelCheck').click();
  await tab('cancel');
  await shot('return-ko');
  await button('close').click();
  await tab('');
  assert((await inspect()).run.carried);

  // Spill some of the open tray using the truck's real pop jump. A glide
  // supplies a second stamp if the starting throw did not earn a combo.
  if (!await page.evaluate(() => window.__midnight.runtime.night.unlocked)) {
    await key('Digit2');
    await wait(() => window.__midnight.runtime.gear.umbrella.equipped);
    await page.keyboard.down('KeyJ');
    await key('Space');
    await wait(() => window.__midnight.runtime.night.has('glide'));
    await page.keyboard.up('KeyJ');
  }
  await key('KeyR');
  // Wait for the suspension to settle. A pop from a standstill can give
  // less than the 0.25 s of airtime needed for the tray to spill.
  await wait(() => {
    const {player,physics:p}=window.__midnight.runtime;
    return player.isDriving && p.groundedWheels>=3 && Math.abs(p.velocity.y)<.07;
  });
  await page.keyboard.down('KeyW');
  await wait(() => window.__midnight.runtime.physics.speedKmh>20);
  await page.keyboard.up('KeyW');
  await key('KeyK');
  await wait(() => window.__midnight.runtime.night.has('leap'));
  await playTab('pause');
  const damaged = await inspect();
  assert(damaged.order.quality>0 && damaged.order.quality<100);
  assert.equal(damaged.order.quality,damaged.run.quality);
  await Promise.all([page.waitForEvent('domcontentloaded'), button('home').click()]);
  await ready();
  assert(await title('new').isVisible());
  await title('new').click();
  await tab('new');
  await button('close').click();
  await tab('');
  await start();
  const restored = await inspect();
  assert(restored.run.carried && restored.run.job==='level' && restored.order.state==='delivering');
  assert(restored.run.stamps.includes('leap'));
  assert.deepEqual(restored.run,damaged.run);
  assert.equal(restored.order.destination,'moon-hotteok');
  assert.equal(damaged.order.quality,restored.order.quality);
  await wait(percent => document.getElementById('details').textContent.includes(percent),
    Math.round(restored.order.quality)+'%');
  await shot('tray-continued');
  await playTab('orders');
  await button('cancelCheck').click();
  await button('cancel').click();
  await tab('');
  const free = await inspect();
  assert(!free.run.carried && free.run.job===null && free.order.state==='freePlay');
  console.log('PASS  Tray · cancel declined, damage, home, new-game cancellation, continue, food returned',
    {quality:damaged.order.quality, restored:restored.order.quality});

  await playTab('pause');
  await menuTab('options');
  await changeLanguage(button('language'),'en');
  await toggle('muted',false);
  assert(!(await inspect()).audio.mediaMuted);
  await wait(() => {
    const {master,music}=window.__midnight.runtime.radio;
    return Math.abs(master?.gain.value-.95)<.001 && music.audio.currentTime>0 && !music.audio.paused;
  });
  await menuTab('orders');
  await ticket('express').click();
  await tab('');
  await collect();
  await wait(() => window.__midnight.runtime.orders.delivery.order.timer<149.75);
  await playTab('orders');
  await tab('orders');
  const clock = (await inspect()).order.timer;
  await shot('express-paused');
  await page.waitForTimeout(330);
  assert.equal((await inspect()).order.timer,clock,'menu freezes the deadline');
  await page.reload();
  await ready();
  await start();
  const retry = await inspect();
  assert(!retry.audio.muted && retry.lang==='en');
  assert(!retry.run.carried && retry.run.job==='express' && retry.order.state==='toPickup');
  assert(retry.order.eligible && retry.order.timer===150);
  await collect();
  await playTab('orders');
  await button('relax').click();
  await tab('');
  const relaxed = await inspect();
  assert(relaxed.run.job==='supper' && relaxed.run.carried && relaxed.order.state==='delivering');
  assert(!relaxed.order.eligible && relaxed.order.timer===null && relaxed.order.timing==='relaxed');
  await home();
  await start();
  assert.deepEqual((await inspect()).order,relaxed.order);
  console.log('PASS  Express · pause, timed restart, remove deadline, resume same supper');

  await home();
  await title('new').click();
  await button('replace').click();
  await wait(() => window.__midnight.runtime.stage==='roam');
  const fresh = await inspect();
  assert.deepEqual(fresh.prefs,relaxed.prefs);
  assert.deepEqual(fresh.audio,relaxed.audio);
  assert.equal(fresh.run.checkpoint,'mokpo-pickup');
  assert(fresh.run.started && fresh.run.job==='supper' && !fresh.run.carried && fresh.run.quality===100);
  assert.equal(fresh.order.state,'toPickup');
  assert.deepEqual(fresh.run.stamps,[]);
  assert.deepEqual(fresh.run.recipes,[]);
  assert(Object.values(fresh.run.stats).every(n=>n===0));
  await page.reload();
  await ready();
  const persisted=await inspect();
  assert.deepEqual(persisted.run,fresh.run);
  assert.deepEqual(persisted.prefs,fresh.prefs);
  assert.deepEqual(errors,[]);
  console.log('PASS  Confirmed new game clears shift, stamps and records while retaining options');
} catch (error) {
  if (page && !page.isClosed()) {
    console.error('Observed',await inspect().catch(()=>null),errors);
    await page.screenshot({path:out+'/failure.png'}).catch(()=>{});
  }
  throw error;
} finally {
  await browser?.close();
  await server?.close();
}
