// A fresh shift, entirely through the real keyboard and an emulated standard
// pad. Continue returns the loaded van to the pocha with a fresh market.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
import {installPilot} from './midnight-full-book-pilot.mjs';

const out='_work/midnight-cheese';
mkdirSync(out,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({
  configFile:false,cacheDir:out+'/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
let browser,page,step='load';
const errors=[];
const key=code=>page.keyboard.press(code);
const wait=(predicate,arg=null)=>page.waitForFunction(predicate,arg,{timeout:10000});
const shot=name=>page.screenshot({path:out+'/'+name+'.png'});
const frames=n=>page.evaluate(async n=>{while(n--)await window.pilot.frame();},n);
const pad=(button,value)=>page.evaluate(([i,v])=>window.pilot.button(i,v),[button,value]);
const tap=button=>page.evaluate(i=>window.pilot.tap(i),button);
const status=()=>page.evaluate(()=>{
  const {runtime:r,hud}=window.__midnight;
  const {night,physics:p,market,player,orders}=r;
  return {lang:document.documentElement.lang,mode:player.mode,tab:hud.tab,market:market.snapshot(),
    speed:p.speedKmh,xyz:player.activePosition.toArray(),order:orders.delivery.state,job:night.run.job,
    carried:night.run.carried,interact:document.querySelector('#interact').innerText};
});
const frozen=()=>page.evaluate(()=>{
  const {market,physics,night}=window.__midnight.runtime;
  const dishes=market.group.children.filter(m=>m.isInstancedMesh).map(m=>
    Array.from(m.instanceMatrix.array.subarray(0,m.count*16)));
  return [market.snapshot(),physics.position.toArray(),physics.quaternion.toArray(),night.run,dishes,
    market.cheese.points.map(p=>p.toArray())];
});
const expectSupper=async carried=>{
  const s=await status();
  assert.equal(s.job,'supper');
  assert.equal(s.order,carried?'delivering':'toPickup');
  assert.equal(s.carried,carried);
};
const clear=m=>{
  assert.equal(m.cheese,0);
  assert.equal(m.held,false);
  assert.equal(m.gathered,0);
};
async function start({korean=false,carried=false}={}){
  step='start';
  const begin=page.locator('#begin');
  await begin.waitFor({state:'visible',timeout:60000});
  if(korean)await page.locator('#title [data-action=language]').click();
  await begin.click();
  await wait(()=>window.__midnight.runtime.stage==='roam' && !window.__midnight.runtime.paused);
  clear((await status()).market);
  await expectSupper(carried);
}
async function stringDish(label,gamepad=false){
  step=label;
  const before=await status();
  clear(before.market);
  let text;
  if(gamepad)await pad(10,1);else await page.keyboard.down('KeyQ');
  try {
    await wait(()=>{
      const m=window.__midnight.runtime.market.snapshot();
      return m.held && m.gathered>0 && m.charge>.62;
    });
    const prompt=page.locator('#interact');
    assert(await prompt.isVisible(),'charge should reveal Cheese Pull');
    text=await prompt.innerText();
    assert.match(text,before.lang==='ko'?/치즈/:/cheese/i);
    assert.match(text,gamepad?/^X\b/:/^E\b/);
    await shot(label+'-prompt');
    if(gamepad)await tap(2);else await key('KeyE');
    await wait(()=>{
      const m=window.__midnight.runtime.market.snapshot();
      return !m.held && m.cheese===1;
    });
    // Continue holding the original button long enough to catch an
    // accidental second wind-up after the dish snaps onto the string.
    await frames(8);
    const m=(await status()).market;
    assert.ok(!m.held && m.gathered===0 && m.cheese>=1 && m.cheese<=5);
    assert.ok(m.stretch>=0 && m.stretch<=1,'strain in range');
  } finally {
    if(gamepad)await pad(10,0);else await page.keyboard.up('KeyQ');
  }
  await frames(4);
  const after=await status();
  assert.equal(after.market.flung,before.market.flung,'first release keeps the string');
  assert.ok(!after.market.held && after.market.cheese>0);
  assert.ok(await page.evaluate(()=>{
    const strands=window.__midnight.runtime.market.group.getObjectByName('치즈 추가 · cheese pull');
    return strands?.visible && strands.geometry.drawRange.count>0 &&
      strands.geometry.attributes.position.array.every(Number.isFinite);
  }),'finite cheese strand geometry visible');
  assert.equal(after.mode,before.mode);
  await expectSupper(before.carried);
  await shot(label+'-pull');
  console.log('PASS',label,text,after.market.cheese,after.market.stretch);
}
async function fling(label,gamepad=false){
  step=label;
  const before=(await status()).market;
  assert.ok(before.cheese>0);
  if(gamepad)await pad(10,1);else await page.keyboard.down('KeyQ');
  await frames(4);
  const spending=(await status()).market;
  if(gamepad)await pad(10,0);else await page.keyboard.up('KeyQ');
  await wait(()=>window.__midnight.runtime.market.snapshot().cheese===0);
  await frames(4);
  const after=(await status()).market;
  clear(after);
  assert.equal(after.flung-before.flung,before.cheese,'second bell releases only the linked dishes');
  clear(spending);
  assert.equal(spending.flung,after.flung,'spent on second down, no rewinding until key up');
  await shot(label);
  console.log('PASS',label,after.flung-before.flung);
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
  await stringDish('01-truck');

  step='turn';
  const origin=(await status()).xyz;
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyD');
  try {
    await wait(([x,,z])=>{
      const p=window.__midnight.runtime.physics;
      return Math.hypot(p.position.x-x,p.position.z-z)>4 && Math.abs(p.steerAngle)>.15;
    },origin);
    await shot('02-turn');
    await key('Escape');
    await wait(()=>window.__midnight.hud.tab==='pause');
  } finally {
    await page.keyboard.up('KeyD');await page.keyboard.up('KeyW');
  }
  step='freeze';
  const still=await frozen();
  assert.ok(still[0].cheese>0 && still[4].length>0);
  await frames(10);
  assert.deepEqual(await frozen(),still,'pause freezes moving food and truck');
  await key('KeyO');
  await wait(()=>window.__midnight.runtime.photo.active);
  await page.mouse.move(600,300);await page.mouse.down();
  await page.mouse.move(860,335,{steps:6});await page.mouse.up();
  await page.mouse.wheel(0,210);
  await frames(6);
  await shot('03-photo');
  assert.deepEqual(await frozen(),still,'orbit keeps the strand and the plates frozen');
  await key('Escape');
  await wait(()=>!window.__midnight.runtime.photo.active && window.__midnight.hud.tab==='pause');
  assert.deepEqual(await frozen(),still);
  await key('Escape');
  await wait(()=>!window.__midnight.runtime.paused);
  step='rear view';
  await page.keyboard.down('ShiftLeft');
  await wait(()=>window.__midnight.runtime.rear);
  await shot('04-rear');
  await page.keyboard.up('ShiftLeft');
  await wait(()=>!window.__midnight.runtime.rear);
  await fling('05-truck-fling');
  await expectSupper(false);

  // At the door, X normally collects supper. During a bell hold it must
  // attach a dish without taking or cancelling the actual food order.
  await page.reload();
  await start({korean:true});
  assert.equal((await status()).lang,'ko');
  step='walk to pocha';
  await key('KeyF');
  await wait(()=>window.__midnight.runtime.player.mode==='onFoot');
  await page.keyboard.down('KeyW');
  try {await wait(()=>window.__midnight.runtime.orders.delivery.snapshot().canInteract);}
  finally {await page.keyboard.up('KeyW');}
  await stringDish('06-foot-ko',true);
  await fling('07-foot-fling',true);
  step='collect supper';
  await tap(2);
  await wait(()=>window.__midnight.runtime.orders.delivery.state==='delivering');
  await expectSupper(true);
  await page.reload();
  await start({carried:true});
  assert.equal((await status()).lang,'ko');
  await stringDish('08-cargo-ko',true);
  step='leave truck with supper';
  await key('KeyF');
  await wait(()=>window.__midnight.runtime.player.mode==='onFoot');
  clear((await status()).market);
  await expectSupper(true);
  await stringDish('09-courier-ko');
  step='reset with supper';
  await key('KeyR');
  await wait(()=>window.__midnight.runtime.player.isDriving);
  clear((await status()).market);
  await expectSupper(true);
  await shot('10-recovered');
  assert.deepEqual(errors,[]);
  console.log('PASS Cheese Pull · keyboard, standard pad, EN/KO, photo, rear, delivery, reload, exit and reset');
}catch(error){
  if(page && !page.isClosed()){
    console.error(step,errors,await status().catch(()=>null));
    await shot('failure').catch(()=>{});
  }
  throw error;
}finally{await browser?.close();await server?.close();}
