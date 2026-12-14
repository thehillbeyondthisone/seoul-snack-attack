// Exercise only the coach in a quiet part of town. No server, speakers or save.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium }=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome',headless:true});
try {
  const page=await browser.newPage();
  await page.route('**/*',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Octobus</title>'});
    if(!['/src/midnight/foley.js','/src/core/rng.js'].includes(path))return route.abort();
    return route.fulfill({contentType:'text/javascript',body:readFileSync('.'+path)});
  });
  await page.goto('http://localhost/');
  const stats=await page.evaluate(async()=>{
    const {createFoley}=await import('/src/midnight/foley.js');
    const rate=48000, length=18;
    const offline=new OfflineAudioContext(2,rate*length,rate);
    const master=offline.createGain();
    master.connect(offline.destination);
    master.gain.setValueAtTime(0,16);
    const world={entrances:[
      {districtId:'mokpo-pickup',position:[-13,24,340]},
      {districtId:'mokpo-upper',position:[-69,35,117]},
    ]};
    const physics={position:{x:0,y:1,z:0},wetness:0};
    const player={position:{x:0,y:2,z:0},grounded:true,velocity:{x:0,y:0,z:0}};
    const camera={matrixWorld:{elements:[1,0,0]}};
    const bus={tide:0,pose:{position:{x:0,y:0,z:0},forward:{x:0,z:-1}}};
    const effects=createFoley({world,player,physics,camera,bus});
    const events=[],bank=[];
    let previous=0, t=0;
    const ctx={
      get currentTime(){return offline.currentTime;},
      createGain:()=>offline.createGain(),
      createStereoPanner:()=>offline.createStereoPanner(),
      createBuffer(...args){const b=offline.createBuffer(...args);bank.push(b);return b;},
      createBufferSource(){
        const source=offline.createBufferSource();
        events.push({source,t,previous,tide:bus.tide});
        return source;
      },
    };
    function step(i){
      t=i/30;
      previous=bus.tide;
      bus.speed=t<1?11.5:t<3?0:t<6?2:11.5;
      bus.tide+=(2.9+.35*bus.speed)/30;
      bus.wet=t<1?1:Math.min(1,Math.max(0,(t-1.5)*1.2));
      bus.active=t>=3 && t<9;
      player.velocity.z=bus.active?bus.speed:0;
      player.isDriving=t>=10;
      player.position.x=player.isDriving?60:0;
      bus.pose.position.x=t<1?60:t<10?0:t<14?-8:t<16?-26:-8;
      camera.matrixWorld.elements[0]=t<12?1:-1;
      effects.update(1/30,{ctx,master,paused:t>=9 && t<10});
    }
    step(0);
    const ticks=[];
    for(let i=1;i<length*30;i++)ticks.push(offline.suspend(i/30).then(()=>{step(i);return offline.resume();}));
    const render=await offline.startRendering();
    await Promise.all(ticks);
    effects.dispose();
    const power=(a,b)=>[0,1].map(c=>{
      const data=render.getChannelData(c).subarray(a*rate,b*rate);
      return Math.sqrt(data.reduce((sum,v)=>sum+v*v,0)/data.length);
    });
    const strokes=events.filter(e=>e.source.buffer.duration<.3);
    const phases=[0,2.92,1.64,3*1.28+Math.PI];
    return {
      bank:bank.map(b=>b.duration).sort(),
      peak:Math.max(...[0,1].map(c=>render.getChannelData(c).reduce((p,v)=>Math.max(p,Math.abs(v)),0))),
      silent:Math.max(...power(0,1.82),...power(9.04,10),...power(16.01,18)),
      spray:events.filter(e=>e.source.buffer.duration>.3).map(e=>e.t),
      slow:strokes.filter(e=>e.t>=3 && e.t<6).length,
      fast:strokes.filter(e=>e.t>=6 && e.t<9).length,
      locked:strokes.every(e=>phases.some(p=>Math.floor((e.previous+p)/(2*Math.PI))!==Math.floor((e.tide+p)/(2*Math.PI)))),
      varied:new Set(strokes.map(e=>e.source.playbackRate.value.toFixed(2))).size,
      left:power(10.3,12),right:power(12.3,14),far:power(14.3,16),
      mutedStrokes:strokes.filter(e=>e.t>=16).length,
    };
  });
  console.log(stats);
  assert.deepEqual(stats.bank,[.171,.214,.742,.887]);
  assert.equal(stats.silent,0);
  assert.ok(stats.peak>.025 && stats.peak<.16 && stats.mutedStrokes>0);
  assert.equal(stats.spray.length,2);
  assert.ok(stats.spray[0]===stats.spray[1] && Math.abs(stats.spray[0]-11/6)<.034);
  assert.ok(stats.locked && stats.slow>=3 && stats.fast>stats.slow && stats.varied>=6);
  assert.ok(stats.left[0]>3*stats.left[1] && stats.right[1]>3*stats.right[0]);
  assert.ok(stats.far[1]>0 && stats.far[1]<.45*stats.right[1]);
  console.log('PASS 18-second Octobus ride, surfacing, stroke timing, camera pan, range, pause and mute');
} finally {
  await browser.close();
}
