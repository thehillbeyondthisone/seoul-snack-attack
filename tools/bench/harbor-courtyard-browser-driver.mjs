import fs from 'node:fs';
import assert from 'node:assert/strict';
import { walkHarborCourtyard } from './harbor-courtyard-driver.mjs';

export async function run({ev,send,sleep,base}) {
  const report={walks:[],gates:[],nativeKeyboard:true,note:'QA initial poses and review cameras; continuous native locomotion after setup'};
  report.site=await ev(`(()=>{const s=__seoul;s.orders.freePlay();s.orders.hud.hideOffer();return {layout:s.city.metadata.courtyard,save:JSON.stringify(Object.fromEntries(Object.entries(localStorage))),parts:[s.harborCourtyard.head.name,s.harborCourtyard.tail.name,s.harborCourtyard.chime.name,s.harborCourtyard.heart.name]};})()`);
  assert.equal(report.site.parts.length,4);assert.ok(report.site.layout);
  for(const reverse of [false,true])for(const sprint of [false,true]){
    const r=await ev(`(${walkHarborCourtyard.toString()})({player:__seoul.player,city:__seoul.city,T:__seoul.THREE,layout:__seoul.city.metadata.courtyard,reverse:${reverse},sprint:${sprint},onStep:(p,dt)=>__seoul.harborCourtyard.update(dt,{pressed:()=>false})})`);
    report.walks.push(r);console.log('Complete-scene courier',JSON.stringify(r));
    assert.ok(r.complete&&r.grounded&&r.maxStep<.12,'walk and sprint both directions in the full BVH');
  }
  report.discovery=await ev('({discovered:__seoul.harborCourtyard.tracker.discovered,traversals:__seoul.harborCourtyard.tracker.traversals})');
  assert.ok(report.discovery.discovered&&report.discovery.traversals===4);
  for(const which of [0,1]){
    const r=await ev(`(()=>{const s=__seoul,l=s.city.metadata.courtyard,g=l.gates[${which}],dir=${which===0?1:-1},p=s.phys,T=s.THREE;s.player._setMode('driving');p.place(new T.Vector3(g[0],g[1]+.85,g[2]-dir*5),dir===1?0:Math.PI);let furthest=-100;for(let i=0;i<600;i++){p.controls={throttle:i<180?.35:.15,brake:0,steer:0,handbrake:false};p.step(1/120);furthest=Math.max(furthest,(p.position.z-g[2])*dir);}return {which:${which},furthest,position:p.position.toArray(),speed:p.speedKmh};})()`);
    report.gates.push(r);console.log('Truck at pedestrian gate',JSON.stringify(r));
    assert.ok(r.furthest<-.8,'the actual truck is physically refused at each pedestrian gate');
  }
  // Native keyboard walk from the south ramp through the courtyard.
  await ev(`(()=>{const s=__seoul,l=s.city.metadata.courtyard;s.phys.place(new s.THREE.Vector3(...l.parking),Math.PI/2);s.player._setMode('onFoot');s.player.state='idle';s.player.position.fromArray(l.route[0]);s.player.velocity.set(0,0,0);s.player.grounded=true;s.player.group.position.copy(s.player.position);s.onFootCam.setHeading(0);s.harborCourtyard.tracker.reset();})()`);
  const held=new Set();
  async function keys(codes){
    for(const code of [...held])if(!codes.includes(code)){await send('Input.dispatchKeyEvent',{type:'keyUp',code,key:code.slice(3).toLowerCase()});held.delete(code);}
    for(const code of codes)if(!held.has(code)){await send('Input.dispatchKeyEvent',{type:'rawKeyDown',code,key:code.slice(3).toLowerCase()});held.add(code);}
  }
  async function walk(point){
    for(let i=0;i<230;i++){
      const q=await ev('({p:__seoul.player.position.toArray(),f:__seoul.onFootCam.forward.toArray()})'),dx=point[0]-q.p[0],dz=point[2]-q.p[2],d=Math.hypot(dx,dz);
      if(d<.19){await keys([]);await sleep(200);return true;}
      const f=q.f,x=(-f[2]*dx+f[0]*dz)/d,y=(f[0]*dx+f[2]*dz)/d,c=[];
      if(Math.abs(x)>.28)c.push(x>0?'KeyD':'KeyA');if(Math.abs(y)>.28)c.push(y>0?'KeyW':'KeyS');
      await keys(c);await sleep(45);
    }
    await keys([]);console.log('Keyboard blocked at',point,await ev('__seoul.player.position.toArray()'));return false;
  }
  await sleep(450);
  for(const point of report.site.layout.route.slice(1,6))assert.ok(await walk(point),'keyboard follows the fish trail without jumps');
  assert.ok(await walk(report.site.layout.petPoint),'walk beside the resident cat');
  report.petReady=await ev('({can:__seoul.harborCourtyard.canPet(),prompt:!__seoul.harborCourtyard.prompt.hidden,petCount:__seoul.harborCourtyard.pets,head:__seoul.harborCourtyard.head.quaternion.toArray()})');
  console.log('Pet ready',JSON.stringify(report.petReady));assert.ok(report.petReady.can&&report.petReady.prompt);
  await keys(['KeyE']);await sleep(100);await keys([]);await sleep(250);
  report.pet=await ev('({pets:__seoul.harborCourtyard.pets,heart:__seoul.harborCourtyard.heart.visible,state:__seoul.orders.state,head:__seoul.harborCourtyard.head.quaternion.toArray()})');
  assert.equal(report.pet.pets,report.petReady.petCount+1);assert.ok(report.pet.heart);assert.equal(report.pet.state,'freePlay','E pets the cat without accepting an order');
  fs.mkdirSync('_work/harbor-review',{recursive:true});
  await ev(`(()=>{const s=__seoul;s.camera.position.set(13.3,8.6,62.7);s.camera.lookAt(9.8,7.3,60);s.camera.fov=49;s.camera.updateProjectionMatrix();})()`);
  await sleep(80);let shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('tools/blender/previews/harbor-courtyard-cat.png',Buffer.from(shot.data,'base64'));
  await sleep(2700);
  for(const point of report.site.layout.route.slice(5))assert.ok(await walk(point),'native keyboard leaves the north gate at Dumpling House');
  report.keyboard=await ev('({position:__seoul.player.position.toArray(),discovered:__seoul.harborCourtyard.tracker.discovered,traversals:__seoul.harborCourtyard.tracker.traversals})');assert.ok(report.keyboard.discovered);
  report.gatesAndPause=await ev(`(()=>{const s=__seoul,c=s.harborCourtyard;s.player.position.fromArray(c.layout.petPoint);s.player.velocity.set(0,0,0);c.petTime=0;const ready=c.canPet();s.orders.paused=true;const paused=c.pet(),t=c.time;c.update(1,{pressed:()=>true},true);const frozen=t===c.time;s.orders.paused=false;s.orders.offerNow();s.orders._accept();s.orders.state='delivering';const delivery=c.pet();s.orders.freePlay();return {ready,paused,frozen,delivery};})()`);
  assert.ok(report.gatesAndPause.ready,'pause/order gates are checked while actually beside the cat');assert.equal(report.gatesAndPause.paused,false);assert.ok(report.gatesAndPause.frozen);assert.equal(report.gatesAndPause.delivery,false);
  report.saveUnchanged=await ev(`JSON.stringify(Object.fromEntries(Object.entries(localStorage)))===${JSON.stringify(report.site.save)}`);assert.ok(report.saveUnchanged,'courtyard discoveries and pets write no progression');
  await ev(`(()=>{const s=__seoul;s.camera.position.set(31,28,83);s.camera.lookAt(11,7,59);s.camera.fov=48;s.camera.updateProjectionMatrix();})()`);
  await sleep(200);shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('tools/blender/previews/harbor-courtyard-game.png',Buffer.from(shot.data,'base64'));
  report.modes=[];
  for(const [label,query,exists,foot] of [
    ['review spawn / props off','?world=harbor&harbor=routes&gameplay=stunt&foot=courtyard&props=off',true,'onFoot'],
    ['normal profile','?world=harbor&harbor=routes&foot=courtyard&props=off',true,'driving'],
    ['original oval','?world=harbor&gameplay=stunt&props=off',false,'driving'],
  ]){
    await send('Page.navigate',{url:base+query+'&intro=off&time=day&rain=off&debug=1'});await sleep(150);
    let ready=false;for(let i=0;i<200;i++){ready=await ev('!!window.__seoul?.city&&document.querySelector("#loading")?.classList.contains("done")').catch(()=>false);if(ready)break;await sleep(100);}
    assert.ok(ready,label+' loads');
    const mode=await ev('({exists:!!__seoul.harborCourtyard,mode:__seoul.player.mode,world:__seoul.city.metadata.id,shops:__seoul.city.pickupSites.length,position:__seoul.player.activePosition.toArray()})');
    assert.equal(mode.exists,exists);assert.equal(mode.mode,foot);assert.equal(mode.shops,3);report.modes.push({label,...mode});
  }
  fs.writeFileSync('_work/harbor-review/courtyard-report.json',JSON.stringify(report,null,2));
  console.log('PASS full-scene foot shortcut, four walk/sprint traversals, two refused truck gates, native WASD + E pet, discovery, pause and save isolation');
}
