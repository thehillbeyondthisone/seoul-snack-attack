// Document a bilingual journey with an order, an orbital postcard and a
// recovery. Walk up to the real counter. Use a positioned fixture only at
// the curb. The longer opus-journey test walks to the stop under pad input.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'vite';

const out='_work/midnight-octobus';
mkdirSync(out,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:out+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,watch:null,hmr:false}});
let browser,page;
const failures=[];
const shot=id=>page.screenshot({path:out+'/'+id+'.png'});
const key=k=>page.keyboard.press(k);
const frames=n=>page.evaluate(async n=>{while(n--)await new Promise(requestAnimationFrame);},n);
const wait=(pred,arg=null)=>page.waitForFunction(pred,arg,{timeout:20000});
const state=()=>page.evaluate(()=>{
  const r=window.__midnight.runtime,{bus,player,night}=r;
  return {phase:bus.phase,time:bus.clock,mode:player.mode,grounded:player.grounded,
    pos:player.position.toArray(),meter:bus.meter,stop:bus.next.id,called:bus.requested?.id,
    hud:document.getElementById('teaching').textContent,interact:document.getElementById('interact').innerText,
    order:r.orders.delivery.state,stamps:night.count,cheese:r.market.snapshot().cheese,carried:night.run.carried,
    phone:document.getElementById('disembark').hidden};
});
async function station(index){
  await page.evaluate(i=>{
    const r=window.__midnight.runtime,p=r.player;
    p.position.copy(r.bus.route.stops[i].drop);
    p.velocity.set(0,0,0);
    p.grounded=true;
    p.state='idle';
    r.resumeRoaming();
  },index);
  await wait(()=>window.__midnight.runtime.bus.available());
  await frames(12);
}
async function board(korean){
  assert.match((await state()).interact,korean?/낙지 막차/:/Last Octobus/);
  if(korean)await page.locator('#interact').tap();
  else await key('KeyE');
  await wait(()=>window.__midnight.runtime.bus.phase==='board');
  await shot(korean?'ko-boarding':'boarding');
  await wait(()=>window.__midnight.runtime.bus.phase==='ride');
  await frames(10);
  const start=await state();
  assert(!start.phone && start.order==='delivering' && start.carried);
  assert(!start.stamps && !start.cheese);
}
try{
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  const url=new URL('/midnight.html?test&touch=off',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]);
  page=await browser.newPage({hasTouch:true,viewport:{width:1280,height:720}});
  page.on('pageerror',e=>failures.push(e.message));
  page.on('console',m=>{if(m.type()==='error')failures.push(m.text());});
  await page.goto(url.href);
  await page.locator('#begin').click({timeout:65000});
  await wait(()=>window.__midnight.runtime.stage==='roam');
  await frames(3);
  assert.match((await state()).hud,/F · Step out/);
  await key('KeyF');
  await wait(()=>window.__midnight.runtime.player.mode==='onFoot');
  await frames(3);
  assert.match((await state()).hud,/Walk to the shop/);
  await page.keyboard.down('KeyW');
  await wait(()=>window.__midnight.runtime.orders.delivery.snapshot().canInteract);
  await page.keyboard.up('KeyW');
  await key('KeyE');
  await wait(()=>window.__midnight.runtime.night.run.carried);
  assert.match((await state()).hud,/Get in the truck/);
  await station(1);
  await shot('curb');
  await board(false);
  await shot('seat');
  await key('KeyQ');
  await wait(()=>!!window.__midnight.runtime.bus.requested);
  await frames(7);
  await shot('ring');
  await key('KeyO');
  await wait(()=>window.__midnight.runtime.photo.active);
  const freeze=await state();
  await frames(8);
  await shot('portrait');
  await page.mouse.move(420,270);await page.mouse.down();
  await page.mouse.move(320,333,{steps:10});await page.mouse.up();
  await page.mouse.wheel(0,-290);
  await frames(5);await shot('roof');
  assert.deepEqual(await state(),freeze);
  await key('Escape');
  await wait(()=>window.__midnight.hud.tab==='pause');
  await key('Escape');
  await wait(()=>!window.__midnight.runtime.paused);
  await key('KeyR');
  await wait(()=>window.__midnight.runtime.player.isDriving);
  const recovered=await state();
  assert(!recovered.phase && recovered.carried && recovered.phone && !recovered.stamps);
  console.log('PASS first handoff → bus, bell, loaded pause, orbit, mid-trip R with order kept');
  await page.setViewportSize({width:390,height:844});
  url.searchParams.set('touch','on');
  await page.goto(url.href);
  await page.locator('#title-choices [data-action=language]').tap({timeout:65000});
  await page.locator('#begin').tap();
  await wait(()=>window.__midnight.runtime.stage==='roam');
  await page.locator('#touch-controls .interact').tap();
  await wait(()=>window.__midnight.runtime.player.mode==='onFoot');
  await station(4);
  await board(true);
  await shot('ko-seat');
  await page.locator('#bell').tap();
  await wait(()=>!!window.__midnight.runtime.bus.requested);
  await shot('ko-stop');
  await page.locator('#disembark').tap();
  await wait(()=>!window.__midnight.runtime.bus.active);
  await shot('ko-jump');
  await wait(()=>window.__midnight.runtime.player.grounded);
  const end=await state();
  assert(end.phone && end.carried && end.mode==='onFoot');
  assert.deepEqual(failures,[]);
  console.log('PASS Korean touch portrait, stop, spring off, land, order retained');
}catch(e){
  console.error(failures,await state().catch(()=>{}));await shot('error').catch(()=>{});throw e;
}finally{await browser?.close();await server?.close();}
