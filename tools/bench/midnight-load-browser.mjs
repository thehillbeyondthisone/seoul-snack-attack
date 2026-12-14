// Start a fresh shift in Chrome and attribute the first few frame intervals
// to game code, draw submission or tasks that ran between frames. Baselines
// include the real audio graph. --compare denies the karaoke worker in
// alternating pages to time the fallback at first playback. --cold restarts
// Chrome for every page. --trace attributes long raster and browser tasks.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'vite';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const compare=process.argv.includes('--compare');
const low=process.argv.includes('--low');
const cold=process.argv.includes('--cold');
const trace=process.argv.includes('--trace');
const repeats=Number(process.env.MIDNIGHT_LOAD_RUNS || 3);
const server=process.env.SNACK_TEST_URL ? null : await createServer({
  configFile:false,cacheDir:'_work/midnight-load/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
});
let browser;
try {
  await server?.listen();
  const base=process.env.SNACK_TEST_URL || server.resolvedUrls.local[0];
  const summaries=[];
  for(let iteration=0;iteration<repeats;iteration++) {
    for(const skip of (compare ? [false,true] : [false])){
      if(cold){await browser?.close();browser=null;}
      browser??=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,
        args:['--enable-unsafe-swiftshader']});
      const page=await browser.newPage({viewport:{width:1280,height:720}});
      const errors=[];
      page.on('pageerror',e=>errors.push(String(e)));
      page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
      await page.addInitScript(skip=>{
        const probe=window.workerProbe={};
        window.Worker=class extends Worker {
          constructor(url,options){
            const song=String(url).includes('karaoke-worker');
            if(song && skip)throw Error('Test worker restriction');
            super(url,options);
            if(song)this.addEventListener('message',({data})=>{
              probe.ready=performance.now();
              probe.frames=data.backing[0].length;
            });
          }
        };
      },skip);
      if(low) await page.addInitScript(()=>localStorage.setItem('snack-attack-midnight-v1',JSON.stringify({preferences:{low:true}})));
      await page.goto(new URL('midnight.html?test',base.replace(/\/?$/,'/')).href);
      await page.waitForFunction(()=>window.__midnight || !document.getElementById('error').hidden);
      assert.equal(await page.locator('#why').textContent(),'');
      await page.evaluate(()=>{
        const {runtime:r,hud}=window.__midnight;
        const now=()=>performance.now();
        const timings=window.loadProbe={frames:[],idle:[],tasks:[],start:{}};
        if(r.radio.ctx)throw Error('Audio graph opened before user gesture');
        const obs=new PerformanceObserver(list=>list.getEntries().forEach(e=>timings.tasks.push([e.startTime,e.duration])));
        obs.observe({type:'longtask'});
        let frame, startingRadio=false, audioJob;
        function wrap(object,name,fn) {
          const original=object[name];
          object[name]=function(...args){return fn(()=>original.apply(this,args),...args);};
        }
        const measure=(target,key,call)=>{
          const start=now();
          const value=call();
          target[key]=(target[key]||0)+now()-start;
          return value;
        };
        const cpu=(o,k,key)=>wrap(o,k,call=>frame ? measure(frame,key,call) : call());
        wrap(r,'start',call=>{
          timings.at=now();
          timings.start.programs=r.renderer.info.programs.length;
          return measure(timings.start,'button',call);
        });
        wrap(r.radio,'start',call=>{
          startingRadio=true;
          try{return measure(timings.start,'audio',call);}finally{startingRadio=false;}
        });
        wrap(r.orders,'init',call=>measure(timings.start,'order',call));
        wrap(hud,'play',call=>measure(timings.start,'hud',call));
        const originalIdle=window.requestIdleCallback?.bind(window);
        if(originalIdle)window.requestIdleCallback=(fn,...args)=>{
          const radio=startingRadio;
          return originalIdle(deadline=>{
            const task={at:now(),radio,budget:deadline.timeRemaining(),buffers:[]};
            timings.idle.push(task);
            audioJob=task;
            try{measure(task,'ms',()=>fn(deadline));}finally{audioJob=null;}
          },...args);
        };
        if(window.AudioContext)wrap(AudioContext.prototype,'createBuffer',(call,channels,count,rate)=>{
          audioJob?.buffers.push([channels,count,rate]);
          return call();
        });
        wrap(r.input,'update',call=>{
          frame={at:now(),stage:r.stage};
          timings.frames.push(frame);
          return call();
        });
        for(const [o,k] of [[r.physics,'step'],[r.market,'fixed'],[r.player,'updateFixed'],
          [r.bowl,'fixed'],[r.activities,'updateFixed'],[r.gear,'afterPhysicsFixed']])cpu(o,k,'sim');
        for(const o of [r.market,r.orders,r.street,r.festival,r.hosts,r.flour])cpu(o,'update','scene');
        cpu(hud,'update','hud');
        cpu(r.foley,'update','audio');
        cpu(r.radio,'update','audio');
        const gl=r.renderer.getContext();
        for(const k of ['linkProgram','compileShader','getProgramParameter','getUniformLocation'])cpu(gl,k,'shader');
        for(const k of ['texSubImage2D','texImage2D','texStorage2D'])cpu(gl,k,'upload');
        wrap(r.renderer,'render',call=>{
          const value=measure(frame,'render',call);
          frame.total=now()-frame.at;
          frame.draws=r.renderer.info.render.calls;
          frame.programs=r.renderer.info.programs.length;
          frame=null;
          return value;
        });
      });
      await page.waitForFunction(()=>window.loadProbe.frames.length>=9);
      if(trace)await browser.startTracing(page,{categories:['devtools.timeline','gpu','viz','media','webaudio','blink','renderer.scheduler']});
      await page.locator('#begin').click();
      await page.waitForFunction(()=>window.loadProbe.frames.filter(f=>f.stage==='roam').length>=28);
      if(trace){
        const {traceEvents}=JSON.parse((await browser.stopTracing()).toString());
        const threads=new Map(traceEvents.filter(e=>e.name==='thread_name').map(e=>[e.tid,e.args.name]));
        const slow=traceEvents.filter(e=>e.dur>25000).sort((a,b)=>b.dur-a.dur);
        console.table(slow.slice(0,22).map(e=>({thread:threads.get(e.tid),name:e.name,ms:Math.round(e.dur/1000)})));
      }
      const results=await page.evaluate(()=>{
        const {radio}=window.__midnight.runtime;
        const playing=!!radio.ctx;
        const start=performance.now();
        radio.song(0,false);
        const prepare=performance.now()-start;
        radio.song(null,false);
        return {...window.loadProbe,worker:window.workerProbe,prepare,playing};
      });
      await page.close();
      assert.deepEqual(errors,[]);
      const {at,start,idle,tasks,worker,prepare,playing}=results;
      assert.ok(playing,'audio graph opened after clicking Start');
      assert.equal(worker.frames,skip ? undefined : 720000,'worker delivery matches the browser capability');
      const frames=results.frames.map((f,i,list)=>({...f,gap:(list[i+1]?.at||f.at)-f.at})).slice(0,-1);
      const roam=frames.filter(f=>f.stage==='roam');
      const median=a=>a.sort((a,b)=>a-b)[a.length>>1];
      const radio=idle.filter(t=>t.radio);
      const ms=n=>Math.round(n*10)/10;
      const duration=f=>ms(f.gap);
      const title=frames.filter(f=>f.stage==='title');
      const tagged=roam.map((f,i)=>({
        frame:i,at:ms(f.at-at),gap:duration(f),js:ms(f.total),draw:ms(f.render),gl:ms((f.shader||0)+(f.upload||0)),
        sim:ms(f.sim||0),scene:ms(f.scene||0),hud:ms(f.hud||0),audio:ms(f.audio||0),
        idle:ms(radio.filter(j=>j.at>=f.at && j.at<f.at+f.gap).reduce((s,j)=>s+j.ms,0)),programs:f.programs,
      }));
      const summary={
        run:iteration+1,skip,button:ms(start.button),audio:ms(start.audio),order:ms(start.order),
        first:ms(roam[0].at+roam[0].total-at),title:median(title.map(duration)),normal:median(roam.slice(9).map(duration)),
        worst:Math.max(...tagged.map(f=>f.gap)),js:Math.max(...tagged.map(f=>f.js)),
        draw:Math.max(...tagged.map(f=>f.draw)),newPrograms:roam.at(-1).programs-start.programs,
        audioIdle:ms(radio.reduce((s,j)=>s+j.ms,0)),longTask:Math.max(0,...tasks.filter(t=>t[0]>=at-1).map(t=>t[1])),
        readyBeforeStart:skip ? null : ms(at-worker.ready),prepare:ms(prepare),
      };
      summaries.push(summary);
      if(!iteration || process.argv.includes('--verbose')){
        console.log({skip,low,radio:radio.map(j=>({at:ms(j.at-at),budget:ms(j.budget),ms:ms(j.ms),buffers:j.buffers.length,firstBuffer:j.buffers[0]}))});
        console.table(tagged.filter(f=>f.frame<7 || f.gap>summary.normal*1.6 || f.idle));
      }
      console.log(summary);
    }
  }
  console.table(summaries);
}finally{
  await browser?.close();
  await server?.close();
}
