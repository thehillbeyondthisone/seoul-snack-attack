// Inspect the real harbor route and compare the same rays at fixed weather
// and time. Output PNGs are local review evidence, never game inputs.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'vite';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const before=process.argv.includes('--before');
const out='_work/midnight-harbor/'+(before?'before':'after');
mkdirSync(out,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:'_work/midnight-harbor/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,hmr:false,watch:null}});

function fixture(){
  const {runtime:r}=window.__midnight;
  const {camera,scene,world,renderer,physics}=r;
  const water=world.group.children.find(o=>o.name==='Sea level · visual'), u=water.material.uniforms;
  const lens=camera.clone(), points=world.index.points, p=points[44];
  let edge=p.z+16;
  while(edge<p.z+110 && world.findGround(p.x,edge)?.point.y>.041)edge+=.25;
  const sea=new scene.constructor();
  sea.add(water.clone());
  const gl=renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const queue=[];
  let frames=null,last=0,busy=false;
  function weather(wet,reduced=false,low=false){
    Object.assign(r.night.preferences,{wet,reduced,low});
    r.preferences();
    r.festival.update(0,{reduced,low});
  }
  water.onBeforeRender=()=>{
    if(!frames)return;
    const at=performance.now();
    if(last)frames.push(at-last);
    last=at;
    if(ext && frames.length%7===0){
      const q=gl.createQuery();queue.push(q);
      gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
      busy=true;
    }
  };
  water.onAfterRender=()=>{
    if(busy){gl.endQuery(ext.TIME_ELAPSED_EXT);busy=false;}
  };
  function direct(view,wet,t=12,reduced=false,solo=false){
    weather(wet,reduced);
    u.clockTime.value=t; u.bass.value=u.song.value=.2;
    lens.aspect=1280/720;
    lens.fov=58;
    const pos=lens.position;
    if(view==='shore' || view==='near'){
      pos.set(p.x,2.12,edge-1.65);
      lens.lookAt(pos.x-18,pos.y-(view==='near'?19:3),pos.z+18);
    }else if(view==='bridge'){
      pos.set(p.x,p.y+2.35,p.z+4.25);
      lens.lookAt(pos.x-36,pos.y-1.2,pos.z+21);
    }else if(view==='distant'){
      pos.set(p.x+21,54,p.z-105);
      lens.lookAt(pos.x-45,pos.y-25,pos.z+61);
    }else{
      pos.set(p.x,p.y+2.35,p.z+4.25);
      lens.lookAt(pos.x-10,pos.y-1.35,pos.z+34);
    }
    lens.updateProjectionMatrix();
    renderer.render(solo?sea:scene,lens);
  }
  window.harbor={
    weather,
    spawn(){
      const q=points[17];
      physics.lastRoadHeading=world.index.nearest(q.x,q.z).heading;
      physics.place(q.clone().setY(q.y+2),physics.lastRoadHeading);
      r.recover();
    },
    start(){frames=[];last=0;},
    async stop(){
      const list=frames;
      frames=null;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const gpu=[];
      if(ext && !gl.getParameter(ext.GPU_DISJOINT_EXT))for(const q of queue){
        if(gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);
      }
      queue.splice(0).forEach(q=>gl.deleteQuery(q));
      const quantile=(a,p)=>a.length?+a.sort((x,y)=>x-y)[Math.floor((a.length-1)*p)].toFixed(3):null;
      return {frames:list.length,fps:+(list.length*1000/list.reduce((a,b)=>a+b,0)).toFixed(1),
        p95:quantile(list,.95),waterGpuMedian:quantile(gpu,.5),waterGpu95:quantile(gpu,.95),
        gpuSamples:gpu.length,wet:u.downpour.value,cockpit:r.cockpit,
        station:world.index.nearest(physics.position.x,physics.position.z).index,speed:physics.speedKmh};
    },
    capture(view,wet,t=12,reduced=false){
      direct(view,wet,t,reduced);
      return renderer.domElement.toDataURL();
    },
    compare(){
      const {drawingBufferWidth:w,drawingBufferHeight:h}=gl;
      function waterPixels(...args){
        direct(...args,true);
        const a=new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);
        return a;
      }
      const diff=(a,b)=>{
        let sum=0,pixels=0;
        for(let i=0;i<a.length;i+=4){
          const d=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
          sum+=d;
          if(d>6)pixels++;
        }
        return {pixels,mean:+(sum/(3*w*h)).toFixed(4)};
      };
      const still=waterPixels('near',false,12,false),rain=waterPixels('near',true,12,false);
      const mask=u.tideMap?.value.image;
      return {wet:diff(still,rain),moving:diff(rain,waterPixels('near',true,12.2,false)),
        reduced:diff(waterPixels('near',true,12,true),waterPixels('near',true,13,true)),
        restored:diff(still,waterPixels('near',false,12,false)),draws:renderer.info.render.calls,
        field:mask&&{width:mask.width,height:mask.height,bytes:mask.data.byteLength,
          hasShore:mask.data.some(v=>v<15),hasDeepWater:mask.data.includes(255)}};
    },
  };
  return {p:p.toArray(),edge,size:[gl.drawingBufferWidth,gl.drawingBufferHeight]};
}

let browser;
try{
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const base=process.env.SNACK_TEST_URL||server.resolvedUrls.local[0];
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(String(e));});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
  await page.goto(new URL('midnight.html?test',base.replace(/\/?$/,'/')).href);
  await page.click('#begin');
  await page.waitForFunction(()=>window.__midnight?.runtime.stage==='roam');
  console.log(await page.evaluate(fixture));
  const results=[];
  for(const [label,wet,cockpit] of [['dry',false,false],['rain',true,false],['cab',true,true]]){
    await page.evaluate(wet=>{window.harbor.weather(wet);window.harbor.spawn();},wet);
    if(cockpit)await page.keyboard.press('c');
    await page.waitForTimeout(460);
    await page.keyboard.down('w');
    await page.waitForTimeout(350);
    await page.evaluate(()=>window.harbor.start());
    await page.waitForTimeout(2350);
    const result=await page.evaluate(()=>window.harbor.stop());
    results.push({label,...result});
    console.log(label,result);
    await page.screenshot({path:out+'/'+label+'.png'});
    await page.keyboard.up('w');
    assert.equal(result.cockpit,cockpit);
    assert.equal(result.wet,+wet);
  }
  await page.evaluate(()=>window.harbor.spawn());
  for(const view of ['bridge','shore','near','bay','distant']){
    for(const wet of [false,true]){
      const data=await page.evaluate(([v,w])=>window.harbor.capture(v,w),[view,wet]);
      writeFileSync(out+'/'+view+(wet?'-wet':'')+'.png',Buffer.from(data.split(',')[1],'base64'));
    }
  }
  const changes=await page.evaluate(()=>window.harbor.compare());
  console.log(changes);
  writeFileSync(out+'/results.json',JSON.stringify({results,changes},null,2));
  assert.equal(changes.reduced.pixels,0);
  assert.equal(changes.restored.pixels,0);
  assert.ok(changes.moving.pixels>0);
  assert.equal(changes.draws,1);
  if(!before){
    assert.ok(changes.wet.pixels>0,'water never responded to the shower');
    assert.ok(changes.field.hasShore&&changes.field.hasDeepWater);
    assert.equal(changes.field.bytes,changes.field.width*changes.field.height);
  }
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  await server?.close();
}
