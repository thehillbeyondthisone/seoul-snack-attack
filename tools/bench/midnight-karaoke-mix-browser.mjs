// Chrome's real Web Audio renderer. No microphone, audio device or network.
// Supply PLAYWRIGHT_MODULE if Playwright is not in local node_modules.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium }=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome',headless:true});
try {
  const page=await browser.newPage();
  const files=new Set(['/src/midnight/karaoke-mix.js','/src/midnight/karaoke-worker.js','/src/midnight/night.js','/src/midnight/recipes.js','/src/midnight/language.js','/src/core/rng.js']);
  await page.route('**/*',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/') return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Offline session</title>'});
    if(!files.has(path)) return route.abort();
    return route.fulfill({contentType:'text/javascript',body:readFileSync('.'+path)});
  });
  await page.goto('http://localhost/');
  const result=await page.evaluate(async()=>{
    const {createKaraokeMix}=await import('/src/midnight/karaoke-mix.js');
    const {Karaoke, SONG_LENGTH}=await import('/src/midnight/night.js');
    const notes=new Karaoke().notes;
    const rate=48000, measured=[];
    const samples=await new Promise((resolve,reject)=>{
      const worker=new Worker('/src/midnight/karaoke-worker.js',{type:'module'});
      worker.onmessage=({data})=>resolve(data);
      worker.onerror=event=>reject(Error(event.message));
    });
    async function render({pause=false,hits=false,music=1,effects=1,cached=true}={}) {
      const ctx=new OfflineAudioContext(2,(SONG_LENGTH+(pause ? 1.2 : 0)+.4)*rate,rate);
      const mix=createKaraokeMix(), prefs={music,effects};
      if(cached)mix.cache(samples);
      const start=performance.now();
      if(!mix.prepare(ctx)) throw Error('Audio buffer preparation failed');
      measured.push(Math.round(performance.now()-start));
      mix.update(ctx,0,false,prefs);
      // Every suspension falls exactly on a 128-frame boundary at 48 kHz.
      const pending=[];
      function at(t,fn) {
        pending.push(ctx.suspend(t).then(()=>{fn();return ctx.resume();}));
      }
      if(pause) {
        at(10.4,()=>mix.update(ctx,10.4,true,prefs));
        at(11.6,()=>mix.update(ctx,10.4,false,prefs));
      }
      if(hits) for(const n of notes) {
        at(Math.round(n.at*10)/10,()=>{
          mix.update(ctx,n.at,false,prefs);
          mix.hit({...n,result:'perfect'});
        });
      }
      const buffer=await ctx.startRendering();
      await Promise.all(pending);
      mix.dispose();
      return [buffer.getChannelData(0),buffer.getChannelData(1)];
    }
    const bare=await render();
    const concert=await render({hits:true});
    const fallback=await render({hits:true,cached:false});
    if(!concert.every((channel,i)=>channel.every((v,j)=>v===fallback[i][j])))
      throw Error('Worker and fallback performances diverged');
    const paused=await render({pause:true});
    const silent=await render({hits:true,effects:0,music:0});
    let silentLeak=0,leak=0,drift=0,rms=0,peak=0,tail=0;
    for(let side=0;side<2;side++) {
      const ref=bare[side], hold=paused[side], live=concert[side];
      for(let i=0;i<ref.length;i++) {
        silentLeak=Math.max(silentLeak,Math.abs(silent[side][i]));
        if(i/rate>10.414 && i/rate<11.594) leak=Math.max(leak,Math.abs(hold[i]));
        if(i/rate>10.42) drift=Math.max(drift,Math.abs(hold[i+1.2*rate]-ref[i]));
        if(i/rate>30.02) tail=Math.max(tail,Math.abs(live[i]));
        peak=Math.max(peak,Math.abs(live[i]));
        rms+=live[i]*live[i];
      }
    }
    const attacks=notes.map(n=>{
      const expected=Math.round(n.at*rate);
      for(let i=expected-2000;i<expected+4000;i++){
        if(Math.abs(concert[0][i]-bare[0][i])>.006) return (i-expected)/rate;
      }
      return 1;
    });
    // Interleaved stereo PCM, for listening back to a perfect performance.
    const pcm=new Int16Array(rate*SONG_LENGTH*2);
    for(let i=0;i<pcm.length;i++) pcm[i]=Math.round(32767*concert[i%2][i>>1]);
    const bytes=new Uint8Array(pcm.buffer),chunks=[];
    for(let i=0;i<bytes.length;i+=32766) chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+32766))));
    return {rate,pcm:chunks.join(''),peak,rms:Math.sqrt(rms/(2*rate*SONG_LENGTH)),leak,silentLeak,
      drift,tail,maxHitOffset:Math.max(...attacks.map(Math.abs)),measured};
  });
  const {pcm,...stats}=result;
  console.log(stats);
  assert.ok(stats.peak<.93 && stats.peak>.47);
  assert.ok(stats.rms>.07 && stats.rms<.18);
  assert.equal(stats.silentLeak,0);
  assert.equal(stats.leak,0);
  assert.ok(stats.tail<.0001);
  assert.ok(stats.drift<.0001,'no accumulated error on resume');
  assert.ok(stats.maxHitOffset<.004);
  const audio=Buffer.from(pcm,'base64'), header=Buffer.alloc(44);
  header.write('RIFF',0); header.writeUInt32LE(36+audio.length,4);
  header.write('WAVEfmt ',8); header.writeUInt32LE(16,16);
  header.writeUInt16LE(1,20); header.writeUInt16LE(2,22);
  header.writeUInt32LE(stats.rate,24); header.writeUInt32LE(stats.rate*4,28);
  header.writeUInt16LE(4,32); header.writeUInt16LE(16,34);
  header.write('data',36); header.writeUInt32LE(audio.length,40);
  mkdirSync('_work/midnight-karaoke',{recursive:true});
  writeFileSync('_work/midnight-karaoke/one-bite-of-the-moon.wav',Buffer.concat([header,audio]));
  console.log('PASS OfflineAudioContext 30s studio render, all response times, pause and resumption');
} finally {
  await browser.close();
}
