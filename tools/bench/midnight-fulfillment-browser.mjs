// A complete shift of three deliveries or one full circuit (--lap) in the
// release runtime. Add --rival to race Gimbap on the same lap. A virtual
// gamepad follows the road. The clock, tray, doors,
// collisions, collectibles and save are always controlled by the game.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'vite';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ghost=process.argv.includes('--ghost');
const out=ghost?'_work/midnight-ghost':'_work/midnight-fulfillment';
mkdirSync(out,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({
  configFile:false,cacheDir:out+'/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
});

// Called in-page. Smoothly leave the parked truck's actual position, then
// merge onto the next shop's apron. No teleport, reset or camera injection.
function driveTo(shop) {
  const {runtime:r}=window.__midnight;
  const {world,physics:p,street}=r,pad=window.qaPad;
  const points=world.index.points,n=points.length-1;
  const lap=shop==='lap' || shop==='rival' || shop==='ghost';
  const park=points[0].clone();
  if(!lap) {
    const d=world.districts.find(d=>d.id===shop);
    park.fromArray(d.center);
    park.x-=10*Math.cos(d.heading)*d.side; park.z+=10*Math.sin(d.heading)*d.side;
  }
  const from=p.meshPosition.clone();
  const a=world.index.nearest(from.x,from.z), b=world.index.nearest(park.x,park.z);
  const steps=lap?Math.ceil(1.45*n):(b.index-a.index+n)%n;
  const offset=(p,q)=>-(p.x-q.x)*Math.cos(q.heading)+(p.z-q.z)*Math.sin(q.heading);
  const lane=Array.from({length:steps+1},(_,j)=>{
    const i=(a.index+j)%n;
    const side=offset(from,a)*Math.max(0,1-j/13)**2+offset(park,b)*Math.max(0,1-(steps-j)/16)**2;
    const tan=points[(i+1)%n].clone().sub(points[(i-1+n)%n]).setY(0).normalize();
    return points[i].clone().addScaledVector(tan.set(-tan.z,0,tan.x),side);
  });
  const lengths=[0];
  for(let i=1;i<=steps;i++)lengths.push(lengths[i-1]+lane[i].distanceTo(lane[i-1]));
  // Brake before the northern switchbacks. At a constant 42 km/h the truck
  // runs wide onto the shoulder at the bend by the banana milk bottles.
  const pace=lap?lane.map((pt,i)=>{
    if(i<4 || i+4>steps)return 4;
    const u=pt.clone().sub(lane[i-4]).setY(0),v=lane[i+4].clone().sub(pt).setY(0);
    return Math.min(48/3.6,Math.sqrt(3.2*u.length()/Math.max(.001,u.angleTo(v))));
  }):null;
  const clamp=x=>Math.max(-1,Math.min(x,1));
  let near=0,last=p.position.clone(),worst=0,maxStep=0,total=0,peak=0,previous=0;
  const button=(i,v)=>pad.buttons[i]={value:v,pressed:v>.99};
  window.arrived=false;
  const drive=()=>{
    const pos=p.position,delta=pos.distanceTo(last);
    last.copy(pos); total+=delta; maxStep=Math.max(delta,maxStep);
    let best=Infinity,k=near;
    for(let i=Math.max(0,near-2);i<=Math.min(steps,near+6);i++) {
      const e=Math.hypot(lane[i].x-pos.x,lane[i].z-pos.z);
      if(e<best){best=e;k=i;}
    }
    near=k; worst=Math.max(best,worst);
    const speed=Math.hypot(p.velocity.x,p.velocity.z),remain=lengths[steps]-lengths[near];
    peak=Math.max(peak,speed*3.6);
    const look=4.7+speed*.61;
    let target=near;
    while(target<steps && lengths[target]-lengths[near]<look)target++;
    const dir=lane[target].clone().sub(pos).applyQuaternion(p.quaternion.clone().invert());
    const angle=Math.atan2(dir.x,dir.z),steer=Math.atan2(6.4*Math.sin(angle),look);
    const lock=p.params.steerLockLow+(p.params.steerLockHigh-p.params.steerLockLow)*Math.min(1,speed/p.params.steerSpeedRef);
    const s=clamp(-steer/lock);
    pad.axes[0]=Math.abs(s)<.002?0:Math.sign(s)*(.16+.84*Math.abs(s)**.8);
    let targetSpeed=Math.min((near<27||remain<52?11:lap?48:34)/3.6,Math.sqrt(2.2*Math.max(0,remain-1)));
    if(shop==='ghost' && street.ghost.race && street.ghost.race.elapsed<4)targetSpeed*=.75;
    if(lap)for(let i=near;i<steps && lengths[i]-lengths[near]<45;i++){
      const distance=Math.max(0,lengths[i]-lengths[near]-speed*.5);
      targetSpeed=Math.min(targetSpeed,Math.sqrt(pace[i]**2+2*2.6*distance));
    }
    const error=targetSpeed-speed;
    button(7,Math.max(0,clamp(.17+.8*error)));
    button(6,Math.max(0,clamp(-error*.78)));
    button(10,street.near&&!r.night.has(street.near.id)&&!pad.buttons[10].pressed?1:0);
    button(2,shop==='rival' && r.rally.available()?1:0);
    const job=r.orders.delivery;
    window.report={total,remain,worst,maxStep,speed,peak,quality:job.quality,timer:job.order.timer};
    if(total-previous>200){console.log('ROAD',JSON.stringify(window.report));previous=total;}
    const circuitDone=shop==='ghost'?!street.ghost.active:lap&&r.night.has('lap')&&(shop!=='rival'||r.night.has('race'));
    if((remain<2.2&&speed<.65)||best>6||circuitDone){
      pad.axes[0]=0;[2,6,7,10].forEach(i=>button(i,0));
      window.arrived=true;
    } else requestAnimationFrame(drive);
  };
  drive();
}

function walkTo(destination) {
  const {runtime:r}=window.__midnight;
  const {physics:p,player,orders:{delivery}}=r;
  const start=p.meshPosition.clone(),door=delivery.target;
  const ahead=start.clone().set(0,0,1).applyQuaternion(p.quaternion).setY(0).normalize();
  const side=start.clone().set(1,0,0).applyQuaternion(p.quaternion).setY(0).normalize();
  const a=Math.sign(player.position.clone().sub(start).dot(side));
  const b=Math.sign(door.clone().sub(start).dot(side));
  const path=[];
  if(destination==='door' && a!==b)
    for(const sign of [a,b])path.push(start.clone().addScaledVector(ahead,4).addScaledVector(side,sign*2.6));
  path.push(destination==='door'?door:start);
  window.walked=false;
  const walk=()=>{
    const pos=player.position,axes=window.qaPad.axes;
    if(path.length>1 && path[0].clone().sub(pos).setY(0).length()<.5)path.shift();
    const t=path[0].clone().sub(pos).setY(0).normalize();
    const view=r.camera.getWorldDirection(t.clone()).setY(0).normalize();
    const facing=t.x*Math.sin(player.heading)+t.z*Math.cos(player.heading);
    const ready=destination==='door'?delivery.snapshot().canInteract && facing>.45:
      Math.hypot(start.x-pos.x,start.z-pos.z)<3.7;
    if(ready) {
      axes[0]=axes[1]=0;window.walked=true;
    } else {
      axes[0]=-t.x*view.z+t.z*view.x; axes[1]=-t.dot(view);
      requestAnimationFrame(walk);
    }
  };
  walk();
}

let browser,page;
try {
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  page=await browser.newPage({viewport:{width:1000,height:640}});
  const errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
  page.on('response',res=>{if(res.status()>=400)errors.push(res.url());});
  page.on('console',msg=>{
    if(msg.type()==='error')errors.push(msg.text());
    if(msg.text().startsWith('ROAD'))console.log(msg.text());
  });
  const wait=(fn,timeout=22000)=>page.waitForFunction(fn,null,{timeout});
  const key=code=>page.keyboard.press(code);
  const shot=id=>page.screenshot({path:out+'/'+id+'.png'});
  const record=()=>page.evaluate(()=>window.__midnight.runtime.night.run);
  const start=async()=>{
    await page.locator('#title [data-action=begin]').click({timeout:60000});
    await wait(()=>window.__midnight.runtime.stage==='roam');
  };
  const walk=async destination=>{
    await page.evaluate(walkTo,destination);
    await wait(()=>window.walked);
  };
  const exit=async()=>{
    await key('KeyF');
    await wait(()=>window.__midnight.runtime.player.mode==='onFoot');
  };
  await page.addInitScript(()=>{
    window.qaPad={index:0,id:'Midnight delivery QA',mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[window.qaPad]});
  });
  const url=new URL('/midnight.html?test',process.env.SNACK_TEST_URL || server.resolvedUrls.local[0]);
  await page.goto(url.href);
  await page.locator('#title [data-tab=options]').click({timeout:60000});
  await page.locator('[data-pref=low]').click();
  if(process.argv.includes('--wet'))await page.locator('[data-pref=wet]').click();
  await key('Escape');
  await start();
  const rival=process.argv.includes('--rival');
  const lap=process.argv.includes('--lap')||rival||ghost;
  let count=0;
  const jobs=lap?['lap']:['express','return','level'];
  for(const job of jobs){
    if(job==='lap'){
      await page.locator('#play-hud [data-tab=orders]').click();
      await page.locator('#page [data-action=cancel]').click();
      await page.evaluate(driveTo,rival?'rival':'lap');
      await wait(()=>window.arrived,420000);
      const report=await page.evaluate(()=>window.report);
      const run=await record();
      console.log(job,report,run.stats,run.stamps);
      assert(report.worst<5 && report.total>1450 && report.maxStep<3);
      assert(run.stamps.includes(job) && run.stats.lap>0);
      if(rival)assert(run.stamps.includes('race') && run.stats.lead>0);
      await shot('lap');
      if(ghost) {
        const best=()=>page.evaluate(()=>window.__midnight.runtime.street.ghost.best[1]?.splits);
        const splits=await best();
        assert.equal(splits.length,7);assert.equal(splits[6],run.stats.lap);
        await page.reload();await start();
        assert.deepEqual(await best(),splits);
        await key('Escape');
        await page.locator('[data-action=sideA]').scrollIntoViewIfNeeded();
        await shot('tape');
        await page.locator('[data-action=sideA]').click();
        await wait(()=>window.__midnight.runtime.street.ghost.active);
        await page.evaluate(driveTo,'ghost');
        await wait(()=>window.__midnight.runtime.street.ghost.race,95000);
        await wait(()=>window.__midnight.runtime.street.ghost.echo.mesh?.visible);
        await wait(()=>window.__midnight.runtime.street.ghost.race.elapsed>3.5);
        await shot('in-pursuit');
        await key('Escape');
        await wait(()=>window.__midnight.runtime.paused);
        const time=()=>page.evaluate(()=>window.__midnight.runtime.street.ghost.race.elapsed);
        const paused=await time();await page.waitForTimeout(300);
        assert.equal(await time(),paused);
        await key('Escape');
        await wait(()=>window.__midnight.runtime.street.ghost.race?.passed>=1,120000);
        await shot('split');
        const delta=await page.evaluate(()=>window.__midnight.runtime.street.ghost.race.delta);
        assert.ok(delta>.15,'slower than recorded split');
        await wait(()=>window.arrived,420000);
        const second=await page.evaluate(()=>window.report);
        assert(second.worst<5 && second.total>1450 && second.maxStep<3);
        assert.equal(await page.evaluate(()=>window.__midnight.runtime.street.ghost.echo.mesh?.visible),false);
        assert.match(await page.locator('#notice').textContent(),/Ghost lap/);
        assert.equal((await best())[6],(await record()).stats.lap);
        await shot('finish');
        console.log('PASS two full laps, reload, ghost, pause, split, finish',splits,delta,second);
      }
      break;
    }
    await page.locator('#play-hud [data-tab=journal]').click();
    await page.locator('[data-stamp='+job+']').click();
    await page.locator('[data-order='+job+']').click();
    if(await page.evaluate(()=>window.__midnight.runtime.player.isDriving))await exit();
    await walk('door');
    await key('KeyE');
    await wait(()=>window.__midnight.runtime.orders.delivery.state==='delivering');
    await walk('truck');
    await key('KeyF');
    await wait(()=>window.__midnight.runtime.player.isDriving);
    const shop=job==='return'?'mokpo-pickup':'mokpo-upper';
    console.log('Leaving shop with',job);
    await page.evaluate(driveTo,shop);
    await wait(()=>window.arrived,320000);
    const report=await page.evaluate(()=>window.report);
    console.log(job,report);
    assert(report.worst<5 && report.total>650 && report.maxStep<3 && report.remain<3);
    await exit();
    await walk('door');
    await shot(job+'-handoff');
    await key('KeyE');
    await wait(()=>window.__midnight.runtime.orders.delivery.state==='result');
    const sold=await record();
    assert.equal(sold.checkpoint,shop);
    assert.equal(sold.stats.sales,++count);
    assert(!sold.carried && sold.job===null);
    assert(sold.stamps.includes(job));
    if(job==='express')assert(sold.stats.express>0 && sold.stats.express<=150);
    if(job==='level')assert(report.quality>=60);
    console.log('PASS',job,sold.stats,sold.stamps);
  }
  const completed=await record();
  await page.reload();
  await start();
  assert.deepEqual(await record(),completed);
  await page.locator('#play-hud [data-tab=journal]').click();
  const expected=lap?(rival?['lap','race']:jobs):['supper',...jobs];
  for(const id of [...expected,'milk','fish','mandu','kimchi','cake','roll']){
    assert(await page.locator('.earned[data-stamp='+id+']').count(),id+' missing after reload');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',expected.join(', '),'and all six singers in one saved shift');
}catch(error){
  console.error(await page?.evaluate(()=>{
    const {runtime:r,hud}=window.__midnight || {};
    return r && {run:r.night.run,tab:hud.tab,mode:r.player.mode,foot:r.player.position,truck:r.physics.position,
      target:r.orders.delivery?.target,job:r.orders.delivery?.state,report:window.report};
  }).catch(()=>null));
  await page?.screenshot({path:out+'/failure.png'}).catch(()=>{});
  throw error;
}finally{
  await browser?.close();await server?.close();
}
