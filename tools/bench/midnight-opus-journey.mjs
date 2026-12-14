// Controller-only Last Octobus trial. Start a new shift, walk uphill to
// Gimbap, ride a full circuit, ring for the stop and try a rolling jump-off.
// --short takes the first stop. --ko uses the Korean language option.
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {installPilot} from './midnight-full-book-pilot.mjs';
import {KEY} from '../../src/midnight/night.js';

async function ride({short,ko,key}){
  const {runtime:r,hud}=window.__midnight;
  const {bus,world,night,player,camera,physics}=r;
  const {wait,frame,tap,walk,courtyard,exit,log}=window.pilot;
  const [A,B,X,Y,VIEW,LS,DOWN]=[0,1,2,3,8,10,13];
  const {length,stops}=bus.route;
  const origin=stops.find(s=>s.id==='roll');
  const target=short?stops[0]:origin;
  const expected=short?stops.slice(0,1):stops;
  const test=(ok,msg)=>{if(!ok)throw Error(msg);};
  const shown=id=>!!document.getElementById(id)?.getClientRects().length;
  const checkPrompts=requested=>{
    test(shown('disembark') && !shown('interact'),'ride leaves middle of screen clear');
    test(shown('bell')===!requested,'request only before the bell');
    test(document.getElementById('disembark').innerText.includes('X'),'jump-off pad prompt');
  };
  const shots=new Map();
  function snap(tag){if(!shots.has(tag))shots.set(tag,window.capture(tag));}
  async function pick(selector){
    for(let i=0;i<38;i++){
      if(document.activeElement?.matches(selector)){await tap(A);return;}
      await tap(DOWN);
    }
    throw Error('Controller focus never reached '+selector);
  }
  test(!localStorage.getItem(key) && night.count===0,'fresh profile');
  await pick('#title [data-tab=options]');
  await wait(()=>hud.tab==='options','title options');
  await pick('#page [data-pref=low]');
  if(ko)await pick('#page [data-action=language]');
  test(night.preferences.low && night.preferences.korean===ko,'controller settings');
  await tap(B);await tap(A);
  await wait(()=>r.stage==='roam' && player.isDriving && !r.paused,'harbor departure');
  const truck=physics.position.clone();
  const {at}=courtyard('mokpo-pickup');
  await exit();
  await walk(at(-4,13.3),.39,false);
  await walk(at(-5,5.4),.45,false);
  const path=world.index.points;
  for(let i=609;i>=595;i-=2)await walk(path[i],.53,false);
  await walk(origin.drop,.48);
  await wait(()=>bus.available()===origin,'Gimbap platform');
  test(!r.steam.available() && player.grounded,'free to board on foot');
  const initial=night.run.stamps.slice();
  const combo=night.run.stats.combo;
  log('at Gimbap',origin.s,player.position.toArray(),initial,combo);
  snap('00-stop');
  await shots.get('00-stop');
  async function hail(first) {
    await wait(()=>!!bus.available(),'hail ready');
    await tap(X);
    await wait(()=>bus.phase==='call','hail bus');
    await wait(()=>bus.wet>.84 && bus.trip.age>.7,'surface');
    if(first)snap('01-call');
    await wait(()=>bus.phase==='board' && bus.trip.age>.31,'jump aboard');
    if(first)snap('02-board');
    await wait(()=>bus.phase==='ride','board');
    test(!player.isDriving && !player.grounded,'seated passenger');
  }
  await hail(true);
  await wait(()=>bus.speed>4,'leave stop');
  checkPrompts(false);
  snap('03-depart');
  await shots.get('03-depart');
  await tap(VIEW);
  await wait(()=>r.paused && hud.tab==='pause','pause while riding');
  const paused=[bus.clock,bus.meter,...player.position.toArray()];
  for(let i=0;i<9;i++)await frame();
  test(paused.every((v,i)=>v===[bus.clock,bus.meter,...player.position.toArray()][i]),'pause freezes ride');
  await tap(B);
  await wait(()=>!r.paused && bus.phase==='ride','resume ride');

  let previous=bus.meter,metres=(previous-origin.s+length)%length;
  const since=performance.now(),passed=[],changed=()=>bus.next.id;
  let next=changed(),requested=false,peak=0,minRange=Infinity,peakStep=0;
  let count=initial.length;
  const last=player.position.clone(),view=last.clone(),up=last.clone().set(0,1,0);
  test(next===expected[0].id,'first stop');
  while(bus.phase==='ride'){
    const delta=(bus.meter-previous+length)%length;
    test(delta<3 && player.position.distanceTo(last)<3,'unexpected relocation');
    test(performance.now()-since<380000 && r.stage==='roam' && !r.paused,'lost ride');
    peakStep=Math.max(peakStep,delta);
    previous=bus.meter;last.copy(player.position);metres+=delta;
    peak=Math.max(peak,bus.speed);
    const range=camera.position.distanceTo(player.position);
    minRange=Math.min(minRange,range);
    view.copy(player.position).addScaledVector(up,1.22).project(camera);
    test(range>2 && Math.max(Math.abs(view.x),Math.abs(view.y),Math.abs(view.z))<1,'passenger outside view');
    if(changed()!==next){
      passed.push(next);
      log('pass',next,Math.round(metres)+' m');
      next=changed();
    }
    if(bus.remaining<31)snap('04-approach-'+next);
    if(bus.remaining<2.2)snap('05-pass-'+next);
    const q=world.index.nearest(bus.position.x,bus.position.z);
    if(count!==night.count){
      count=night.count;
      log('new stamps on bus',q.index,night.run.stamps,r.market.snapshot());
    }
    if(q.index===613)snap('03-parked');
    if(q.index===351 || q.index===430)snap('05-hairpin-'+q.index);
    if(!requested && next===target.id && bus.remaining<44){
      await tap(LS);requested=true;
      await wait(()=>bus.requested===target,'requested stop');
      await wait(()=>!shown('bell'),'remove stop request');
      checkPrompts(true);
      snap('06-bell');
      log('requested',next,bus.remaining);
    }
    await frame();
  }
  test(requested && bus.phase==='land' && bus.trip.stop===target,'arrived at chosen stop');
  passed.push(target.id);
  await wait(()=>bus.trip.age>.36,'disembark');
  snap('07-land');
  await wait(()=>!bus.active && player.grounded,'landed');
  const miss=player.position.distanceTo(target.drop);
  test(miss<.2 && player.mode==='onFoot','grounded on the shoulder');
  test(physics.position.distanceTo(truck)<1,'truck remained parked');
  const arrivals=night.run.stamps.slice(),best=night.run.stats.combo;
  const market=r.market.snapshot();
  log('at destination',arrivals,best,market);
  test(!shown('disembark'),'jump-off hidden on landing');
  for(const field of ['smashes','chains','pops','flung','best','combo'])test(market[field]===0,'passive '+field);
  await hail(false);
  await wait(()=>bus.speed>6.3,'accelerate after reboarding');
  await tap(short?X:A);
  test(!bus.active && !player.grounded && player.velocity.y>0,'moving jump-off');
  await wait(()=>player.velocity.y<.5,'jump apex');
  snap('08-jump');
  await wait(()=>player.grounded,'landing after jump');
  test(player.mode==='onFoot' && !player.isStunting,'back on foot');
  await tap(Y);
  await wait(()=>player.isDriving && !bus.active,'Y recovery');
  await Promise.all(shots.values());
  return {passed,expected:expected.map(s=>s.id),metres,miss,peak,minRange,peakStep,initial,arrivals,combo,best,
    elapsed:Math.round((performance.now()-since)/1000),mode:r.input.mode};
}

