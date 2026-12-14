import {createServer} from 'vite';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';

const out='_work/midnight-rain';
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
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
  const press=k=>page.keyboard.press(k);
  const wait=predicate=>page.waitForFunction(predicate,null,{timeout:14000});
  const shot=name=>page.screenshot({path:out+'/'+name+'.png'});
  const toggle=async prefs=>{
    await press('Escape');await page.click('#tabs [data-tab="options"]');
    for(const pref of prefs)await page.click('#page [data-pref="'+pref+'"]');
    await press('Escape');await wait(()=>!window.__midnight.runtime.paused);
    await page.waitForTimeout(270);
  };
  const report=()=>page.evaluate(()=>{
    const r=window.__midnight.runtime;
    const rain=r.scene.getObjectByName('소나기 · harbor shower');
    return {wet:r.physics.wetness,count:rain.visible?rain.geometry.instanceCount:0,
      film:rain.material.uniforms.downpour.value,draws:r.renderer.info.render.calls,ctx:r.radio.ctx?.state};
  });
  await page.goto(url.href);await page.click('#begin');
  await wait(()=>window.__midnight.runtime.stage==='roam');
  await page.waitForTimeout(500);
  const dry=await report();assert.equal(dry.count,0);await shot('clear');
  await toggle(['wet']);const shower=await report();
  assert.equal(shower.wet,1);assert.ok(shower.count>0);assert.equal(shower.film,1);
  await shot('rain');
  await press('c');await wait(()=>window.__midnight.runtime.cockpit);
  await shot('windshield');await press('c');await wait(()=>!window.__midnight.runtime.cockpit);
  await page.keyboard.down('w');await page.waitForTimeout(2900);await page.keyboard.up('w');
  await shot('street');
  await toggle(['reduced']);const calm=await report();
  assert.equal(calm.count,0);assert.equal(calm.film,1);
  await shot('calm');
  await toggle(['low','reduced']);const low=await report();
  assert.equal(low.count,shower.count/2);
  await shot('low');
  await toggle(['wet']);const back=await report();assert.equal(back.count,0);assert.equal(back.film,0);
  assert.deepEqual(errors,[]);
  console.log('PASS wet roads, canopy reflections, cockpit, reduced motion, low quality, dry return',{dry,shower,calm,low,back});
} finally {
  await browser?.close();
  await server?.close();
}
