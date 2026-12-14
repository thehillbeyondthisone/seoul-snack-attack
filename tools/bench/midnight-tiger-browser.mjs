// Start on a completed concert save, then summon through ordinary controls.
import {createServer} from 'vite';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {KEY} from '../../src/midnight/night.js';

const out='_work/midnight-tiger';
mkdirSync(out,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:out+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,watch:null,hmr:false}});
let browser,page;
const errors=[];
try {
  await server?.listen();
  const url=new URL('/midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]);
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  page=await browser.newPage({viewport:{width:1280,height:720}});
  page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const key=k=>page.keyboard.press(k);
  const wait=predicate=>page.waitForFunction(predicate,null,{timeout:12500});
  const shot=name=>page.screenshot({path:out+'/'+name+'.png'});
  const start=async()=>{
    await page.goto(url.href);
    await page.click('#begin');
    await wait(()=>window.__midnight.runtime.stage==='roam');
  };
  await page.addInitScript(key=>{
    if(localStorage.getItem(key))return;
    localStorage.setItem(key,JSON.stringify({run:{started:true,job:null,stamps:['milk','fish','mandu','fling','chain','six','supper','star']}}));
  },KEY);
  await start();
  const hold=()=>page.keyboard.down('q');
  const release=()=>page.keyboard.up('q');
  await hold();
  await wait(()=>window.__midnight.runtime.tiger.ready);
  await shot('beg');
  await wait(()=>Math.abs(window.__midnight.runtime.tiger.side)<1.4);
  await shot('align');
  await wait(()=>Math.abs(window.__midnight.runtime.tiger.side)<.55);
  await release();
  await wait(()=>window.__midnight.runtime.tiger.stage==='fly');
  await page.waitForTimeout(400);
  await shot('dinner');
  await wait(()=>window.__midnight.runtime.tiger.stage==='chew');
  const score=await page.evaluate(()=>{
    const {tiger,night}=window.__midnight.runtime;
    return {hits:tiger.hits,served:tiger.count,record:night.run.stats.tiger};
  });
  console.log('served',score);
  await shot('happy');
  assert.ok(score.hits>0 && score.record===score.hits && score.served>=score.hits);
  await wait(()=>!window.__midnight.runtime.tigerArt.root.visible);
  await start();
  assert.equal(await page.evaluate(()=>window.__midnight.runtime.night.run.stats.tiger),score.hits);
  await key('c');await hold();
  await wait(()=>window.__midnight.runtime.tiger.ready);
  await wait(()=>Math.abs(window.__midnight.runtime.tiger.side)<.8);
  await shot('cab');
  await key('Escape');await release();
  await wait(()=>window.__midnight.hud.tab==='pause');
  await page.click('#tabs [data-tab=options]');
  await page.click('#page [data-action=language]');
  await page.click('[data-pref=reduced]');
  await key('Escape');await wait(()=>!window.__midnight.hud.tab);await hold();
  await wait(()=>window.__midnight.runtime.tiger.ready && Math.abs(window.__midnight.runtime.tiger.side)<1.4);
  await shot('reduced-ko');
  assert.ok(await page.evaluate(()=>window.__midnight.runtime.physics.speedKmh<1),'truck stays put through repeated charges');
  await release();await wait(()=>window.__midnight.runtime.tiger.stage==='fly');
  await key('Escape');await wait(()=>window.__midnight.hud.tab==='pause');
  const timer=()=>page.evaluate(()=>window.__midnight.runtime.tiger.timer);
  const t=await timer();await page.waitForTimeout(250);assert.equal(await timer(),t);
  await key('Escape');
  await wait(()=>window.__midnight.runtime.tiger.stage==='chew');
  assert.match(await page.locator('#notice').textContent(),/호랑이/);
  await shot('result-ko');
  await key('r');
  await wait(()=>!window.__midnight.runtime.tigerArt.root.visible);
  await key('Escape');
  await page.click('#tabs [data-tab=options]');
  await page.click('[data-pref=tiger]');
  await key('Escape');await hold();await page.waitForTimeout(2550);
  assert.equal(await page.evaluate(()=>window.__midnight.runtime.tiger.stage),'');
  await release();
  assert.deepEqual(errors,[]);
  console.log('PASS tiger serve + record, cockpit, pause, Korean reduced motion, reset and opt out');
} catch(e){
  await page?.screenshot({path:out+'/issue.png'}).catch(()=>{});
  throw e;
} finally{await browser?.close();await server?.close();}
