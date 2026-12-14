// Raycast both shipped GLBs in the moving coach's frame. The seat, treads,
// stop cap and hand contacts come from triangles, not just joint positions.
import assert from 'node:assert/strict';
import {Raycaster,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {marketFixture,DT} from './midnight-market-fixture.mjs';
import {dressCourier} from '../../src/midnight/courier.js';
import {createLastBus} from '../../src/midnight/octobus.js';
import {createOctoRoute} from '../../src/midnight/opus-route.js';
import {createOctoRider} from '../../src/midnight/octo-rider.js';

const f=await marketFixture({spa:true}),{player,manager,world,market}=f;
const route=createOctoRoute(world),night={preferences:{reduced:false}};
const bus=createLastBus({...f,route,night});
const bori=await dressCourier(f),{rig}=bori;
const rider=createOctoRider({...f,night,bori,bus});
const {scene}=await new GLTFLoader(manager).loadAsync('/midnight/midnight-octobus.glb');
const body=scene.getObjectByName('octoCoach');
const down=new Raycaster(new Vector3(),new Vector3(0,-1,0));
function surface(x,z) {
  down.ray.origin.set(x,4,z);
  const hit=down.intersectObject(body,false)[0];
  assert.ok(hit,'missing coach contact surface');
  return hit.point;
}
const seat=surface(0,-.30),cap=surface(.554,-.215),treads=[];
for(const s of [1,-1])for(const z of [.116,.304]){
  treads.push([surface(s*.132,z),s===1?rig.shoeL:rig.shoeR]);
}
assert.ok(cap.y>seat.y && treads.every(([p])=>p.y<seat.y));
const ray=new Raycaster(new Vector3(),new Vector3(),0,.45);
function gap(point,part) {
  ray.ray.direction.set(0,1,0).applyQuaternion(bus.quaternion);
  ray.ray.origin.copy(point).applyQuaternion(bus.quaternion).add(bus.position)
    .addScaledVector(ray.ray.direction,-.08);
  const hit=ray.intersectObject(part,false)[0];
  return hit?hit.distance-.08:Infinity;
}
const state=()=>[player.position,player.velocity,player.group.position,player.group.quaternion,
  bus.position,bus.quaternion].flatMap(v=>v.toArray());
let maxSoleGap=0,maxSeatGap=0,maxButtonGap=0,frames=0;
function animate(dt,beat) {
  bori.update(beat);
  player.updateVisual(dt);
  const before=state();
  rider.pose(dt,beat);
  assert.deepEqual(state(),before,'ride pose must leave simulation transforms alone');
  player.group.updateMatrixWorld(true);
  for(const part of Object.values(rig)) {
    assert.ok(part.matrixWorld.elements.every(Number.isFinite));
    if(part!==rig.eyes)assert.deepEqual(part.scale.toArray(),[1,1,1]);
  }
  if(bus.phase!=='ride')return;
  frames++;
  for(const [point,part] of treads)maxSoleGap=Math.max(maxSoleGap,Math.abs(gap(point,part)));
  maxSeatGap=Math.max(maxSeatGap,Math.abs(gap(seat,rig.jacket)));
}
function step(substeps,beat) {
  for(let i=0;i<substeps;i++)bus.fixed(DT);
  animate(substeps*DT,beat);
}

for(const [stop,reduced,ticks] of [[0,false,2],[2,true,4],[4,false,3]]) {
  night.preferences.reduced=reduced;
  player._setMode('onFoot');
  player.state='idle';player.grounded=true;
  player.position.copy(route.stops[stop].drop);
  assert.ok(bus.board(route.stops[stop]));
  for(let i=0;i<3/DT;i+=ticks)step(ticks,0);
  assert.equal(bus.phase,'ride');
  assert.ok(gap(cap,rig.mittL)>.08,'stop cap unobstructed before request');
  assert.ok(bus.request());
  let contacts=0;
  for(let i=0;i<1/DT;i+=ticks){
    const t=(i+ticks)*DT;
    step(ticks,(i/ticks)%2===0?1:0);
    const d=gap(cap,rig.mittL);
    assert.ok(d>-.01,'glove pierced stop cap');
    if(t>=.20 && t<=.30){
      maxButtonGap=Math.max(maxButtonGap,Math.abs(d));
      contacts++;
    }
  }
  assert.ok(contacts>=3);
  assert.ok(gap(cap,rig.mittL)>.08,'hand returns to lap after requesting stop');
  assert.ok(bus.leap());
  step(ticks,0);
  assert.equal(bori.visual.position.z,0,'airborne animation takes over');
  for(let i=0;i<120;i++)bus.fixed(DT);
}
assert.ok(maxSoleGap<.005,'shoe clearance '+maxSoleGap);
assert.ok(maxSeatGap<.009,'seat clearance '+maxSeatGap);
assert.ok(maxButtonGap<.007,'stop cap clearance '+maxButtonGap);
console.log('PASS Last Octobus riding pose and request, maximum contact errors in metres',
  {frames,maxSoleGap,maxSeatGap,maxButtonGap});
market.dispose();world.dispose();
