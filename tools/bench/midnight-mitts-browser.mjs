// Drive the actual rack with a standard controller. Inspect the palm from
// inside the cab, down at the rim and in both directions at full steering lock.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out = '_work/midnight-mitts';
mkdirSync(out,{recursive:true});
const server = process.env.SNACK_TEST_URL ? null : await createServer({
  configFile:false, cacheDir:out+'/vite', optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1', port:0, hmr:false, watch:null}
});
let browser;
try {
  await server?.listen();
  browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome',headless:true,
    args:['--enable-unsafe-swiftshader']});
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{ if (m.type()==='error') errors.push(m.text()); });
  await page.addInitScript(()=>{
    const pad=window.pad={mapping:'standard',id:'Seat test',index:0,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  });
  const url = new URL('/midnight.html?test',process.env.SNACK_TEST_URL || server.resolvedUrls.local[0]);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__midnight,null,{timeout:60000});
  await page.locator('#begin').click();
  const visible=()=>page.evaluate(()=>{
    const {interior}=window.__midnight.runtime;
    return interior.group.getObjectByName('Bori · steering')?.visible;
  });
  const axis=(index,value)=>page.evaluate(([i,v])=>{ window.pad.axes[i]=v; },[index,value]);
  const rendered=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const capture=async name=>{
    const {data,angle,hands}=await page.evaluate(()=>{
      const {scene,camera,renderer,physics,interior,player} = window.__midnight.runtime;
      renderer.render(scene,camera);
      const wheel=interior.group.getObjectByName('steering_wheel');
      const hands=['L','R'].map(side=>{
        const mitt=wheel.getObjectByName('driver-mitt'+side);
        const original=player.group.getObjectByName('mitt'+side);
        const palm=mitt.position.clone().set(0,-.227,.032).applyMatrix4(mitt.matrixWorld);
        const rim=wheel.worldToLocal(palm.clone());
        const screen=palm.project(camera);
        return {radius:Math.hypot(rim.x,rim.z), height:rim.y, x:screen.x,y:screen.y,
          shared:mitt!==original && mitt.geometry===original.geometry && mitt.material!==original.material &&
            mitt.material.color.equals(original.material.color) && mitt.material.map===original.material.map &&
            mitt.material.customProgramCacheKey()!==original.material.customProgramCacheKey()};
      });
      return {data:renderer.domElement.toDataURL('image/png'),angle:physics.steerAngle,hands};
    });
    writeFileSync(out+'/'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
    console.log(name,+angle.toFixed(3),hands.map(h=>[+h.x.toFixed(3),+h.y.toFixed(3)]));
    for (const h of hands) {
      assert.ok(h.shared,'reuse courier geometry and colors while isolating the cutaway shader');
      assert.ok(Math.abs(h.radius-.185)<.0001 && Math.abs(h.height)<.012,'palm on the live rim');
    }
    assert.ok(hands[0].x<0 && hands[1].x>0,'arms stay on their own sides');
    return hands;
  };
  assert.equal(await visible(),false,'hidden in chase view');
  await page.keyboard.press('c');
  await page.waitForFunction(()=>window.__midnight.runtime.cockpit);
  await page.waitForFunction(()=>window.__midnight.runtime.interior.dome.intensity>1.5);
  assert.equal(await visible(),true);
  await page.screenshot({path:out+'/hud.png'});
  const center=await capture('center');
  await axis(0,-1);
  await page.waitForFunction(()=>window.__midnight.runtime.physics.steerAngle>.58);
  const left=await capture('left');
  await axis(0,1);
  await page.waitForFunction(()=>window.__midnight.runtime.physics.steerAngle<-.58);
  const right=await capture('right');
  await axis(3,1);
  await page.waitForFunction(()=>{
    const {camera,physics}=window.__midnight.runtime;
    const view=camera.getWorldDirection(camera.position.clone()).applyQuaternion(physics.quaternion.clone().invert());
    return view.y<-.55;
  });
  await capture('look-down-right');
  await axis(0,0);
  await page.waitForFunction(()=>Math.abs(window.__midnight.runtime.physics.steerAngle)<.001);
  await capture('look-down');
  await axis(2,.6);
  await page.waitForFunction(()=>{
    const {camera,physics}=window.__midnight.runtime;
    const view=camera.getWorldDirection(camera.position.clone()).applyQuaternion(physics.quaternion.clone().invert());
    return view.x<-.58;
  });
  await page.screenshot({path:out+'/side.png'});
  await axis(2,0);
  await axis(3,0);
  await page.keyboard.press('o');
  await page.waitForFunction(()=>window.__midnight.runtime.photo.active);
  await rendered();
  assert.equal(await visible(),false,'hidden in photo mode');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!window.__midnight.runtime.photo.active);
  await rendered();
  assert.equal(await visible(),true,'restored with cockpit');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!window.__midnight.runtime.paused);
  await page.keyboard.press('c');
  await page.waitForFunction(()=>!window.__midnight.runtime.cockpit);
  assert.equal(await visible(),false,'hidden after returning to chase');
  assert.ok(left[0].y<center[0].y && right[0].y>center[0].y,'left hand follows steering');
  assert.ok(right[1].y<center[1].y && left[1].y>center[1].y,'right hand follows steering');
  assert.deepEqual(errors,[]);
  console.log('PASS  Two palms on the rim at lock and centre, photo and chase visibility');
} finally {
  await browser?.close();
  await server?.close();
}
