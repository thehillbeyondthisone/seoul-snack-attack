// Check rear and return using controls only. Test the orbit at frame rates
// above and below the display rate independently of the browser's refresh.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import {createServer} from 'vite';
import * as THREE from 'three';
import {roadCamera} from '../../src/midnight/road-camera.js';

for(const hz of [14,30,60,144]){
  const dt=1/hz, zero={x:0,y:0};
  const prefs={angle:1,center:true,invert:false,sensitivity:1};
  const physics={quaternion:new THREE.Quaternion(),position:new THREE.Vector3(),
    speedKmh:0,params:{cameraDist:7.5,cameraHeight:3.6,cameraLookUp:1.8},velocity:new THREE.Vector3(),latG:0};
  const camera=new THREE.PerspectiveCamera();
  const r=roadCamera({camera,physics,prefs});
  r.chase.orbitYaw=-Math.PI*7;
  r.chase.orbitPitch=.45;
  for(let j=0;j<hz*2;j++)r.frame(dt,zero);
  assert.equal(r.chase.orbitYaw,-Math.PI*7,'parked camera stays put');
  physics.speedKmh=50;
  for(let j=0;j<hz*4;j++){
    r.frame(dt,zero);
    assert.ok(camera.position.distanceTo(physics.position)>4.65,'camera avoids truck on full turn');
  }
  assert.ok(Math.abs(r.chase.orbitYaw)<.001 && r.chase.orbitPitch<.001);
  prefs.center=false;
  r.frame(dt,{x:-450,y:170});
  for(let j=0;j<hz*4;j++)r.frame(dt,zero);
  assert.ok(r.chase.orbitYaw>1 && r.chase.orbitPitch>.31,'opt-out respected');
}

const out='_work/midnight-camera';
mkdirSync(out,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:out+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,watch:null,hmr:false}});
let browser;
try{
  await server?.listen();
  const url=new URL('/midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]);
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const wait=fn=>page.waitForFunction(fn,null,{timeout:14000});
  const shot=id=>page.screenshot({path:out+'/'+id+'.png'});
  const key=k=>page.keyboard.press(k);
  await page.addInitScript(()=>{
    const pad=window.pad={mapping:'standard',index:0,id:'Camera controls',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
    window.facing=()=>{
      const {camera,physics}=window.__midnight.runtime;
      return camera.getWorldDirection(camera.position.clone()).applyQuaternion(physics.quaternion.clone().invert());
    };
  });
  await page.goto(url.href);
  await page.click('#title [data-tab=options]');
  await page.click('[data-pref=invert]');
  await page.focus('[data-pref=sensitivity]');
  await key('End');
  await wait(()=>window.__midnight.runtime.night.preferences.sensitivity===2);
  await page.reload();
  await page.click('#begin');
  await wait(()=>window.__midnight.runtime.stage==='roam' && window.facing().z>.8);
  const {sensitivity,invert}=await page.evaluate(()=>window.__midnight.runtime.night.preferences);
  assert.equal(sensitivity,2);assert.equal(invert,true);
  await page.evaluate(()=>{pad.axes[2]=1;});
  await wait(()=>Math.abs(window.facing().x)>.78);
  await page.evaluate(()=>{pad.axes[2]=0;});
  await page.keyboard.down('Shift');
  await wait(()=>window.__midnight.runtime.rear && window.facing().z<-.8);
  await shot('rear');
  await page.keyboard.up('Shift');
  await wait(()=>!window.__midnight.runtime.rear && window.facing().z>.8);
  await key('c');
  await wait(()=>window.__midnight.runtime.cockpit);
  await page.evaluate(()=>{pad.axes[3]=1;});
  await wait(()=>window.facing().y>.45);
  await page.evaluate(()=>{pad.axes[3]=0;pad.buttons[11]={pressed:true,value:1};});
  await wait(()=>window.__midnight.runtime.rear && !window.__midnight.runtime.interior.group.visible);
  await key('q');
  await shot('cab-rear');
  await page.evaluate(()=>{pad.buttons[11]={pressed:false,value:0};});
  await wait(()=>window.__midnight.runtime.cockpit && window.__midnight.runtime.interior.group.visible && window.facing().z>.96);
  await shot('cab-restored');
  await page.keyboard.down('Shift');
  await wait(()=>window.__midnight.runtime.rear);
  await key('Escape');
  await wait(()=>window.__midnight.runtime.paused && !window.__midnight.runtime.rear && window.__midnight.runtime.cockpit);
  await page.keyboard.up('Shift');await key('Escape');
  await wait(()=>!window.__midnight.runtime.paused);
  await key('f');await wait(()=>window.__midnight.runtime.player.mode==='onFoot');
  await page.keyboard.down('Shift');await page.keyboard.down('w');
  await wait(()=>window.__midnight.runtime.player.state==='sprint');
  assert.equal(await page.evaluate(()=>window.__midnight.runtime.rear),false);
  await page.keyboard.up('Shift');await page.keyboard.up('w');
  assert.deepEqual(errors,[]);
  console.log('PASS 14–144 Hz recenter, multi-turn orbit, persisted sensitivity and invert, rear glance from both cameras, controller, pause and sprint');
}finally{await browser?.close();await server?.close();}