const ko=process.argv.includes('--ko'),short=process.argv.includes('--short');
const out='_work/midnight-opus-journey/'+(ko?'ko':'en')+(short?'-short':'');
mkdirSync(out,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:out+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,watch:null,hmr:false}});
let browser,page;
const errors=[];
try {
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  page=await browser.newPage({viewport:{width:1152,height:648}});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
    if(m.type()==='error')errors.push(m.text());
    if(m.text().startsWith('BOOK'))console.log(m.text());
  });
  await page.addInitScript(installPilot);
  await page.exposeFunction('capture',name=>page.screenshot({path:out+'/'+name+'.png'}).then(()=>true));
  await page.goto(new URL('/midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]).href);
  await page.waitForFunction(()=>window.__midnight?.runtime.bus && document.activeElement?.matches('#begin'),null,{timeout:65000});
  const result=await page.evaluate(ride,{ko,short,key:KEY});
  console.log(result);
  assert.deepEqual(result.passed,result.expected);
  assert.deepEqual(result.arrivals,result.initial,'a ride must not award stamps');
  assert.equal(result.best,result.combo,'wake must not score');
  assert.equal(result.mode,'gamepad');
  assert.ok(result.metres>(short?280:1348) && result.peak>10);
  assert.deepEqual(errors,[]);
  console.log('PASS Last Octobus · title, on foot, hail, pause, ride, request, drop, reboard, jump and recovery');
} catch(error) {
  console.error(errors);
  if(page){
    console.log(await page.evaluate(()=>{
      const r=window.__midnight?.runtime;
      return r && {phase:r.bus?.phase,mode:r.player.mode,where:r.player.position.toArray(),
        prompt:document.getElementById('interact')?.innerText,focus:document.activeElement?.outerHTML.slice(0,180)};
    }).catch(()=>null));
    await page.screenshot({path:out+'/failure.png'}).catch(()=>{});
  }
  throw error;
} finally {await browser?.close();await server?.close();}
