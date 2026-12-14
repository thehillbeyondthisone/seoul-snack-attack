// Run a continuous shift. --quick shortens each sample, --low starts with the
// performance preset, --encore runs an extra full concert. Set SOAK_CYCLES
// and SOAK_SECONDS for a longer run. --repeat returns to the same road at
// the top of each loop to distinguish first-use GPU uploads from retained
// resources. --shadows checks output against full shadow renders before
// comparing timings in a stationary menu. --trace records the longest Chrome
// tasks during the first map and song. Frame and heap results are diagnostic.
// Only correctness and resource lifetime invariants should gate a release.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'vite';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const flag=name=>process.argv.includes('--'+name);
const quick=flag('quick'), low=flag('low'), encore=flag('encore'), shadows=flag('shadows'),repeat=flag('repeat');
const trace=flag('trace');
const cycles=Number(process.env.SOAK_CYCLES || (quick?2:4));
const seconds=Number(process.env.SOAK_SECONDS || (quick?2:6));
assert.ok(Number.isSafeInteger(cycles) && cycles>=1 && seconds>=1 && Number.isFinite(seconds));
const out='_work/midnight-soak';
mkdirSync(out,{recursive:true});
const round=n=>Math.round(n*100)/100;
const mb=n=>n==null?null:round(n/1048576);
const report={options:{cycles,seconds,low,quick,encore,shadows,repeat,trace},runs:[],resources:[],errors:[]};
const file=out+'/report'+(low?'-low':'')+(shadows?'-shadows':'')+(quick?'-quick':'')+(repeat?'-repeat':'')+'.json';
const save=()=>writeFileSync(file,JSON.stringify(report,null,2)+'\n');

function summarize(samples){
  const values=(key,p)=>{
    const a=samples.map(s=>s[key]).filter(Number.isFinite).sort((x,y)=>x-y);
    return a.length?round(a[Math.floor((a.length-1)*p)]):null;
  };
  const total=samples.reduce((s,f)=>s+f.interval,0);
  const pct=ms=>round(samples.filter(f=>f.interval>ms).length*100/samples.length);
  const slowest=samples.reduce((i,f,j)=>f.interval>samples[i].interval?j:i,0);
  return {
    frames:samples.length,seconds:round(total/1000),fps:round(1000*samples.length/total),
    p50:values('interval',.5),p95:values('interval',.95),p99:values('interval',.99),
    worst:values('interval',1),over33pct:pct(100/3),over50pct:pct(50),
    cpu50:values('cpu',.5),cpu95:values('cpu',.95),draw50:values('draw',.5),draw95:values('draw',.95),
    sim95:values('sim',.95),audio95:values('audio',.95),hud95:values('hud',.95),scene95:values('scene',.95),
    gpu50:values('gpu',.5),gpu95:values('gpu',.95),timed:samples.filter(f=>f.gpu!=null).length,
    calls50:values('calls',.5),calls95:values('calls',.95),tris95:values('tris',.95),
    shadowCalls50:values('shadowCalls',.5),shadowTris50:values('shadowTris',.5),
    distance:round(samples.reduce((s,f)=>s+f.distance,0)),
    slowest:samples.slice(Math.max(0,slowest-1),slowest+2).map(f=>({
      ms:round(f.at-samples[0].at),interval:round(f.interval),cpu:round(f.cpu),draw:round(f.draw),
      sim:round(f.sim),hud:round(f.hud),scene:round(f.scene),gpu:f.gpu==null?null:round(f.gpu),
      geometries:f.geometries,programs:f.programs,textures:f.textures,road:f.road,
    })),
  };
}

