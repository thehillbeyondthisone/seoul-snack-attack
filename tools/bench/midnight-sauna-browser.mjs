// Park on the surveyed west field between shots. All game actions, saves,
// award visibility and subsequent restoration go through production inputs.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
import {installPilot} from './midnight-full-book-pilot.mjs';

const out='_work/midnight-sauna';
mkdirSync(out,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({
  configFile:false,cacheDir:out+'/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
let browser,page,step='loading';
const errors=[];
const key=code=>page.keyboard.press(code);
const wait=(predicate,arg=null)=>page.waitForFunction(predicate,arg,{timeout:15000});
const shot=name=>page.screenshot({path:out+'/'+name+'.png'});
const frames=n=>page.evaluate(async n=>{while(n--)await window.pilot.frame();},n);
const pad=(button,value)=>page.evaluate(([i,v])=>window.pilot.button(i,v),[button,value]);
const where=()=>page.evaluate(()=>{
  const {runtime:r,hud}=window.__midnight;
  const {sauna,night,physics:p,player,orders,bori,truck}=r;
  const worn=helmet=>helmet.getObjectByName('양머리 · rolled towel').visible;
  return {lang:document.documentElement.lang,mode:player.mode,tab:hud.tab,
    order:orders.delivery.state,job:night.run.job,stamps:night.count,spa:night.run.spa,
    towel:worn(bori.rig.helmet),driver:worn(truck.group.getObjectByName('보리 · driver')),
    xyz:p.position.toArray(),count:sauna.count,time:sauna.time,replay:sauna.replay,
    eggs:sauna.eggs.map(e=>[...e.center.toArray(),...e.rotation.toArray()]),
    teaching:document.querySelector('#teaching').textContent};
});
async function start(korean=false){
  const begin=page.locator('#begin');
  await begin.waitFor({state:'visible',timeout:60000});
  if(korean)await page.locator('#title [data-action=language]').click();
  await begin.click();
  await wait(()=>window.__midnight.runtime.stage==='roam' && !window.__midnight.runtime.paused);
}
async function park(x,z,yaw=-Math.PI/2){
  await page.evaluate(([x,z,yaw])=>{
    const r=window.__midnight.runtime,p=r.physics;
    const v=r.world.findGround(x,z).point;
    p.place(v.clone().setY(v.y+2),yaw);
    p.controls={throttle:0,brake:0,steer:0,handbrake:true};
    for(let i=0;i<140;i++)p.step(1/120);
    r.resumeRoaming();
  },[x,z,yaw]);
  await frames(16);
}
async function ring(gamepad=false){
  if(gamepad)await pad(10,1);else await page.keyboard.down('KeyQ');
  await wait(()=>window.__midnight.runtime.market.snapshot().charge>.64);
  if(gamepad)await pad(10,0);else await page.keyboard.up('KeyQ');
}
async function result(n){
  await wait(n=>window.__midnight.runtime.sauna.count===n,n);
  const s=await where();
  assert.equal(s.spa,(1<<n)-1);
  assert.equal(s.job,'supper');assert.equal(s.order,'toPickup');
  assert.equal(s.stamps,0);
  assert.equal(s.towel,n===3);assert.equal(s.driver,n===3);
}
try{
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'no-preference'});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await page.addInitScript(installPilot);
  await page.goto(new URL('/midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]).href);
  await start();
  await result(0);
  step='arrival';
  await park(-269,400);
  await shot('01-approach');
  await park(-283.8,400);
  await shot('02-first');
  assert.match((await where()).teaching,/bath/i);
  await ring();
  await wait(()=>window.__midnight.runtime.sauna.eggs[0].rolling);
  step='pause';
  await key('Escape');
  await wait(()=>window.__midnight.hud.tab==='pause');
  const still=await where();
  await frames(12);
  assert.deepEqual((await where()).eggs,still.eggs);
  await key('KeyO');
  await wait(()=>window.__midnight.runtime.photo.active);
  await shot('03-bank');
  assert.equal((await where()).time,still.time);
  await key('Escape');
  await wait(()=>!window.__midnight.runtime.photo.active && window.__midnight.hud.tab==='pause');
  await key('Escape');
  await result(1);
  step='partial reload';
  await page.reload();
  await start(true);
  await result(1);
  await park(-296.2,385);
  await shot('04-ko');
  assert.match((await where()).teaching,/냉탕/);
  await ring(true);
  await result(2);
  step='foot';
  await park(-301.2,414);
  await key('KeyF');
  await wait(()=>window.__midnight.runtime.player.mode==='onFoot');
  await frames(9);
  await shot('05-foot');
  await ring();
  await result(3);
  await shot('06-win');
  await frames(42);
  await shot('07-towel');
  await key('KeyO');
  await wait(()=>window.__midnight.runtime.photo.active);
  await page.mouse.move(140,331);
  await page.mouse.down();
  await page.mouse.move(1040,315,{steps:15});
  await page.mouse.up();
  await page.mouse.wheel(0,-170);
  await frames(7);
  await shot('08-selfie');
  await key('Escape');
  await wait(()=>window.__midnight.hud.tab==='pause');
  step='wardrobe';
  await page.click('#tabs [data-tab=options]');
  await page.click('[data-pref=towel]');
  const off=await where();
  assert.equal(off.towel,false);assert.equal(off.driver,false);
  await page.click('[data-pref=towel]');
  await page.click('[data-pref=reduced]');
  await page.reload();
  await start();
  await result(3);
  step='replay';
  await park(-317,400);
  await shot('09-plunge');
  await park(-321,400);
  await wait(()=>window.__midnight.runtime.sauna.canReplay);
  await ring(true);
  await wait(()=>window.__midnight.runtime.sauna.replay);
  const again=await where();
  assert(again.count===0 && again.spa===7 && again.towel && again.driver);
  await shot('10-replay');
  await key('KeyR');
  await wait(()=>window.__midnight.runtime.sauna.count===3);
  await result(3);
  assert.deepEqual(errors,[]);
  console.log('PASS Salt Sauna · English/Korean, bell, gamepad, photo freeze, on foot, saved progress, towel, replay and recovery');
}catch(error){
  console.error(step,errors,await where().catch(()=>null));
  await shot('error').catch(()=>{});
  throw error;
}finally{await browser?.close();await server?.close();}
