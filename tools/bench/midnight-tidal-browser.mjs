// Use all four raycast contacts and the native on-foot controller. Verify
// menu freeze, motion preferences, and the two hard clipping boundaries.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createServer} from 'vite';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dir='_work/midnight-tidal';
mkdirSync(dir,{recursive:true});
const server=process.env.SNACK_TEST_URL ? null : await createServer({configFile:false,
  cacheDir:dir+'/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}});

async function fixture() {
  const r=window.__midnight.runtime;
  const {world,physics:p,player,scene,camera,renderer}=r;
  const name='갯벌 · tidal wake';
  const group=scene.getObjectByName(name),[wakes,spray]=group.children;
  // Monitor only the short water grains. Re-render to a private stereo
  // buffer at the measured playback times and gains, with no extra speaker
  // connection in the actual game.
  const {ctx,master}=r.radio, links=new WeakMap(), events=[], live=new WeakMap();
  const connect=AudioNode.prototype.connect;
  const proto=AudioBufferSourceNode.prototype,start=proto.start,stop=proto.stop;
  let watch=false;
  const update=r.wake.update;
  r.wake.update=dt=>{
    watch=true;
    try{update(dt);}finally{watch=false;}
  };
  AudioNode.prototype.connect=function(to,...args) {
    links.set(this,to);
    return connect.call(this,to,...args);
  };
  proto.start=function(...args) {
    if(watch && this.context===ctx){
      const amp=links.get(this),pan=links.get(amp);
      const e={start:ctx.currentTime,rate:this.playbackRate.value,gain:amp.gain.value*master.gain.value,
        bus:links.get(pan)===master,pan:pan.pan.value};
      e.buffer=this.buffer;
      events.push(e);live.set(this,e);
    }
    return start.apply(this,args);
  };
  proto.stop=function(...args) {
    const event=live.get(this);
    if(event)event.stop=args[0]??ctx.currentTime;
    return stop.apply(this,args);
  };
  async function listen(monitor) {
    AudioNode.prototype.connect=connect;proto.start=start;proto.stop=stop;r.wake.update=update;
    const rate=24000,t0=events[0].start;
    const dest=new OfflineAudioContext(2,Math.ceil((events.at(-1).start-t0+.5)*rate),rate);
    for(const e of events) {
      const grain=dest.createBufferSource(),level=dest.createGain(),pan=dest.createStereoPanner();
      grain.buffer=e.buffer;
      grain.playbackRate.value=e.rate;level.gain.value=e.gain;pan.pan.value=e.pan;
      grain.connect(level).connect(pan).connect(dest.destination);
      grain.start(e.start-t0);
      if(e.stop) {
        level.gain.setTargetAtTime(0,e.stop-t0-.024,.004);
        grain.stop(e.stop-t0);
      }
    }
    const result=await dest.startRendering(),left=result.getChannelData(0),right=result.getChannelData(1);
    const mono=new Int16Array(monitor?result.length:0);
    let peak=0,power=0;
    for(let i=0;i<result.length;i++) {
      peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
      power+=left[i]**2+right[i]**2;
      if(monitor)mono[i]=Math.round(16383*(left[i]+right[i]));
    }
    const bytes=new Uint8Array(mono.buffer);
    let raw='';
    for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return {peak,level:10*Math.log10(power/(result.length*2)),count:events.length,
      master:events.every(e=>e.bus),stopped:events.filter(e=>e.stop).length,rate,pcm:btoa(raw)};
  }
  function place(x,z,speed) {
    p.place(p.position.clone().set(x,2,z),Math.PI/2);
    p.controls={throttle:0,steer:0,brake:0,handbrake:true};
    for(let i=0;i<144;i++)p.step(1/120);
    p.velocity.set(speed,0,0);
    r.resumeRoaming();
  }
  function report() {
    const info={clock:wakes.material.uniforms.clock.value,
      at:(player.isDriving?p.position:player.position).toArray().map(v=>+v.toFixed(2)),
      state:player.state,grounded:player.isDriving?p.groundedWheels:player.grounded,
      wheels:p.wheels.map(w=>w.grounded?+w.contact.y.toFixed(2):null),
      speed:+p.speedKmh.toFixed(1),visible:group.visible,particles:spray.geometry.instanceCount,
      strokes:wakes.geometry.drawRange.count/6,grains:events.length};
    return info;
  }
  function still(view) {
    const lens=camera.clone(),pos=player.isDriving?p.position:player.position;
    if(view==='side')lens.position.set(pos.x-5.5,2.21,pos.z-6.53);
    if(view==='back')lens.position.set(pos.x-8.1,3.4,pos.z);
    if(view==='top')lens.position.set(pos.x-8.6,11,pos.z-1.4);
    if(view==='boots')lens.position.set(pos.x-1.65,1.14,pos.z-2.11);
    if(view==='dive')lens.position.set(pos.x-2.22,1.35,pos.z-3.47);
    const shift=view==='top'?-4.1:view==='side'?-1.7:0;
    if(view!=='drive')lens.lookAt(pos.x+shift,view==='boots'?.34:.83,pos.z);
    lens.updateProjectionMatrix();
    renderer.render(scene,lens);
    return renderer.domElement.toDataURL();
  }
  // Position a real ribbon in an isolated pass spanning first the dry bank
  // and then the last triangle of the study. Sample against real ground hits.
  function edges() {
    const only=new scene.constructor(),clone=wakes.clone();
    only.add(clone);clone.visible=true;clone.frustumCulled=false;
    const lens=camera.clone();
    const g=clone.geometry=clone.geometry.clone();
    const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
    const pixels=new Uint8Array(w*h*4);
    const results=[];
    const x=-110;
    let z0=480;
    while(z0<555 && world.findGround(x,z0)?.point.y>.04)z0+=.025;
    for(const z of [z0,584.629]) {
      const time=wakes.material.uniforms.clock.value;
      for(let i=0;i<4;i++) {
        g.attributes.position.setXYZ(i,x-.38,i%2,z+(i<2?-2:2));
        g.attributes.stroke.setXYZW(i,1,0,time-.09,1);
      }
      g.attributes.position.needsUpdate=g.attributes.stroke.needsUpdate=true;
      g.setDrawRange(0,6);
      lens.position.set(x,2.04,z);
      lens.up.set(0,0,-1);lens.lookAt(x,0,z);
      lens.fov=60;lens.updateProjectionMatrix();
      renderer.render(only,lens);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let dry=0,water=0,outside=0;
      for(let j=0;j<h;j+=7)for(let i=0;i<w;i+=7) {
        const k=(i+j*w)*4;
        if(pixels[k]+pixels[k+1]+pixels[k+2]<12)continue;
        const a=lens.position.clone().set((i+.5)*2/w-1,(j+.5)*2/h-1,0).unproject(lens);
        a.sub(lens.position).multiplyScalar((.051-lens.position.y)/a.y).add(lens.position);
        const hit=world.findGround(a.x,a.z);
        if(!hit)outside++;
        else if(hit.point.y>.041)dry++;
        else water++;
      }
      results.push({z,water,dry,outside,calls:renderer.info.render.calls});
    }
    g.dispose();
    return results;
  }
  window.tidal={report,place,still,edges,listen};
  return {at:report()};
}

let browser;
try {
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(e);});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
  const base=process.env.SNACK_TEST_URL||server.resolvedUrls.local[0];
  await page.goto(new URL('midnight.html?test',base.replace(/\/?$/,'/')).href);
  await page.click('#begin');
  await page.waitForFunction(()=>window.__midnight?.runtime.stage==='roam');
  const initial=await page.evaluate(fixture);
  console.log(initial);assert.equal(initial.at.visible,false);
  const wait=ms=>page.waitForTimeout(ms),key=k=>page.keyboard.press(k);
  const report=()=>page.evaluate(()=>window.tidal.report());
  const shots=async(...names)=>{
    const files=await page.evaluate(names=>names.map(name=>window.tidal.still(name)),names);
    names.forEach((name,i)=>writeFileSync(dir+'/'+name+'.png',Buffer.from(files[i].split(',')[1],'base64')));
  };
  await page.evaluate(()=>window.tidal.place(-219,543,17));
  await page.keyboard.down('w');
  await wait(1120);
  const drive=await report();
  console.log('Driving',drive);
  assert.equal(drive.grounded,4);assert.ok(drive.strokes&&drive.particles);
  assert.ok(drive.grains>3);
  await shots('drive','side','back','top');
  await key('Escape');
  await page.keyboard.up('w');
  await wait(250);
  const pause=await report();
  await key('o');await wait(345);
  const photo=await report();
  console.log('Paused',pause,'Photo',photo);
  assert.ok(await page.evaluate(()=>window.__midnight.runtime.photo.active));
  assert.deepEqual(pause,photo);
  await key('Escape');await wait(100);await key('Escape');
  await page.evaluate(()=>window.__midnight.runtime.night.preferences.reduced=true);
  await wait(280);
  const reduced=await report();
  assert.equal(reduced.visible,false);
  await page.evaluate(()=>{
    window.__midnight.runtime.night.preferences.reduced=false;
    window.tidal.place(-217,543,0);
  });
  await wait(310);
  await key('f');
  await page.waitForFunction(()=>!window.__midnight.runtime.player.isDriving);
  await page.keyboard.down('w');
  await wait(1960);
  const walk=await report();
  console.log('Walking',walk);
  assert.ok(walk.particles);await shots('boots');
  await key('g');
  await page.waitForFunction(()=>window.__midnight.runtime.player.state==='tumble');
  await wait(110);
  const dive=await report();
  console.log('Diving',dive);
  await shots('dive');
  assert.ok(dive.particles>walk.particles);
  await page.keyboard.up('w');
  await page.waitForFunction(()=>window.__midnight.runtime.player.velocity.length()<2.4);
  await key('Space');
  await page.waitForFunction(()=>window.__midnight.runtime.player.state==='idle');
  await wait(1450);
  console.log('Stopped',await report());
  assert.equal((await report()).visible,false);
  await key('r');await wait(360);
  const recovery=await report();
  console.log('Recovery',recovery);
  assert.equal(recovery.visible,false);
  const {pcm,rate,...audio}=await page.evaluate(flag=>window.tidal.listen(flag),process.argv.includes('--listen'));
  console.log('Water audio through effects bus',audio);
  assert.ok(audio.master&&audio.peak>0&&audio.peak<.35);
  if(pcm){
    const bytes=Buffer.from(pcm,'base64'),header=Buffer.alloc(44);
    header.write('RIFF');header.writeUInt32LE(36+bytes.length,4);
    header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);
    header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);
    header.writeUInt32LE(rate,24);header.writeUInt32LE(rate*2,28);
    header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);
    header.write('data',36);header.writeUInt32LE(bytes.length,40);
    console.log('BEGIN_AUDIO_tide '+Buffer.concat([header,bytes]).toString('base64')+' END_AUDIO');
  }
  const edges=await page.evaluate(()=>window.tidal.edges());
  console.log('Edges',edges);
  for(const e of edges) {
    assert.equal(e.calls,1);
    assert.ok(e.water>0);
    assert.equal(e.dry+e.outside,0);
  }
  writeFileSync(dir+'/results.json',JSON.stringify({initial,drive,pause,photo,reduced,walk,dive,recovery,audio,edges},null,2));
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  await server?.close();
}
