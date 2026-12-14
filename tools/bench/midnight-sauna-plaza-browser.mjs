// Compare the two field batches at the same paused scene, including the
// egg actors, original wet/dry lighting and actual pursuit camera.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='_work/midnight-sauna-plaza';
mkdirSync(out,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:out+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,watch:null,hmr:false}});
let browser;
try {
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,
    args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1152,height:648}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const url=new URL('midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__midnight,null,{timeout:75000});
  await page.locator('#begin').click();
  await page.waitForFunction(()=>window.__midnight.runtime.stage==='roam');
  await page.evaluate(async()=>{
    const {hud,runtime:r}=window.__midnight;
    hud.open('pause');
    const {ChaseCamera}=await import('/src/vehicle/camera.js');
    const {FIELD,PLUNGE}=await import('/src/midnight/sauna-site.js');
    const {world,physics:p,truck,scene,camera,renderer,sauna,saunaHouse,saunaDrive,festival,plaza}=r;
    if(scene.children.filter(o=>o.name===plaza.group.name).length!==1)throw Error('Duplicate plaza');
    const chase=new ChaseCamera(camera,world);
    function place(x,z) {
      const at=world.findGround(x,z).point;
      p.place(at.clone().setY(at.y+2),-Math.PI/2);
      p.controls={throttle:0,brake:0,steer:0,handbrake:true};
      for(let i=0;i<160;i++)p.step(1/120);
      truck.group.position.copy(p.meshPosition);truck.group.quaternion.copy(p.quaternion);
      truck.update(0,p);
      chase.snapTo(p);
      saunaDrive.update(0,false);sauna.update(0,false,0);saunaHouse.update(0,false);
      r.market.update(0);r.street.update(0,{beat:0,energy:0},false);
    }
    window.inspectPlaza=pose=>{
      if(pose==='arrival')place(-283,400);
      if(pose==='court') {
        place(-300,395);
        camera.position.set(-266,41,427);
        camera.lookAt(FIELD.x-4,3.2,FIELD.z);camera.fov=53;
      }
      if(pose==='egg') {
        const {center}=sauna.eggs[0];
        camera.position.set(center.x+5.6,center.y+1.45,center.z+2.25);
        camera.lookAt(center);camera.fov=42;
      }
      if(pose==='pool'){
        camera.position.set(-311,14,400);
        camera.lookAt(PLUNGE.x,3,400);camera.fov=44;
      }
      if(pose==='splash')plaza.splash({x:PLUNGE.x+1.9,z:PLUNGE.z-1.8});
      if(pose==='dusk') {
        p.wetness=1;
        camera.position.set(-302,7.4,387);
        camera.lookAt(PLUNGE.x,5,400);camera.fov=51;
      }
      camera.updateProjectionMatrix();camera.updateMatrixWorld();
      festival.update(0,{reduced:pose==='dusk'});
      plaza.update(pose==='splash'?.28:.13,pose==='dusk');
      if(!plaza.group.visible)throw Error('Court not visible');
      const batch=pose==='egg'?sauna.group.getObjectByName('Midnight market · shadows'):plaza.group;
      if(!batch.visible)throw Error('Hidden batch '+batch.name);
      return [false,true].map(show=>{
        batch.visible=show;
        renderer.render(scene,camera);
        const {calls,triangles}=renderer.info.render;
        return {calls,triangles,image:renderer.domElement.toDataURL('image/png')};
      });
    };
  });
  for(const pose of ['arrival','court','egg','pool','splash','dusk']) {
    const [a,b]=await page.evaluate(pose=>inspectPlaza(pose),pose);
    const save=(id,data)=>writeFileSync(out+'/'+id+'.png',Buffer.from(data.split(',')[1],'base64'));
    save(pose+'-before',a.image);save(pose,b.image);
    assert.deepEqual(errors,[]);
    assert.equal(b.calls-a.calls,pose==='dusk'||pose==='egg'?1:2);
    assert.ok(b.triangles-a.triangles<600 && a.image!==b.image);
    if(pose==='egg'){
      // Verify the actual contact batch darkens the tile, not just that
      // the shader ran. The egg itself is opaque and occludes the centre.
      const darkened=await page.evaluate(async frames=>{
        const [a,b]=await Promise.all(frames.map(async image=>{
          const img=new Image();img.src=image;
          await img.decode();
          const c=new OffscreenCanvas(img.width,img.height).getContext('2d');
          c.drawImage(img,0,0);
          return c.getImageData(0,img.height/2,img.width,img.height/2).data;
        }));
        let n=0;
        for(let i=1;i<a.length;i+=4)if(a[i]-b[i]>6)n++;
        return n;
      },[a.image,b.image]);
      assert.ok(darkened>300,'egg contact disappears under the floor');
      console.log('egg contact pixels',darkened);
    }
    console.log(pose,{calls:b.calls-a.calls,triangles:b.triangles-a.triangles});
  }
} finally {
  await browser?.close();
  await server?.close();
}
