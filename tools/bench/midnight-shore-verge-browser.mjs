// Compare equal paused frames from the normal chase camera at the measured
// driving line. Only the two art batches change between captures.
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {PNG} from 'pngjs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='_work/midnight-shore-verge';
mkdirSync(out,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:out+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,hmr:false,watch:null}});
let browser;
try {
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,
    args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1152,height:648}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const url=new URL('/midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__midnight,null,{timeout:60000});
  await page.locator('#begin').click();
  await page.waitForFunction(()=>window.__midnight.runtime.stage==='roam');
  await page.evaluate(async()=>{
    const {runtime:r,hud}=window.__midnight;
    hud.open('pause');
    const {world,camera,truck,physics:p,street,festival,shoal,night,scene,renderer}=r;
    const {shoreLane}=await import('/tools/bench/midnight-shore-lane.mjs');
    const {ChaseCamera}=await import('/src/vehicle/camera.js');
    const {verge}=r;
    const line=shoreLane(world).points;
    const chase=new ChaseCamera(camera,world);
    const sprites=verge.group.children.find(m=>m.geometry.isInstancedBufferGeometry);
    const {wind,time}=sprites.material.uniforms;
    if(scene.children.filter(m=>m.name===verge.group.name).length!==1)throw Error('Duplicated shore dressing');
    window.framesAt=(i)=>{
      const way=i>200?-1:1;
      const d=line[i+way].clone().sub(line[i-way]);
      p.place(line[i].clone().setY(line[i].y+2),Math.atan2(d.x,d.z));
      p.controls={throttle:0,brake:0,steer:0,handbrake:true};
      for(let j=0;j<140;j++)p.step(1/120);
      night.preferences.reduced=way===-1;
      p.wetness=way===-1?1:0;
      truck.group.position.copy(p.meshPosition);
      truck.group.quaternion.copy(p.quaternion);
      truck.update(0,p);
      chase.snapTo(p);
      camera.updateMatrixWorld();
      street.update(0,{beat:0,energy:0},false);
      festival.update(0,{reduced:night.preferences.reduced});
      shoal.frame(0,0);
      const stamp=time.value;
      verge.update(.16);
      if(way<0 ? wind.value!==0 || time.value!==stamp : wind.value!==1 || time.value<=stamp)throw Error('Wind state');
      if(!verge.group.visible)throw Error('Missing turnoff');
      return [false,true].map(visible=>{
        verge.group.visible=visible;renderer.render(scene,camera);
        const {calls,triangles}=renderer.info.render;
        return {calls,triangles,png:renderer.domElement.toDataURL('image/png')};
      });
    };
  });
  for(const [name,i] of Object.entries({
    east:18,eastBend:35,eastFlat:81,west:352,westBend:331,westFlat:310,
  })) {
    const samples=await page.evaluate(i=>window.framesAt(i),i);
    const [before,after]=samples.map(({png},i)=>{
      const bytes=Buffer.from(png.split(',')[1],'base64');
      writeFileSync(out+'/'+name+(i?'-after':'-before')+'.png',bytes);
      return PNG.sync.read(bytes);
    });
    let changed=0,warm=0;
    for(let i=0;i<before.data.length;i+=4) {
      const red=after.data[i]-before.data[i];
      if(Math.abs(red)>4)changed++;
      if(red>52 && after.data[i]>175)warm++;
    }
    const calls=samples[1].calls-samples[0].calls;
    const triangles=samples[1].triangles-samples[0].triangles;
    console.log(name,{calls,triangles,changed,warm});
    assert.deepEqual(errors,[]);
    assert.equal(calls,2);
    assert.ok(triangles<10000);
    assert.ok(changed>1000);
    if(name.endsWith('Bend'))assert.ok(warm>3200,'visible fish pennant and lamps from both approaches');
  }
  const idle=await page.evaluate(()=>{
    const {verge,world,physics}=window.__midnight.runtime;
    physics.place(world.index.points.find(p=>p.z<225),0);
    let casts=0;
    const find=world.findGround;
    world.findGround=(...args)=>{casts++;return find(...args);};
    for(let i=0;i<90;i++)verge.update(.016);
    world.findGround=find;
    const hidden=!verge.group.visible;
    verge.dispose();
    return {casts,hidden,removed:!verge.group.parent};
  });
  assert.deepEqual(idle,{casts:0,hidden:true,removed:true});
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  await server?.close();
}
