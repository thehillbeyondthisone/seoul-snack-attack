// Standard gamepad runs against the actual Midnight frame loop. Only the upper
// journey uses a checkpoint fixture. The harbor starts with no progress. Neither
// run assigns actor poses, calls gameplay handlers or manually steps physics.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const out = '_work/midnight-foot-stamps';
const cases = ['harbor','upper'];
if (process.env.FOOT_CASE) assert.ok(cases.includes(process.env.FOOT_CASE),'FOOT_CASE must be harbor or upper');
mkdirSync(out, {recursive:true});
const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = process.env.SNACK_TEST_URL ? null : await createServer({
  configFile:false, cacheDir:out+'/vite', optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1', port:0, hmr:false, watch:null}
});
function setup(upper) {
  window.pad = {
    mapping:'standard', index:0, connected:true, id:'Virtual standard gamepad',
    axes:[0,0,0,0], buttons:Array.from({length:17}, () => ({value:0,pressed:false,touched:false})),
    get timestamp() { return performance.now(); },
  };
  Object.defineProperty(navigator,'getGamepads',{value:() => [pad,null,null,null]});
  localStorage.setItem('snack-attack-midnight-v1', JSON.stringify({
    preferences:{low:true},
    run:upper ? {started:true,checkpoint:'mokpo-upper',stamps:['supper'],job:'return'} : undefined,
  }));
}

