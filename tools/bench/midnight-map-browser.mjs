import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dir='_work/midnight-map';
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:dir+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,hmr:false,watch:null}});
await server?.listen();
const base=process.env.SNACK_TEST_URL || server.resolvedUrls.local[0].replace(/\/$/,'');
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try {
  for(const touch of [false,true]){
    const page=await browser.newPage({hasTouch:touch,viewport:touch?{width:390,height:844}:{width:1280,height:720}});
    const errors=[];
    page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
    const shot=async id=>page.screenshot({path:dir+'/'+id+'.png'});
    const pin=()=>page.evaluate(()=>window.__midnight.hud.guide.pinned?.id);
    await page.goto(base+'/midnight.html?test');
    await page.locator('#begin').waitFor();
    if(touch)await page.locator('#title-choices [data-action=language]').tap();
    await page.locator('#begin').click();
    await page.waitForFunction(()=>window.__midnight.runtime.stage==='roam');
    await page.waitForTimeout(500);
    await shot(touch?'ko-street':'street');
    const chart=page.locator('#bigmap');
    async function open(){
      if(touch)await page.locator('#minimap').tap();
      else await page.keyboard.press('m');
      await chart.waitFor();
      await chart.scrollIntoViewIfNeeded();
    }
    await open();
    const tickets=page.locator('.places .detours [data-pin]');
    const layout=await tickets.evaluateAll(items=>items.map(el=>{
      const box=el.getBoundingClientRect(),page=el.closest('#page').getBoundingClientRect();
      return {id:el.dataset.pin,row:box.top,visible:box.top>=page.top && box.bottom<=page.bottom &&
        box.left>=page.left && box.right<=page.right && !!el.querySelector('svg')};
    }));
    assert.deepEqual(layout.map(t=>t.id),['shoal','bus','sauna']);
    assert.ok(layout.every(t=>t.visible && t.row===layout[0].row),JSON.stringify(layout));
    await shot(touch?'ko-tickets':'tickets');
    if(!touch){
      await page.locator('[data-pin="fish"]').hover();
      assert.match(await page.locator('.map-stop').textContent(),/Bungeoppang FM\s+·\s+[0-9]+ m/);
      assert.equal(await pin(),undefined);
      await shot('hover');
      await page.locator('[data-pin="bowl"]').focus();
      assert.match(await page.locator('.map-stop').textContent(),/Crate Club/);
      await page.keyboard.press('Escape');
      await chart.waitFor({state:'hidden'});
      assert.equal(await pin(),undefined);
      await open();
    }else await shot('ko-chart');
    const points=await chart.evaluate(el=>window.__midnight.hud.guide.draw(el,true).markers);
    assert.equal(points.length,11);
    assert.ok(points.some(mark=>mark.id==='galchi'));
    assert.ok(points.some(mark=>mark.id==='sauna'));
    assert.ok(points.some(mark=>mark.id==='shoal'));
    for(const [i,mark] of points.entries()){
      if(i)await open();
      const box=await chart.boundingBox();
      const x=box.x+box.width*mark.x/660, y=box.y+box.height*mark.y/660;
      if(touch)await page.touchscreen.tap(x,y);
      else{
        await page.mouse.move(x,y);
        assert.equal(await page.locator('.places .preview').getAttribute('data-pin'),mark.id);
        await page.mouse.click(x,y);
      }
      await chart.waitFor({state:'hidden',timeout:2000});
      assert.equal(await pin(),mark.id);
    }
    await open();
    await page.locator('[data-pin=bus]').click();
    assert.equal(await pin(),'bus');
    await open();
    await page.locator('[data-action="clear"]').click();
    assert.equal(await pin(),undefined);
    const hud=page.locator('#play-hud');
    if(!touch){
      await page.keyboard.press('u');
      await hud.waitFor({state:'hidden'});
      await page.keyboard.press('c');
      await page.waitForFunction(()=>window.__midnight.runtime.cockpit);
      await shot('cab');
      await page.keyboard.down('q');
      await page.waitForFunction(()=>window.__midnight.runtime.market.snapshot().charge>.6);
      await page.keyboard.up('q');
      await page.waitForFunction(()=>window.__midnight.runtime.night.has('fling'));
      await page.keyboard.down('w');
      await page.waitForFunction(()=>window.__midnight.runtime.physics.speedKmh>7);
      await page.keyboard.up('w');
      assert.ok(await hud.isHidden());
      await page.keyboard.press('u');
      await hud.waitFor();
      await page.keyboard.press('Escape');
      await page.locator('[data-action=clean]').click();
      await hud.waitFor({state:'hidden'});
      await page.keyboard.press('Escape');
      await page.locator('#menu').waitFor();
      await page.keyboard.press('Escape');
      await hud.waitFor();
      console.log('PASS clean view, live bell, cockpit, drive and pause restore');
    }else{
      await page.keyboard.press('u');
      await page.waitForTimeout(200);
      assert.ok(await hud.isVisible());
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',touch?'touch ko':'mouse and keyboard en','map previews, 6 singers, 2 shops, tidal flats, sauna, market and clear');
    await page.close();
  }
}finally{await browser.close();await server?.close();}
