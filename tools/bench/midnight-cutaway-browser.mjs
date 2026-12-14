// Probe a parked truck with the real exit and cutaway. Replay each frozen
// shot with the old spotlight/contact response and with shadow casters out.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createServer} from 'vite';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='_work/midnight-cutaway';
mkdirSync(out,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:out+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,watch:null,hmr:false}});
let browser;
try{
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,
    args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1152,height:648}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(new URL('/midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]).href,
    {waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__midnight,null,{timeout:75000});
  await page.click('#begin');
  await page.waitForFunction(()=>window.__midnight.runtime.stage==='roam');
  for(const [id,x,z] of [['salt',-251,400],['road',-208.16,400],['yard',-301.2,414]]){
    await page.evaluate(([x,z])=>{
      const r=window.__midnight.runtime,p=r.physics;
      const at=r.world.findGround(x,z).point;
      p.place(at.clone().setY(at.y+2),-Math.PI/2);
      p.controls={throttle:0,brake:0,steer:0,handbrake:true};
      for(let i=0;i<140;i++)p.step(1/120);
      r.resumeRoaming();
      window.casters=[];
      r.truck.group.traverse(o=>{if(o.isMesh && o.castShadow)window.casters.push(o);});
      r.renderer.shadowMap.enabled=true;
    },[x,z]);
    await page.keyboard.press('f');
    await page.waitForFunction(()=>{
      const r=window.__midnight.runtime;
      return r.player.mode==='onFoot' && r.cutaway.level.value===1;
    });
    const {images,...metrics}=await page.evaluate(()=>{
      const {hud,runtime:r}=window.__midnight;
      hud.open('pause');
      const {camera,scene,renderer,truck,festival,plaza,saunaDrive}=r;
      const canvas=renderer.domElement;
      const w=canvas.width,h=canvas.height;
      const ctx=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true});
      const images={};
      function shot(suffix) {
        renderer.shadowMap.needsUpdate=true;
        renderer.render(scene,camera);
        ctx.drawImage(canvas,0,0);
        images[suffix]=canvas.toDataURL('image/png');
        return ctx.getImageData(0,0,w,h).data;
      }
      const uniforms=[plaza,saunaDrive].map(layer=>layer.group.children[0].material.uniforms);
      const linked=uniforms.every(u=>u.cut && u.cut===festival.cut && u.cut.value===1);
      const current=shot('after');
      const levels=truck.headlights.map(l=>l.intensity);
      const casting=casters.map(o=>o.castShadow);
      for(const o of casters)o.castShadow=false;
      const reference=shot('control');
      for(const o of casters)o.castShadow=true;
      const withShadow=shot('shadow');
      for(const l of truck.headlights)l.intensity=79;
      for(const u of uniforms)u.cut={value:0};
      const before=shot('before');
      for(const u of uniforms)u.cut=festival.cut;
      casters.forEach((o,i)=>o.castShadow=casting[i]);
      truck.headlights.forEach((l,i)=>l.intensity=levels[i]);
      renderer.shadowMap.needsUpdate=true;
      let shadow=0,residual=0,brighter=0,dimmer=0;
      for(let i=1;i<current.length;i+=4){
        if(reference[i]-withShadow[i]>4)shadow++;
        if(reference[i]-current[i]>4)residual++;
        if(current[i]-before[i]>6)brighter++;
        if(before[i]-current[i]>36)dimmer++;
      }
      return {images,shadow,residual,brighter,dimmer,linked,levels,
        casters:casters.length,cast:casting.filter(Boolean).length,lights:truck.headlights.every(l=>l.visible)};
    });
    for(const [suffix,image] of Object.entries(images)){
      writeFileSync(out+'/'+id+'-'+suffix+'.png',Buffer.from(image.split(',')[1],'base64'));
    }
    console.log(id,metrics);
    assert.deepEqual(errors,[]);
    assert.ok(metrics.linked && metrics.lights && metrics.casters>0);
    assert.deepEqual(metrics.levels,[0,0]);
    assert.equal(metrics.cast,0);
    assert.equal(metrics.residual,0);
    assert.ok(metrics.brighter>20000,'no visible correction to truck contact');
    if(id==='yard')assert.ok(metrics.dimmer>4000,'near egg stays overexposed');
    if(id==='road'){
      assert.ok(metrics.shadow>20000,'sun shadow missing in the control shot');
      // At the initial exit point the cupboard still surrounds the camera
      // target. Step clear of that overhang before orbiting the parked van.
      await page.keyboard.press('Escape');
      await page.waitForFunction(()=>!window.__midnight.runtime.paused);
      await page.keyboard.down('a');
      await page.waitForFunction(()=>{
        const {truck,player}=window.__midnight.runtime;
        return truck.group.worldToLocal(player.position.clone()).x>2.68;
      },null,{timeout:5500});
      await page.keyboard.up('a');
      // One whole orbit crosses the body twice. The photo freezes the
      // simulation, so we explicitly check for stale or thrashing maps.
      await page.keyboard.press('o');
      await page.waitForFunction(()=>{
        const r=window.__midnight.runtime;
        return r.photo.active && !r.renderer.shadowMap.autoUpdate;
      });
      await page.evaluate(()=>{
        const r=window.__midnight.runtime,map=r.renderer.shadowMap,render=map.render;
        window.changes=0;
        window.restore=()=>{map.render=render;};
        map.render=function(...args){
          if(this.autoUpdate||this.needsUpdate)window.changes++;
          return render.apply(this,args);
        };
      });
      const orbit=[];
      for(let i=0;i<6;i++){
        await page.mouse.move(370,310);await page.mouse.down();
        await page.mouse.move(657,310);await page.mouse.up();
        const sample=await page.evaluate(async()=>{
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
          const {festival,cutaway,truck}=window.__midnight.runtime;
          const cut=cutaway.level.value;
          return {cut,changes,matched:festival.cut.value===cut &&
            casters.every(o=>o.castShadow===!cut) && truck.headlights.every(o=>o.intensity===79*(1-cut))};
        });
        assert.ok(sample.matched);
        orbit.push(sample);
      }
      console.log('photo',orbit);
      assert.deepEqual([...new Set(orbit.map(p=>p.cut))].sort(),[0,1]);
      assert.equal(orbit.at(-1).changes,2);
      await page.evaluate(()=>restore());
      await page.keyboard.press('Escape');
      await page.waitForFunction(()=>!window.__midnight.runtime.photo.active && window.__midnight.hud.tab==='pause');
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!window.__midnight.runtime.paused);
    await page.keyboard.press('f');
    await page.waitForFunction(()=>window.__midnight.runtime.player.isDriving);
    assert.equal(await page.evaluate(()=>{
      const {truck}=window.__midnight.runtime;
      return truck.headlights.every(l=>l.visible && l.intensity===79) && casters.every(o=>o.castShadow);
    }),true);
  }
} finally {
  await browser?.close();
  await server?.close();
}
