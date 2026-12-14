// One fresh browser profile, one saved shift, all thirty stamps. This plays
// the real-time game, so allow several minutes. Only keyboard, virtual pad
// and UI clicks affect the game. Continue at the last shop between outings.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
import {KEY,STAMPS} from '../../src/midnight/night.js';
import {RECIPES,recipe} from '../../src/midnight/recipes.js';
import {installPilot,harbor,stunts,handoff,drive,promenade,steamTrip,concert} from './midnight-full-book-pilot.mjs';

const korean=process.argv.includes('--ko');
const out='_work/midnight-full-book'+(korean?'/ko':'');
mkdirSync(out,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server=process.env.SNACK_TEST_URL?null:await createServer({
  configFile:false,cacheDir:out+'/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
});
let browser,page,step='startup';
const errors=[];
try {
  await server?.listen();
  const url=new URL('/midnight.html?test',process.env.SNACK_TEST_URL || server.resolvedUrls.local[0]);
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  page=await browser.newPage({viewport:{width:800,height:450}});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',res=>{if(res.status()>=400)errors.push(res.url());});
  page.on('console',m=>{
    if(m.type()==='error')errors.push(m.text());
    if(m.text().startsWith('BOOK'))console.log(m.text());
  });
  const wait=(fn,arg=null)=>page.waitForFunction(fn,arg,{timeout:35000});
  const shot=name=>page.screenshot({path:out+'/'+name+'.png'});
  const run=()=>page.evaluate(()=>window.__midnight.runtime.night.run);
  const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key))?.run,KEY);
  const tab=id=>page.locator('#play-hud [data-tab='+id+']').click();
  const action=id=>page.locator('#page [data-action='+id+']').click();
  const clue=id=>page.locator('#page [data-stamp='+id+']').click();
  const board=()=>page.evaluate(()=>window.pilot.board());
  const progress=new Set();
  async function check(...ids){
    const current=await run();
    assert.deepEqual(await saved(),current,'save differs at '+step);
    for(const id of [...progress,...ids])assert(current.stamps.includes(id),'Missing '+id+' after '+step);
    console.log('PASS',step,current.stamps.length+'/'+STAMPS.length,current.stamps.filter(id=>!progress.has(id)));
    for(const id of current.stamps)progress.add(id);
    assert.deepEqual(errors,[]);
    return current;
  }
  async function start(){
    await page.locator('#title [data-action=begin]').click({timeout:60000});
    await wait(()=>window.__midnight.runtime.stage==='roam');
  }
  async function resume(){
    const before=await saved();
    await page.reload({waitUntil:'domcontentloaded'});
    await start();
    assert.deepEqual(await run(),before,'Continue lost progress after '+step);
  }
  async function order(id){
    await tab('journal');
    await clue(id);
    await page.locator('#page [data-order='+id+']').click();
    assert.equal((await run()).job,id);
  }
  const distance=[];
  async function road(to,extra=false){
    step='drive to '+to;
    console.log(step,extra?'via an extra circuit':'');
    distance.push(await page.evaluate(drive,{to,extra}));
    await shot('parked-'+distance.length);
  }
  await page.addInitScript(installPilot);
  await page.goto(url.href);
  await page.locator('#title [data-tab=options]').click({timeout:60000});
  assert.equal(await saved(),undefined,'start from a fresh profile');
  await page.locator('#page [data-pref=low]').click();
  if(korean)await action('language');
  await page.keyboard.press('Escape');
  await start();
  assert.deepEqual((await run()).stamps,[]);
  assert.equal(await page.locator('html').getAttribute('lang'),korean?'ko':'en');

  // The parked cab dithers out between the camera and Bori. Its cloned
  // driver and cockpit gloves must never apply that shader to Bori on foot.
  const sharedMaterials=await page.evaluate(()=>{
    const {player,truck}=window.__midnight.runtime;
    const materials=new Set(),shared=[];
    player.group.userData.rig.visual.traverse(o=>{
      if(o.isMesh)for(const m of [].concat(o.material))materials.add(m);
    });
    if(!materials.size)throw Error('No courier materials found');
    truck.group.traverse(o=>{
      if(o.isMesh && [].concat(o.material).some(m=>materials.has(m)))shared.push(o.name);
    });
    return shared;
  });
  assert.deepEqual(sharedMaterials,[],'Truck cutaway also hides courier');

  step='harbor';
  await page.evaluate(harbor);
  assert.equal((await check('water','spring','glide','toss','tow')).lost,2);
  step='stunt landing and recovery';
  await page.evaluate(stunts);
  await check('leap','bail');
  await shot('stunts');

  step='four supper bell styles';
  const files=await page.evaluate(()=>window.__midnight.runtime.radio.music.tracks.map(t=>t.file));
  for(const style of Object.keys(RECIPES)){
    await resume();
    await tab('journal');
    await clue('sampler');
    const i=files.findIndex(f=>recipe(f)===style);
    assert(i>=0);
    if(await page.evaluate(()=>window.__midnight.runtime.radio.style)!==style)
      await page.locator('.tape-card').nth(i).click();
    await wait(style=>window.__midnight.runtime.radio.style===style,style);
    await page.keyboard.press('Escape');
    await wait(()=>!window.__midnight.runtime.paused);
    await page.keyboard.down('KeyQ');
    await wait(()=>window.__midnight.runtime.market.snapshot().charge>.7);
    await page.keyboard.up('KeyQ');
    await wait(style=>window.__midnight.runtime.night.run.recipes.includes(style),style);
  }
  await check('sampler','fling','six');
  await resume();

  step='express pickup';
  await order('express');
  await page.evaluate(handoff);
  await board();
  await road('mokpo-upper');
  step='express delivery';
  await page.evaluate(handoff);
  const express=await check('strike','chain','milk','fish','mandu','supper','express');
  assert.equal(express.lost,3);
  assert(0<express.stats.express && express.stats.express<=150);
  await shot('express');

  step='harbor view, umbrella and crate club';
  await resume();
  await order('return');
  await page.evaluate(promenade);
  assert.equal((await check('view','bowling')).lost,4);
  await shot('bowling');
  await resume();

  step='hotteok pickup';
  await page.evaluate(handoff);
  await board();
  await road('mokpo-pickup',true);
  step='return trip, lap and Gimbap';
  await page.evaluate(handoff);
  const trip=await check('return','kimchi','cake','roll','race','lap','lost');
  assert(trip.stats.lead>0 && trip.stats.lap>0 && trip.lost===5);
  await shot('return');
  await resume();

  step='open tray pickup';
  await order('level');
  await page.evaluate(handoff);
  await board();
  await road('steam');
  step='umbrella crossings';
  await page.evaluate(steamTrip);
  await check('steam','cloud');
  await road('mokpo-upper');
  step='steady hands';
  const condition=await page.evaluate(()=>window.__midnight.runtime.orders.delivery.quality);
  assert(condition>=60,'tray spilled');
  await page.evaluate(handoff);
  await check('level');
  assert.equal(progress.size,STAMPS.length-1);
  await shot('steady-hands');

  step='manual karaoke finale';
  await page.evaluate(concert);
  const complete=await check('star');
  assert.deepEqual([...progress].sort(),STAMPS.map(s=>s.id).sort());
  assert.equal(complete.stats.sales,3);
  assert(complete.stats.combo>=6 && complete.stats.bowling>=3 && complete.stats.score>0 && complete.stats.airtime>0);
  assert.equal(complete.checkpoint,'mokpo-upper');
  assert(!complete.carried && complete.job===null);
  await shot('concert');
  await action('encore');
  await wait(()=>window.__midnight.runtime.rabbit.sprite.visible);
  await shot('rabbit');

  step='complete book after Continue';
  await resume();
  assert(await page.evaluate(()=>window.__midnight.runtime.night.complete && window.__midnight.runtime.night.rabbit));
  await tab('journal');
  await page.locator('#page .keepsake').waitFor();
  assert.equal(await page.locator('[data-stamp].earned').count(),STAMPS.length);
  await shot('complete-book');
  await page.keyboard.press('Escape');
  await wait(()=>!window.__midnight.runtime.paused);
  await page.keyboard.press('KeyK');
  await wait(()=>window.__midnight.runtime.jump.ready);
  await page.keyboard.press('KeyK');
  await wait(()=>!window.__midnight.runtime.jump.ready && window.__midnight.runtime.physics.velocity.y>5);
  await shot('second-jump');
  assert.deepEqual(errors,[]);
  console.log('PASS 30/30 from an empty profile, restored journal, Moon rabbit and double jump',
    {condition,distance,stats:complete.stats});
}catch(error){
  console.error('Failed at',step,errors,await page?.evaluate(()=>{
    const {runtime:r,hud}=window.__midnight || {};
    return r && {run:r.night.run,tab:hud.tab,stage:r.stage,mode:r.player.mode,foot:r.player.position,
      pose:r.player.state,truck:r.physics.position,speed:r.physics.speedKmh,gear:r.gear.snapshot(),
      bowl:r.bowl.snapshot(),activity:r.activities.snapshot(),door:r.orders.delivery?.target};
  }).catch(()=>null));
  await page?.screenshot({path:out+'/failure.png'}).catch(()=>{});
  throw error;
}finally{await browser?.close();await server?.close();}
