// Stage the courier at the two courts, then operate the live gear and bowl
// with keyboard controls. Alternate camera angles last for a single capture.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir='_work/midnight-gear-pose';
mkdirSync(dir,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:dir+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,watch:null,hmr:false}});
let browser;
try {
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,
    args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:960,height:540}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const wait=fn=>page.waitForFunction(fn,null,{timeout:30000});
  const key=k=>page.keyboard.press(k);
  const url=new URL('midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__midnight,null,{timeout:75000});
  await page.locator('#begin').click();
  await wait(()=>window.__midnight.runtime.stage==='roam');
  await page.evaluate(()=>{
    const r=window.r=window.__midnight.runtime;
    const {player,scene,camera,activities,renderer,bowl}=r;
    const {toss}=activities.layout;
    window.flag=scene.getObjectByName('Harbor toss · taegeuk');
    window.pad=scene.getObjectByName('Harbor toss · footprints');
    if(flag.visible || pad.visible)throw Error('court markings in driving view');
    window.stageCourt=bowling=>{
      player._setMode('onFoot');player.state='idle';
      player.position.copy(bowling?bowl.start:toss.launch);
      player.heading=bowling?bowl.heading:Math.atan2(toss.direction.x,toss.direction.z);
      player.grounded=true;player.velocity.set(0,0,0);
      r.resumeRoaming();
    };
    stageCourt(false);
    window.inspectPose=(x,y,z,h=1)=>{
      const p=player.position,prev=camera.position.clone(),q=camera.quaternion.clone();
      if(x!=null) {
        camera.position.copy(p);
        camera.position.x+=z*Math.sin(player.heading)-x*Math.cos(player.heading);
        camera.position.z+=z*Math.cos(player.heading)+x*Math.sin(player.heading);
        camera.position.y+=y;
        camera.lookAt(p.x,p.y+h,p.z);camera.updateMatrixWorld();
      }
      renderer.render(scene,camera);
      const image=renderer.domElement.toDataURL('image/png');
      camera.position.copy(prev);camera.quaternion.copy(q);camera.updateMatrixWorld();
      return image;
    };
  });
  async function capture(id,...args){
    const image=await page.evaluate(args=>inspectPose(...args),args);
    writeFileSync(dir+'/'+id+'.png',Buffer.from(image.split(',')[1],'base64'));
  }
  await wait(()=>r.player.grounded && flag.visible && pad.visible);
  await key('3');await wait(()=>r.gear.tow.model.visible);
  await capture('reel',-2,1.45,1.9);
  await key('j');await wait(()=>r.gear.tow.rope.visible);
  await capture('line',-2.8,1.36,1.37);
  await key('l');await wait(()=>!r.gear.tow.rope.visible);
  await key('1');await key('h');
  await wait(()=>r.player.heldProp && r.activities.world.getPose(r.player.heldProp).speed<.09);
  await capture('carry',-2,1.4,.68);
  await capture('rear');
  assert.ok(await page.evaluate(()=>{
    const target=flag.position.clone();target.y+=.54;
    const head=target.clone().copy(r.player.position);head.y+=1.9;
    return target.project(r.camera).y>head.project(r.camera).y+.09;
  }),'target visible above helmet');
  await key('h');await wait(()=>r.activities.snapshot().landings===1);
  await capture('goal');
  await key('2');await page.keyboard.down('j');await key('Space');
  await wait(()=>r.gear.umbrella.open);
  await capture('umbrella',-1.45,1.6,2.2,1.33);
  await page.keyboard.up('j');
  await wait(()=>r.player.grounded && !r.gear.umbrella.open);
  await page.evaluate(()=>stageCourt(true));
  await wait(()=>r.bowl.snapshot().ready && !flag.visible && !pad.visible);
  await page.keyboard.down('q');
  await wait(()=>r.bowl.snapshot().aiming && r.player.group.getObjectByName('armR').rotation.x>.93);
  await capture('windup');
  await page.keyboard.up('q');
  await wait(()=>r.bowl.snapshot().state==='rolling' && r.player.group.getObjectByName('armR').rotation.x< -1);
  await capture('release');
  await wait(()=>r.bowl.snapshot().state!=='rolling');
  assert.equal(await page.evaluate(()=>r.bowl.snapshot().throws),1);
  await key('r');await wait(()=>r.player.isDriving && !r.gear.tow.model.visible);
  assert.deepEqual(errors,[]);
  console.log('PASS live gear poses, toss, target visibility, bowling release and driving reset');
} finally {
  await browser?.close();
  await server?.close();
}