// This runs in the page. The driver touches only gamepad input. The probe
// measures from input sampling to renderer return. Timed samples never force
// a GPU finish or read back pixels. Timing queries are optional and asynchronous.
function install(){
  const {runtime:r,hud}=window.__midnight;
  const renderer=r.renderer, gl=renderer.getContext();
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const info=gl.getExtension('WEBGL_debug_renderer_info');
  const pad={index:0,id:'Soak driver',mapping:'standard',connected:true,axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  const clamp=n=>Math.max(-1,Math.min(1,n));
  const button=(id,value)=>{pad.buttons[id].value=value;pad.buttons[id].pressed=value>.99;};
  const pos=r.physics.position.clone(), dir=pos.clone(), inv=r.physics.quaternion.clone();
  const origin=pos.clone(),heading=r.world.index.nearest(origin.x,origin.z).heading;
  const points=r.world.index.points, size=points.length-1;
  let driving=false,way=0,playing=false,road=null,override=false;
  function pilot(){
    if(!driving || r.paused || !r.player.isDriving){
      pad.axes[0]=0;button(7,0);button(6,0);
    }else{
      const p=r.physics, speed=Math.hypot(p.velocity.x,p.velocity.z);
      const q=r.world.index.nearest(p.position.x,p.position.z);
      road=q.index;
      if(!Number.isFinite(q.distance))throw Error('Lost the road while driving');
      if(!way){
        dir.set(0,0,1).applyQuaternion(p.quaternion);
        way=Math.sin(q.heading)*dir.x+Math.cos(q.heading)*dir.z>=0?1:-1;
      }
      const target=points[(size+q.index+way*Math.round(2.8+speed*.29))%size];
      dir.copy(target).sub(p.position).applyQuaternion(inv.copy(p.quaternion).invert());
      const heading=Math.atan2(dir.x,dir.z);
      const lock=p.params.steerLockLow+(p.params.steerLockHigh-p.params.steerLockLow)*Math.min(1,speed/p.params.steerSpeedRef);
      const steer=clamp(-Math.atan2(6.4*Math.sin(heading),Math.max(5,dir.length()))/lock);
      pad.axes[0]=Math.abs(steer)<.002?0:Math.sign(steer)*(.16+.84*Math.abs(steer)**.8);
      const error=(r.physics.wetness?8:10)-speed;
      button(7,Math.max(0,clamp(.18+.62*error)));
      button(6,Math.max(0,clamp(-error*.78)));
    }
    const song=r.karaoke;
    button(10,playing && !r.paused && song?.notes.some(n=>!n.result && Math.abs(n.at-song.time)<.05)?1:0);
  }
  const pending=[];
  let samples=null, frame=null, last=null, elapsed=0, target=0, started=0, phase='';
  const now=()=>performance.now();
  function poll(){
    if(!pending.length)return;
    const reset=gl.getParameter(ext.GPU_DISJOINT_EXT);
    while(pending.length){
      const {query,sample}=pending[0];
      if(!reset && !gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))break;
      if(!reset)sample.gpu=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6;
      gl.deleteQuery(query);pending.shift();
    }
  }
  function measure(object,key,group){
    const run=object?.[key];
    if(!run)return;
    object[key]=function(...args){
      if(!frame)return run.apply(this,args);
      const t=now(), result=run.apply(this,args);
      frame[group]+=now()-t;
      return result;
    };
  }
  for(const [o,k] of [[r.physics,'step'],[r.market,'fixed'],[r.gear,'afterPhysicsFixed'],
    [r.player,'updateFixed'],[r.activities,'updateFixed'],[r.bowl,'fixed']])measure(o,k,'sim');
  for(const o of [r.festival,r.hosts,r.band,r.neighbors,r.market,r.street,r.dash,r.flour,r.orders])measure(o,'update','scene');
  for(const o of [r.radio,r.percussion,r.foley])measure(o,'update','audio');
  measure(r.radio,'song','audio');
  for(const k of ['update','controls','perform'])measure(hud,k,'hud');
  const update=r.input.update.bind(r.input), render=renderer.render.bind(renderer);
  // Three resets the public counters after rendering shadows. Track the
  // difference around its shadow pass so the totals include that work too.
  const shadow=renderer.shadowMap.render.bind(renderer.shadowMap);
  renderer.shadowMap.render=function(...args){
    if(!frame)return shadow(...args);
    const totals=renderer.info.render;
    const {calls,triangles}=totals,result=shadow(...args);
    frame.shadowCalls=totals.calls-calls;frame.shadowTris=totals.triangles-triangles;
    return result;
  };
  r.input.update=function(...args){
    pilot();poll();
    if(samples){
      const at=now();
      if(last){
        last.interval=at-last.at;
        samples.push(last);
        elapsed=at-started;
      }else started=at;
      frame={at,sim:0,scene:0,hud:0,audio:0,distance:0,road,shadowCalls:0,shadowTris:0};
      pos.copy(r.player.activePosition);
    }
    return update(...args);
  };
  renderer.render=function(...args){
    if(!frame)return render(...args);
    if(override)renderer.shadowMap.autoUpdate=true;
    const query=ext && pending.length<6 && samples.length%5===0 ? gl.createQuery() : null;
    if(query)gl.beginQuery(ext.TIME_ELAPSED_EXT,query);
    const t=now(),result=render(...args),end=now();
    if(query){gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push({query,sample:frame});}
    frame.cpu=end-frame.at;frame.draw=end-t;
    frame.calls=renderer.info.render.calls+frame.shadowCalls;
    frame.tris=renderer.info.render.triangles+frame.shadowTris;
    frame.geometries=renderer.info.memory.geometries;
    frame.textures=renderer.info.memory.textures;
    frame.programs=renderer.info.programs.length;
    frame.distance=pos.distanceTo(r.player.activePosition);
    last=frame;frame=null;
    return result;
  };
  window.soak={
    forceShadows(on){override=on;},
    restart(){r.physics.place(origin,heading);r.recover();},
    drive(on){driving=on;way=0;},
    concert(){r.beginSong();playing=true;},
    stopSong(){playing=false;button(10,0);},
    begin(name,ms){phase=name;target=ms;elapsed=0;last=null;samples=[];},
    get done(){return elapsed>=target && samples.length>=12;},
    finish(){const data=samples;samples=last=null;return data;},
    snapshot(){
      let objects=0,meshes=0;
      const materials=new Set();
      r.scene.traverse(o=>{
        objects++;
        if(o.isMesh)meshes++;
        if(o.material)for(const m of [].concat(o.material))materials.add(m);
      });
      const stats=renderer.info;
      return {objects,meshes,materials:materials.size,...stats.memory,programs:stats.programs.length,
        roadIndex:r.world.index.nearest(r.physics.position.x,r.physics.position.z).index,
        dom:document.querySelectorAll('*').length,canvases:document.querySelectorAll('canvas').length,
        photos:document.querySelectorAll('#midnight-photo').length,stage:r.stage,mode:r.player.mode,
        cockpit:r.cockpit,paused:r.paused,wet:r.night.preferences.wet,low:r.night.preferences.low,
        stable:[...r.physics.position,...r.physics.velocity,...r.player.activePosition].every(Number.isFinite),
        lost:gl.isContextLost(),ctx:r.radio.ctx?.state};
    },
    get phase(){return phase;},
  };
  return {renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
    timer:!!ext,resolution:[gl.drawingBufferWidth,gl.drawingBufferHeight],userAgent:navigator.userAgent};
}

