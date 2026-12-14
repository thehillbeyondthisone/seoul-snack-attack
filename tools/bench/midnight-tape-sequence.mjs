// One Chrome session, real media elements and a parallel audio meter. The
// default run emits only numbers. --listen also sends brief mono WAV excerpts
// to stdout for local monitoring. No media is written or uploaded.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'vite';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const listen=process.argv.includes('--listen');
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,
  cacheDir:'_work/midnight-sequence/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}});

// Scan decoded local assets at 48 kHz, independently from playback. Compare
// gated K-weighted stereo energy in 400 ms blocks with a 100 ms hop and
// measure the quiet edges before the user's volume gain.
async function scan(index){
  const {music}=window.__midnight.runtime.radio;
  const {url,title}=music.tracks[index];
  const f=await fetch(url);
  if(!f.ok)throw Error(title);
  const ctx=new OfflineAudioContext(2,1,48000);
  const buf=await ctx.decodeAudioData(await f.arrayBuffer());
  const raw=new Float64Array(Math.ceil(buf.length/480));
  const weighted=new Float64Array(Math.floor(buf.length/4800)+1);
  for(let ch=0;ch<2;ch++){
    const samples=buf.getChannelData(ch);
    let x1=0,x2=0,y1=0,y2=0,z1=0,z2=0;
    for(let i=0;i<samples.length;i++){
      const x=samples[i];
      const y=1.53512485958697*x-2.69169618940638*x1+1.19839281085285*x2
        +1.69065929318241*y1-.73248077421585*y2;
      const z=y-2*y1+y2+1.99004745483398*z1-.99007225036621*z2;
      raw[Math.floor(i/480)]+=x*x/960;
      weighted[Math.floor(i/4800)]+=z*z/4800;
      x2=x1;x1=x;y2=y1;y1=y;z2=z1;z1=z;
    }
  }
  const units=p=>-.691+10*Math.log10(p);
  const blocks=[];
  for(let i=4;i<weighted.length;i++){
    const p=(weighted[i-1]+weighted[i-2]+weighted[i-3]+weighted[i-4])*.25;
    if(units(p)>=-70)blocks.push(p);
  }
  const average=a=>a.reduce((x,y)=>x+y,0)/a.length;
  const gate=average(blocks)*.1;
  const gated=blocks.filter(s=>s>gate);
  const where=limit=>{
    const first=raw.findIndex(v=>v>limit),last=raw.findLastIndex(v=>v>limit);
    return [first*10,(raw.length-1-last)*10];
  };
  const [lead50,tail50]=where(1e-5),[lead36,tail36]=where(10**(-3.6));
  return {index,title,length:+buf.duration.toFixed(2),level:+units(average(gated)).toFixed(2),
    lead50,tail50,lead36,tail36,tail70:where(1e-7)[1]};
}

function meter(){
  class TapeMeter extends AudioWorkletProcessor {
    constructor(){
      super();
      this.active=false;
      this.port.onmessage=({data})=>{
        if(data.start){
          this.active=true;this.time=currentTime;
          this.listen=data.listen;this.frames=[];this.pcm=[];
          this.n=this.sum=this.tape=this.peak=this.mix=0;
          this.port.postMessage(this.time);
        }else{
          this.active=false;
          this.port.postMessage({time:this.time,frames:this.frames,pcm:this.pcm});
        }
      };
    }
    process(inputs,outputs){
      if(!this.active)return true;
      const source=inputs[0],tape=inputs[1];
      for(let i=0;i<outputs[0][0].length;i++){
        const l=source[0]?.[i]??0,r=source[1]?.[i]??0;
        const a=tape[0]?.[i]??0,b=tape[1]?.[i]??0;
        this.tape+=a*a+b*b;this.sum+=l*l+r*r;
        this.peak=Math.max(this.peak,Math.abs(l),Math.abs(r));
        this.n++;
        if(this.listen){
          this.mix+=l+r;
          if(this.n%4===0){
            this.pcm.push(Math.round(this.mix*4095));this.mix=0;
          }
        }
        if(this.n>=sampleRate/100){
          this.frames.push([Math.sqrt(this.sum/(2*this.n)),Math.sqrt(this.tape/(2*this.n)),this.peak]);
          this.n=this.sum=this.tape=this.peak=0;
        }
      }
      return true;
    }
  }
  registerProcessor('sequence',TapeMeter);
}

