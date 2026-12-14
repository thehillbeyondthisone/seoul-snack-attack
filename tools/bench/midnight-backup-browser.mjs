// A user-initiated download goes from an English desktop profile to two
// disposable profiles. Only initial fixtures and storage faults are mocked.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
import {Night,KEY,STAMPS} from '../../src/midnight/night.js';
import {RECIPES} from '../../src/midnight/recipes.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out='_work/midnight-backup';
mkdirSync(out,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({
  configFile:false,cacheDir:out+'/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
});
const source=new Night(null);
source.start();
for(const id of Object.keys(RECIPES))source.sample(id);
for(const {id} of STAMPS)source.stamp(id);
Object.assign(source.run,{quality:82.34,job:'level',carried:true,lost:5});
Object.assign(source.run.stats,{sales:15,express:99.92,bowling:6,lead:65.8,lap:116.2,score:1195});
const target=new Night(null);
target.start();target.stamp('fish');
Object.assign(target.preferences,{muted:true,korean:true,low:true,music:.15,wet:true,rabbit:false});
const profile=({run,preferences})=>({run,preferences});
const errors=[];
let browser,page;
try {
  await server?.listen();
  const url=new URL('/midnight.html?test',process.env.SNACK_TEST_URL || server.resolvedUrls.local[0]);
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  const panel=()=>page.locator('[data-backup-panel]');
  const button=id=>page.locator('[data-backup='+id+']');
  const status=()=>page.locator('[data-backup-status]');
  const review=()=>page.locator('[data-backup-review]');
  const ready=()=>page.locator('#title [data-action=begin]').waitFor({state:'visible',timeout:60000});
  const options=()=>page.locator('#title [data-tab=options]').click();
  const shot=id=>page.screenshot({path:out+'/'+id+'.png'});
  const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
  const wait=fn=>page.waitForFunction(fn,null,{timeout:15000});
  const open=async (initial,mobile=false)=>{
    await page?.context().close();
    page=await browser.newPage({acceptDownloads:true,hasTouch:mobile,isMobile:mobile,
      viewport:mobile?{width:390,height:844}:{width:1180,height:720}});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.on('request',r=>{if(r.method()!=='GET'&&r.method()!=='HEAD')errors.push(r.method()+' '+r.url());});
    await page.addInitScript(({key,initial})=>{
      if(initial && localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(initial));
      const write=Storage.prototype.setItem;
      window.qaWrites=0;
      Storage.prototype.setItem=function(k,v){
        if(k===key){
          window.qaWrites++;
          if(window.qaFault==='quota')throw new DOMException('Full','QuotaExceededError');
          if(window.qaFault==='corrupt'){window.qaFault=null;v='{}';}
        }
        return write.call(this,k,v);
      };
    },{key:KEY,initial});
    await page.goto(url.href);
    await ready();await options();
    assert.equal(await panel().count(),1);
  };
  const choose=async (file,touch=false)=>{
    const [picker]=await Promise.all([page.waitForEvent('filechooser'),
      touch?button('import').tap():button('import').press('Enter')]);
    await picker.setFiles(file);
  };
  const preview=async (file,touch=false)=>{
    await choose(file,touch);
    await review().waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>document.activeElement?.dataset.backup),'cancel');
    assert((await review().textContent()).includes(STAMPS.length+'/'+STAMPS.length));
    assert((await review().textContent()).includes('15'));
    assert(await panel().evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert(await button('restore').evaluate(el=>{
      const root=el.closest('#page').getBoundingClientRect(), b=el.getBoundingClientRect();
      return b.bottom<=root.bottom-6 && b.top>=root.top+6;
    }),'confirmation controls visible with room for focus ring');
  };
  const restore=async action=>{
    await Promise.all([page.waitForEvent('domcontentloaded'),action()]);
    await ready();
    const restored=await stored();
    assert.deepEqual(restored.run,source.run);
    assert(await page.evaluate(()=>window.__midnight.runtime.night.complete));
    return restored;
  };

  await open(profile(source));
  const [download]=await Promise.all([page.waitForEvent('download'),button('export').press('Enter')]);
  const bytes=[];
  for await(const chunk of await download.createReadStream())bytes.push(chunk);
  const file={name:download.suggestedFilename(),mimeType:'application/json',buffer:Buffer.concat(bytes)};
  assert.equal(file.name,'midnight-delivery.json');
  const payload=JSON.parse(file.buffer.toString());
  assert.deepEqual(payload,{format:'midnight-delivery',version:1,run:source.run});
  assert.equal(await page.evaluate(()=>window.qaWrites),0);
  await shot('export');
  console.log('PASS user download, complete profile, only shift data',file.buffer.length,'bytes');

  await open(profile(target));
  assert.equal(await button('restore').textContent(),'기록 덮어쓰기');
  for(const broken of ['{',' '.repeat(20000),JSON.stringify({...payload,preferences:{korean:false}})]){
    await choose({...file,buffer:Buffer.from(broken)});
    await wait(()=>document.querySelector('[data-backup-status]').textContent.includes('기존 기록'));
    assert(await review().isHidden());
    assert.equal(await page.evaluate(()=>document.activeElement?.dataset.backup),'import');
    assert.deepEqual(await stored(),profile(target));
  }
  await preview(file);
  await shot('confirm-ko');
  await page.keyboard.press('Enter');
  assert(await review().isHidden());
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.backup),'import');
  await preview(file);
  await page.keyboard.press('Escape');
  await wait(()=>!window.__midnight.hud.tab);
  await options();
  assert(await review().isHidden());
  assert.equal(await page.evaluate(()=>window.qaWrites),0);
  console.log('PASS invalid, oversized and foreign settings rejected, keyboard cancel and Escape write nothing');

  for(const fault of ['quota','corrupt']){
    await preview(file);
    await page.evaluate(f=>window.qaFault=f,fault);
    await button('restore').click();
    await review().waitFor({state:'hidden'});
    assert.match(await status().textContent(),/저장/);
    assert.deepEqual(await stored(),profile(target));
    assert.deepEqual(await page.evaluate(()=>window.__midnight.runtime.night.run),target.run);
  }
  await page.evaluate(()=>window.qaFault=null);
  await preview(file);
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.backup),'restore');
  const loaded=await restore(()=>page.keyboard.press('Enter'));
  assert.deepEqual(loaded.preferences,target.preferences);
  assert.equal(await page.locator('html').getAttribute('lang'),'ko');
  await page.locator('#title [data-action=begin]').click();
  await wait(()=>window.__midnight.runtime.orders.delivery?.state==='delivering');
  assert.equal(await page.evaluate(()=>window.__midnight.runtime.orders.delivery.quality),82.34);
  await page.locator('#play-hud [data-tab=pause]').click();
  await page.locator('#tabs [data-tab=options]').click();
  assert.equal(await panel().count(),0);
  console.log('PASS storage errors roll back, 30/30 restored, receiver preferences intact, title only');

  await open(null,true);
  assert(await button('export').isDisabled());
  const defaults=await page.evaluate(()=>window.__midnight.runtime.night.preferences);
  await preview(file,true);
  await shot('confirm-portrait');
  await button('cancel').tap();
  assert.equal(await stored(),null);
  await page.setViewportSize({width:844,height:390});
  await preview(file,true);
  await shot('confirm-landscape');
  const mobile=await restore(()=>button('restore').tap());
  assert.deepEqual(mobile.preferences,defaults);
  assert.deepEqual(errors,[]);
  console.log('PASS touch import, new profile, portrait and landscape');
}catch(error){
  console.error(errors);
  await page?.screenshot({path:out+'/failure.png'}).catch(()=>{});
  throw error;
}finally{
  await browser?.close();await server?.close();
}
