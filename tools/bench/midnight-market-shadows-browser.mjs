// Render two copies of the same paused game frame, switching only the
// projected contact batch. Keep the normal scene, lighting and camera FOV.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync,writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { PNG } from 'pngjs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='_work/midnight-market-shadows';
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
  await page.evaluate(()=>{
    const {runtime:r,hud}=window.__midnight;
    hud.open('pause');
    const {market,world,camera,physics,scene,renderer}=r;
    const batch=market.group.getObjectByName('Midnight market · shadows');
    const center=market.locations[0].clone();
    const theta=world.districts.find(d=>d.id==='mokpo-pickup').heading;
    const forward=center.clone().set(Math.sin(theta),0,Math.cos(theta));
    const side=forward.clone().set(-forward.z,0,forward.x);
    window.framesAt=label=>{
      if(label==='jars'){
        const k=world.index.points.findIndex(p=>p.distanceTo(market.locations[2])<.001);
        center.copy(world.index.points[k-3]);
        forward.copy(world.index.points[k-2]).sub(center).setY(0).normalize();
        side.set(-forward.z,0,forward.x);
        physics.place(center.clone().addScaledVector(side,-2.2).setY(center.y+2),Math.atan2(forward.x,forward.z));
        market.update(0);
        camera.position.copy(center).addScaledVector(side,-2.25).addScaledVector(forward,-5.3);
        camera.position.y+=2.40;
        center.addScaledVector(side,1.45).addScaledVector(forward,1.1);
      } else {
        const air=label==='air';
        if(air) {
          for(let i=0;i<39;i++)market.fixed(1/120,i===0);
          market.update(39/120);
          if(!market.snapshot().flung)throw Error('supper bell did not launch');
        }
        center.y=world.findGround(center.x,center.z).point.y;
        camera.position.copy(center).addScaledVector(forward,-2.2).addScaledVector(side,air?10:7.6);
        camera.position.y+=air?6.9:3.4;
        center.y+=air?1.9:.4;
      }
      camera.lookAt(center);camera.updateMatrixWorld();
      return [false,true].map(visible=>{
        batch.visible=visible;renderer.render(scene,camera);
        const {calls,triangles}=renderer.info.render;
        return {calls,triangles,png:renderer.domElement.toDataURL('image/png')};
      });
    };
  });
  for(const name of ['apron','air','jars']) {
    const samples=await page.evaluate(name=>window.framesAt(name),name);
    const [before,after]=samples.map(({png},i)=>{
      const bytes=Buffer.from(png.split(',')[1],'base64');
      writeFileSync(out+'/'+name+(i?'-after':'-before')+'.png',bytes);
      return PNG.sync.read(bytes);
    });
    let dimmed=0,brighter=0;
    for(let i=0;i<before.data.length;i+=4) {
      const difference=before.data[i+1]-after.data[i+1];
      if(difference>3)dimmed++;
      if(difference< -3)brighter++;
    }
    const calls=samples[1].calls-samples[0].calls;
    const triangles=samples[1].triangles-samples[0].triangles;
    console.log(name,{calls,triangles,dimmed,brighter});
    assert.equal(calls,1);
    assert.ok(dimmed>600 && brighter<dimmed*.01);
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  await server?.close();
}