async function install([code,listen]){
  const r=window.__midnight.runtime,{ctx,music}=r.radio;
  const url=URL.createObjectURL(new Blob([code],{type:'application/javascript'}));
  try{await ctx.audioWorklet.addModule(url);}finally{URL.revokeObjectURL(url);}
  const node=new AudioWorkletNode(ctx,'sequence',{numberOfInputs:2,numberOfOutputs:1,
    outputChannelCount:[2],channelCount:2,channelCountMode:'explicit'});
  window.auditOutput.connect(node,0,0);
  r.radio.tapeOutput.connect(node,0,1);
  node.connect(ctx.destination);
  const run=start=>new Promise(resolve=>{
    node.port.onmessage=({data})=>resolve(data);
    node.port.postMessage({start,listen});
  });
  const a=music.audio;
  let epoch,marks;
  const mark=name=>marks.push({name,ms:Math.round(1000*(ctx.currentTime-epoch)),
    track:music.index,gain:music.gains.get(a).gain.value,trim:r.radio.tapeOutput.gain.value});
  const begin=async()=>{marks=[];epoch=await run(true);};
  const end=async()=>{
    const {frames,pcm}=await run(false);
    const bytes=new Uint8Array(new Int16Array(pcm).buffer);
    let text='';
    for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return {frames,marks,pcm:btoa(text)};
  };
  const once=event=>new Promise((resolve,reject)=>{
    const stop=setTimeout(()=>reject(Error(event+' timeout')),12000);
    a.addEventListener(event,()=>{clearTimeout(stop);resolve();},{once:true});
  });
  const seek=async at=>{
    const ready=once('seeked');a.currentTime=at;await ready;
  };
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  window.sequence={begin,end,mark,seek,
    async transition(){
      const from=music.index;
      await seek(a.duration-4.3);
      await begin();
      // Listen through the original end handler and the Midnight cue.
      // Neither an initial seek nor a stale play event may count as a switch.
      let natural=false;
      const ended=()=>{natural=true;};
      a.addEventListener('ended',ended);
      await new Promise((resolve,reject)=>{
        const stop=setTimeout(()=>reject(Error('Track did not change')),12000);
        const off=music.subscribe(()=>{
          if(music.index===from)return;
          off();clearTimeout(stop);mark('change');resolve();
        });
      });
      await once('playing');mark('start');
      a.removeEventListener('ended',ended);
      await delay(1600);
      return {from,to:music.index,natural,trim:r.radio.tapeOutput.gain.value,...await end()};
    },
  };
  return {count:music.tracks.length,rate:ctx.sampleRate,volume:music.volume};
}

