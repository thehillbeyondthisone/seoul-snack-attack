// Inspection fixtures for the sharp corners. Both approach directions, clear
// and wet surfaces, and an undecorated road for drivers disabling directions.
import {createServer} from 'vite';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';

const out='_work/midnight-bends';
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
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(url.href);await page.click('#begin');
  await page.waitForFunction(()=>window.__midnight.runtime.stage==='roam');
  const turns=await page.evaluate(()=>window.__midnight.hud.guide.signs.bends.map(b=>b.i));
  assert.equal(turns.length,4);
  for(const dir of [1,-1]){
    for(const k of turns){
      await page.evaluate(({dir,k})=>{
        const {runtime:r}=window.__midnight;
        const {physics:p,world:{index:{points}}}=r;
        const n=points.length-1;
        const j=(k+n-dir*13)%n,spot=points[j].clone();
        const forward=points[(j+n+dir)%n].clone().sub(spot);
        p.place(spot.setY(spot.y+2),Math.atan2(forward.x,forward.z));
        p.controls={throttle:0,brake:0,steer:0,handbrake:true};
        for(let i=0;i<140;i++)p.step(1/120);
        r.night.preferences.wet=dir<0;r.preferences();
        r.resumeRoaming();
      },{dir,k});
      await page.waitForTimeout(410);
      const stats=await page.evaluate(()=>{
        const {hud,runtime:r}=window.__midnight;
        const q=r.scene.getObjectByName('천천히 · corner 1');
        const v=q.position.clone().project(r.camera);
        return {marker:hud.guide.signs.active?.i,visible:q.visible,x:v.x,y:v.y,z:v.z};
      });
      console.log(k,dir,stats);
      await page.screenshot({path:out+'/'+k+(dir>0?'-dry':'-wet')+'.png'});
      assert.ok(stats.marker===k && stats.visible && Math.abs(stats.x)<1 && Math.abs(stats.y)<1 && stats.z<1);
    }
  }
  await page.evaluate(()=>window.__midnight.runtime.night.preferences.directions=false);
  await page.waitForFunction(()=>!window.__midnight.hud.guide.signs.active);
  assert.deepEqual(errors,[]);
  console.log('PASS driving towards all four bends from both sides and hiding the road guides');
} finally {
  await browser?.close();
  await server?.close();
}
