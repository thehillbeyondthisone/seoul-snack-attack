// One continuous shift from a new profile. Only the title UI and a virtual
// standard pad affect play. Run with --ko or --wet to vary the conditions.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
import {KEY} from '../../src/midnight/night.js';
import {installPilot} from './midnight-full-book-pilot.mjs';

async function trip(key){
  const {runtime:r}=window.__midnight;
  const {world,physics:p,night,sauna,player,market}=r;
  const {button,stick,frame,log}=window.pilot;
  const points=world.index.points,n=points.length-1;
  const from=p.meshPosition.clone(),a=world.index.nearest(from.x,from.z,true);
  if(a.index!==613 || sauna.count || night.run.spa || night.count)throw Error('Expected a clean harbor start');
  const saved=()=>JSON.parse(localStorage.getItem(key)).run.spa;
  const shots=new Map();
  const snap=tag=>{if(!shots.has(tag))shots.set(tag,window.capture(tag));};
  const lane=[],pace=[],lengths=[];
  const add=(v,kph)=>{
    const d=lane.length?v.distanceTo(lane.at(-1)):0;
    lengths.push((lengths.at(-1)||0)+d);lane.push(v);pace.push(kph/3.6);
  };
  // Start at the truck's actual lateral offset and merge over 26 metres.
  const offset=-(from.x-a.x)*Math.cos(a.heading)+(from.z-a.z)*Math.sin(a.heading);
  for(let j=0;j<=(108-a.index+n)%n;j++){
    const i=(a.index+j)%n,tan=points[(i+1)%n].clone().sub(points[(i-1+n)%n]).setY(0).normalize();
    const side=offset*Math.max(0,1-j/13)**2;
    add(points[i].clone().addScaledVector(tan.set(-tan.z,0,tan.x),side),j<20?11:i>=98&&i<=108?19:41);
  }
  const turn=lane.length-1;
  const via=(x,z,kph)=>{
    const start=lane.at(-1),end=world.findGround(x,z).point;
    const count=Math.ceil(start.distanceTo(end)/1.3);
    for(let i=1;i<=count;i++)add(start.clone().lerp(end,i/count),kph);
  };
  // In rain, try the left tyre ruts. In dry weather follow the middle
  // stripe to check how the egg reads beside the roof sign.
  const wet=night.preferences.wet;
  const laneZ=wet?401.6:400;
  for(const [x,z] of [[-214,405],[-223,402],[-238,laneZ],[-258,laneZ],[-272,wet?402:400]])via(x,z,21);
  // Circle just outside the three eggs. The bell will send them through
  // the middle, with the van out of the way when each rolls home.
  const drive=lane.length;
  for(const [x,z] of [
    [-281,wet?401:399.2],[-288,395],[-295,385],[-302,381],[-311,381],[-320,388],
    [-324,400],[-320,411],[-311,418.8],[-302,419.5],[-294,415],[-282,404],
  ])via(x,z,16);
  const exit=lane.length;
  for(const [x,z] of [[-274,399],[-263,398],[-243,398],[-228,398],[-217,396],[-211,392]])via(x,z,21);
  const road=lane.length;
  for(let i=123;i<=138;i++)add(points[i],18);
  const steps=lane.length-1;
  for(let i=4;i+4<=steps;i++){
    const u=lane[i].clone().sub(lane[i-4]).setY(0),v=lane[i+4].clone().sub(lane[i]).setY(0);
    pace[i]=Math.min(pace[i],Math.sqrt(3.1*u.length()/Math.max(.001,u.angleTo(v))));
  }
  const clamp=x=>Math.max(-1,Math.min(x,1));
  const last=p.position.clone(),start=performance.now(),masks=[],bells=[];
  let moved=start,total=0,near=0,west=0,peak=0,held=false,checkpoint=0;
  snap('00-harbor');
  try{
    while(true){
      const pos=p.position,delta=pos.distanceTo(last),now=performance.now();
      if(delta>3 || !player.isDriving || r.stage!=='roam')throw Error('Drive interrupted near '+pos.toArray());
      last.copy(pos);total+=delta;
      west=Math.min(west,pos.x);peak=Math.max(peak,p.speedKmh);
      // Select only the local leg of the course while going back up the
      // same lane. A nearest-point search over the whole course jumps legs.
      let best=Infinity,k=near;
      for(let i=Math.max(0,near-2);i<=Math.min(steps,near+6);i++){
        const dist=Math.hypot(lane[i].x-pos.x,lane[i].z-pos.z);
        if(dist<best){best=dist;k=i;}
      }
      if(k>near)moved=now;
      if(best>6 || now-moved>8000 || now-start>210000)throw Error('Left route at '+near+' / '+steps+' '+pos.toArray());
      near=k;
      if(total-checkpoint>110){
        log('sauna',Math.round(total)+' m',Math.round(pos.x),Math.round(pos.z),sauna.count);
        checkpoint=total;
      }
      const speed=Math.hypot(p.velocity.x,p.velocity.z),remain=lengths[steps]-lengths[near];
      if(remain<2.2 && speed<.65)break;
      const look=3.9+speed*.58;
      let target=near;
      while(target<steps && lengths[target]-lengths[near]<look)target++;
      const dir=lane[target].clone().sub(pos).applyQuaternion(p.quaternion.clone().invert());
      const turnAngle=Math.atan2(6.4*Math.sin(Math.atan2(dir.x,dir.z)),look);
      const lock=p.params.steerLockLow+(p.params.steerLockHigh-p.params.steerLockLow)*Math.min(1,speed/p.params.steerSpeedRef);
      const s=clamp(-turnAngle/lock);
      stick(Math.sign(s)*Math.abs(s)**.8);
      let targetSpeed=Math.sqrt(2.2*Math.max(0,remain-1));
      for(let i=near;i<=steps && lengths[i]-lengths[near]<45;i++){
        const distance=Math.max(0,lengths[i]-lengths[near]-speed*.48);
        targetSpeed=Math.min(targetSpeed,Math.sqrt(pace[i]**2+2*2.7*distance));
      }
      const error=targetSpeed-speed;
      button(7,Math.max(0,clamp(.17+.8*error)));
      button(6,Math.max(0,clamp(-error*.78)));
      if(near>=turn-6)snap('01-turn');
      if(near>=turn && pos.x<-221)snap('02-lanterns');
      if(near>=drive-7)snap('03-yard');
      const egg=sauna.eggs[bells.length];
      if(egg){
        const d=player.activePosition.distanceTo(egg.center);
        if(d<14 && !held){button(10,1);held=true;}
        if(held && d<8 && sauna.closestEgg()===egg && market.snapshot().charge>=.57){
          const hit={i:egg.i,at:[pos.x,pos.z].map(Math.round),distance:+d.toFixed(2)};
          bells.push(hit);
          log('ring',hit);
          snap('04-release-'+egg.i);
          button(10,0);held=false;
        }
      }
      if(sauna.count>masks.length){
        masks.push(night.run.spa);
        if(saved()!==night.run.spa)throw Error('Dip was not saved');
        snap('05-dip-'+sauna.count);
        log('dips',masks);
      }
      if(near>=exit){
        snap('06-depart');
        if(!sauna.complete || sauna.count!==3)throw Error('Left with warm eggs '+JSON.stringify(sauna.eggs.map(e=>[e.i,e.cool,e.center.toArray()])));
      }
      if(near>=road)snap('07-asphalt');
      await frame();
    }
  }finally{
    stick();
    for(const i of [6,7,10])button(i,0);
  }
  await Promise.all(shots.values());
  const q=world.index.nearest(p.position.x,p.position.z,true);
  return {masks,bells,saved:saved(),total:Math.round(total),west,peak,
    road:q.index,distance:q.distance,wet:night.preferences.wet,seconds:Math.round((performance.now()-start)/1000)};
}

