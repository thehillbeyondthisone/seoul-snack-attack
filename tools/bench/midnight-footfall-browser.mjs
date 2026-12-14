// Two starting placements. Carry, walking, sprinting, jump, dive and get-up
// all use the live keyboard path. A final paused shot checks a cross-slope.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir='_work/midnight-footfall';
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
  const wait=fn=>page.waitForFunction(fn,null,{timeout:18000});
  const key=k=>page.keyboard.press(k);
  const url=new URL('midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__midnight,null,{timeout:75000});
  await page.locator('#begin').click();
  await wait(()=>window.__midnight.runtime.stage==='roam');
  await page.evaluate(async()=>{
    const r=window.r=window.__midnight.runtime;
    const {scene,camera,activities,renderer,world,bori}=r;
    const p=window.p=r.player;
    const {toss}=activities.layout;
    const {districtPoint}=await import('/src/world/rural-valley.js');
    window.startAt=road=>{
      const q=world.index.points;
      const facing=road?q[22].clone().sub(q[29]):toss.direction;
      p._setMode('onFoot');p.state='idle';
      p.position.copy(road?q[29]:toss.launch);
      p.heading=Math.atan2(facing.x,facing.z);
      p.grounded=true;p.velocity.set(0,0,0);
      r.resumeRoaming();
    };
    window.slope=()=>{
      window.__midnight.hud.open('pause');
      const pos=districtPoint(world.districts[0],-13,12);
      p.position.copy(world.findGround(pos.x,pos.z).point);
      p.heading=p.group.rotation.y=Math.PI/2;
      p.group.position.copy(p.position);
      p.grounded=true;p.state='idle';p.velocity.set(0,0,0);p.turnRate=0;
      for(let i=0;i<80;i++){
        bori.update(0,r.gear);
        p.updateVisual(1/60);r.footfall(1/60);
      }
    };
    window.inspect=(x,y,z,h)=>{
      const v=p.position,prev=camera.position.clone(),q=camera.quaternion.clone();
      if(x!=null) {
        camera.position.copy(v);
        camera.position.x+=z*Math.sin(p.heading)-x*Math.cos(p.heading);
        camera.position.z+=z*Math.cos(p.heading)+x*Math.sin(p.heading);
        camera.position.y+=y;
        camera.lookAt(v.x,v.y+h,v.z);camera.updateMatrixWorld();
      }
      renderer.render(scene,camera);
      const image=renderer.domElement.toDataURL('image/png');
      camera.position.copy(prev);camera.quaternion.copy(q);camera.updateMatrixWorld();
      return {image,state:p.state,phase:bori.phase/Math.PI%2,
        bank:[bori.rig.shoeL.rotation.z,bori.rig.shoeR.rotation.z]};
    };
    startAt(false);
  });
  async function capture(id,...args){
    const {image,...stats}=await page.evaluate(args=>inspect(...args),args);
    writeFileSync(dir+'/'+id+'.png',Buffer.from(image.split(',')[1],'base64'));
    console.log(id,stats);
    return stats;
  }
  const side=[-1.95,.84,.55,.87];
  await wait(()=>p.grounded && r.activities.placements.length);
  await key('h');
  await wait(()=>p.heldProp!=null && r.activities.world.getPose(p.heldProp).speed<.09);
  await capture('carry',...side);
  await key('h');
  await wait(()=>p.heldProp==null);
  await page.evaluate(()=>startAt(true));
  await page.keyboard.down('w');
  await wait(()=>p.state==='walk' && p.velocity.length()>2.51);
  await capture('walk',...side);
  await capture('rear');
  await page.keyboard.down('ShiftLeft');
  await wait(()=>p.state==='sprint' && p.velocity.length()>5.1);
  await capture('sprint',...side);
  await key('Space');
  await wait(()=>!p.grounded);
  const air=await capture('air',...side);
  await page.keyboard.up('w');await page.keyboard.up('ShiftLeft');
  await wait(()=>p.grounded && p.state==='idle');
  await key('g');
  await wait(()=>p.state==='tumble');
  const roll=await capture('tumble',-2.5,.96,.8,.58);
  await key('Space');
  await wait(()=>p.grounded && p.state==='idle');
  await capture('stand',...side);
  await page.evaluate(()=>slope());
  const slope=await capture('slope',.43,.94,1.92,.87);
  assert.deepEqual(air.bank,[0,0]);
  assert.deepEqual(roll.bank,[0,0]);
  assert.ok(slope.bank.every(a=>Math.abs(a)>.28));
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  await server?.close();
}
