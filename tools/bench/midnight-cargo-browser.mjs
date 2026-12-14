import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import {createServer} from 'vite';
import {KEY} from '../../src/midnight/night.js';
const out='_work/midnight-cargo';
mkdirSync(out,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:out+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,watch:null,hmr:false}});
let browser;
try{
  await server?.listen();
  const url=new URL('/midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]);
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const wait=fn=>page.waitForFunction(fn,null,{timeout:14000});
  const shot=id=>page.screenshot({path:out+'/'+id+'.png'});
  const key=k=>page.keyboard.press(k);
  const sample=()=>page.evaluate(()=>{
    const {truck,orders,cargo,player}=window.__midnight.runtime;
    const {root}=orders.food;
    const p=root.getWorldPosition(root.position.clone());
    const reference=player.isDriving?cargo.shelf:player.group.getObjectByName('case');
    const v=reference.worldToLocal(p);
    return {local:v.toArray(),quality:orders.delivery.quality,yaw:truck.group.quaternion.angleTo(root.quaternion),
      id:root.userData.foodModelId,visible:cargo.shelf.visible,light:cargo.shelf.material.emissive.getHex()};
  });
  await page.addInitScript(key=>{
    const run={started:true,job:new URLSearchParams(location.search).get('order'),stamps:['milk','supper','fling'],carried:true};
    localStorage.setItem(key,JSON.stringify({run}));
  },KEY);
  for(const [job,id] of [['supper','tteokbokki-cup'],['return','hotteok'],['level','soondae-platter']]){
    url.searchParams.set('order',job);await page.goto(url.href);
    await page.click('#begin');
    await wait(()=>window.__midnight.runtime.cargo.shelf.visible);
    const s=await sample();
    assert.equal(s.id,id);assert.ok(s.visible && s.yaw<.00001 && Math.abs(s.local[1]-.18)<.001);
    await shot(job);
    if(job==='level'){
      await key('k');
      await wait(()=>window.__midnight.runtime.orders.delivery.quality<99);
      const mid=await sample();
      assert.equal(mid.light,0xb91c0e);
      assert.ok(mid.yaw<.0001 && Math.abs(mid.local[1]-.18)<.001);
      await shot('spill');
      await wait(()=>window.__midnight.runtime.physics.groundedWheels>=3);
      await key('r');await wait(()=>window.__midnight.runtime.physics.speedKmh<1);
    }
    await key('f');
    await wait(()=>window.__midnight.runtime.player.mode==='onFoot');
    const walking=await sample();
    assert.ok(!walking.visible && Math.abs(walking.local[1]-.182)<.001);
    await shot(job+'-bag');
    await key('f');
    await wait(()=>window.__midnight.runtime.cargo.shelf.visible);
    const back=await sample();
    assert.ok(back.visible && Math.abs(back.local[1]-.18)<.001);
    console.log('PASS rack, moving pack and reentry',job,back.quality);
  }
  assert.deepEqual(errors,[]);
}finally{await browser?.close();await server?.close();}
