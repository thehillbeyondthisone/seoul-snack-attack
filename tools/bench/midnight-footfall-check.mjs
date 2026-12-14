import assert from 'node:assert/strict';
import * as THREE from 'three';
import {marketFixture,DT} from './midnight-market-fixture.mjs';
import {districtPoint} from '../../src/world/rural-valley.js';
import {createCourierGear} from '../../src/game/courier-gear.js';
import {createMokpoActivities} from '../../src/game/mokpo-activities.js';
import {dressCourier} from '../../src/midnight/courier.js';
import {createFootfall} from '../../src/midnight/footfall.js';
import {createGearPose} from '../../src/midnight/gear-pose.js';
import {createTumble} from '../../src/midnight/tumble.js';

const f=await marketFixture(),{player:p,physics,world,market}=f;
const bori=await dressCourier(f);
const night={preferences:{reduced:false}};
const camera=new THREE.PerspectiveCamera();
const shared={...f,bori,night,camera};
const footfall=createFootfall(shared),tumble=createTumble(shared);
const {rig}=bori,shadow=p.group.userData.rig.shadow;
const shoes=[rig.shoeL,rig.shoeR];
const up=new THREE.Vector3(0,1,0),down=new THREE.Vector3(0,-1,0);
const point=new THREE.Vector3();
const neutral={moveAxes:()=>({x:0,y:0}),pressed:()=>false,held:()=>false};
const parked=world.districtSpawn('mokpo-upper');
physics.place(parked.position,parked.heading);
let ticks=0;

function start(pos,heading=0) {
  p._setMode('onFoot');p.state='idle';p.grounded=true;
  p.position.copy(world.findGround(pos.x,pos.z).point);
  p.group.position.copy(p.position);
  p.velocity.set(0,0,0);
  p.turnRate=p.jumpBuffer=p.coyote=0;
  p.heading=p.group.rotation.y=heading;
}
function frame(dt) {
  p.updateVisual(dt);
  const state=()=>[...p.position.toArray(),...p.velocity.toArray(),p.heading,p.grounded,p.state,p.heldProp,
    ...p.group.position.toArray(),...p.group.quaternion.toArray(),...rig.jacket.quaternion.toArray()];
  const before=state();
  footfall(dt);
  assert.deepEqual(state(),before);
  p.group.updateMatrixWorld(true);
  ticks++;
}

// Lowest posed vertex over the actual triangle at each ankle. Measure slip
// only while the full sole is planted, excluding deliberate heel/toe rolls.
function sole(shoe) {
  const center=shoe.getWorldPosition(new THREE.Vector3());
  const hit=world.raycast(center.clone().addScaledVector(up,.22),down,1);
  const n=hit.face.normal;
  if(n.y<0)n.negate();
  const verts=shoe.geometry.attributes.position;
  let gap=Infinity;
  for(let i=0;i<verts.count;i++){
    point.fromBufferAttribute(verts,i).applyMatrix4(shoe.matrixWorld).sub(hit.point);
    gap=Math.min(gap,n.dot(point));
  }
  const flat=gap<.009 && shoe.getWorldQuaternion(new THREE.Quaternion()).angleTo(
    p.group.quaternion)<.14 && up.clone().transformDirection(shoe.matrixWorld).dot(n)>.99998;
  return {center,gap,flat};
}
function walking(rate,sprint,reduced) {
  night.preferences.reduced=reduced;
  const road=world.index.points;
  const dir=road[22].clone().sub(road[29]).setY(0).normalize();
  start(road[29],Math.atan2(dir.x,dir.z));
  const input={...neutral,moveAxes:()=>({x:0,y:1}),held:k=>sprint && k==='sprint'};
  const dt=1/rate;
  let low=0,high=0,contact=0,samples=0,slip=0,locked=0;
  let previous=[];
  for(let i=0;i<rate*3;i++){
    for(let j=0;j<120/rate;j++)p.updateFixed(DT,input,dir);
    frame(dt);
    if(i<rate*.6)continue;
    assert.ok(p.grounded && p.state===(sprint?'sprint':'walk'));
    const feet=shoes.map(sole);
    const gap=Math.min(feet[0].gap,feet[1].gap);
    low=Math.min(low,gap);high=Math.max(high,gap);
    if(gap<.02)contact++;
    samples++;
    for(let j=0;j<2;j++){
      if(!feet[j].flat || !previous[j]?.flat)continue;
      slip+=feet[j].center.distanceTo(previous[j].center)*rate;
      locked++;
    }
    previous=feet;
  }
  const row={rate,sprint,reduced,low,high,contact:contact/samples,slip:slip/locked,locked};
  assert.ok(low>-.008 && high<(sprint?.115:.06),JSON.stringify(row));
  assert.ok(row.contact>(sprint?.53:.74),JSON.stringify(row));
  if(rate>=60)assert.ok(locked>5 && row.slip<.18,JSON.stringify(row));
  return Object.fromEntries(Object.entries(row).map(([k,v])=>[k,typeof v==='number'?+v.toFixed(4):v]));
}

