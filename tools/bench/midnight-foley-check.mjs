// Browser-native offline render of an entire walk, with and without the
// effects master. No microphone, sound device, external server or save access.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium }=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome',headless:true});
try {
  const page=await browser.newPage();
  await page.route('**/*',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/') return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Listening walk</title>'});
    if(!['/src/midnight/foley.js','/src/core/rng.js'].includes(path)) return route.abort();
    return route.fulfill({contentType:'text/javascript',body:readFileSync('.'+path)});
  });
  await page.goto('http://localhost/');
  const audio=await page.evaluate(async()=>{
    const {createFoley}=await import('/src/midnight/foley.js');
    const rate=48000,length=24;
    async function walk(volume) {
      const offline=new OfflineAudioContext(2,rate*length,rate);
      const master=offline.createGain();
      master.gain.value=volume; master.connect(offline.destination);
      const voices=[], buffers=new Set();
      const ctx={
        get currentTime(){return offline.currentTime;},
        createGain:()=>offline.createGain(),
        createBufferSource(){
          const source=offline.createBufferSource();
          voices.push({source,t:offline.currentTime});
          return source;
        },
        createStereoPanner:()=>offline.createStereoPanner(),
        createBuffer(...args){const b=offline.createBuffer(...args); buffers.add(b); return b;},
      };
      const player={position:{},velocity:{}}, physics={position:{},wetness:0};
      const gear={umbrella:{}}, camera={matrixWorld:{elements:[.8,0,.6]}};
      let grass=false;
      const world={
        entrances:[
          {districtId:'mokpo-pickup',position:[-13,24,340]},
          {districtId:'mokpo-upper',position:[-69,35,117]},
        ],
        surfaceAt:()=>({id:grass ? 'grass' : 'asphalt'}),
      };
      const effects=createFoley({world,player,physics,gear,camera});
      effects.update(.05,{}); effects.update(.05,{ctx}); effects.update(.05,{master});
      effects.update(.5,{ctx:{state:'suspended'},master});
      function step(i) {
        const t=i/30;
        const jump=t>=4.1 && t<4.92, dive=t>=5.4 && t<5.7, tumble=t>=5.7 && t<6.58;
        grass=t>=2.5 && t<3.4;
        physics.wetness=t>=3.4 ? 1 : 0;
        gear.umbrella.open=t>=4.3 && t<4.92;
        player.isDriving=t>=7.1 && t<19;
        player.isStunting=dive || tumble;
        player.state=dive ? 'dive' : tumble ? 'tumble' : 'walk';
        player.grounded=!jump && !dive;
        player.position=t<19 ? {x:-16,y:24,z:340} : {x:-71,y:35,z:115};
        physics.position={x:0,y:4,z:458};
        player.velocity={x:0,y:jump ? (t<4.4 ? 5.5 : -2.6) : 0,
          z:t<.4 || t>=4.92 ? 0 : t<2.5 ? 2.7 : 5.8};
        effects.update(1/30,{ctx,master,paused:(t>=5.85 && t<7.1) || t>=23});
        if(i===693) {effects.dispose();effects.dispose();}
      }
      step(0);
      const ticks=[];
      for(let i=1;i<length*30;i++) ticks.push(offline.suspend(i/30).then(()=>{step(i);return offline.resume();}));
      const render=await offline.startRendering();
      await Promise.all(ticks);
      return {
        channels:[render.getChannelData(0),render.getChannelData(1)],
        events:voices.map(v=>({time:v.t,duration:v.source.buffer.duration,rate:v.source.playbackRate.value})),
        bank:[...buffers].map(b=>({length:b.duration,peak:b.getChannelData(0).reduce((p,v)=>Math.max(p,Math.abs(v)),0)})),
      };
    }
    const loud=await walk(1), quiet=await walk(0), half=await walk(.5);
    const out=new Int16Array(2*rate*length);
    let peak=0, power=0, diff=0, pause=0, silent=0, balance=0;
    for(let i=0;i<rate*length;i++){
      balance+=Math.abs(loud.channels[0][i]-loud.channels[1][i]);
      for(let c=0;c<2;c++){
        const v=loud.channels[c][i], t=i/rate;
        peak=Math.max(peak,Math.abs(v));
        power+=v*v;
        diff=Math.max(diff,Math.abs(half.channels[c][i]-v*.5));
        silent=Math.max(silent,Math.abs(quiet.channels[c][i]));
        if((t>5.9 && t<7.09) || t>23.05) pause=Math.max(pause,Math.abs(v));
        out[i*2+c]=Math.round(v*32767);
      }
    }
    const data=new Uint8Array(out.buffer), chunks=[];
    for(let i=0;i<data.length;i+=32766) chunks.push(btoa(String.fromCharCode(...data.subarray(i,i+32766))));
    return {rate,pcm:chunks.join(''),peak,rms:Math.sqrt(power/out.length),diff,pause,silent,balance,
      events:loud.events,bank:loud.bank};
  });
  const {rate,pcm,bank,events,...stats}=audio;
  const times=duration=>events.filter(e=>e.duration===duration).map(e=>+e.time.toFixed(3));
  const steps=times(.157);
  console.log(stats,{steps,canopy:times(.54),land:times(.32),tumble:times(.51),pan:times(2.24),
    horn:times(2.85),gull:times(1.16),insects:times(1.29)});
  assert.equal(bank.length,12,'three shoe materials, three actions, six ambient voices');
  assert.ok(times(3.12).length>=3 && times(2.96).length>=6,'open-air and sheltered rain');
  assert.ok(bank.every(b=>Math.abs(b.peak-1)<1e-5),'all PCM finite and normalised');
  assert.ok(steps.length>=11 && steps.length<=17);
  assert.ok(steps.every((v,i)=>!i || (v-steps[i-1]>.155 && v-steps[i-1]<.4)));
  assert.ok(Math.abs(times(.54)[0]-4.3)<.035);
  assert.ok(Math.abs(times(.32)[0]-4.92)<.035);
  assert.ok(Math.abs(times(.51)[0]-5.7)<.035);
  assert.equal(times(.54).length,1);
  assert.equal(times(.32).length,1);
  assert.equal(times(.51).length,1);
  assert.ok(times(2.85).every(t=>t>7 && t<19));
  assert.ok(times(1.16).every(t=>t<19));
  assert.ok(times(1.29).every(t=>t>19));
  assert.ok(times(2.24).every(t=>t<5.85 || t>19));
  assert.equal(stats.silent,0); assert.equal(stats.pause,0); assert.ok(stats.diff<1e-7);
  assert.ok(stats.balance>1 && stats.peak<.24 && stats.peak>.08 && stats.rms<.02);
  const bytes=Buffer.from(pcm,'base64'), header=Buffer.alloc(44);
  header.write('RIFF',0);header.writeUInt32LE(36+bytes.length,4);
  header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);
  header.writeUInt16LE(1,20);header.writeUInt16LE(2,22);
  header.writeUInt32LE(rate,24);header.writeUInt32LE(4*rate,28);
  header.writeUInt16LE(4,32);header.writeUInt16LE(16,34);
  header.write('data',36);header.writeUInt32LE(bytes.length,40);
  mkdirSync('_work/midnight-foley',{recursive:true});
  writeFileSync('_work/midnight-foley/walk.wav',Buffer.concat([header,bytes]));
  console.log('PASS 24-second stereo walk in OfflineAudioContext, pause, mute, master and disposal');
} finally {
  await browser.close();
}
