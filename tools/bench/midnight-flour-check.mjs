import assert from 'node:assert/strict';
import * as THREE from 'three';
import { marketFixture, DT } from './midnight-market-fixture.mjs';
import { PopJump } from '../../src/midnight/neighborhood.js';
import { createFlour } from '../../src/midnight/flour.js';
import { NOTE, PAIR, RICE, CLOUD, PUFF, STAR, RAY } from '../../src/midnight/flour-brush.js';

const fixture=await marketFixture();
const {world,scene,player,physics:p,market}=fixture;
market.dispose();
const camera=new THREE.PerspectiveCamera(64,16/9,.1,2200);
camera.position.set(1,2,3);camera.lookAt(3,1,2);
const start=camera.clone(), bvh=world.bvh;
const flour=createFlour({...fixture,camera});
const root=scene.children.find(m=>m.name.includes('midnight trails'));
const [tracks,puffs,streaks]=root.children;
const {line,position}=tracks.geometry.attributes, {style,origin}=puffs.geometry.attributes;
const u=tracks.material.uniforms;
const frame=1/60, music={energy:.65,beat:.88,track:2};
const point=world.index.points[43], next=world.index.points[44];
const heading=Math.atan2(next.x-point.x,next.z-point.z);
let disposed=0;
for(const mesh of root.children){
  assert.ok(mesh.material.forceSinglePass && !mesh.material.depthWrite);
  for(const item of [mesh.geometry,mesh.material]) item.addEventListener('dispose',()=>disposed++);
}
const spawn=()=>{
  flour.reset();
  p.place(point,heading);
  p.controls={handbrake:true,steer:0,throttle:0,brake:0};
  for(let i=0;i<180;i++) p.step(DT);
  assert.equal(p.groundedWheels,4);
};
const state=()=>[...p.position,...p.quaternion,...p.velocity,...p.angularVelocity,
  ...p.wheels.flatMap(w=>[w.grounded,...w.contact,...w.normal]),
  ...player.position,...player.velocity];
const update=(options=music)=>{
  const before=state();
  flour.update(frame,options);
  assert.deepEqual(state(),before,'visuals do not change physics');
};
const tick=()=>{p.step(DT);p.step(DT);update();};
const kinds=()=>new Set(Array.from({length:puffs.geometry.instanceCount},(_,i)=>style.getX(i)));
const hidden=()=>{
  assert.ok(!root.visible && root.children.every(m=>!m.visible));
  assert.equal(tracks.geometry.drawRange.count,0);
  assert.equal(puffs.geometry.instanceCount,0);
};

// A keyboard departure from the pickup briefly loses wheel support on the
// downhill grade. The soft return must stay quiet before the handbrake turn.
p.controls.handbrake=true;
for(let i=0;i<160;i++)p.step(DT);
for(let i=0;i<440;i++) {
  p.controls=fixture.drive.step(DT,{throttle:1,brake:0,steer:i>315 ? 1 : 0,handbrake:i>336});
  p.step(DT);
  if(i%2===1) update();
  if(i<326) assert.equal(puffs.geometry.instanceCount,0,'no false downhill landing');
}
assert.ok(tracks.visible && streaks.visible && puffs.visible);
assert.ok(!kinds().has(RAY));
spawn();
for(let i=0;i<25;i++)tick();
hidden();
// Native handbrake skid down the sloping road.
p.velocity.set(6,0,17).applyQuaternion(p.quaternion);
p.controls.steer=.85;
const rear=p.wheels.filter(w=>!w.steerable);
const checkedWheels=new Set();
for(let step=0;step<23;step++){
  const before=tracks.geometry.drawRange.count;
  tick();
  // Tires can skip a sample independently when a stroke is too short or
  // reverses direction. Check each newly emitted endpoint at emission time.
  for(let segment=before/6;segment<tracks.geometry.drawRange.count/6;segment++){
    const i=segment*4+2;
    const w=rear.find(w=>Math.sign(w.localPos.x)===Math.sign(line.getW(i)));
    assert.ok(w,'stroke belongs to a rear wheel');
    const center=new THREE.Vector3().fromBufferAttribute(position,i)
      .lerp(new THREE.Vector3().fromBufferAttribute(position,i+1),.5);
    const aim=w.contact.clone().addScaledVector(w.normal,.026);
    assert.ok(center.distanceTo(aim)<.00005,'ink follows wheel contact on grade');
    checkedWheels.add(w);
  }
}
assert.equal(checkedWheels.size,2,'both rear tires write contact-aligned ink');
assert.ok(root.visible && root.children.every(m=>m.visible));
assert.ok(kinds().has(NOTE) && kinds().has(PAIR));
const count=tracks.geometry.drawRange.count;
assert.ok(count>120 && count<300);
const frozen=[position.version,origin.version,u.elapsed.value,u.bass.value,u.rush.value];
flour.update(0,{});
assert.deepEqual([position.version,origin.version,u.elapsed.value,u.bass.value,u.rush.value],frozen);
update({...music,cockpit:true});
assert.ok(!root.visible);
update({...music,reduced:true});
hidden();

