// Actual Web Audio, a local module allowlist and a silent offline renderer.
// The WAV is a listening copy of the test rhythm with no existing music.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
try {
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Road band</title>'});
    if(!['/src/midnight/percussion.js','/src/core/rng.js'].includes(path))return route.abort();
    return route.fulfill({contentType:'text/javascript',body:readFileSync('.'+path)});
  });
  await page.goto('http://localhost/');
  const result=await page.evaluate(async()=>{
    const {createPercussion}=await import('/src/midnight/percussion.js');
    const rate=48000, cost=[];
    const check=(yes,msg)=>{if(!yes)throw Error(msg);};
    const rms=(ch,a=0,b=ch.length/rate)=>{
      let n=0,sum=0;
      for(let i=Math.round(a*rate);i<Math.round(b*rate);i++){sum+=ch[i]*ch[i];n++;}
      return Math.sqrt(sum/n);
    };
    const peak=channels=>{
      let p=0;
      for(const ch of channels)for(const s of ch)p=Math.max(p,Math.abs(s));
      return p;
    };
    async function render(seconds,score,volume=1,energy=0){
      const ctx=new OfflineAudioContext(2,Math.round(rate*seconds),rate);
      const master=ctx.createGain();master.gain.value=volume;master.connect(ctx.destination);
      const kit=createPercussion();
      check(!kit.strike('gim',0,1),'no output until initialized');
      kit.update({ctx:null,master:null});
      kit.update({ctx:{state:'suspended'},master});
      check(!kit.strike('gim',0,1),'locked context queues nothing');
      const start=performance.now();
      const update=paused=>kit.update({ctx,master,paused,energy});
      update(false);
      cost.push(performance.now()-start);
      const jobs=[];
      const at=(time,fn)=>jobs.push(ctx.suspend(time).then(()=>{fn();return ctx.resume();}));
      score({kit,at,update});
      const buffer=await ctx.startRendering();
      await Promise.all(jobs);
      kit.dispose();kit.dispose();update(false);
      check(!kit.strike('pa',0,1),'disposal is terminal');
      return [buffer.getChannelData(0),buffer.getChannelData(1)];
    }
    const one=(id,pan,high=false,amp=1,volume=1,energy=0)=>render(1.6,({kit})=>{
      check(kit.strike(id,pan,amp,high),'missing first beat');
      check(!kit.strike(id,pan,amp,high),'duplicate strike');
    },volume,energy);
    const gong=await one('pa',-1), low=await one('tteok',0), high=await one('tteok',0,true);
    const hand=await one('gim',1),soft=await one('gim',1,false,.4);
    const duck=await one('pa',-1,false,1,1,1);
    const muted=await one('pa',-1,false,1,0);
    check(rms(gong[1])<1e-7 && rms(hand[0])<1e-7,'hard pans');
    check(low[0].every((v,i)=>Math.abs(v-low[1][i])<1e-7),'center pan');
    check(!peak(muted),'muted output');
    check(Math.abs(peak(duck)/peak(gong)-.68)<.01,'ducking');
    check(Math.abs(peak(soft)/peak(hand)-.4)<.01,'velocity');
    check(rms(gong[0],.32,.66)>.002 && !rms(low[0],.46),'bronze sustain versus membrane');
    check(!rms(hand[1],.25) && !rms(high[0],.36),'short drums');
    const crossings=ch=>ch.slice(1,4500).reduce((sum,v,i)=>sum+(v>=0 && ch[i]<0),0);
    check(crossings(high[0])>crossings(low[0]),'high and low janggu heads');
    const alternate=await render(1.3,({at,kit})=>{
      kit.strike('tteok',0,1);
      at(.64,()=>kit.strike('tteok',0,1));
    });
    check(crossings(alternate[0].subarray(.64*rate))>crossings(alternate[0]),'automatic backbeat');
    const kit=createPercussion();
    for(const sampleRate of [44100,48000]){
      const ctx=new OfflineAudioContext(2,sampleRate,sampleRate);
      const master=ctx.createGain();master.connect(ctx.destination);
      kit.update({ctx,master,paused:true});
      check(!kit.strike('gim',0,1),'no queued note during preload');
      kit.update({ctx,master});
      kit.strike('gim',0,1);
      check(peak([(await ctx.startRendering()).getChannelData(0)])>.04,'context replacement');
    }
    kit.dispose();
    const peaks=[gong,low,high,hand].map(peak);
    const onset=[gong[0],low[0],high[0],hand[1]].map(ch=>ch.findIndex(v=>Math.abs(v)>.001)/rate);
    for(const tone of [gong,low,high,hand]){
      check(peak(tone)>.04 && peak(tone)<.13,'voice level');
      check(tone.every(ch=>Math.abs(ch[0])<.0001&&!rms(ch,1.4)),'clean endpoints');
    }
    const silent=await render(1.2,({kit,at,update})=>{
      for(const [id,pan,strength] of [['other',0,1],['pa',0,0],['gim',NaN,1],['tteok',0,Infinity]])
        check(!kit.strike(id,pan,strength),'unexpected input accepted');
      kit.strike('pa',0,1);
      at(.24,()=>{update(true);check(!kit.strike('gim',0,1),'played when paused');});
      at(.44,()=>update(false));
      at(.64,()=>check(kit.strike('pa',0,1),'resumed'));
      at(.8,()=>kit.dispose());
    });
    check(!rms(silent[0],.256,.634) && !rms(silent[0],.816),'pause or disposal tail');
    check(rms(silent[0],.68,.78)>.005,'resumed audio');
    let accepted=0;
    const stress=await render(3.8,({kit,at})=>{
      for(let i=0;i<150;i++)at(.016*(i+1),()=>{
        for(const id of ['pa','tteok','gim'])if(kit.strike(id,-1,1))accepted++;
      });
    });
    check(accepted>40 && accepted<80 && peak(stress)<.3 && !rms(stress[0],3.75),'rate or mix bound');
    const music=await render(6.4,({at,kit})=>{
      for(let i=0;i<32;i++)at(.16*(i+1),()=>{
        const beat=i%8;
        if(i%16===0)kit.strike('pa',-.58,.89);
        if([0,3,4,6].includes(beat))kit.strike('tteok',.08,beat===0?1:.79,beat===3||beat===6);
        if([1,3,5,7].includes(beat))kit.strike('gim',.61,beat===3?.81:.52);
      });
    },.7,.3);
    const pcm=new Int16Array(music[0].length*2);
    for(let i=0;i<pcm.length;i++)pcm[i]=Math.round(32767*music[i%2][i>>1]);
    const bytes=new Uint8Array(pcm.buffer),b64=[];
    for(let i=0;i<bytes.length;i+=32766)b64.push(btoa(String.fromCharCode(...bytes.subarray(i,i+32766))));
    return {rate,pcm:b64.join(''),peaks,onset,stressPeak:peak(stress),accepted,mixPeak:peak(music),
      left:rms(music[0]),right:rms(music[1]),prepareMs:Math.max(...cost)};
  });
  const {pcm,rate,...stats}=result;
  assert.deepEqual(errors,[]);
  assert(stats.onset.every(t=>t>=0 && t<.004),'attacks land within 4 ms');
  assert(stats.mixPeak>.045 && stats.mixPeak<.16);
  const audio=Buffer.from(pcm,'base64'),header=Buffer.alloc(44);
  header.write('RIFF');header.writeUInt32LE(36+audio.length,4);
  header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);
  header.writeUInt16LE(2,22);header.writeUInt32LE(rate,24);header.writeUInt32LE(rate*4,28);
  header.writeUInt16LE(4,32);header.writeUInt16LE(16,34);
  header.write('data',36);header.writeUInt32LE(audio.length,40);
  mkdirSync('_work/midnight-percussion',{recursive:true});
  writeFileSync('_work/midnight-percussion/road-band.wav',Buffer.concat([header,audio]));
  console.log('PASS offline street percussion',stats);
}finally{
  await browser.close();
}
