import assert from 'node:assert/strict';
import fs from 'node:fs';
import { driveHarborRamp, crossHarborApron } from './harbor-ramp-driver.mjs';

export async function run({ev,send,sleep}) {
  const report={jumps:[],bypasses:[],apron:[],note:'QA initial poses; all travel and airtime use native truck integration'};
  report.site=await ev(`(()=>{const s=__seoul;s.orders.freePlay();s.orders.hud.hideOffer();return {layout:s.city.metadata.loadingRamp,world:s.city.metadata.id,save:JSON.stringify(Object.fromEntries(Object.entries(localStorage)))};})()`);
  assert.equal(report.site.world,'harbor-routes');assert.ok(report.site.layout);
  for(const wet of [0,1])for(const speed of [35,40,45]){
    const r=await ev(`(${driveHarborRamp.toString()})({physics:__seoul.phys,T:__seoul.THREE,layout:__seoul.city.metadata.loadingRamp,targetKmh:${speed},wet:${wet}})`);
    report.jumps.push(r);console.log('Complete-scene jump',JSON.stringify(r));
    assert.ok(r.complete&&r.landed&&r.longestAir>=.3&&r.maxTilt<25&&r.maxError<.4&&r.grounded>=3,'native jump lands under control against all scenery');
    assert.equal(r.impacts.length,0,'no bumper strike at entry, lip or landing');
  }
  for(const wet of [0,1])for(const direction of [-1,1]){
    const r=await ev(`(${driveHarborRamp.toString()})({physics:__seoul.phys,T:__seoul.THREE,layout:__seoul.city.metadata.loadingRamp,mode:'bypass',targetKmh:75,wet:${wet},direction:${direction}})`);
    report.bypasses.push(r);assert.ok(r.complete&&r.airSeconds<.05&&r.maxTilt<4&&r.impacts.length===0,'coast remains grounded in both directions');
  }
  for(const wet of [0,1])for(const enter of [true,false]){
    const r=await ev(`(${crossHarborApron.toString()})({physics:__seoul.phys,T:__seoul.THREE,layout:__seoul.city.metadata.loadingRamp,wet:${wet},enter:${enter}})`);
    report.apron.push(r);console.log('Apron crossing',JSON.stringify(r));
    assert.ok(r.complete&&r.air<.05&&r.maxTilt<5&&r.impacts.length===0,'flush loading entrance is drivable in and out');
  }
  report.ground=await ev(`(()=>{const {city}=__seoul,l=city.metadata.loadingRamp,[x,y,z]=l.origin;return {approach:city.findGround(x-15,z)?.point.toArray(),toe:city.findGround(x-8,z)?.point.toArray(),lip:city.findGround(x-.01,z)?.point.toArray(),landing:city.findGround(x+10,z)?.point.toArray(),bypass:city.findGround(x,z-10)?.point.toArray()};})()`);
  assert.ok(Math.abs(report.ground.lip[1]-(report.site.layout.origin[1]+1.25))<.01);
  assert.ok(Math.abs(report.ground.landing[1]-report.site.layout.origin[1])<.01,'terrain stays below the landing apron');
  fs.mkdirSync('_work/harbor-review',{recursive:true});
  // Actual keyboard pass: one initial pose, then W to approach, coast to land,
  // and S to stop. Wrap the existing step only to observe the real frame loop.
  await ev(`(()=>{const s=__seoul,p=s.phys,l=s.city.metadata.loadingRamp,[x,y,z]=l.origin;s.player._setMode('driving');p.wetness=0;p.place(new s.THREE.Vector3(x-24,y+.8,z),Math.PI/2);window.__rampKeyboard={air:0,landed:false,maxTilt:0,maxY:0,steps:0};window.__rampStep=p.step;p.step=function(dt){window.__rampStep.call(this,dt);const r=window.__rampKeyboard;r.steps++;r.maxY=Math.max(r.maxY,this.position.y);r.maxTilt=Math.max(r.maxTilt,Math.acos(s.THREE.MathUtils.clamp(new s.THREE.Vector3(0,1,0).applyQuaternion(this.quaternion).y,-1,1))*180/Math.PI);if(!this.groundedWheels&&this.position.x>x-3){r.air+=dt;r.airPose={position:this.position.toArray(),quaternion:this.quaternion.toArray()};}if(r.air>.15&&this.groundedWheels>=3&&this.position.x>x)r.landed=true;};})()`);
  await sleep(900);
  const key=async(code,down)=>send('Input.dispatchKeyEvent',{type:down?'rawKeyDown':'keyUp',code,key:code.slice(3).toLowerCase()});
  await key('KeyW',true);
  for(let i=0;i<100;i++){const s=await ev('({v:__seoul.phys.speedKmh,x:__seoul.phys.position.x})');if(s.v>=40||s.x> -8)break;await sleep(70);}
  await key('KeyW',false);
  for(let i=0;i<150;i++){if(await ev('__rampKeyboard.landed'))break;await sleep(60);}
  report.keyboard=await ev('({...__rampKeyboard,x:__seoul.phys.position.x,v:__seoul.phys.speedKmh})');
  console.log('Native keyboard',JSON.stringify(report.keyboard));
  assert.ok(report.keyboard.air>=.3&&report.keyboard.landed&&report.keyboard.maxTilt<25,'live keyboard jump lands cleanly');
  await key('KeyS',true);await sleep(900);await key('KeyS',false);
  await ev('__seoul.phys.step=window.__rampStep;delete window.__rampStep');
  // Review cameras only; screenshots show the final exported runtime asset.
  await ev(`(()=>{const s=__seoul;s.camera.position.set(-28,18,-94);s.camera.lookAt(-1,1,-69);s.camera.fov=52;s.camera.updateProjectionMatrix();})()`);
  await sleep(350);
  let shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('tools/blender/previews/harbor-loading-ramp-game.png',Buffer.from(shot.data,'base64'));
  report.saveUnchanged=await ev(`JSON.stringify(Object.fromEntries(Object.entries(localStorage)))===${JSON.stringify(report.site.save)}`);assert.ok(report.saveUnchanged,'free drive jump writes no progression');
  // Existing style reward receives real ground/air/landing samples.
  report.style=await ev(`(()=>{const s=__seoul;s.orders.offerNow();s.orders._accept();s.orders.state='delivering';(${driveHarborRamp.toString()})({physics:s.phys,T:s.THREE,layout:s.city.metadata.loadingRamp,targetKmh:40,onStep:p=>s.orders.sampleDriving(1/120,p)});const earned=s.orders.completedStyles.has('jump');s.orders.freePlay();return {earned};})()`);
  assert.ok(report.style.earned,'actual harbor landing earns the existing optional stunt reward');
  await ev('__seoul.phys.place(__seoul.city.spawn.position,__seoul.city.spawn.heading)');
  fs.writeFileSync('_work/harbor-review/ramp-report.json',JSON.stringify(report,null,2));
  console.log('PASS full-scene ramp, six dry/wet jumps, four clear bypasses, native keyboard launch/landing, existing reward and save isolation');
}
