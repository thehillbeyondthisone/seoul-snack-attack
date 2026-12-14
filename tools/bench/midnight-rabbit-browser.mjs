// Stand on the last page of an almost-full journal. Earn stamp 30 using
// physical controls, then exercise the reward in each travel mode.
import {createServer} from 'vite';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {KEY,STAMPS} from '../../src/midnight/night.js';

const out='_work/midnight-rabbit';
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
  const press=k=>page.keyboard.press(k);
  const wait=predicate=>page.waitForFunction(predicate,null,{timeout:14000});
  const shot=name=>page.screenshot({path:out+'/'+name+'.png'});
  await page.addInitScript(({key,stamps})=>{
    if(localStorage.getItem(key))return;
    localStorage.setItem(key,JSON.stringify({run:{started:true,stamps,job:null}}));
  },{key:KEY,stamps:STAMPS.map(s=>s.id).filter(s=>s!=='leap')});
  await page.goto(url.href);
  await page.click('#begin');
  await wait(()=>window.__midnight.runtime.stage==='roam');
  assert.equal(await page.evaluate(()=>window.__midnight.runtime.night.complete),false);
  await page.keyboard.down('Space');
  await press('k');
  await wait(()=>window.__midnight.runtime.night.complete && window.__midnight.runtime.rabbit.sprite.visible);
  await page.keyboard.up('Space');
  await wait(()=>document.querySelector('#award b').textContent==='Moon rabbit');
  await page.waitForTimeout(500);
  await shot('last');
  await press('k');
  await wait(()=>window.__midnight.runtime.jump.ready);
  await page.waitForTimeout(475);await press('k');
  await wait(()=>!window.__midnight.runtime.jump.ready && window.__midnight.runtime.physics.velocity.y>4);
  await shot('kick');
  await wait(()=>window.__midnight.runtime.night.run.stats.airtime>2);
  await press('b');await page.waitForSelector('#page .keepsake');await shot('club');
  await page.click('#tabs [data-tab="options"]');
  await page.click('#page [data-pref="rabbit"]');
  await press('Escape');
  await wait(()=>!window.__midnight.runtime.rabbit.sprite.visible);
  await page.reload();await page.click('#begin');
  await wait(()=>window.__midnight.runtime.stage==='roam');
  assert.ok(await page.evaluate(()=>{
    const r=window.__midnight.runtime;
    return r.night.complete && !r.night.rabbit && !r.rabbit.sprite.visible;
  }));
  await press('Escape');await page.click('#tabs [data-tab="options"]');
  await page.click('#page [data-pref="rabbit"]');await page.click('#page [data-action="language"]');
  await page.click('#tabs [data-tab="pause"]');await shot('korean');
  await press('Escape');await wait(()=>!window.__midnight.runtime.paused);
  await press('f');
  await wait(()=>window.__midnight.runtime.player.mode==='onFoot' && window.__midnight.runtime.player.grounded);
  await page.waitForTimeout(350);
  await shot('foot');
  await press('k');await wait(()=>window.__midnight.runtime.jump.ready);
  await page.waitForTimeout(350);await press('k');
  await wait(()=>!window.__midnight.runtime.jump.ready && window.__midnight.runtime.player.velocity.y>5);
  await press('o');await wait(()=>window.__midnight.runtime.photo.active);
  await press('f');await page.waitForTimeout(150);await shot('keepsake');
  assert.deepEqual(errors,[]);
  console.log('PASS 29/30 to 30/30, pop while parked, driving and on-foot double jump, opt out, reload, Korean keepsake.');
} catch(e) {
  console.error(await page?.evaluate(()=>{const m=window.__midnight;const r=m?.runtime;
    return r&&{mode:r.player.mode,complete:r.night.complete,tab:m.hud.tab,grounded:r.player.grounded,bonus:r.jump.bonus,
      pos:r.player.activePosition,air:r.night.run.stats.airtime,wheels:r.physics.groundedWheels};
  }).catch(()=>null));
  await page?.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;
} finally {
  await browser?.close();
  await server?.close();
}