async function play(upper) {
  const {runtime:r} = window.__midnight;
  const {night,world,player,physics,gear,activities} = r;
  assertActivity(upper ? night.has('supper') && !night.has('view') : !night.run.stamps.length,'starting save');
  const {lookout,toss,planters} = world.activityLayout;
  const {heading,side,center} = world.districts.find(d=>d.id===(upper?'mokpo-upper':'mokpo-pickup'));
  const v = (x,z)=>player.position.clone().set(x,0,z);
  const along = v(Math.sin(heading),Math.cos(heading));
  const out = v(-Math.cos(heading)*side,Math.sin(heading)*side);
  const origin = v(center[0],center[2]);
  const at = (a,o)=>origin.clone().addScaledVector(along,a).addScaledVector(out,o);
  const coords = p=>[along,out].map(axis=>+p.clone().sub(origin).dot(axis).toFixed(2));
  const pos = ()=>coords(player.position);
  const crate = ()=>activities.world.getPose(activities.placements[0].handle);
  const log = (...args)=>console.log('FOOT '+JSON.stringify(args));
  const frame = ()=>new Promise(requestAnimationFrame);
  const wait = async (test,msg,timeout=30000)=>{
    const start = performance.now();
    while (!test()) {
      if (performance.now()-start>timeout) throw Error('Timeout waiting for '+msg);
      await frame();
    }
  };
  const press = (i,down)=>pad.buttons[i]={value:+down,pressed:down,touched:down};
  async function tap(i) {
    press(i,true); await frame(); await frame();
    press(i,false); await frame(); await frame();
  }
  const A=0, B=1, X=2, LB=4, LT=6, RT=7, DOWN=13, RIGHT=15;
  const stamp = id=>{
    const saved = JSON.parse(localStorage.getItem('snack-attack-midnight-v1')).run;
    if (!night.has(id) || !saved.stamps.includes(id)) throw Error('No saved '+id+' stamp');
    log('earned '+id,pos());
  };
  await tap(A);
  await wait(()=>r.stage==='roam' && !r.paused && player.isDriving,'starting shift');
  await tap(B);
  await wait(()=>player.mode==='onFoot' && player.grounded,'stepping out');
  // Exiting aligns the orbit to the courier. Leave the right stick centered.
  // Undo the 16% stick dead zone independently for each camera-relative axis.
  const forward = v(Math.sin(player.heading),Math.cos(player.heading));
  const right = v(-forward.z,forward.x);
  const axis = u=>Math.sign(u)*(.16+.84*Math.abs(u));
  function stick(dir,strength=1) {
    pad.axes[0]=axis(dir.dot(right)*strength);
    pad.axes[1]=axis(-dir.dot(forward)*strength);
  }
  function stop() { pad.axes[0]=pad.axes[1]=0; }
  async function walk(target, radius=.075, settle=true) {
    const start = performance.now();
    let best = Infinity, advanced = start;
    for (;;) {
      const delta = target.clone().sub(player.position).setY(0);
      const d = delta.length();
      if (d<radius) break;
      if (d<best-.03) {best=d;advanced=performance.now();}
      if (performance.now()-advanced>4500 || performance.now()-start>45000)
        throw Error('Blocked approaching '+coords(target)+' from '+pos());
      stick(delta.normalize(),settle?Math.min(1,Math.max(.17,d*.95)):1);
      await frame();
    }
    stop();
    if (settle) await wait(()=>Math.hypot(player.velocity.x,player.velocity.z)<.21,'stopping');
  }
  log(upper?'upper':'harbor','exit',pos(),'truck',coords(physics.position),'hitch',coords(gear.tow.snapshot().hitch));
  try {
    if (upper) {
      await walk(at(5.2,21.7),.3,false);
      await walk(at(5.2,14.5),.3,false);
      const route = lookout.route.slice().reverse();
      for (const p of route) await walk(p,.42,false);
      stamp('view');
      for (const p of route.reverse().slice(1)) await walk(p,.42,false);
      assertActivity(activities.snapshot().traversals===2,'two lookout crossings');
      return {traversals:activities.snapshot().traversals};
    }
    // Approach each pot from the strip of pavement between the parked truck
    // and the pocha. Stand still through each pour without collecting dinner.
    for (const p of [...planters].sort((a,b)=>coords(a.approach)[0]-coords(b.approach)[0])) {
      const a=coords(p.approach)[0];
      await walk(at(a,13.15),.26,false);
      await walk(p.approach.clone().lerp(p.point,.18));
      assertActivity(activities.candidate()?.id===p.id,'can water '+p.id);
      await tap(X);
      await wait(()=>activities.snapshot().watered.includes(p.id),'watering '+p.id);
      log('watered',p.id,pos());
      // Step back around the planter's display crate before crossing the bay.
      await walk(at(a,12.75),.24,false);
    }
    stamp('water');
    assertActivity(r.orders.delivery.state==='toPickup','pot interactions leave the meal in the shop');
    await walk(at(10.2,13.15),.28,false);
    await walk(toss.launch);
    await tap(DOWN);
    await wait(()=>player.heldProp!=null && crate().speed<.12,'picking up the crate');
    await tap(DOWN);
    await wait(()=>activities.snapshot().landings>0 || !activities.snapshot().shotActive,'landing');
    stamp('toss');
    const targetErrorM=crate().position.distanceTo(toss.target);
    assertActivity(targetErrorM<toss.radius && night.run.lost===2,'crate lands in circle and advances Case 404');
    await walk(toss.resetPoint,.35);
    await tap(X);
    assertActivity(activities.snapshot().resets===1,'crate return');
    // Glide down the open strip to the right of the crate and outside the
    // bench. Cycle back to the deployed tray after landing to pack it away.
    await walk(at(12.35,19.8));
    await tap(LT);
    assertActivity(gear.tray.snapshot().active,'tray deployment');
    await tap(RIGHT);
    press(LT,true);
    stick(out);
    let peakM=0;
    await wait(()=>{
      peakM=Math.max(peakM,player.position.y-gear.tray.snapshot().position.y);
      return night.has('spring') && player.grounded;
    },'spring + umbrella landing');
    press(LT,false); stop();
    stamp('spring'); stamp('glide');
    const glideSeconds=gear.umbrella.snapshot().glideSeconds;
    assertActivity(peakM>1.8 && glideSeconds>.5,'glide from real bounce');
    await tap(RIGHT); await tap(RIGHT); await tap(LB);
    assertActivity(!gear.tray.snapshot().active,'tray packed');
    await tap(RIGHT); await tap(RIGHT);
    await walk(at(12.35,18.2));
    await walk(at(10.2,18.2));
    await walk(toss.launch);
    await tap(LT);
    assertActivity(gear.tow.snapshot().source==='courier','attach line');
    // Bring the crate back around the parked truck without crossing its body.
    await walk(at(10.2,12.9),.22,false);
    await walk(at(-3.6,12.78));
    assertActivity(gear.tow.snapshot().nearHitch,'reach hitch');
    await tap(LT);
    assertActivity(gear.tow.snapshot().source==='truck','clip line');
    await tap(B);
    await wait(()=>player.isDriving,'reenter truck');
    const before = crate().position.clone();
    press(RT,true);
    await wait(()=>physics.speedKmh>5 && crate().position.distanceTo(before)>.5,'tow crate');
    press(RT,false);
    stamp('tow');
    assertActivity(gear.tow.snapshot().source==='truck','line still attached');
    await tap(LB);
    assertActivity(!gear.tow.snapshot().attached,'manual release');
    return {stamps:night.run.stamps,peakM,glideSeconds,targetErrorM,hitchTransfers:gear.tow.snapshot().transfers};
  } catch(e) {
    stop();
    log(e.message,pos(),player.mode,player.state,activities.snapshot(),activities.candidate()?.id,
      'crate',coords(crate().position),'gear',gear.snapshot(),'stamps',night.run.stamps);
    throw e;
  }
  function assertActivity(value,label) {if (!value) throw Error(label);}
}

let browser;
try {
  await server?.listen();
  const url=new URL('/midnight.html?test',process.env.SNACK_TEST_URL || server.resolvedUrls.local[0]);
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  for (const name of cases) {
    if (process.env.FOOT_CASE && process.env.FOOT_CASE!==name) continue;
    const page=await browser.newPage({viewport:{width:800,height:450}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{
      if(m.type()==='error') errors.push(m.text());
      if(m.text().startsWith('FOOT ')) console.log(m.text());
    });
    try {
      await page.addInitScript(setup,name==='upper');
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.__midnight && document.activeElement?.matches('#begin'),null,{timeout:60000});
      const result=await page.evaluate(play,name==='upper');
      assert.deepEqual(errors,[]);
      console.log('PASS',name,result);
    } finally {
      await page.screenshot({path:out+'/'+name+'.png'});
      await page.close();
    }
  }
} finally {
  await browser?.close();
  await server?.close();
}
