// Drive through the five buns in both directions. Only the initial site is
// staged. The virtual standard controller does the rest, including FM + pop.
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {installPilot} from './midnight-full-book-pilot.mjs';

async function loop(way){
  const {runtime:r}=window.__midnight;
  const {world,physics:p,shoal,street,night,scene}=r;
  const wake=scene.getObjectByName('갯벌 · tidal wake');
  const {button,stick,frame}=window.pilot;
  const {shoreLane}=await import('/tools/bench/midnight-shore-lane.mjs');
  const {paceDriver}=await import('/tools/bench/midnight-drive-input.mjs');
  const {KEY}=await import('/src/midnight/night.js');
  const rig=await (await fetch('/assets/vehicles/pocha.json')).json();
  const index=shoreLane(world),lane=index.points,n=lane.length-1;
  const dir=lane[(way+n)%n].clone().sub(lane[(n-way)%n]);
  p.place(lane[0].clone().setY(lane[0].y+2),Math.atan2(dir.x,dir.z));
  p.controls={throttle:0,brake:0,steer:0,handbrake:true};
  for(let i=0;i<140;i++)p.step(1/120);
  r.resumeRoaming();
  const wet=night.preferences.wet;
  const offroad=paceDriver({physics:p,rig,world:{index}},{way,wet,keys:false,limit:28});
  const road=paceDriver({physics:p,rig,world},{way:1,wet,keys:false,limit:43});
  const saved=()=>JSON.parse(localStorage.getItem(KEY)).run.shoal;
  const shots=new Map(),masks=[];
  const snap=tag=>{
    if(!shots.has(tag))shots.set(tag,window.capture(tag));
  };
  const last=p.position.clone(),start=performance.now();
  const minima=shoal.spots.map(()=>Infinity);
  let steps=0,prev=0,rejoined=false,range=0,south=0,splashed=false,pop=false,follow=false;
  let ringTime=0,popTime=0;
  if(shoal.count || saved())throw Error('Expected a clean profile');
  try{
    while(true){
      const pos=p.position,now=performance.now(),dist=pos.distanceTo(last);
      if(dist>3 || pos.z>560 || now-start>210000)throw Error('Unexpected relocation or timeout near '+pos.toArray());
      range+=dist;
      last.copy(pos);
      south=Math.max(south,pos.z);
      const q=rejoined?world.index.nearest(pos.x,pos.z):index.nearest(pos.x,pos.z);
      if(q.distance>7)throw Error('Route lost near '+pos.toArray());
      // Sample analog steering every frame. No writes to gameplay state.
      const input=(rejoined?road:offroad)(0,q);
      stick(input.steer);
      button(7,input.throttle);
      button(6,input.brake);
      if(!rejoined){
        const u=q.index+q.t;
        steps+=way*((u-prev+n*1.5)%n-n*.5);
        prev=u;
        if(pos.z>495)snap('01-shore');
        for(const spot of shoal.spots){
          const d=spot.point.distanceTo(pos);
          minima[spot.i]=Math.min(d,minima[spot.i]);
          if(!shoal.rescued(spot) && d<14)snap('02-near-'+(spot.i+1));
        }
        if(shoal.count>masks.length){
          masks.push(night.run.shoal);
          if(saved()!==night.run.shoal)throw Error('Pickup not saved');
          snap('03-group-'+shoal.count);
        }
        if(shoal.count===3 && shoal.spots[2].age>2 && wake?.visible){
          splashed=true;snap('04-wake');
        }
        if(shoal.count===5 && shoal.spots.every(s=>s.age>1.6) &&
          shoal.units.every(u=>u.fish.visible && !u.ring.visible && u.fish.position.distanceTo(pos)<12)){
          follow=true;snap('04-follow');
        }
        if(steps>=n){
          const a=world.index.nearest(pos.x,pos.z);
          if(a.distance>1 || shoal.count!==5 || night.run.shoal!==31 || shoal.complete)throw Error('Road return failed');
          rejoined=true;snap('05-road');
          if(way===1)break;
        }
      }else{
        if(street.near?.id==='fish' && !ringTime){
          ringTime=now;button(10,1);snap('06-fm');
        }else button(10,0);
        if(ringTime && now-ringTime>1500 && !shoal.complete)throw Error('Bell did not reunite the buns');
        if(shoal.complete && shoal.parade<5.7)snap('07-reunion');
        if(shoal.complete && shoal.parade<2.4)snap('07-parade');
        if(shoal.complete && !shoal.parade && !popTime && p.groundedWheels===4){
          popTime=now;button(9,1);
        }else button(9,0);
        if(popTime && p.airTime>.61 && shoal.parade>0 && shoal.units.every(u=>u.fish.visible)){
          pop=true;snap('08-pop');
          if(p.airTime>.79)snap('08-apex');
        }
        if(popTime && now-popTime>2000)break;
      }
      await frame();
    }
  }finally{
    stick();
    for(const b of [6,7,9,10])button(b,0);
  }
  await Promise.all(shots.values());
  return {wet,masks,saved:saved(),complete:shoal.complete,pop,splashed,follow,
    range:Math.round(range),south:Math.round(south),minima:minima.map(n=>+n.toFixed(2))};
}

const out='_work/midnight-shore';
mkdirSync(out,{recursive:true});
const server=await createServer({configFile:false,cacheDir:out+'/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
let browser;
try{
  await server.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  for(const way of process.argv.includes('--east')?[1]:process.argv.includes('--west')?[-1]:[-1,1]){
    const side=way===1?'east':'west',folder=out+'/'+side;
    mkdirSync(folder,{recursive:true});
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.addInitScript(installPilot);
    await page.exposeFunction('capture',async tag=>{
      console.log(side,tag);
      await page.screenshot({path:folder+'/'+tag+'.png'});
    });
    await page.goto(new URL('/midnight.html?test',server.resolvedUrls.local[0]).href);
    await page.locator('#title [data-tab=options]').click({timeout:60000});
    await page.locator('[data-pref=low]').click();
    if(way===1){
      await page.locator('[data-pref=wet]').click();
      await page.locator('#page [data-action=language]').click();
    }
    await page.keyboard.press('Escape');
    await page.locator('#begin').click();
    await page.waitForFunction(()=>window.__midnight.runtime.stage==='roam');
    const result=await page.evaluate(loop,way);
    console.log(side,result);
    assert.deepEqual(result.masks,way===1?[1,3,7,15,31]:[16,24,28,30,31]);
    assert.ok(result.splashed && result.follow && result.range>655 && result.minima.every(n=>n<10));
    assert.equal(result.wet,way===1);
    assert.equal(result.complete,way===-1);
    assert.equal(result.saved,way===1?31:32);
    assert.equal(result.pop,way===-1);
    await page.reload();
    await page.locator('#begin').click({timeout:60000});
    await page.waitForFunction(()=>window.__midnight.runtime.stage==='roam');
    assert.deepEqual(await page.evaluate(()=>{
      const {shoal,night}=window.__midnight.runtime;
      return [shoal.count,shoal.complete,night.run.shoal];
    }),[5,result.complete,result.saved]);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('PASS shore browser',side);
  }
}finally{await browser?.close();await server.close();}
