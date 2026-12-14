// Visual + interaction regression against a running game, including the
// Windows localhost bundle. Use a disposable browser profile and real keys.
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dir='_work/midnight-browser';
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,
  cacheDir:'_work/midnight-browser/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}});
await server?.listen();
const base=process.env.SNACK_TEST_URL || server.resolvedUrls.local[0].replace(/\/$/,'');
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  page.on('response',res=>{if(res.status()>=400){errors.push(res.url()); console.error(res.status(),res.url());}});
  page.on('console',msg=>{if(msg.type()==='error'){console.error(msg.text()); errors.push(msg.text());}});
  const wait=async f=>page.waitForFunction(f,null,{timeout:30000});
  const shot=async id=>{
    await page.screenshot({path:dir+'/'+id+'.png'});
    console.log('Captured',id);
  };
  const run=async f=>page.evaluate(f);
  const key=async k=>{await page.keyboard.press(k);await page.waitForTimeout(260);};
  const ready=async()=>{
    await wait(()=>window.__midnight || !document.getElementById('error').hidden);
    assert.equal(await page.locator('#why').textContent(),'');
  };
  await page.goto(base+'/midnight.html?test');
  await ready();
  await shot('title');
  const parked=await run(()=>{
    const {truck,physics}=window.__midnight.runtime;
    const driver=truck.group.getObjectByName('보리 · driver');
    const eyes=driver.getObjectByName('eyes');
    const seat=truck.group.worldToLocal(eyes.getWorldPosition(eyes.position.clone()));
    const wheels=Object.values(truck.wheels).map((w,i)=>{
      const foot=w.pivot.getWorldPosition(seat.clone());
      return foot.distanceTo(physics.wheels[i].contact)-w.radius;
    });
    return {seat:seat.toArray(),wheels};
  });
  console.log('Parked cab',parked);
  const [x,y,z]=parked.seat;
  assert.ok(Math.abs(x-.3)<.1 && y<-.65 && y>-1.2 && z>1.1 && z<1.9,'Bori seated inside windscreen');
  assert.ok(parked.wheels.every(v=>Math.abs(v)<.07),'four visual tires meet road');
  await page.locator('#begin').click();
  await wait(()=>window.__midnight.runtime.stage==='roam');
  await page.waitForTimeout(520);
  await shot('roam');
  assert.match(await page.locator('#teaching').textContent(),/^F · Step out at the shop/);
  console.log('Spawn',await run(()=>{
    const {runtime:r,hud}=window.__midnight;
    return {market:r.market.snapshot(),pos:r.physics.position.toArray(),target:hud.guide.target()?.id,
      music:r.radio.music.audio.currentTime,draws:r.renderer.info.render.calls,triangles:r.renderer.info.render.triangles};
  }));
  await page.keyboard.down('q');
  await wait(()=>window.__midnight.runtime.market.snapshot().charge>.6);
  await key('n');
  await key('BracketLeft');
  await wait(()=>window.__midnight.runtime.radio.music.index===11);
  assert.ok(await run(()=>{const r=window.__midnight.runtime;
    return r.market.snapshot().held && !r.paused && !r.radio.music.wantPlaying && r.radio.style==='tide';
  }));
  await page.keyboard.up('q');
  await wait(()=>window.__midnight.runtime.night.has('fling'));
  assert.ok(await run(()=>window.__midnight.runtime.night.run.recipes.includes('tide')));
  await key('BracketRight');
  await key('n');
  await wait(()=>window.__midnight.runtime.radio.music.index===0 && !window.__midnight.runtime.radio.music.audio.paused);
  await shot('fling');
  await key('Escape');
  await wait(()=>window.__midnight.hud.tab==='pause');
  await shot('pause');
  await page.locator('#tabs [data-tab="map"]').click();
  await shot('map');
  await page.locator('#tabs [data-tab="journal"]').click();
  await shot('journal');
  await key('Escape');
  await key('p');
  await wait(()=>window.__midnight.runtime.radio.deck.isOpen());
  await page.locator('.tape-card').nth(7).click();
  await wait(()=>window.__midnight.runtime.radio.style==='tide');
  assert.match(await page.locator('.rack-note').textContent(),/Moon tide/);
  assert.equal(await page.locator('.tape-card .tc-status').allTextContents().then(labels=>new Set(labels).size),4);
  await page.waitForTimeout(1100);
  await shot('music');
  await key('Escape');
  await wait(()=>!window.__midnight.runtime.paused);
  await key('f');
  await wait(()=>window.__midnight.runtime.player.mode==='onFoot');
  await shot('foot');
  assert.match(await page.locator('#teaching').textContent(),/^WASD · Walk to the shop door/);
  console.log('Exit',await run(()=>{const {runtime:r}=window.__midnight;return {
    foot:r.player.position.toArray(),goal:r.orders.delivery.target.toArray(),
    heading:r.player.heading,stamps:r.night.run.stamps,track:r.radio.music.audio.currentTime};}));
  await page.keyboard.down('w');
  await wait(()=>window.__midnight.runtime.orders.delivery.snapshot().canInteract);
  await page.keyboard.up('w');
  await key('e');
  await wait(()=>window.__midnight.runtime.orders.delivery.state==='delivering');
  await shot('carrying');
  assert.match(await page.locator('#teaching').textContent(),/^F · Get in the truck/);
  await page.reload();await ready();
  await page.locator('#begin').click();
  await wait(()=>window.__midnight.runtime.orders.delivery?.state==='delivering');
  await shot('continued');
  await wait(()=>window.__midnight.runtime.scene.getObjectByName('길 안내 · directions').visible);
  assert.equal(await run(()=>window.__midnight.hud.guide.target().id),'moon');
  assert.equal(await run(()=>window.__midnight.runtime.radio.style),'tide');
  await key('m');
  await shot('route');
  await page.locator('#tabs [data-tab="options"]').click();
  await page.locator('[data-pref="directions"]').click();
  await key('Escape');
  await wait(()=>!window.__midnight.runtime.scene.getObjectByName('길 안내 · directions').visible);
  await key('Escape');
  await page.locator('#tabs [data-tab=options]').click();
  await page.locator('#page [data-action=language]').click();
  assert.equal(await page.locator('html').getAttribute('lang'),'ko');
  await shot('ko-options');
  await page.locator('#tabs [data-tab=orders]').click();
  assert.match(await page.locator('#page').textContent(),/떡볶이/);
  await page.locator('#tabs [data-tab=journal]').click();await shot('ko-book');
  await page.locator('#tabs [data-tab=map]').click();await shot('ko-map');
  await key('Escape');
  await wait(()=>document.querySelector('#objective').textContent.includes('달밤 호떡'));
  await shot('ko-driving');
  await page.reload();await ready();
  assert.equal(await page.locator('#begin').textContent(),'이어 하기');
  await shot('ko-title');
  await page.locator('#title-choices [data-action=language]').click();
  assert.equal(await page.locator('#begin').textContent(),'Continue');
  await page.locator('#new').click();
  await page.locator('#page [data-action=close]').click();
  assert.equal(await run(()=>window.__midnight.runtime.night.run.carried),true);
  console.log('PASS Korean pages, current objective, reload, English toggle, new game cancellation');
  assert.deepEqual(errors,[]);
  console.log('PASS: title, bell, stamp, pause, map, journal, tape deck, foot pickup, continue');
} finally {await browser.close();await server?.close();}