const ko=process.argv.includes('--ko'),wet=process.argv.includes('--wet');
const out='_work/midnight-sauna-journey/'+(ko?'ko':'en')+(wet?'-wet':'');
mkdirSync(out,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:out+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,watch:null,hmr:false}});
let browser,page;
const errors=[];
try{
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
  await page.locator('#title [data-tab=options]').click({timeout:60000});
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),KEY),null);
  await page.locator('#page [data-pref=low]').click();
  if(wet)await page.locator('#page [data-pref=wet]').click();
  if(ko)await page.locator('#page [data-action=language]').click();
  await page.keyboard.press('Escape');
  async function start(){
    await page.locator('#begin').click({timeout:60000});
    await page.waitForFunction(()=>window.__midnight.runtime.stage==='roam');
  }
  await start();
  const result=await page.evaluate(trip,KEY);
  console.log(result);
  assert.equal(result.wet,wet);
  assert.deepEqual(result.masks,[1,3,7]);
  assert.equal(result.saved,7);
  assert.equal(result.bells.length,3);
  assert.ok(result.total>590 && result.west<-320);
  assert.ok(result.road>=135 && result.distance<1);
  await page.reload({waitUntil:'domcontentloaded'});
  await start();
  assert.deepEqual(await page.evaluate(()=>{
    const {runtime:r}=window.__midnight;
    const towels=[];
    r.scene.traverse(o=>{if(o.name==='양머리 · rolled towel')towels.push(o.visible);});
    return [r.sauna.count,r.sauna.complete,r.night.run.spa,towels];
  }),[3,true,7,[true,true]]);
  assert.deepEqual(errors,[]);
  console.log('PASS Salt Sauna from fresh harbor departure, three eggs, return to road and towel after Continue');
}catch(error){
  console.error(errors);
  if(page)await page.screenshot({path:out+'/failure.png'}).catch(()=>{});
  throw error;
}finally{await browser?.close();await server?.close();}
