// Render the live banana-milk procession in Chrome, then exercise the same
// update on steep stretches of the actual road with the main loop paused.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync,writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='_work/midnight-milk';
mkdirSync(out,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:out+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,hmr:false,watch:null}});
let browser;
try {
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,
    args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  const wait=fn=>page.waitForFunction(fn,null,{timeout:60000});
  const url=new URL('/midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await wait(()=>window.__midnight);
  await page.locator('#begin').click();
  await page.evaluate(()=>{
    const r=window.__midnight.runtime;
    window.band=r.scene.getObjectByName('Milk union');
    window.shadows=r.scene.getObjectByName('Milk union · contact');
    if(!band?.isInstancedMesh || !shadows?.isInstancedMesh || band.visible) throw Error('initial instancing');
    r.night.stamp('milk');
    r.night.stamp('fish');
  });
  const capture=async name=>{
    const {data,count}=await page.evaluate(()=>{
      const {scene,camera,renderer}=window.__midnight.runtime;
      renderer.render(scene,camera);
      return {data:renderer.domElement.toDataURL('image/png'),count:band.count};
    });
    writeFileSync(out+'/'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
    console.log(name,count);
  };
  await wait(()=>band.visible && band.count===5);
  await capture('chase');
  await page.keyboard.press('c');
  await wait(()=>window.__midnight.runtime.cockpit && !band.visible && !shadows.visible);
  await page.keyboard.press('c');
  await wait(()=>band.visible && !window.__midnight.runtime.cockpit);
  await wait(()=>window.__midnight.runtime.physics.groundedWheels>=2);
  await page.keyboard.press('k');
  await page.waitForFunction(()=>window.__midnight.runtime.jump.flight>.43,null,{timeout:10000});
  const airborne=await page.evaluate(()=>{
    const {camera,world}=window.__midnight.runtime;
    const pos=camera.position.clone(),matrix=camera.matrix.clone();
    let gap=0;
    for(let i=0;i<band.count;i++) {
      band.getMatrixAt(i,matrix);
      pos.setFromMatrixPosition(matrix);
      gap=Math.max(gap,pos.y-world.findGround(pos.x,pos.z).point.y);
    }
    return {count:band.count,gap};
  });
  console.log('jump',airborne);
  assert.ok(airborne.count===5 && airborne.gap<.48);
  await wait(()=>{
    const {jump,physics}=window.__midnight.runtime;
    return jump.flight==null && physics.groundedWheels===4 && physics.speedKmh<3;
  });
  await page.keyboard.press('f');
  await wait(()=>window.__midnight.runtime.player.mode==='onFoot' && window.__midnight.runtime.player.grounded);
  await page.keyboard.press('2');
  await wait(()=>window.__midnight.runtime.gear.umbrella.equipped);
  await page.keyboard.down('j');
  await wait(()=>window.__midnight.runtime.gear.umbrella.held);
  if(await page.evaluate(()=>window.__midnight.runtime.player.isStunting)) {
    await page.keyboard.press('Space');
    await wait(()=>!window.__midnight.runtime.player.isStunting);
  }
  await page.keyboard.press('Space');
  await page.waitForFunction(()=>window.__midnight.runtime.gear.umbrella.open && band.visible && band.count>0,
    null,{timeout:10000});
  await capture('umbrella');
  await page.keyboard.up('j');
  await wait(()=>window.__midnight.runtime.player.grounded);
  await page.keyboard.press('3');
  await wait(()=>window.__midnight.runtime.gear.snapshot().selected==='tow' && band.count>0);
  await page.keyboard.press('1');
  await wait(()=>window.__midnight.runtime.gear.snapshot().selected==='tray' && band.count>0);
  await capture('foot');
  await page.evaluate(()=>{
    const {runtime:r,hud}=window.__midnight;
    hud.open('pause');
    const {player,street,camera,night}=r;
    const p=street.singers.find(s=>s.id==='milk').point;
    player.position.copy(p);player.heading=0;
    player.updateVisual(0);
    camera.position.copy(p);
    camera.position.z-=4.2;camera.position.y+=2.3;
    camera.lookAt(p.x,p.y+1.18,p.z);
    camera.updateMatrixWorld();
    night.preferences.reduced=true;
    street.update(.05,{beat:0,energy:0},false);
    street.ring();
    street.update(.05,{beat:.9,energy:.5},false);
    if(band.visible || shadows.visible)throw Error('milk strike');
    street.ring();street.update(.05,{beat:1,energy:.5},false);
    if(!band.visible || band.count!==5)throw Error('back to work');
  });
  await capture('hill');
  const report=await page.evaluate(()=>{
    const {player,street,world,camera,night}=window.__midnight.runtime;
    const p=player.position,normal=p.clone(),foot=p.clone(),matrix=camera.matrix.clone();
    const step=()=>street.update(1/60,{beat:1,energy:.6},false);
    const before=Array.from(band.instanceMatrix.array);
    for(let i=0;i<18;i++)step();
    if(before.some((v,i)=>Math.abs(v-band.instanceMatrix.array[i])>.0001))
      throw Error('reduced motion still swings');
    band.getMatrixAt(0,matrix);
    camera.position.setFromMatrixPosition(matrix);
    camera.position.y+=.36;
    step();
    if(band.count===5)throw Error('first bottle inside camera');
    let samples=0,total=0,maxError=0,maxGrade=0;
    for(let j=0;j<world.index.points.length;j+=7){
      p.copy(world.index.points[j]);
      camera.position.copy(p);camera.position.y+=2.5;camera.position.z-=4.2;
      for(const height of [0,7]){
        p.y+=height;step();
        if(band.count!==shadows.count)throw Error('contact count');
        samples++;
        for(let k=0;k<band.count;k++){
          band.getMatrixAt(k,matrix);
          foot.setFromMatrixPosition(matrix);
          normal.setFromMatrixColumn(matrix,1).normalize();
          foot.addScaledVector(normal,-.02);
          const hit=world.findGround(foot.x,foot.z);
          if(!hit)throw Error('missing support');
          maxError=Math.max(maxError,Math.abs(foot.y-hit.point.y));
          maxGrade=Math.max(maxGrade,Math.hypot(normal.x,normal.z));
          total++;
        }
      }
    }
    p.copy(street.singers.find(s=>s.id==='milk').point);camera.position.copy(p);
    camera.position.z-=3.05;camera.position.y+=1.25;
    camera.lookAt(p.x,p.y+.59,p.z);camera.updateMatrixWorld();
    player.updateVisual(0);
    night.preferences.reduced=false;
    for(let i=0;i<24;i++)step();
    let singing=0;
    for(let i=0;i<band.count;i++)if(band.geometry.attributes.sleeve.getX(i)>.45)singing++;
    return {total,samples,maxError,maxGrade,singing};
  });
  await capture('chorus');
  console.log(report,errors);
  assert.equal(report.singing,5);
  assert.ok(report.total>report.samples*4);
  assert.ok(report.maxGrade>.10);
  assert.ok(report.maxError<.01);
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  await server?.close();
}
