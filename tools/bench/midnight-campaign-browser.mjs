// Continuous run through the actual browser loop. A virtual driver reads the
// road and operates a standard pad. No teleports, save seeding or state writes.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out=process.env.SNACK_TEST_URL?'_work/midnight-package-qa/campaign':'_work/midnight-campaign';
mkdirSync(out,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:out+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,hmr:false,watch:null}});
await server?.listen();
const base=process.env.SNACK_TEST_URL || server.resolvedUrls.local[0].replace(/\/$/,'');
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
let page;
try {
  page=await browser.newPage({viewport:{width:1152,height:648}});
  const errors=[];
  page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  page.on('response',res=>{if(res.status()>=400)errors.push(res.url());});
  page.on('console',msg=>{if(msg.type()==='error'){console.error(msg.text());errors.push(msg.text());}
    else if(msg.text().includes('JOURNEY'))console.log(msg.text());});
  const wait=(f,timeout=35000)=>page.waitForFunction(f,null,{timeout});
  const shot=async id=>{ await page.screenshot({path:out+'/'+id+'.png'});console.log('Captured',id); };
  const press=async k=>{await page.keyboard.press(k);await page.waitForTimeout(140);};
  await page.addInitScript(()=>{
    const pad={index:0,id:'Midnight QA',mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
    window.qaPad=pad;
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  });
  await page.goto(base+'/midnight.html?test');
  await wait(()=>window.__midnight!=null);
  if(process.argv.includes('--ko'))await page.locator('#title-choices [data-action=language]').click();
  await page.click('#begin');
  await page.keyboard.down('q');
  await wait(()=>window.__midnight.runtime.market.snapshot().charge>.65);
  await page.keyboard.up('q');
  await wait(()=>window.__midnight.runtime.night.has('fling'));
  await press('f');
  await wait(()=>window.__midnight.runtime.player.mode==='onFoot');
  await page.keyboard.down('w');
  await wait(()=>window.__midnight.runtime.orders.delivery.snapshot().canInteract);
  await page.keyboard.up('w');
  await press('e');
  await wait(()=>window.__midnight.runtime.orders.delivery.state==='delivering');
  await press('f');
  await wait(()=>window.__midnight.runtime.player.isDriving);
  console.log('PASS kitchen handoff and re-entry');
  await page.evaluate(()=>{
    const {runtime:r}=window.__midnight;
    const {physics:p,street,world}=r,points=world.index.points,n=points.length-1;
    const d=world.districts.find(d=>d.id==='mokpo-upper');
    const parking=points[0].clone().fromArray(d.center);
    parking.x-=10*Math.cos(d.heading)*d.side;
    parking.z+=10*Math.sin(d.heading)*d.side;
    const from=world.spawn.position,to=parking;
    const a=world.index.nearest(from.x,from.z),b=world.index.nearest(to.x,to.z);
    const steps=(b.index-a.index+n)%n;
    const offset=(p,q)=>-(p.x-q.x)*Math.cos(q.heading)+(p.z-q.z)*Math.sin(q.heading);
    const lane=Array.from({length:steps+1},(_,j)=>{
      const i=(a.index+j)%n;
      const side=offset(from,a)*Math.max(0,1-j/13)**2+offset(to,b)*Math.max(0,1-(steps-j)/16)**2;
      const t=points[(i+1)%n].clone().sub(points[(i-1+n)%n]).setY(0).normalize();
      return points[i].clone().addScaledVector(t.set(-t.z,0,t.x),side);
    });
    const lengths=[0];
    for(let i=1;i<=steps;i++)lengths.push(lengths[i-1]+lane[i].distanceTo(lane[i-1]));
    const pad=window.qaPad;
    function button(i,v){pad.buttons[i]={value:v,pressed:i===11?!!v:v>.99};}
    const clamp=x=>Math.max(-1,Math.min(x,1));
    let near=0,lastPos=p.position.clone(),worst=0,maxStep=0,total=0,frames=0,previous=0;
    const start=performance.now();
    const drive=()=>{
      const pos=p.position;
      const delta=pos.distanceTo(lastPos);
      lastPos.copy(pos);total+=delta;maxStep=Math.max(delta,maxStep);
      let best=Infinity,k=near;
      for(let i=Math.max(0,near-2);i<=Math.min(steps,near+6);i++) {
        const e=Math.hypot(lane[i].x-pos.x,lane[i].z-pos.z);
        if(e<best){best=e;k=i;}
      }
      worst=Math.max(best,worst);near=k;
      const speed=Math.hypot(p.velocity.x,p.velocity.z), remain=lengths[steps]-lengths[near];
      const look=4.7+speed*.61;
      let target=near;
      while(target<steps && lengths[target]-lengths[near]<look)target++;
      const dir=lane[target].clone().sub(pos).applyQuaternion(p.quaternion.clone().invert());
      const angle=Math.atan2(dir.x,dir.z),steer=Math.atan2(2*3.2*Math.sin(angle),look);
      const lock=p.params.steerLockLow+(p.params.steerLockHigh-p.params.steerLockLow)*Math.min(1,speed/p.params.steerSpeedRef);
      const s=clamp(-steer/lock);
      pad.axes[0]=Math.abs(s)<.002?0:Math.sign(s)*(.16+.84*Math.abs(s)**.8);
      const targetSpeed=Math.min((near<27||remain<52?11:30)/3.6,Math.sqrt(2.2*Math.max(0,remain-1)));
      const error=targetSpeed-speed;
      button(7,Math.max(0,clamp(.17+.8*error)));
      button(6,Math.max(0,clamp(-error*.78)));
      button(10,street.near&&!r.night.has(street.near.id)&&!pad.buttons[10].pressed?1:0);
      const elapsed=(performance.now()-start)/1000;
      window.report={total,near,steps,remain,worst,maxStep,speed,stamps:r.night.run.stamps,frames:++frames,elapsed};
      if(total-previous>100){console.log('JOURNEY',JSON.stringify(window.report));previous=total;}
      if((remain<2.2&&speed<.7)||best>6||elapsed>230){
        pad.axes[0]=0;[6,7,10].forEach(i=>button(i,0));
        window.arrived=true;
      } else requestAnimationFrame(drive);
    };
    drive();
  });
  await wait(()=>window.report?.total>100 || window.arrived,60000);
  await shot('coast');
  await wait(()=>window.report.total>390 || window.arrived,135000);
  await shot('bend');
  await wait(()=>window.arrived,240000);
  const report=await page.evaluate(()=>window.report);
  console.log('Drive',report);
  assert.ok(report.worst<5 && report.total>650 && report.maxStep<3 && report.remain<3);
  assert.ok(await page.evaluate(()=>window.__midnight.runtime.night.singers>=3));
  await page.waitForTimeout(650);await shot('hill');
  await press('f');
  await wait(()=>window.__midnight.runtime.player.mode==='onFoot');
  // If we stepped out on the road side, walk around the nose first.
  await page.evaluate(()=>{
    const {runtime:r}=window.__midnight,p=r.physics,player=r.player;
    const start=p.meshPosition.clone();
    const ahead=start.clone().set(0,0,1).applyQuaternion(p.quaternion).setY(0).normalize();
    const side=start.clone().set(1,0,0).applyQuaternion(p.quaternion).setY(0).normalize();
    const door=r.orders.delivery.target;
    const a=Math.sign(player.position.clone().sub(start).dot(side)), b=Math.sign(door.clone().sub(start).dot(side));
    const path=[];
    if(a!==b)for(const sign of [a,b])path.push(start.clone().addScaledVector(ahead,4).addScaledVector(side,sign*2.6));
    path.push(door);
    let tick=0;
    function walk(){
      if(path.length>1 && path[0].clone().sub(player.position).setY(0).length()<.45)path.shift();
      const t=path[0].clone().sub(player.position).setY(0).normalize();
      const view=r.camera.getWorldDirection(t.clone()).setY(0).normalize();
      const axes=window.qaPad.axes;
      axes[0]=-t.x*view.z+t.z*view.x; axes[1]=-t.dot(view);
      const d=r.orders.delivery.snapshot();
      const f=door.clone().sub(player.position);
      if((d.canInteract && f.x*Math.sin(player.heading)+f.z*Math.cos(player.heading)>0) || ++tick>700){
        axes[0]=axes[1]=0; window.atDoor=true;
      }else requestAnimationFrame(walk);
    }
    walk();
  });
  await wait(()=>window.atDoor,60000);
  await shot('door');await press('e');
  await wait(()=>window.__midnight.runtime.night.ready);
  await shot('ready');
  await press('e');
  await wait(()=>window.__midnight.runtime.stage==='song');
  await wait(()=>window.__midnight.runtime.karaoke.time>1);
  await press('Escape');
  const time=await page.evaluate(()=>window.__midnight.runtime.karaoke.time);
  await page.waitForTimeout(510);
  assert.equal(await page.evaluate(()=>window.__midnight.runtime.karaoke.time),time);
  await press('Escape');
  await page.evaluate(()=>{
    const r=window.__midnight.runtime;
    const sing=()=>{
      window.qaPad.buttons[10]={pressed:false,value:0};
      if(r.stage!=='song')return;
      if(r.karaoke.notes.some(n=>!n.result&&n.at<=r.karaoke.time+.04))window.qaPad.buttons[10]={pressed:true,value:1};
      requestAnimationFrame(sing);
    };
    sing();
  });
  await wait(()=>window.__midnight.runtime.karaoke.hits>=5);await shot('song');
  await wait(()=>window.__midnight.runtime.stage==='end',80000);
  await shot('end');
  assert.equal(await page.evaluate(()=>window.__midnight.runtime.karaoke.hits),20);
  const pb=await page.evaluate(()=>window.__midnight.runtime.night.run.stats.score);
  assert.ok(pb>0);
  await page.click('[data-action="replay"]');
  await wait(()=>window.__midnight.runtime.stage==='song' && !document.getElementById('finale').inert);
  assert.ok(await page.evaluate(()=>{
    const k=window.__midnight.runtime.karaoke;
    return k.time<3 && !k.hits && !k.score && k.notes.every(n=>!n.result);
  }));
  await press('Escape');
  await page.click('#tabs [data-tab="options"]');
  await page.click('[data-pref="assist"]');
  await press('Escape');
  await wait(()=>window.__midnight.runtime.stage==='end',80000);
  assert.ok(await page.evaluate(()=>{
    const k=window.__midnight.runtime.karaoke;
    return k.assisted && k.hits===20;
  }));
  assert.equal(await page.evaluate(()=>window.__midnight.runtime.night.run.stats.score),pb);
  await shot('replay');
  await page.click('[data-action="encore"]');
  await wait(()=>window.__midnight.runtime.stage==='roam');
  await page.reload();await wait(()=>window.__midnight!=null);
  await page.click('#begin');
  await wait(()=>window.__midnight.runtime.stage==='roam');
  console.log('Continued',await page.evaluate(()=>window.__midnight.runtime.night.run));
  assert.ok(await page.evaluate(()=>window.__midnight.runtime.night.has('star')));
  assert.deepEqual(errors,[]);
  console.log('PASS continuous door-to-door campaign, manual score, automatic replay and encore');
} catch(error) {
  console.error(await page?.evaluate(()=>{const r=window.__midnight?.runtime;
    return r && {stage:r.stage,mode:r.player.mode,tab:window.__midnight.hud.tab,vehicle:r.physics.position,foot:r.player.position,
    state:r.orders.delivery?.state,target:r.orders.delivery?.target,report:window.report,run:r.night.run};
  }).catch(()=>null));
  await page?.screenshot({path:out+'/failure.png'}).catch(()=>{});
  throw error;
} finally {await browser.close();await server?.close();}
