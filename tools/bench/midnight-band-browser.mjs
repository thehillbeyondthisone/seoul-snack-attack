import {createServer} from 'vite';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';

const out='_work/midnight-band';
mkdirSync(out,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:out+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,watch:null,hmr:false}});
let browser,page;
try {
  await server?.listen();
  const url=new URL('/midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]);
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text());}});
  await page.goto(url.href);await page.click('#begin',{timeout:35000});
  const wait=f=>page.waitForFunction(f,null,{timeout:10000});
  const shot=id=>page.screenshot({path:out+'/'+id+'.png'});
  await wait(()=>window.__midnight.runtime.stage==='roam');
  await page.evaluate(()=>{
    const r=window.__midnight.runtime;
    const hit=r.percussion.strike;
    window.sounded={};
    r.percussion.strike=(id,...args)=>{
      const ok=hit(id,...args);if(ok)window.sounded[id]=(window.sounded[id]||0)+1;
      return ok;
    };
  });
  for(let i=0;i<6;i++){
    const stop=await page.evaluate(i=>{
      const r=window.__midnight.runtime, {physics:p,band}=r;
      const {side,point,id,bank}=band.spots[i];
      const tangent=side.clone().set(side.z,0,-side.x);
      const place=point.clone().addScaledVector(tangent,-13);
      p.place(place.setY(place.y+2),Math.atan2(tangent.x,tangent.z));
      p.controls={throttle:0,brake:0,steer:0,handbrake:true};
      for(let j=0;j<140;j++)p.step(1/120);
      r.resumeRoaming();
      return {id,bank};
    },i);
    await page.waitForFunction(i=>window.__midnight.runtime.band.active?.index===i,i);
    await page.waitForTimeout(300);
    if(!i)await shot('ready');
    await page.keyboard.press('q');
    await wait(()=>{const {band}=window.__midnight.runtime;return band.transit>.61 && band.transit<1;});
    if(!i){
      await page.keyboard.press('Escape');
      await wait(()=>window.__midnight.runtime.paused);
      const now=()=>page.evaluate(()=>window.__midnight.runtime.band.transit);
      const left=await now();await page.waitForTimeout(300);assert.equal(await now(),left);
      await page.keyboard.press('Escape');
    }
    await shot(stop.id+'-hop');
    await wait(()=>!window.__midnight.runtime.band.transit);
    const result=await page.evaluate(()=>{
      const {band,night,world}=window.__midnight.runtime;
      const s=band.active;
      return {id:s?.id,bank:s?.bank,met:night.has(s?.id),positions:band.poses.map(({pivot})=>{
        const p=pivot.position;
        return {ground:p.y-world.findGround(p.x,p.z).point.y,edge:world.index.nearest(p.x,p.z).distance};
      })};
    });
    assert.equal(result.id,stop.id);assert.equal(result.bank,1-stop.bank);assert.ok(result.met);
    for(const p of result.positions)assert.ok(p.ground>=0 && p.ground<.5 && p.edge>5.45 && p.edge<5.6);
    await shot(stop.id+'-land');
    console.log(stop.id,'landed');
  }
  await page.evaluate(()=>{
    const r=window.__midnight.runtime;
    r.night.preferences.reduced=true;
    const s=r.band.active;
    const approach=s.stands[s.bank][1];
    const delta=approach.clone().sub(s.point).normalize();
    const target=approach.clone().addScaledVector(delta,-4.6);
    r.physics.place(target.setY(target.y+2),Math.atan2(delta.x,delta.z));
    r.physics.controls={throttle:0,brake:0,steer:0,handbrake:true};
    for(let j=0;j<140;j++)r.physics.step(1/120);
    r.resumeRoaming();
    r.suspend();
  });
  await page.waitForTimeout(430);await page.keyboard.press('c');
  await wait(()=>window.__midnight.runtime.cockpit);
  await page.keyboard.press('q');await page.waitForTimeout(380);
  assert.equal(await page.evaluate(()=>window.__midnight.runtime.band.transit),0);
  await shot('cab');
  const sounded=await page.evaluate(()=>window.sounded);
  assert.ok(sounded.pa && sounded.gim && sounded.tteok);
  console.log(sounded);
  assert.deepEqual(errors,[]);
  console.log('PASS band responses, audio, pause, reduced mode and 18 landed players');
} finally {
  await browser?.close();
  await server?.close();
}
