// Instrument the running game's actual audio buses in one isolated browser.
// Audio stays in the page. Only numeric summaries leave the AudioWorklet.
// --tracks also checks the decoded stereo PCM of each existing local tape.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'vite';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server=process.env.SNACK_TEST_URL?null:await createServer({
  configFile:false,cacheDir:'_work/midnight-audio-audit/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
});
const errors=[],rows=[];
const round=n=>Math.round(n*10000)/10000;
const db=x=>x>0?round(20*Math.log10(x)):null;

// Mirror, in parallel, every gain that feeds the device. Preserve the
// destination paths and capture later connections too (the concert buses).
function preflight(){
  const connect=AudioNode.prototype.connect,disconnect=AudioNode.prototype.disconnect;
  const buses=window.deviceBuses=new Set(),sends=window.sends=new Set();
  const pans=window.auditPans=[];
  AudioNode.prototype.connect=function(...args){
    const result=connect.apply(this,args);
    if(this instanceof StereoPannerNode)pans.push(this.pan.value);
    if(args[0] instanceof WaveShaperNode)window.sumInput=this;
    if(args[0]===this.context.destination&&this!==window.meter){
      buses.add(this);window.mirror?.(this,true);
    }
    if(args[0]===window.sumInput){
      sends.add(this);window.mirror?.(this,false);
    }
    return result;
  };
  AudioNode.prototype.disconnect=function(...args){
    const result=disconnect.apply(this,args);
    if(!args.length||args[0]===this.context.destination)buses.delete(this);
    if(!args.length||args[0]===window.sumInput)sends.delete(this);
    return result;
  };
}

// Read the stereo sum before the browser's final clamping/device output.
// A mono source is duplicated automatically into the explicit stereo inputs.
function processor(){
  class Meter extends AudioWorkletProcessor {
    constructor(){
      super();
      this.reset();
      this.port.onmessage=()=>{
        this.port.postMessage({frames:this.frames,values:this.values,error:this.error});
        this.reset();
      };
    }
    reset(){
      this.frames=this.error=0;
      this.values=Array.from({length:5},()=>({l:0,r:0,cross:0,max:0,bad:0,over:0,run:0,longest:0}));
    }
    sum(i,l,r){
      const s=this.values[i];
      if(!Number.isFinite(l+r)){s.bad++;return;}
      s.l+=l*l;s.r+=r*r;s.cross+=l*r;
      const peak=Math.max(Math.abs(l),Math.abs(r));
      s.max=Math.max(peak,s.max);
      if(peak>1){s.over++;s.run++;s.longest=Math.max(s.longest,s.run);}
      else s.run=0;
    }
    process(inputs,outputs){
      const length=outputs[0][0].length;
      for(let i=0;i<length;i++){
        let left=0,right=0;
        for(let j=1;j<4;j++){
          if(!inputs[j].length)continue;
          const l=inputs[j][0][i],r=(inputs[j][1]||inputs[j][0])[i];
          left+=l;right+=r;
          this.sum(j,l,r);
        }
        const l=inputs[0][0]?.[i]??0,r=inputs[0][1]?.[i]??0;
        this.sum(0,l,r);
        this.sum(4,left,right);
        if(Math.abs(left)<=.85)this.error=Math.max(this.error,Math.abs(l-left));
        if(Math.abs(right)<=.85)this.error=Math.max(this.error,Math.abs(r-right));
      }
      this.frames+=length;
      // Leave our own output at zero so the monitor never doubles playback.
      return true;
    }
  }
  registerProcessor('audit',Meter);
}

