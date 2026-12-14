// Exercise the actual frozen game and inspect the downloaded pixels. WebGL
// has preserveDrawingBuffer disabled just as it does in the release.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { createServer } from 'vite';

const { chromium }=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dir='_work/midnight-photo';
mkdirSync(dir,{recursive:true});
const server=await createServer({ configFile:false, cacheDir:dir+'/vite', optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null} });
let browser;
try {
  await server.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome',headless:true,
    args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1280,height:720},acceptDownloads:true});
  const issues=[], downloads=[];
  page.on('pageerror',e=>issues.push(e.message));
  page.on('response',r=>{if(r.status()>=400) issues.push(r.url());});
  page.on('console',m=>{if(m.type()==='error') issues.push(m.text());});
  page.on('download',d=>downloads.push(d.suggestedFilename()));
  page.setDefaultTimeout(30000);
  const key=code=>page.keyboard.press(code);
  const shot=id=>page.screenshot({path:dir+'/'+id+'.png'});
  const wait=fn=>page.waitForFunction(fn,null,{timeout:45000});
  const control=id=>page.locator('[data-shot="'+id+'"]');
  const frozen=()=>page.evaluate(()=>{
    const {physics,night,market,player}=window.__midnight.runtime;
    return [physics.position.toArray(),physics.quaternion.toArray(),player.activePosition.toArray(),night.run,market.snapshot()];
  });
  const pose=()=>page.evaluate(()=>{
    const {camera,truck,interior}=window.__midnight.runtime;
    return [camera.position.toArray(),camera.quaternion.toArray(),camera.fov,camera.zoom,truck.body.visible,interior.group.visible];
  });
  async function capture(id,trigger) {
    const [file]=await Promise.all([page.waitForEvent('download'),trigger()]);
    assert.match(file.suggestedFilename(),/^Mokpo-.*\.png$/);
    const path=dir+'/'+id+'.png';
    await file.saveAs(path);
    const image=PNG.sync.read(readFileSync(path));
    const size=await page.evaluate(()=>{
      const c=window.__midnight.runtime.renderer.domElement; return [c.width,c.height];
    });
    assert.deepEqual([image.width,image.height],size);
    const colors=new Set();
    for(let i=Math.floor(image.height*.16);i<image.height*.8;i+=8) {
      for(let j=20;j<image.width-20;j+=8) colors.add(image.data.readUInt32LE(4*(i*image.width+j)));
    }
    assert.ok(colors.size>500,'PNG contains the rendered game');
    return image;
  }
  await page.addInitScript(()=>{
    const pad=window.testPad={mapping:'standard',id:'Photo controller',index:0,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  });
  const tap=i=>page.evaluate(async i=>{
    const frame=()=>new Promise(requestAnimationFrame);
    const b=window.testPad.buttons[i];
    b.value=1;b.pressed=true;await frame();await frame();
    b.value=0;b.pressed=false;await frame();await frame();
  },i);
  await page.goto((process.env.PHOTO_ORIGIN || server.resolvedUrls.local[0])+'midnight.html?test');
  await wait(()=>window.__midnight?.runtime.photo);
  await page.locator('#begin').click();
  await wait(()=>window.__midnight.runtime.stage==='roam');
  await key('Escape');
  await wait(()=>window.__midnight.hud.tab==='pause');
  const initial=await pose(), state=await frozen();
  await page.locator('[data-action="photo"]').click();
  await wait(()=>window.__midnight.runtime.photo.active && window.__midnight.runtime.paused);
  await shot('desktop');
  const start=await pose();
  assert.notDeepEqual(start,initial);
  assert.equal(downloads.length,0);
  const plain=await capture('truck',()=>control('save').click());
  await key('f');
  await wait(()=>document.querySelector('[data-shot="frame"]').getAttribute('aria-pressed')==='true');
  const framed=await capture('postcard',()=>key('Space'));
  assert.deepEqual([...framed.data.subarray(-4)],[255,241,211,255]);
  assert.notDeepEqual(plain.data.subarray(-4),framed.data.subarray(-4));
  await page.mouse.move(430,335); await page.mouse.down(); await page.mouse.move(735,465,{steps:5}); await page.mouse.up();
  await page.mouse.wheel(0,-160);
  await wait(()=>document.querySelector('.photo-tools span').textContent!=='1.0×');
  assert.notDeepEqual((await pose())[0],start[0]);
  await shot('orbit');
  await tap(3);
  assert.deepEqual(await pose(),start);
  await tap(2);
  assert.equal(await control('frame').getAttribute('aria-pressed'),'false');
  await page.evaluate(()=>{window.testPad.axes[2]=.8;window.testPad.buttons[7].value=.6;});
  await wait(()=>document.querySelector('.photo-tools span').textContent!=='1.0×');
  await page.evaluate(()=>{window.testPad.axes[2]=0;window.testPad.buttons[7].value=0;});
  assert.notDeepEqual((await pose())[0],start[0]);
  await capture('pad',()=>tap(0));
  assert.deepEqual(await frozen(),state);
  await tap(1);
  await wait(()=>!window.__midnight.runtime.photo.active && window.__midnight.hud.tab==='pause');
  assert.deepEqual(await pose(),initial);
  await key('Escape');
  await wait(()=>!window.__midnight.runtime.paused);
  await key('c');
  await wait(()=>window.__midnight.runtime.cockpit);
  await key('Escape');
  await wait(()=>window.__midnight.hud.tab==='pause');
  const cab=await pose();
  await page.locator('[data-action="photo"]').click();
  await wait(()=>window.__midnight.runtime.photo.active);
  assert.deepEqual((await pose()).slice(-2),[true,false]);
  await key('Escape');
  assert.deepEqual(await pose(),cab);
  await key('Escape');
  await wait(()=>!window.__midnight.runtime.paused);
  await key('f');
  await wait(()=>window.__midnight.runtime.player.mode==='onFoot');
  await key('o');
  await wait(()=>window.__midnight.runtime.photo.active);
  await capture('bori',()=>control('save').click());
  // In the shop doorway, sweep the lens around Bori and toward the ground.
  // Check both radial clearance and the head-to-camera line of sight.
  for(let i=0;i<5;i++) {
    await page.mouse.move(800,365); await page.mouse.down();
    await page.mouse.move(420,i===0?180:365); await page.mouse.up();
    const clear=await page.evaluate(async()=>{
      await new Promise(requestAnimationFrame);
      const {player,camera,world}=window.__midnight.runtime;
      const center=player.activePosition;
      center.y+=1.02;
      const offset=camera.position.clone().sub(center), range=offset.length();
      return range>1 && !world.raycast(center,offset.normalize(),range);
    });
    assert.ok(clear,'lens remains in front of the wall or terrain');
  }
  await key('r');
  await page.setViewportSize({width:390,height:844});
  await control('frame').click();
  await shot('portrait');
  const fit=await page.evaluate(()=>{
    const b=document.querySelector('.photo-tools').getBoundingClientRect();
    return b.left>=0 && b.right<=innerWidth && b.bottom<innerHeight;
  });
  assert.ok(fit,'portrait controls stay in bounds');
  const touch=await page.context().newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  for (const [type,x] of [['touchStart',260],['touchMove',320],['touchEnd',0]]) {
    await touch.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x:115,y:342},{x,y:362}]:[]});
  }
  await wait(()=>document.querySelector('.photo-tools span').textContent!=='1.0×');
  await capture('phone',()=>control('save').click());
  await control('close').click();
  await wait(()=>!window.__midnight.runtime.photo.active && window.__midnight.hud.tab==='pause');
  await page.setViewportSize({width:1280,height:720});
  await page.locator('#tabs [data-tab="options"]').click();
  await page.locator('#page [data-action="language"]').click();
  await wait(()=>document.documentElement.lang==='ko');
  await key('Escape'); await wait(()=>!window.__midnight.runtime.paused);
  await key('f'); await wait(()=>window.__midnight.runtime.player.isDriving);
  await page.keyboard.down('q');
  await wait(()=>window.__midnight.runtime.market.snapshot().charge>.72);
  await page.keyboard.up('q');
  await wait(()=>window.__midnight.runtime.market.snapshot().flung>0);
  await key('o'); await wait(()=>window.__midnight.runtime.photo.active);
  const burst=await frozen();
  assert.ok(burst.at(-1).awake>0);
  assert.equal(await control('frame').textContent(),'엽서');
  await page.keyboard.down('Minus');
  await wait(()=>parseFloat(document.querySelector('.photo-tools span').textContent)<.7);
  await page.keyboard.up('Minus');
  await shot('korean');
  await capture('chaos',()=>key('Space'));
  assert.deepEqual(await frozen(),burst);
  await key('Escape');
  assert.equal(downloads.length,6);
  assert.deepEqual(issues,[]);
  console.log('PASS frozen truck, Bori, cockpit restoration, collision, orbit, wheel, pinch, controller, Korean, food burst, postcard and',downloads.length,'requested PNGs');
} finally {
  await browser?.close();
  await server.close();
}