const db=n=>n>0?+(20*Math.log10(n)).toFixed(1):null;
function wav(samples,rate){
  const header=Buffer.alloc(44);
  header.write('RIFF');header.writeUInt32LE(36+samples.length,4);
  header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);
  header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);
  header.writeUInt32LE(rate,24);header.writeUInt32LE(rate*2,28);
  header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);
  header.write('data',36);header.writeUInt32LE(samples.length,40);
  return Buffer.concat([header,samples]).toString('base64');
}
let browser;
try{
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:960,height:540}});
  const cdp=await page.context().newCDPSession(page);
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(String(e));});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
  await page.addInitScript(()=>{
    const connect=AudioNode.prototype.connect;
    AudioNode.prototype.connect=function(...args){
      if(this instanceof WaveShaperNode&&args[0]===this.context.destination)window.auditOutput=this;
      return connect.apply(this,args);
    };
  });
  const base=process.env.SNACK_TEST_URL||server.resolvedUrls.local[0];
  await page.goto(new URL('midnight.html?test',base.replace(/\/?$/,'/')).href);
  await page.click('#begin');
  await page.waitForFunction(()=>window.__midnight.runtime.radio.music.audio.currentTime>.25);
  const {count,rate,volume}=await page.evaluate(install,['('+meter.toString()+')();',listen]);
  assert.equal(count,12);
  const levels=[];
  for(let i=0;i<count;i++){
    const s=await page.evaluate(scan,i);
    assert.ok(Number.isFinite(s.level));
    levels.push(s);
    await cdp.send('HeapProfiler.collectGarbage');
  }
  console.table(levels);
  const hear=(label,data)=>{
    if(listen)console.log('BEGIN_AUDIO_'+label+' '+wav(Buffer.from(data.pcm,'base64'),rate/4)+' END_AUDIO');
  };
  for(let i=0;i<count;i++){
    const s=await page.evaluate(()=>window.sequence.transition());
    assert.equal(s.from,i);assert.equal(s.to,(i+1)%count);
    const adjusted=levels[s.to].level+20*Math.log10(s.trim);
    assert.ok(Math.abs(adjusted+15)<.08,'calibrated LUFS for '+levels[s.to].title+': '+adjusted);
    const [end,start]=s.marks.map(m=>m.ms);
    const gap=threshold=>{
      const gate=volume*10**(threshold/20);
      const ix=Math.round(end/10);
      const last=s.frames.slice(0,ix).findLastIndex(f=>f[1]>=gate);
      const first=s.frames.findIndex((f,k)=>k>=ix&&f[1]>=gate);
      return {ms:((first<0?s.frames.length:first)-last-1)*10,censored:first<0||last<0};
    };
    const sourceGap=levels[s.from].tail50+levels[s.to].lead50;
    console.log('TAPE',s.from,s.to,s.natural?'natural':'cue','LUFS',adjusted.toFixed(2),'decoder ms',start-end,
      'original quiet ms',sourceGap,'actual -50dB',gap(-50),'actual -36dB',gap(-36));
    assert.equal(s.natural,levels[i].tail50<2500,'Unexpected transition on '+levels[i].title);
    hear('edge'+i,s);
  }
  // The driver hears a continuous song through the menu, then the finale
  // substitutes its own backing. Keep normal effects and all gain settings.
  await page.evaluate(()=>window.sequence.seek(49));
  await page.evaluate(()=>window.sequence.begin());
  const mark=async(name,ms=700)=>{
    await page.waitForTimeout(ms);await page.evaluate(s=>window.sequence.mark(s),name);
  };
  const press=key=>page.keyboard.press(key);
  await mark('drive');
  await press('Escape');await mark('menu');
  await press('o');await mark('photo');
  await press('Escape');await mark('menu again');
  await press('Escape');await mark('drive again');
  await press('p');await mark('deck');
  await press('Escape');await mark('after deck');
  await page.evaluate(()=>window.__midnight.runtime.beginSong());
  await mark('song',1700);
  await press('Escape');await mark('pause song');
  await press('Escape');await mark('resume song');
  await press('Escape');await page.click('#page [data-action=leaveSong]');
  await mark('drive after concert',1050);
  const s=await page.evaluate(()=>window.sequence.end());
  const levelsAtMarks=s.marks.map(m=>{
    const sample=s.frames.slice(Math.max(0,Math.round(m.ms/10)-30),Math.round(m.ms/10));
    const rms=i=>db(Math.sqrt(sample.reduce((sum,f)=>sum+f[i]**2,0)/sample.length));
    return {...m,gain:+m.gain.toFixed(3),tapeDb:rms(1),mixDb:rms(0)};
  });
  console.table(levelsAtMarks);
  for(const m of levelsAtMarks){
    const concert=['song','pause song','resume song'].includes(m.name);
    const soft=['menu','photo','menu again'].includes(m.name);
    assert.ok(Math.abs(m.gain-volume*(concert?0:soft?.68:1))<.001,m.name+' gain');
    assert.equal(m.tapeDb===null,concert,m.name+' cassette');
    assert.equal(m.mixDb===null,m.name==='pause song',m.name+' output');
  }
  hear('menu',s);
  // Seeking into the cue window with the transport stopped must not advance.
  await press('n');
  await page.waitForFunction(()=>!window.__midnight.runtime.radio.music.wantPlaying);
  await page.evaluate(()=>window.sequence.seek(window.__midnight.runtime.radio.music.audio.duration-1.8));
  await page.waitForTimeout(450);
  assert.equal(await page.evaluate(()=>window.__midnight.runtime.radio.music.index),0);
  await press('n');
  await page.waitForFunction(()=>window.__midnight.runtime.radio.music.index===1);
  console.log('Paused cassette stayed put. Playback resumed to track 2.');
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  await server?.close();
}