async function install(source){
  const {runtime:r,hud}=window.__midnight;
  const {radio,percussion}=r;
  const ctx=radio.ctx,music=radio.music;
  const url=URL.createObjectURL(new Blob([source],{type:'application/javascript'}));
  try{await ctx.audioWorklet.addModule(url);}finally{URL.revokeObjectURL(url);}
  const meter=window.meter=new AudioWorkletNode(ctx,'audit',{numberOfInputs:4,numberOfOutputs:1,
    outputChannelCount:[2],channelCount:2,channelCountMode:'explicit'});
  meter.connect(ctx.destination);
  window.mirror=(node,device)=>{
    if(node.context!==ctx || node===music.visualizerSink)return;
    if(device){
      node.connect(meter,0,0);
      if(node instanceof WaveShaperNode)return;
    }
    const slot=node===radio.tapeOutput?1:node===radio.master?2:3;
    node.connect(meter,0,slot);
  };
  window.deviceBuses.forEach(node=>window.mirror(node,true));
  window.sends.forEach(node=>window.mirror(node,false));
  let counters={},spam=false;
  function count(key){counters[key]=(counters[key]||0)+1;}
  const strike=percussion.strike,sound=radio.sound,hit=radio.hit;
  percussion.strike=(...a)=>{const ok=strike(...a);if(ok)count('percussion');return ok;};
  radio.sound=(...a)=>{count(a[0]);return sound(...a);};
  radio.hit=value=>{count(value?.result||'miss');return hit(value);};
  const update=r.input.update.bind(r.input);
  r.input.update=()=>{
    if(spam&&r.stage==='song'&&!r.paused)r.queued.add('bell');
    return update();
  };
  const state=()=>({
    stage:r.stage,paused:r.paused,photo:r.photo.active,deck:radio.deck.isOpen(),menu:hud.tab,
    ctx:ctx.state,time:ctx.currentTime,wants:music.wantPlaying,playing:!music.paused,
    track:music.index,tape:music.audio.currentTime,muted:music.muted,gain:music.masterLevel,
    song:r.karaoke?.time,hidden:document.hidden,
  });
  const visibility=[];
  document.addEventListener('visibilitychange',()=>visibility.push(state()));
  window.audit={
    state,visibility,
    spam(on){spam=on;},
    take:()=>new Promise((resolve,reject)=>{
      const deadline=setTimeout(()=>reject(Error('No meter response')),5000);
      meter.port.onmessage=({data})=>{
        clearTimeout(deadline);
        resolve({...data,state:state(),counters,pans:window.auditPans.splice(0)});
        counters={};
      };
      meter.port.postMessage(1);
    }),
    prefs(music,effects,wet=true){
      Object.assign(r.night.preferences,{music,effects,wet});
      r.preferences();
    },
    // Direct calls only in the explicit stress samples. The physics trial
    // uses real Q input instead and triggers sounds through the normal game.
    burst(simultaneous=false){
      radio.sound('bell');radio.sound('impact',2);radio.sound('pop');
      percussion.strike('pa',-.42);percussion.strike('tteok',.12);percussion.strike('gim',.54);
      for(let i=1;i<=12;i++){
        if(simultaneous)radio.sound('bite',i);
        else setTimeout(()=>radio.sound('bite',i),i*16);
      }
      setTimeout(()=>radio.sound('sell'),230);
    },
  };
  return {rate:ctx.sampleRate,outputs:ctx.destination.channelCount,buses:window.deviceBuses.size,
    preference:[r.night.preferences.music,r.night.preferences.effects],track:music.currentTrack.title};
}

function summary(s,n){
  const rms=Math.sqrt((s.l+s.r)/(2*n));
  return {peak:round(s.max),dbFS:db(s.max),rms:round(rms),rmsDb:db(rms),
    balanceDb:s.r?db(Math.sqrt(s.l/s.r)):null,correlation:s.l&&s.r?round(s.cross/Math.sqrt(s.l*s.r)):null,
    over:s.over,longest:s.longest,bad:s.bad};
}

