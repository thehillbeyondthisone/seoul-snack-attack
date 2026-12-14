// Mobile viewports with browser-synthesized touch events.
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out='_work/midnight-touch';
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,
  cacheDir:out+'/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}});
await server?.listen();
const base=process.env.SNACK_TEST_URL || server.resolvedUrls.local[0].replace(/\/$/,'');
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
  const errors=[];
  page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  const wait=f=>page.waitForFunction(f,null,{timeout:30000});
  const tap=async sel=>{await page.locator(sel).tap({timeout:5000});await page.waitForTimeout(210);};
  const shot=async id=>{await page.screenshot({path:out+'/'+id+'.png'});console.log('Captured',id);};
  const cue=async (name,prompt)=>{
    const controls=page.locator('#touch-controls');
    assert.equal(await controls.getAttribute('data-cue'),name);
    if(!name)return;
    const target=controls.locator('.'+name);
    assert.ok(await target.isVisible(),name+' cue must be visible');
    assert.ok(await target.evaluate(el=>{
      const style=getComputedStyle(el);
      return style.outlineStyle==='solid' && parseFloat(style.outlineWidth)>=2;
    }),name+' cue must highlight the control');
    assert.match(await page.locator('#teaching').innerText(),prompt);
  };
  const reachable=async selector=>{
    const blocked=await page.locator(selector).evaluateAll(nodes=>nodes.filter(el=>{
      const {x,y,width,height}=el.getBoundingClientRect();
      return x<0 || y<0 || x+width>innerWidth || y+height>innerHeight ||
        !el.contains(document.elementFromPoint(x+width/2,y+height/2));
    }).map(el=>el.id||el.className));
    assert.deepEqual(blocked,[]);
  };
  await page.goto(base+'/midnight.html?test');
  await wait(()=>window.__midnight);
  assert.equal(await page.evaluate(()=>window.__midnight.runtime.night.preferences.low),true);
  await shot('portrait-title');
  await tap('#begin');
  await wait(()=>window.__midnight.runtime.stage==='roam');
  await cue('interact',/step out/i);
  await shot('portrait');
  await tap('#tapes');
  await page.locator('.deck-eject').waitFor({state:'visible'});
  await tap('.deck-eject');
  await wait(()=>!window.__midnight.runtime.paused);
  await tap('#minimap');await shot('portrait-map');
  await tap('#menu [data-action=close]');
  await tap('#touch-controls .interact');
  await wait(()=>window.__midnight.runtime.player.mode==='onFoot');
  await cue('drive',/left stick/i);
  assert.ok(await page.locator('#interact').isHidden());
  await shot('foot');
  for(const [width,height] of [[320,568],[568,320]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(250);
    await reachable('#mission,#book,#pause,#tapes,#minimap,#powers button:visible,#touch-controls .touch-action:visible,#touch-controls .touch-stick');
    await shot('foot-'+width);
    await tap('#minimap');
    await reachable('#bigmap,#tabs button,header [data-action=close]');
    await shot('map-'+width);
    await tap('#menu [data-action=close]');
  }
  await page.setViewportSize({width:390,height:844});
  // A touchscreen drag on the rendered pad exercises pointer capture and
  // on-foot movement without setting a pose or invoking an order directly.
  const touch=await page.context().newCDPSession(page);
  const pad=await page.locator('#touch-controls .drive').boundingBox();
  const drag=(type,fraction)=>touch.send('Input.dispatchTouchEvent',{type,
    touchPoints:type==='touchEnd'?[]:[{x:pad.x+pad.width*.5,y:pad.y+pad.height*fraction}]});
  await drag('touchStart',.5);
  try {
    await drag('touchMove',.32);
    await page.locator('#interact').waitFor({state:'visible',timeout:8000});
  } finally {
    await drag('touchEnd');
    await touch.detach();
  }
  await cue('');
  assert.match(await page.locator('#interact').innerText(),/^Collect order$/i);
  await shot('collect');
  await tap('#interact');
  await wait(()=>window.__midnight.runtime.orders.delivery.state==='delivering');
  await cue('interact',/get back in/i);
  await shot('carrying');
  await page.setViewportSize({width:844,height:390});
  await page.waitForTimeout(250);
  await cue('interact',/get back in/i);
  await shot('wide-foot');
  await tap('#touch-controls .interact');
  await wait(()=>window.__midnight.runtime.player.isDriving);
  await cue('');
  assert.ok(await page.evaluate(()=>window.__midnight.runtime.night.run.carried));
  await tap('#bell');
  await wait(()=>window.__midnight.runtime.market.snapshot().flung>0);
  await shot('wide');
  await tap('#pause');await shot('wide-pause');
  assert.deepEqual(errors,[]);
  console.log('PASS portrait and landscape touch, pause, map, exit, walk, collect, re-entry, control highlights and supper bell');
}finally{await browser.close();await server?.close();}
