// Actual shared world BVH, authored facade collision and the native truck.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createRuralValleyWorld, districtPoint } from '../../src/world/rural-valley.js';
import { terrainSampler, routeIndex } from '../../src/world/geodata-study.js';
import { routeStats } from '../../src/world/rural-valley-layout.js';
import { VehiclePhysics } from '../../src/vehicle/physics.js';
import { studyPochaParams, StudyDriveControls } from '../../src/vehicle/rural-profile.js';
import { getVehicle } from '../../src/game/data/vehicles.js';

const data = JSON.parse(fs.readFileSync('public/data/yangpyeong-valley.json')), base = JSON.parse(fs.readFileSync('public/data/yangpyeong-study.json'));
assert.deepEqual(data.origin,base.origin); assert.deepEqual(data.sources,base.sources);
assert.deepEqual(data.routes,base.routes); assert.ok(data.terrain.lonStep > 0 && data.terrain.latStep > 0);
assert.ok(Math.abs(terrainSampler(data)(-2053,-1937)-terrainSampler(base)(-2053,-1937))<.002,'extended DSM preserves source sample alignment');
const {route,districts,placements} = data.valley, n = route.points.length-1, stats = routeStats(route.points,true), hillStats = routeStats(route.points.slice(route.hillStartIndex));
assert.ok(stats.lengthM>7000 && stats.lengthM<7500 && stats.maxGradePercent<6.02 && hillStats.minRadiusM>140);
assert.deepEqual(route.points[0],route.points.at(-1)); assert.equal(districts.length,3);assert.equal(placements.length,9);
for (const p of route.points) assert.ok(p[0]>data.extent.minX+100 && p[0]<data.extent.maxX-100 && p[2]>data.extent.minZ+100 && p[2]<data.extent.maxZ-100);
const metadata = Object.fromEntries([...new Set(placements.map(p=>p.id))].map(id=>[id,JSON.parse(fs.readFileSync(`public/assets/world/${id}.json`))]));
const world = createRuralValleyWorld(data,{metadata,scenery:false}), points = world.index.points;
for(let i=0;i<n;i++) {
  const p=points[i],a=points[(i+n-1)%n],b=points[(i+1)%n], heading=Math.atan2(b.x-a.x,b.z-a.z);
  for(const offset of [-6.4,0,6.4]) {const x=p.x-Math.cos(heading)*offset,z=p.z+Math.sin(heading)*offset,h=world.findGround(x,z);assert.ok(h && Math.abs(h.point.y-p.y)<.04 && h.face.normal.y>.95,`full road width and terrain clearance at ${i}/${offset}`);}
}
const pos=world.road.attributes.position; for(let k=0;k<2;k++) assert.ok(new THREE.Vector3().fromBufferAttribute(pos,k).distanceTo(new THREE.Vector3().fromBufferAttribute(pos,pos.count-2+k))<1e-6,'welded loop seam');
for(const lot of placements) { const q=world.index.nearest(lot.x,lot.z,true);assert.ok(q.distance>40,'shop setback keeps road open');const roof=world.findGround(lot.x,lot.z);assert.ok(roof.point.y>lot.y+6,'transformed authored building collision'); }
for(const d of districts) for(const along of [-20,0,20]) for(const offset of [9,16,23,30,36]) { const p=districtPoint(d,along,offset),hit=world.findGround(p.x,p.z);assert.ok(hit && hit.face.normal.y>.90,`supported court at ${d.id}/${along}/${offset}`); }
console.log('PASS provenance, closed route, hill radii, grades, full 14m clearance, rotated building collision, three supported courts');
const def=getVehicle('pocha'),sidecar=JSON.parse(fs.readFileSync('public/assets/vehicles/pocha.json')),dt=1/120,neutral={throttle:0,brake:0,steer:0,handbrake:false};
function make(p,heading,wet) {const physics=new VehiclePhysics(world);Object.assign(physics.params,studyPochaParams(def));physics.attach({wheelRadius:sidecar.wheelRadius,wheels:Object.fromEntries(Object.entries(sidecar.wheels).map(([id,w])=>[id,{localPos:new THREE.Vector3(...w.hub),radius:w.radius}]))});physics.place(p.clone().add(new THREE.Vector3(0,2.5,0)),heading);physics.wetness=wet;for(let i=0;i<480;i++){physics.controls={...neutral};physics.step(dt);}return {physics,input:new StudyDriveControls()};}
function command(p,input,path,nearest,direction,targetKmh,closed=false) {
  const speed=Math.hypot(p.velocity.x,p.velocity.z),look=10+speed*.5,N=path.length-1;let j=nearest,walk=0;
  while(walk<look) {let next=j+direction;if(closed) next=(next+N)%N;else if(next<0 || next>=path.length) break;walk+=path[j].distanceTo(path[next]);j=next;}
  const local=path[j].clone().sub(p.position).applyQuaternion(p.quaternion.clone().invert()),angle=Math.atan2(local.x,local.z),steering=Math.atan2(2*sidecar.wheelbase*Math.sin(angle),look);
  const lock=THREE.MathUtils.lerp(p.params.steerLockLow,p.params.steerLockHigh,Math.min(1,speed/p.params.steerSpeedRef)),c=THREE.MathUtils.clamp(-steering/lock,-1,1),error=targetKmh/3.6-speed;
  p.controls=input.step(dt,{...neutral,steer:Math.sign(c)*Math.abs(c)**(1/1.25),throttle:THREE.MathUtils.clamp(.1+error*.7,0,1),brake:THREE.MathUtils.clamp(-error*.5,0,1)});p.step(dt);
}
for(const wet of [0,1]) for(const direction of [1,-1]) {
  const start=55,a=points[start],b=points[start+direction],{physics:p,input}=make(a,Math.atan2(b.x-a.x,b.z-a.z),wet);
  let prev=start,progress=0,minMargin=Infinity,maxTilt=0,peak=0,seconds=0;
  for(let step=0;step<480*120 && progress<n-1;step++) {
    const q=world.index.nearest(p.position.x,p.position.z);assert.ok(Number.isFinite(q.distance),'remain on supported circuit');
    let delta=q.index+q.t-prev;if(delta>n/2)delta-=n;if(delta< -n/2)delta+=n;progress+=delta*direction;prev=q.index+q.t;
    command(p,input,points,q.index,direction,80,true);seconds+=dt;
    const forward=new THREE.Vector3(0,0,1).applyQuaternion(p.quaternion),deltaHeading=Math.atan2(forward.x,forward.z)-q.heading,support=def.collisionHalf.x*Math.abs(Math.cos(deltaHeading))+def.collisionHalf.z*Math.abs(Math.sin(deltaHeading));
    minMargin=Math.min(minMargin,7-q.distance-support);maxTilt=Math.max(maxTilt,Math.acos(THREE.MathUtils.clamp(new THREE.Vector3(0,1,0).applyQuaternion(p.quaternion).y,-1,1))*180/Math.PI);peak=Math.max(peak,Math.hypot(p.velocity.x,p.velocity.z)*3.6);
    if(minMargin< -2 || p.position.y<0)break;
  }
  console.log(JSON.stringify({wet,direction,complete:progress>=n-1,seconds:+seconds.toFixed(1),peakKmh:+peak.toFixed(1),minMarginM:+minMargin.toFixed(2),maxTiltDeg:+maxTilt.toFixed(2)}));
  assert.ok(progress>=n-1 && minMargin>.5 && maxTilt<25 && peak>78,'complete 80km/h circuit with body clearance');
}
// Enter and leave each pull-off through real suspension/steering at 35 km/h.
for(const d of districts) {
  const path=[];
  for(let j=-30;j<=30;j++) {const p=points[d.index+j],a=points[d.index+j-1],b=points[d.index+j+1],heading=Math.atan2(b.x-a.x,b.z-a.z),offset=Math.abs(j)<=22?23*Math.cos(j/22*Math.PI/2)**2:0;const q=p.clone().add(new THREE.Vector3(-Math.cos(heading)*offset*d.side,0,Math.sin(heading)*offset*d.side));q.y=world.findGround(q.x,q.z).point.y;path.push(q);}
  const idx=routeIndex({points:path.map(p=>p.toArray())}),{physics:p,input}=make(path[0],Math.atan2(path[1].x-path[0].x,path[1].z-path[0].z),0);let maxError=0,steps=0;
  for(;steps<90*120;steps++){const q=idx.nearest(p.position.x,p.position.z,true);maxError=Math.max(maxError,q.distance);if(q.index>=path.length-3)break;command(p,input,path,q.index,1,35);assert.ok(p.position.y>0 && q.distance<5,'court approach must stay supported and clear');}
  assert.ok(steps<90*120,'court exit rejoins main road');console.log(JSON.stringify({court:d.id,complete:true,maxTrackingErrorM:+maxError.toFixed(2)}));
  const spawn=world.districtSpawn(d.id),reset=world.getSafeReset(spawn.position);assert.ok(world.index.nearest(reset.position.x,reset.position.z,true).distance<.001);
}
world.dispose();console.log('PASS four complete dry/wet circuit traversals and all three court entries/exits. Player feel remains human review.');
