// Verify the visual grip on the shipped GLBs. Physical poses, velocities,
// shot scoring and the rope's physical endpoints must stay independent.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {marketFixture,DT} from './midnight-market-fixture.mjs';
import {createMokpoActivities} from '../../src/game/mokpo-activities.js';
import {createCourierGear} from '../../src/game/courier-gear.js';
import {dressCourier} from '../../src/midnight/courier.js';
import {createGearPose} from '../../src/midnight/gear-pose.js';

const f=await marketFixture(),{player,world,market}=f;
const activities=await createMokpoActivities(f);
const bori=await dressCourier(f),gear=await createCourierGear({...f,activities});
const night={preferences:{reduced:false}},camera=new THREE.PerspectiveCamera();
const pose=createGearPose({...f,activities,gear,bori,night,camera});
player.propFacade=activities.propFacade;
const {rig}=bori,{toss}=activities.layout;
const {handle,size}=activities.placements[0],body=activities.world.bodies.get(handle);
const box=new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(),size);
const state=()=>[player.position,player.velocity,body.position,body.quaternion,body.velocity,
  body.angularVelocity,camera.position,camera.quaternion].flatMap(v=>v.toArray());
const neutral={aiming:false,inBox:false,state:'ready'};
let checks=0;
function poseStep(lane=neutral) {
  bori.update(0,gear);player.updateVisual(2*DT);
  activities.update(2*DT);gear.update(2*DT);
  const before=state();
  pose(2*DT,lane);
  assert.deepEqual(state(),before);
  for(const mitt of [rig.mittL,rig.mittR]) {
    const scale=mitt.getWorldScale(new THREE.Vector3());
    assert.ok(scale.toArray().every(v=>Number.isFinite(v)&&v>.6&&v<1.5));
  }
  checks++;
}
function step(count,action=null) {
  const input={pressed:key=>action===key&&i===0,held:()=>false,moveAxes:()=>({x:0,y:0})};
  let i=0;
  for(;i<count;i++) {
    gear.beforeCharacterFixed(DT);
    player.updateFixed(DT,input,toss.direction);
    activities.updateFixed(DT);gear.afterPhysicsFixed(DT);
    if(i%2)poseStep();
  }
}
const palms=()=>[rig.mittL,rig.mittR].map(m=>m.localToWorld(new THREE.Vector3(0,-.227,.032)));
const [left,right]=[new THREE.Vector3(.28,.30,-.105),new THREE.Vector3(-.207,.10,-.02)];
function reel() {
  const [a,b]=palms(),model=gear.tow.model;
  assert.ok(a.distanceTo(model.localToWorld(left.clone()))<.02);
  assert.ok(b.distanceTo(model.localToWorld(right.clone()))<.02);
  if(gear.tow.rope.visible) {
    const line=gear.tow.rope.geometry.attributes.position;
    const origin=new THREE.Vector3().fromBufferAttribute(line,0);
    const end=new THREE.Vector3().fromBufferAttribute(line,line.count-1);
    assert.ok(origin.distanceTo(model.localToWorld(new THREE.Vector3(0,.16,.21)))<.001);
    assert.ok(end.distanceTo(body.position)<.001);
  }
}
poseStep();
player._setMode('onFoot');player.state='idle';player.position.copy(toss.launch);
player.heading=Math.atan2(toss.direction.x,toss.direction.z);
player.velocity.set(0,0,0);player.grounded=true;
step(60);
gear.select('tow');step(12);reel();
assert.ok(gear.use());step(12);reel();
assert.ok(gear.tow.snapshot().source==='courier');
assert.ok(gear.recall());
step(140,'grab');
assert.equal(player.heldProp,handle);
assert.ok(!gear.tow.model.visible);
for(const point of palms()) {
  point.sub(body.position).applyQuaternion(body.quaternion.clone().invert());
  const gap=box.distanceToPoint(point);
  assert.ok(gap>.015 && gap<.085,'glove must meet the held crate, gap '+gap);
}
gear.select('tray');step(8,'grab');
assert.equal(player.heldProp,null);
assert.ok(rig.armL.rotation.x<-.85 && rig.armR.rotation.x<-.85);
step(480);
assert.equal(activities.snapshot().landings,1);
assert.ok(rig.armL.scale.y===1 && rig.armR.scale.y===1);
for(let i=0;i<20;i++)poseStep({inBox:true,aiming:true,state:'ready'});
assert.ok(rig.armR.rotation.x>1);
poseStep({inBox:true,aiming:false,state:'rolling'});
assert.ok(rig.armR.rotation.x< -1.4);
step(120);

gear.select('umbrella');
const ray=new THREE.Raycaster();
const mount=gear.umbrella.mount;
rig.helmet.material.side=THREE.DoubleSide;
for(const lateral of [0,-4.5,4.5]) {
  night.preferences.reduced=lateral<0;
  player.position.copy(toss.launch).y+=5;
  player.grounded=false;player.velocity.set(lateral,-2,3);
  gear.setHeld(true);step(2);
  for(let j=0;j<18;j++){
    step(2);
    assert.ok(gear.umbrella.open);
    const grip=mount.localToWorld(new THREE.Vector3(0,.164,0));
    assert.ok(palms()[0].distanceTo(grip)<.05,'hand on umbrella');
    const start=mount.localToWorld(new THREE.Vector3());
    const end=mount.localToWorld(new THREE.Vector3(0,1.2,0));
    ray.set(start,end.clone().sub(start).normalize());ray.far=start.distanceTo(end);
    rig.helmet.updateWorldMatrix(true,true);
    assert.equal(ray.intersectObject(rig.helmet,true).length,0,'shaft clears helmet');
  }
  gear.reset();
}
player._setMode('driving');poseStep();
assert.ok(!gear.tow.model.visible && !mount.visible && rig.armL.scale.y===1);
gear.dispose();activities.dispose();market.dispose();world.dispose();
console.log('PASS actual reel, fairlead, crate throw, bowling release, canopy and native integrity',{checks});