const server=process.env.SNACK_TEST_URL?null:await createServer({
  configFile:false,cacheDir:out+'/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}
});
const warm=new Map();
let browser,page,cycle;
try {
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,
    args:['--enable-unsafe-swiftshader']});
  page=await browser.newPage({viewport:{width:1280,height:720}});
  const cdp=await page.context().newCDPSession(page);
  const error=e=>{report.errors.push(String(e));console.error(String(e));};
  page.on('pageerror',error);
  page.on('console',m=>{if(m.type()==='error')error(m.text());});
  page.on('response',r=>{if(r.status()>=400)error(r.status()+' '+r.url());});
  if(low)await page.addInitScript(()=>localStorage.setItem('snack-attack-midnight-v1',JSON.stringify({preferences:{low:true}})));
  const wait=async(predicate,timeout=45000)=>{
    const handle=await page.waitForFunction(predicate,null,{timeout});
    await handle.dispose();
  };
  const key=k=>page.keyboard.press(k);
  const click=s=>page.locator(s).click();
  const play=()=>wait(()=>{const r=window.__midnight.runtime;return r.stage==='roam'&&!r.paused;});
  const recover=async()=>{
    await key('r');
    await wait(()=>{
      const r=window.__midnight.runtime;
      return r.player.isDriving && r.physics.groundedWheels>=2 && r.physics.speedKmh<2;
    });
  };
  const drive=on=>page.evaluate(on=>window.soak.drive(on),on);
  const startTrace=async()=>{
    if(trace&&cycle===1)await browser.startTracing(page,{categories:['devtools.timeline','gpu','viz','blink','renderer.scheduler']});
  };
  const endTrace=async name=>{
    if(!trace||cycle!==1)return;
    const {traceEvents}=JSON.parse((await browser.stopTracing()).toString());
    const threads=new Map(traceEvents.filter(e=>e.name==='thread_name').map(e=>[e.tid,e.args.name]));
    const slow=traceEvents.filter(e=>e.ph==='X'&&e.dur>=20000)
      .sort((a,b)=>b.dur-a.dur).slice(0,16)
      .map(e=>({thread:threads.get(e.tid),task:e.name,ms:round(e.dur/1000)}));
    (report.traces??={})[name]=slow;
    console.table(slow);
  };
  const checkShadow=async(name,moving=false,enabled=!low)=>{
    if(!shadows)return;
    const result=await page.evaluate(async()=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const {renderer,camera,scene,stage,photo,cockpit,sun}=window.__midnight.runtime;
      const map=renderer.shadowMap,auto=map.autoUpdate;
      // Compare packed depth, including casters outside the current camera.
      // This excludes sky, film grain and other time-dependent color effects.
      const pixels=()=>{
        if(!map.enabled)return new Uint8Array();
        renderer.render(scene,camera);
        const target=sun.shadow.map;
        const {width,height}=target,rgba=new Uint8Array(width*height*4);
        renderer.readRenderTargetPixels(target,0,0,width,height,rgba);
        return rgba;
      };
      const first=pixels();
      map.autoUpdate=true;
      const full=pixels();
      map.autoUpdate=auto;
      let different=0,maxDelta=0;
      for(let i=0;i<full.length;i++)if(first[i]!==full[i]){
        different++;
        maxDelta=Math.max(maxDelta,Math.abs(first[i]-full[i]));
      }
      return {stage,photo:photo.active,cockpit,enabled:map.enabled,auto,different,maxDelta,
        hasDepth:full.some(value=>value!==255&&value!==0)};
    });
    (report.shadowChecks??=[]).push({name,...result});
    assert.equal(result.auto,moving,name+' shadow refresh');
    assert.equal(result.enabled,enabled,name+' quality setting');
    assert.equal(result.hasDepth,enabled,name+' shadow depth');
    assert.equal(result.different,0,name+' shadow image mismatch');
  };
  const measure=async(name,duration=seconds)=>{
    await page.evaluate(([name,ms])=>window.soak.begin(name,ms),[name,duration*1000]);
    await wait(()=>window.soak.done,duration*2500+45000);
    const samples=await page.evaluate(()=>window.soak.finish());
    const stats=summarize(samples);
    report.runs.push({cycle,name,...stats});
    assert.ok(samples.every(f=>Number.isFinite(f.distance)&&f.calls>0),'Invalid sample in '+name);
    if(name==='drive')assert.ok(stats.distance>0,'No driving input registered');
    if(!['drive','wet-cockpit','on-foot'].includes(name))assert.equal(stats.distance,0,'Moved during '+name);
    if(cycle>1 || cycles===1){
      if(!warm.has(name))warm.set(name,[]);
      for(const s of samples)warm.get(name).push(s);
    }
    console.log(cycle,name,stats.fps+' fps',stats.p95+' ms p95',stats.cpu95+' ms CPU p95',
      stats.gpu95==null?'':stats.gpu95+' ms GPU p95',stats.calls50+' draws',stats.distance+' m');
  };
  const resources=async()=>{
    // Measure the same settled driving state each time, outside timed runs.
    await page.waitForTimeout(500);
    await cdp.send('HeapProfiler.collectGarbage');
    const heap=await cdp.send('Runtime.getHeapUsage'), dom=await cdp.send('Memory.getDOMCounters');
    const s=await page.evaluate(()=>window.soak.snapshot());
    const row={cycle,heapMB:mb(heap.usedSize),backingMB:mb(heap.backingStorageSize),
      nativeMB:mb(heap.embedderHeapUsedSize),documents:dom.documents,nodes:dom.nodes,listeners:dom.jsEventListeners,...s};
    report.resources.push(row);
    console.log('Collected',row.heapMB+' MiB JS',row.backingMB+' MiB backing',
      row.textures+' textures',row.geometries+' geometries',row.listeners+' listeners');
    save();
    assert.ok(s.stable&&!s.lost&&!s.cockpit&&!s.paused&&s.mode==='driving'&&s.stage==='roam'&&!s.wet);
    assert.equal(s.low,low);
    assert.equal(s.photos,0);
    assert.deepEqual(report.errors,[]);
  };
  const base=process.env.SNACK_TEST_URL || server.resolvedUrls.local[0];
  await page.goto(new URL('midnight.html?test',base.replace(/\/?$/,'/')).href);
  await wait(()=>window.__midnight || !document.getElementById('error').hidden);
  assert.equal(await page.locator('#why').textContent(),'');
  await checkShadow('title');
  await click('#begin');
  await play();
  report.device=await page.evaluate(install);
  console.log(report.device);
  for(cycle=1;cycle<=cycles;cycle++){
    if(repeat&&cycle>1)await page.evaluate(()=>window.soak.restart());
    await recover();
    await drive(true);
    await page.keyboard.down('q');
    await wait(()=>window.__midnight.runtime.market.snapshot().charge>.65);
    await page.keyboard.up('q');
    await measure('drive');
    await drive(false);
    if(cycle===1)await checkShadow('driving',true);

    await key('Escape');
    await click('#tabs [data-tab=options]');
    await click('#page [data-pref=wet]');
    await key('Escape');
    await play();
    await key('c');
    await wait(()=>window.__midnight.runtime.cockpit);
    await drive(true);
    await measure('wet-cockpit');
    await drive(false);
    if(cycle===1&&shadows){
      await checkShadow('cockpit',true);
      await key('Escape');
      await wait(()=>window.__midnight.hud.tab==='pause');
      await checkShadow('paused cockpit');
      await click('#tabs [data-tab=options]');
      await click('#page [data-pref=low]');
      await checkShadow('quality toggle',false,low);
      await click('#page [data-pref=low]');
      await checkShadow('quality restore');
      await click('#tabs [data-tab=pause]');
      await key('o');
      await wait(()=>window.__midnight.runtime.photo.active);
      await checkShadow('photo from cab');
      await key('Escape');
      await wait(()=>!window.__midnight.runtime.photo.active);
      await checkShadow('return to cab');
      await key('Escape');
      await play();
    }
    await key('c');
    await wait(()=>!window.__midnight.runtime.cockpit);
    await recover();

    await key('f');
    await wait(()=>window.__midnight.runtime.player.mode==='onFoot');
    await page.keyboard.down('w');
    await measure('on-foot',Math.min(2,seconds));
    await page.keyboard.up('w');
    await key('o');
    await wait(()=>window.__midnight.runtime.photo.active);
    await key('f');
    await page.keyboard.down('d');
    await measure('photo',Math.min(1.25,seconds));
    await page.keyboard.up('d');
    if(cycle===1)await checkShadow('photo on foot');
    await key('Escape');
    await wait(()=>!window.__midnight.runtime.photo.active&&window.__midnight.hud.tab==='pause');
    await click('#page [data-action=recover]');
    await play();
    await startTrace();
    await key('m');
    await wait(()=>window.__midnight.hud.tab==='map');
    await measure('pause-map',Math.min(1,seconds));
    await endTrace('map');
    if(cycle===1)await checkShadow('map');
    await click('#tabs [data-tab=journal]');
    await click('#tabs [data-tab=options]');
    await click('#page [data-pref=wet]');
    await click('#page [data-action=language]');
    await click('#page [data-action=language]');
    await click('#tabs [data-tab=orders]');
    await click('#page [data-order=level]');
    await play();

    await key('p');
    await wait(()=>window.__midnight.runtime.radio.deck.isOpen());
    await page.waitForTimeout(210);
    await key('Escape');
    await play();
    // Enter the real song via the test fixture, bypassing only the story gate.
    await startTrace();
    await page.evaluate(()=>window.soak.concert());
    await wait(()=>window.__midnight.runtime.stage==='song');
    await measure('song',quick?3.3:4.6);
    await endTrace('song');
    if(cycle===1)await checkShadow('song');
    await key('Escape');
    await click('#page [data-action=leaveSong]');
    await page.evaluate(()=>window.soak.stopSong());
    await play();
    await recover();
    await resources();
  }
  if(encore){
    await page.evaluate(()=>window.soak.concert());
    await measure('concert',25);
    await wait(()=>window.__midnight.runtime.stage==='end',90000);
    await checkShadow('end');
    report.encoreScore=await page.evaluate(()=>window.__midnight.runtime.karaoke.score);
    await click('#page [data-action=encore]');
    await page.evaluate(()=>window.soak.stopSong());
    await play();
    await recover();
    await resources();
  }
  if(shadows&&!low){
    await key('Escape');
    await wait(()=>window.__midnight.hud.tab==='pause');
    await page.waitForTimeout(450);
    for(const auto of [true,false,false,true]){
      await page.evaluate(auto=>window.soak.forceShadows(auto),auto);
      await measure(auto?'recompute':'cache',2.5);
    }
    await page.evaluate(()=>window.soak.forceShadows(false));
    await key('Escape');
    await play();
  }
  // Exclude the optional finale's stamp, results UI and unlocks from the
  // comparison. New road sections can add textures and geometry legitimately.
  const first=report.resources[0],last=report.resources[cycles-1];
  report.resourceDelta=Object.fromEntries(['heapMB','backingMB','nativeMB','documents','nodes','listeners',
    'objects','materials','geometries','textures','programs'].map(k=>[k,first[k]==null?null:round(last[k]-first[k])]));
  report.aggregates=Object.fromEntries(Array.from(warm,([name,samples])=>[name,summarize(samples)]));
  console.table(Object.fromEntries(Object.entries(report.aggregates).map(([name,s])=>[name,
    {fps:s.fps,p95:s.p95,p99:s.p99,cpu95:s.cpu95,gpu95:s.gpu95,calls50:s.calls50,shadowCalls:s.shadowCalls50,tris95:s.tris95}])));
  console.table(report.resources.map(({cycle,heapMB,backingMB,nodes,listeners,objects,geometries,textures,programs})=>
    ({cycle,heapMB,backingMB,nodes,listeners,objects,geometries,textures,programs})));
  assert.deepEqual(report.errors,[]);
  console.log('Saved '+file);
  save();
}catch(e){
  report.errors.push(String(e));
  if(page){
    const state=await page.evaluate(()=>({phase:window.soak?.phase,menu:window.__midnight?.hud.tab,
      stats:window.soak?.snapshot()})).catch(()=>null);
    console.error(state);
    await page.screenshot({path:out+'/failure.png'}).catch(()=>{});
  }
  save();
  throw e;
}finally{
  await browser?.close();
  await server?.close();
}