const rows=[];
for(const rate of [30,60,120])for(const fast of [false,true])rows.push(walking(rate,fast,rate===60));
console.table(rows);

// Cross the apron joins in different directions with actual movement.
// Both feet may be over different triangles from the player capsule.
let unsupported=0,crossings=0,deepest=0;
for(const heading of [0,.5,-.5,Math.PI*.5,-Math.PI*.5,Math.PI]){
  start(districtPoint(world.districts[0],-13,12),heading);
  const dir=new THREE.Vector3(Math.sin(heading),0,Math.cos(heading));
  const input={...neutral,moveAxes:()=>({x:0,y:1})};
  for(let i=0;i<280;i++){
    p.updateFixed(DT,input,dir);frame(DT);
    if(!p.grounded)continue;
    const gap=Math.min(...shoes.map(shoe=>sole(shoe).gap));
    // An uphill capsule can register side contact for a tick despite
    // having no floor within reach. Don't stretch the rig to chase it.
    if(!world.raycast(p.position.clone().addScaledVector(up,.25),down,.49)){
      assert.ok(gap>0 && gap<.18 && shoes.every(s=>s.rotation.z===0));
      unsupported++;
      continue;
    }
    deepest=Math.min(deepest,gap);
    assert.ok(gap>-.008 && gap<.08,'plant on moving slope');
    crossings++;
  }
}
assert.ok(crossings>1200 && unsupported<=1);
console.log('Apron joins',{crossings,unsupported,deepest});

// Steep apron at the harbour. One cached support ray for all 300 idle
// frames, including turns and a beat-driven helmet bob.
start(districtPoint(world.districts[0],-13,12));
const hit=world.findGround(p.position.x,p.position.z);
assert.ok(Math.abs(hit.face.normal.y)<.94);
const raycast=world.raycast;
let rays=0;
world.raycast=(...args)=>{rays++;return raycast(...args);};
for(let i=0;i<300;i++){
  p.heading=p.group.rotation.y=i*Math.PI/120;
  bori.update(.5+.5*Math.cos(i/7));
  frame(1/60);
  assert.ok(Math.abs(up.clone().transformDirection(shadow.matrixWorld).dot(hit.face.normal))>.9999);
}
world.raycast=raycast;
assert.equal(rays,1);
for(const shoe of shoes)assert.ok(Math.abs(sole(shoe).gap)<.01);

// Let the original airborne and stunt animation own every joint.
for(const state of ['jump','fall','dive','tumble','recovering']) {
  p.grounded=state==='recovering'||state==='tumble';
  p.state=state;
  assert.ok(!p.grounded || p.isStunting);
  p.updateVisual(1/60);
  const joints=()=>[...bori.visual.position.toArray(),...bori.visual.rotation.toArray(),
    ...[rig.thighL,rig.thighR,rig.shinL,rig.shinR,...shoes].map(j=>j.rotation.x)];
  const before=joints();
  footfall(1/60);
  assert.deepEqual(joints(),before);
  assert.ok(shoes.every(s=>s.rotation.z===0));
  tumble(1/60);
}

// Real held-crate clearance through the combined animation stack.
const activities=await createMokpoActivities(f);
const gear=await createCourierGear({...f,activities});
const pose=createGearPose({...shared,activities,gear});
p.propFacade=activities.propFacade;
const {handle,size}=activities.placements[0];
const body=activities.world.bodies.get(handle);
const {launch,direction}=activities.layout.toss;
start(launch,Math.atan2(direction.x,direction.z));
const box=new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(),size);
for(let i=0;i<220;i++) {
  gear.beforeCharacterFixed(DT);
  p.updateFixed(DT,{...neutral,pressed:key=>i===48&&key==='grab'},direction);
  activities.updateFixed(DT);gear.afterPhysicsFixed(DT);
  if(i%2===0)continue;
  bori.update(0,gear);
  frame(2*DT);
  activities.update(2*DT);
  gear.update(2*DT);
  pose(2*DT,{inBox:false,state:'ready',aiming:false});
  tumble(2*DT);
}
assert.equal(p.heldProp,handle);
for(const mitt of [rig.mittL,rig.mittR]){
  const palm=mitt.localToWorld(new THREE.Vector3(0,-.227,.032));
  palm.sub(body.position).applyQuaternion(body.quaternion.clone().invert());
  assert.ok(box.distanceToPoint(palm)<.085);
}
console.log('PASS courier gait, slopes, transitions, carry',{ticks,rays});
gear.dispose?.();activities.dispose?.();market.dispose();world.dispose();
