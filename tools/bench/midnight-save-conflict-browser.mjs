// Two tabs in one disposable profile. Use the real start, options, file
// picker, reload, navigation and storage events (no mocked save methods).
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
import {Night,KEY} from '../../src/midnight/night.js';
import {encodeBackup,readBackup} from '../../src/midnight/backup.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out='_work/midnight-save-conflict';
mkdirSync(out,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({
  configFile:false,cacheDir:out+'/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
});
const errors=[];
let browser,a,b;
const begin=p=>p.locator('#title [data-action=begin]');
const ready=p=>begin(p).waitFor({state:'visible',timeout:60000});
const saved=p=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
const shot=(p,id)=>p.screenshot({path:out+'/'+id+'.png'});
const modal=p=>p.locator('#save-conflict:modal');
const changed=async p=>{
  await modal(p).waitFor({state:'visible',timeout:10000});
  await p.waitForFunction(()=>{
    const {night,paused,radio:{music:m}}=window.__midnight.runtime;
    return night.stale && !night.canSave && paused && !m.wantPlaying && m.audio.paused &&
      (!m.ctx || m.ctx.state==='suspended');
  },null,{timeout:5000});
  assert(await modal(p).evaluate(el=>el.contains(document.activeElement) && el.scrollWidth<=el.clientWidth+1));
  await p.keyboard.press('Escape');
  assert(await modal(p).isVisible());
};
const reload=async(p,button='[data-save-reload]')=>{
  await Promise.all([p.waitForEvent('domcontentloaded'),p.locator(button).click()]);
  await ready(p);
  assert.equal(await modal(p).count(),0);
  assert(!await p.evaluate(()=>window.__midnight.runtime.night.stale));
};
const copy=async p=>{
  const [file]=await Promise.all([p.waitForEvent('download'),p.locator('[data-save-copy]').press('Enter')]);
  assert.equal(file.suggestedFilename(),'midnight-delivery.json');
  const bytes=[];
  for await(const chunk of await file.createReadStream())bytes.push(chunk);
  return readBackup(Buffer.concat(bytes).toString()).run;
};
const preview=async(p,night)=>{
  await p.locator('#title [data-tab=options]').click();
  const [picker]=await Promise.all([p.waitForEvent('filechooser'),p.locator('[data-backup=import]').click()]);
  await picker.setFiles({name:'shift.json',mimeType:'application/json',buffer:Buffer.from(encodeBackup(night))});
  await p.locator('[data-backup=restore]').waitFor();
};

try {
  await server?.listen();
  const url=new URL('/midnight.html?test',process.env.SNACK_TEST_URL || server.resolvedUrls.local[0]);
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  const context=await browser.newContext({acceptDownloads:true,viewport:{width:1180,height:720}});
  const open=async()=>{
    const p=await context.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await p.goto(url.href);
    await ready(p);
    return p;
  };
  a=await open();
  b=await open();
  await b.evaluate(key=>{
    sessionStorage.setItem(key,'local to B');
    localStorage.setItem('unrelated','discard');
  },KEY);
  assert.equal(await saved(a),null);
  assert.equal(await modal(a).count(),0);
  await begin(b).click();
  await changed(a);
  assert.equal(await a.locator('[data-save-copy]').count(),0);
  await b.waitForFunction(()=>!window.__midnight.runtime.radio.music.audio.paused);
  await b.keyboard.down('KeyQ');
  await b.waitForFunction(()=>window.__midnight.runtime.market.snapshot().charge>.7);
  await b.keyboard.up('KeyQ');
  await b.waitForFunction(()=>window.__midnight.runtime.night.has('fling'));
  await reload(a);
  assert.deepEqual(await a.evaluate(()=>window.__midnight.runtime.night.run),(await saved(b)).run);
  console.log('PASS fresh title, unrelated storage, other tab starts real shift, explicit reload');

  const before=await saved(b);
  await a.locator('#title [data-action=language]').click();
  await changed(b);
  const latest=await saved(a);
  assert(latest.preferences.korean);
  assert.deepEqual(latest.run,before.run);
  await shot(b,'en');
  const frame=()=>b.evaluate(()=>window.__midnight.runtime.renderer.info.render.frame);
  const frozen=await frame();
  await b.keyboard.press('KeyP');
  await b.keyboard.press('KeyW');
  await b.keyboard.press('Space');
  await b.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  assert.deepEqual(await copy(b),before.run);
  assert.equal(await frame(),frozen);
  assert(await b.evaluate(()=>{
    const {input,radio}=window.__midnight.runtime;
    return !input.keys.size && !radio.deck.isOpen() && !radio.music.wantPlaying && radio.music.audio.paused;
  }));
  await b.goto('about:blank');
  assert.deepEqual(await saved(a),latest);
  console.log('PASS stale gameplay, music and frames frozen, export, old gameplay pagehide preserves settings');

  await b.setViewportSize({width:390,height:810});
  await b.goto(url.href);await ready(b);
  const incoming=new Night(null);
  incoming.start();incoming.stamp('fish');incoming.run.paint='fish';
  await preview(b,incoming);
  incoming.stamp('milk');
  await preview(a,incoming);
  await reload(a,'[data-backup=restore]');
  await changed(b);
  assert.equal(await b.locator('html').getAttribute('lang'),'ko');
  assert.match(await modal(b).innerText(),/다른 탭/);
  await shot(b,'ko');
  assert.deepEqual(await copy(b),before.run);
  // Even a pending callback from the old confirmation must not commit.
  await b.evaluate(()=>document.querySelector('[data-backup=restore]').click());
  await reload(b);
  const restored=await saved(a);
  assert.deepEqual(restored,{run:incoming.run,preferences:latest.preferences});
  assert.deepEqual(await b.evaluate(()=>window.__midnight.runtime.night.run),incoming.run);
  console.log('PASS stale Korean title, simultaneous preview, real restore, stale export and title reload preserve new paint');

  await b.evaluate(()=>localStorage.clear());
  await changed(a);
  assert.match(await modal(a).textContent(),/삭제/);
  assert.deepEqual(await copy(a),incoming.run);
  // A write in the same document does not trigger its own storage event.
  // Simulate a return from the back/forward cache with events missed.
  await b.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  await changed(b);
  await a.goto('about:blank');
  assert.equal(await saved(b),null);
  await reload(b);
  assert.equal(await saved(b),null);
  assert.equal(await b.evaluate(()=>window.__midnight.runtime.night.run.started),false);
  assert.deepEqual(errors,[]);
  console.log('PASS external clear and pageshow recheck, no resurrection after stale pagehide');
} catch(error) {
  console.error(errors);
  await a?.screenshot({path:out+'/failure-a.png'}).catch(()=>{});
  await b?.screenshot({path:out+'/failure-b.png'}).catch(()=>{});
  throw error;
} finally {
  await browser?.close();await server?.close();
}
