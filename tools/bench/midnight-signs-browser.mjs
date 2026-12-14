// Real renderer and menu actions. The first shop visit is a blank save.
// Award stamps in a disposable fixture for the palette and save checks.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import {createServer} from 'vite';
import {SIGNS} from '../../src/midnight/sign-paint.js';
const dir='_work/midnight-signs';
mkdirSync(dir,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:dir+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,watch:null,hmr:false}});
let browser;
try {
  await server?.listen();
  const url=new URL('/midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]);
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message);});
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text());}});
  const wait=fn=>page.waitForFunction(fn,null,{timeout:20000});
  const shot=async id=>{
    await page.waitForTimeout(180);
    await page.screenshot({path:dir+'/'+id+'.png'});
    console.log('Captured',id);
  };
  const key=async k=>{await page.keyboard.press(k);await page.waitForTimeout(170);};
  const shop=async()=>{
    await key('Escape');
    await page.click('[data-action=signs]');
    await wait(()=>window.__midnight.hud.tab==='signs');
  };
  const atlas=async()=>page.evaluate(()=>{
    const {truck}=window.__midnight.runtime;
    let mat;truck.body.traverse(o=>{if(o.material?.name==='Atlas_night_shift')mat=o.material;});
    const c=document.createElement('canvas').getContext('2d');
    c.canvas.width=c.canvas.height=512;c.drawImage(mat.map.image,0,0);
    return [[175,426],[111,424],[111,394],[18,427]].map(([x,y])=>
      '#'+[...c.getImageData(x,y,1,1).data.slice(0,3)].map(k=>k.toString(16).padStart(2,'0')).join(''));
  });
  const saved=()=>page.evaluate(()=>window.__midnight.runtime.night.run.paint);
  await page.goto(url.href);
  await page.click('#begin');
  await shop();
  await shot('00-house');
  await key('ArrowRight');
  await shot('01-locked');
  assert(await page.isDisabled('[data-shop=apply]'));
  await key('Escape');
  assert.equal(await saved(),'house');
  assert.equal((await atlas())[0],'#bf7626');
  await page.evaluate(ids=>ids.forEach(id=>window.__midnight.runtime.night.stamp(id)),SIGNS.slice(1).map(s=>s.id));
  await page.click('[data-action=signs]');
  for(const s of SIGNS.slice(1)){
    await page.click('[data-paint='+s.id+']');
    await shot(s.id);
    assert.deepEqual(await atlas(),[s.body,s.skirt,s.roof,'#424242']);
    assert(!await page.isDisabled('[data-shop=apply]'));
  }
  await page.mouse.move(210,280);await page.mouse.down();await page.mouse.move(366,280,{steps:5});await page.mouse.up();
  await shot('turned');
  await page.click('[data-shop=apply]');
  await wait(()=>window.__midnight.hud.tab==='pause');
  assert.equal(await saved(),'star');
  await page.evaluate(()=>{
    window.__midnight.runtime.truck.makeover.graphics.traverse(o=>{
      const m=o.material;
      if(m?.map && m.isMeshStandardMaterial && m.map!==m.emissiveMap)throw Error('Old text still glowing');
      if(o.name.includes('rear plate') && m.map.image.width!==512)throw Error('Plate overwritten');
    });
  });
  await page.reload();
  await wait(()=>window.__midnight);
  await shot('saved');
  assert.equal(await saved(),'star');
  assert.equal((await atlas())[0],'#8040bd');
  await page.click('#title [data-action=language]');
  await page.click('#begin');await key('c');
  await wait(()=>window.__midnight.runtime.cockpit);
  await shop();
  await page.click('[data-paint=fish]');
  for(const [width,height] of [[1280,720],[844,390],[390,844],[360,640],[1024,768]]){
    await page.setViewportSize({width,height});
    await shot('ko-'+width);
    const fit=await page.evaluate(()=>[...document.querySelectorAll('#page,.sign-sheet,.sign-spin,.sign-quote h2')].map(e=>[
      e.className,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]));
    console.log(width,fit);
    assert(fit.every(([,x])=>x<=1),'no horizontal overflow');
  }
  await page.click('[data-shop=back]');
  await key('Escape');
  assert.equal(await saved(),'star');
  assert(await page.evaluate(()=>window.__midnight.runtime.cockpit && !window.__midnight.runtime.truck.body.visible));
  await key('c');
  await shot('rear');
  await key('Escape');await page.click('[data-action=home]');
  await page.click('#new');await page.click('[data-action=replace]');
  await wait(()=>window.__midnight.runtime.stage==='roam');
  assert.equal(await saved(),'house');
  assert.equal((await atlas())[0],'#bf7626');
  assert.deepEqual(errors,[]);
  console.log('PASS signs, stock, 7 stamp unlocks, drag, apply, reload, Korean, cockpit, cancel and reset');
}finally{
  await browser?.close();await server?.close();
}