// This is source PCM, distinct from the in-game output measurements above.
// Scan one tape at a time. No audio data is saved or sent to Node.
async function scan(index){
  const {ctx,music}=window.__midnight.runtime.radio;
  const track=music.tracks[index];
  const response=await fetch(track.url);
  if(!response.ok)throw Error('Failed to decode '+track.title);
  const audio=await ctx.decodeAudioData(await response.arrayBuffer());
  const l=audio.getChannelData(0),r=audio.getChannelData(audio.numberOfChannels-1);
  const s={max:0,l:0,r:0,cross:0,over:0,bad:0,run:0,longest:0};
  let peakAt=0;
  for(let i=0;i<audio.length;i++){
    if(!Number.isFinite(l[i]+r[i])){s.bad++;continue;}
    const peak=Math.max(Math.abs(l[i]),Math.abs(r[i]));
    if(peak>s.max){s.max=peak;peakAt=i/audio.sampleRate;}
    if(peak>1){s.over++;s.longest=Math.max(s.longest,++s.run);}
    else s.run=0;
    s.l+=l[i]*l[i];s.r+=r[i]*r[i];s.cross+=l[i]*r[i];
  }
  return {name:track.title,index,channels:audio.numberOfChannels,n:audio.length,s,peakAt};
}

let browser;
try{
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1060,height:640}});
  const cdp=await page.context().newCDPSession(page);
  page.on('pageerror',e=>{errors.push(String(e));console.error(String(e));});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
  await page.addInitScript(preflight);
  const base=process.env.SNACK_TEST_URL || server.resolvedUrls.local[0];
  await page.goto(new URL('midnight.html?test',base.replace(/\/?$/,'/')).href);
  const wait=async(fn,arg=null)=>{const h=await page.waitForFunction(fn,arg,{timeout:20000});await h.dispose();};
  const key=k=>page.keyboard.press(k);
  const pause=ms=>page.waitForTimeout(ms);
  const state=()=>page.evaluate(()=>window.audit.state());
  const take=()=>page.evaluate(()=>window.audit.take());
  await wait(()=>window.__midnight || !document.getElementById('error').hidden);
  assert.equal(await page.locator('#why').textContent(),'');
  await page.click('#begin');
  await wait(()=>window.__midnight.runtime.radio.ctx?.state==='running'&&window.__midnight.runtime.radio.music.audio.currentTime>.35);
  const device=await page.evaluate(install,'('+processor.toString()+')();');
  console.log(device);
  const sample=async(name,ms,action=null)=>{
    const start=(await take()).state;
    await action?.();
    await pause(ms);
    const {frames,values,state:end,counters,pans,error}=await take();
    assert.ok(frames>0,name+' got no audio frames');
    const [mix,music,effects,song,raw]=values.map(v=>summary(v,frames));
    const row={name,seconds:round(frames/device.rate),mix,music,effects,song,raw,error,counters,
      tapeDelta:round(end.tape-start.tape),start,end,pans};
    rows.push(row);
    console.log(name,JSON.stringify({peak:mix.peak,raw:raw.peak,rms:mix.rms,over:mix.over,run:mix.longest,
      tape:music.peak,fx:effects.peak,song:song.peak,counters,elapsed:row.tapeDelta,gain:end.gain,pans:pans.map(round)}));
    assert.equal(mix.bad+raw.bad,0,name+' nonfinite samples');
    return row;
  };
  const settled=async(name,ms=550)=>{await pause(450);return sample(name,ms);};
  const unpause=async()=>{
    const s=await state();
    if(s.menu)await key('Escape');
    await wait(()=>!window.__midnight.runtime.paused);
  };
  const hide=async()=>{
    const before=await state();
    await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});
    // Switch tabs in this browser context. The browser and its audio
    // context stay alive. Freezing a foreground target can leave it visible.
    const {targetInfo}=await cdp.send('Target.getTargetInfo');
    const {targetId}=await cdp.send('Target.createTarget',{url:'about:blank',
      browserContextId:targetInfo.browserContextId,background:false,newWindow:false});
    try{
      await cdp.send('Target.activateTarget',{targetId});
      await pause(650);
    }finally{
      await cdp.send('Target.closeTarget',{targetId});
      await page.bringToFront();
    }
    await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:true});
    await pause(250);
    const events=await page.evaluate(()=>window.audit.visibility.splice(0));
    if(!events.length){
      // Some headless versions keep every target visible. Exercise the same
      // visibility listener while clearly distinguishing the fallback.
      console.log('No native visibility event. Simulating document.hidden.');
      await page.evaluate(()=>{
        Object.defineProperty(document,'hidden',{configurable:true,value:true});
        document.dispatchEvent(new Event('visibilitychange'));
      });
      const quiet=await settled('simulated hidden',250);
      assert.ok(quiet.mix.peak<.001,'hidden page still audible');
      events.push(...await page.evaluate(()=>{
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
        return window.audit.visibility.splice(0);
      }));
    }
    console.log('visibility',events.map(s=>({hidden:s.hidden,wants:s.wants,playing:s.playing,ctx:s.ctx})));
    assert.ok(events.some(s=>s.hidden && !s.playing));
    assert.ok(events.some(s=>!s.hidden));
    const after=await state();
    assert.equal(after.wants,before.wants,'music intent across lifecycle');
    return events;
  };
  await sample('roam',1100);
  await key('Escape');await wait(()=>window.__midnight.hud.tab==='pause');
  assert.equal((await settled('pause')).end.gain,.68);
  await key('o');await wait(()=>window.__midnight.runtime.photo.active);
  assert.equal((await settled('photo')).end.gain,.68);
  await key('Escape');await wait(()=>!window.__midnight.runtime.photo.active);
  await unpause();
  await key('p');await wait(()=>window.__midnight.runtime.radio.deck.isOpen());
  assert.equal((await settled('deck')).end.gain,1);
  await page.locator('.t-mute').focus();
  await key('Enter');
  assert.ok((await settled('muted')).mix.peak<.001);
  await key('Space');
  const restored=await settled('keyboard unmute');
  assert.ok(!restored.end.muted&&restored.music.peak>0,'keyboard did not restore the tape');
  await key('Escape');await unpause();
  await hide();await unpause();
  await key('n');await wait(()=>!window.__midnight.runtime.radio.music.wantPlaying);
  await hide();await unpause();
  assert.equal((await settled('manual tape pause')).tapeDelta,0);
  await key('p');await wait(()=>window.__midnight.runtime.radio.deck.isOpen());
  assert.equal((await settled('paused tape in deck')).tapeDelta,0);
  await key('Escape');await unpause();
  await key('n');await wait(()=>!window.__midnight.runtime.radio.music.paused);
  await page.evaluate(()=>{
    const r=window.__midnight.runtime;
    r.night.run.stamps.push('star');
    window.audit.prefs(.46,.7);
  });
  await pause(400);
  await sample('charged tiger trial',550,async()=>{
    await page.keyboard.down('q');
    await wait(()=>window.__midnight.runtime.tiger.ready&&Math.abs(window.__midnight.runtime.tiger.side)<.8);
    await page.keyboard.up('q');
    await wait(()=>window.__midnight.runtime.tiger.stage==='chew');
    console.log('tiger',await page.evaluate(()=>{
      const r=window.__midnight.runtime;
      return {hits:r.tiger.hits,total:r.tiger.count,style:r.radio.style};
    }));
  });
  for(const max of [false,true]){
    const tag=max?'max':'default';
    await page.evaluate(max=>window.audit.prefs(max?1:.46,max?1:.7),max);
    await pause(600);
    await sample('overlap '+tag,1100,()=>page.evaluate(()=>window.audit.burst()));
    await sample('same-frame upper bound '+tag,1100,()=>page.evaluate(()=>window.audit.burst(true)));
    const rapid=await sample('tap spam '+tag,350,async()=>{
      for(let i=0;i<14;i++){await key('q');await pause(65);}
    });
    assert.ok(rapid.counters.bell>=10,'rapid playing lost bell events');
  }
  await page.evaluate(()=>window.audit.prefs(.46,.7));
  await pause(550);
  await sample('concert entry',500,()=>page.evaluate(()=>window.__midnight.runtime.beginSong()));
  await sample('concert',1800);
  const valid=await sample('on-cue keys',220,async()=>{
    for(let i=0;i<2;i++){
      await wait(i=>{
        const k=window.__midnight.runtime.karaoke;
        return k.time>=k.notes[i].at-.11;
      },i);
      await key('q');
    }
  });
  assert.equal((valid.counters.perfect||0)+(valid.counters.good||0),2,'legitimate notes');
  await page.evaluate(()=>window.audit.spam(true));
  const spam=await sample('concert spam',3200);
  assert.ok(spam.counters.miss>0&&spam.counters.miss<=(spam.end.song-spam.start.song)/.22+1,'miss cooldown');
  await page.evaluate(()=>window.audit.spam(false));
  await key('Escape');await wait(()=>window.__midnight.hud.tab==='pause');
  const silent=await settled('paused song');
  assert.equal(silent.start.song,silent.end.song,'karaoke clock moved');
  await hide();await unpause();
  await page.evaluate(()=>{window.audit.prefs(1,1);window.audit.spam(true);});
  await sample('concert spam max',3400);
  await page.evaluate(()=>window.audit.spam(false));
  await key('Escape');await wait(()=>window.__midnight.hud.tab==='pause');
  await page.click('#page [data-action=leaveSong]');
  await wait(()=>window.__midnight.runtime.stage==='roam');
  await sample('exit song max',1500);
  await page.evaluate(()=>window.audit.prefs(0,1,false));
  await key('r');
  await pause(250);
  await key('f');
  await wait(()=>window.__midnight.runtime.player.mode==='onFoot');
  await pause(550);
  for(const side of [-1,1]){
    const s=await sample('pan '+side,370,async()=>{
      const ok=await page.evaluate(side=>window.__midnight.runtime.percussion.strike('tteok',side,1,false),side);
      assert.ok(ok);
    });
    assert.ok(s.pans.includes(side));
  }
  await page.keyboard.down('w');
  await sample('steps',1100);
  await page.keyboard.up('w');
  await page.evaluate(()=>window.audit.prefs(.46,.7,false));
  const next=await page.evaluate(async()=>{
    const {music}=window.__midnight.runtime.radio;
    const a=music.audio,index=music.index;
    let ended;
    return new Promise((resolve,reject)=>{
      const stop=setTimeout(()=>reject(Error('Track did not advance')),8000);
      a.addEventListener('ended',()=>ended=performance.now(),{once:true});
      const changed=()=>{
        if(!ended || music.index===index)return;
        a.removeEventListener('playing',changed);
        clearTimeout(stop);
        resolve({from:index,to:music.index,delay:performance.now()-ended});
      };
      a.addEventListener('playing',changed);
      a.currentTime=a.duration-.35;
    });
  });
  console.log('Natural track advance',next);
  console.table(rows.map(({name,mix})=>({name,...mix})));
  console.log('Final device connections',await page.evaluate(()=>window.deviceBuses.size));
  if(process.argv.includes('--tracks')){
    await key('Escape');
    await wait(()=>window.__midnight.hud.tab==='pause');
    const count=await page.evaluate(()=>window.__midnight.runtime.radio.music.tracks.length);
    const tracks=[];
    for(let i=0;i<count;i++){
      const {s,n,...info}=await page.evaluate(scan,i);
      assert.equal(s.bad,0);
      tracks.push({...info,peakAt:round(info.peakAt),...summary(s,n)});
      await cdp.send('HeapProfiler.collectGarbage');
    }
    console.table(tracks);
    const loud=tracks.sort((a,b)=>b.peak-a.peak)[0];
    await unpause();
    await page.evaluate(async({index,peakAt})=>{
      window.audit.prefs(1,0,false);
      const {music}=window.__midnight.runtime.radio;
      await music.setTrack(index,{autoplay:true});
      music.audio.currentTime=Math.max(0,peakAt-1);
    },loud);
    await sample('loud tape at maximum',2000);
  }
  const error=Math.max(...rows.map(s=>s.error));
  console.log('Largest sample difference through ±0.85',error);
  assert.ok(error<.00001,'mixed audio delayed or changed under the knee');
  for(const row of rows)assert.equal(row.mix.over,0,row.name+' overload');
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  await server?.close();
}