// Individually unload a rear tire without clearing the stale native contact.
// Only the remaining supported tire may write a continuous brush stroke.
spawn();
p.velocity.set(6,0,17).applyQuaternion(p.quaternion);
rear[0].grounded=false;
for(let i=0;i<9;i++){
  for(const w of rear) w.contact.z+=.31;
  update();
}
assert.equal(tracks.geometry.drawRange.count,8*6);
for(let i=0;i<32;i++) assert.equal(Math.sign(line.getW(i)),Math.sign(rear[1].localPos.x));
rear[0].grounded=true;
for(const w of rear) w.contact.z+=.31;
update();
assert.equal(tracks.geometry.drawRange.count,9*6,'no stroke bridges a lifted wheel');
p.position.x+=23;
for(const w of rear) w.contact.x+=23;
update();
assert.equal(tracks.geometry.drawRange.count,0,'no stripe on warp');
flour.reset(); hidden();

spawn();
const pop=new PopJump({...fixture,night:{unlocked:true,has:()=>false,stamp(){},record(){}}});
assert.equal(pop.launch(),null);
flour.launch();update();
assert.ok(puffs.visible && streaks.visible);
for(const kind of [RICE,PUFF,CLOUD,STAR,NOTE,PAIR,RAY]) assert.ok(kinds().has(kind));
let landed=-1;
for(let i=0;i<135;i++) {
  const inAir=pop.flight!=null;
  for(let j=0;j<2;j++) {p.step(DT);pop.fixed(DT);}
  update();
  if(inAir && pop.flight===null) {
    landed=i;
    assert.ok(puffs.visible && streaks.visible && puffs.geometry.instanceCount>=50);
    const size=origin.version;
    flour.land();update();
    assert.equal(size,origin.version,'duplicate land event suppressed');
  }
}
assert.ok(landed>60 && landed<100);
for(let i=0;i<30;i++)tick();
hidden();
// If a jump and a menu switch happen in the same frame, no launch is queued
// for karaoke or the subsequent return to play.
flour.launch();flour.reset();update();hidden();
flour.launch();update({...music,reduced:true});update();hidden();

player._setMode('onFoot');
player.position.copy(point);
player.state='tumble'; player.grounded=true;
update();
assert.ok(puffs.visible && !tracks.visible,'instant dive to tumble');
flour.reset();
player.state='dive'; player.grounded=false; player.velocity.set(2,1,7);
for(let i=0;i<24;i++) update();
assert.ok(puffs.visible && streaks.visible && !tracks.visible);
const beforeLanding=origin.version;
player.state='tumble'; player.grounded=true;update();
assert.ok(origin.version>beforeLanding);
flour.reset(); hidden();

// Fixed pools remain bounded after repeated wraps and tape changes.
player._setMode('driving');spawn();
p.controls.handbrake=false;
const palettes=new Set();
for(let i=0;i<1440;i++){
  p.velocity.set(5,0,17).applyQuaternion(p.quaternion);
  p.position.addScaledVector(p.velocity,frame);
  for(const w of rear) w.contact.addScaledVector(p.velocity,frame);
  if(i%16===0) flour.launch();
  update({...music,track:i%12});
  palettes.add(u.leftInk.value.getHexString()+u.rightInk.value.getHexString());
}
assert.equal(palettes.size,12);
assert.equal(tracks.geometry.drawRange.count,256*6);
assert.equal(puffs.geometry.instanceCount,168);
assert.equal(tracks.geometry.attributes.position,position);
assert.equal(puffs.geometry.attributes.origin,origin);
for(const mesh of root.children){
  for(const attr of Object.values(mesh.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
}
assert.equal(world.bvh,bvh);
assert.ok(camera.position.equals(start.position) && camera.quaternion.equals(start.quaternion));
assert.ok(camera.projectionMatrix.equals(start.projectionMatrix));
flour.dispose();flour.dispose();flour.launch();update();
assert.ok(!root.parent);assert.equal(disposed,6);
world.dispose();
console.log('PASS native contact, one-wheel lift, jump, landing, dive, pause, cockpit, reduced effects and cleanup',
  {landingFrame:landed,palettes:palettes.size,brushQuads:position.count/4,sprites:origin.count});
