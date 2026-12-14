// Isolated actual-physics road-envelope test; no browser or Blender process.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { harborPath, harborHeightAt, HARBOR_PLACEMENTS, HARBOR_COURTS, HARBOR_SHOPS } from '../../src/world/harbor-layout.js';
import { ribbon } from '../../src/world/building-assembly.js';
import { VehiclePhysics, DEFAULT_PARAMS } from '../../src/vehicle/physics.js';
import { getVehicle } from '../../src/game/data/vehicles.js';
import { STUNT_POCHA_PARAMS } from '../../src/vehicle/stunt-profile.js';
const path=harborPath(),points=path.map(([x,z,y])=>new T.Vector3(x,y+.05,z));
for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],d=Math.hypot(b.x-a.x,b.z-a.z);assert.ok(d>0&&d<2.7);assert.ok(Math.abs(b.y-a.y)/d<=.038);assert.ok(Math.abs(harborHeightAt(a.x,a.z)-(a.y-.05))<.001);}
for(const p of [...HARBOR_PLACEMENTS,...HARBOR_COURTS])assert.ok(Math.abs(harborHeightAt(p.x,p.z)-p.y)<.001);
assert.equal(HARBOR_SHOPS.length,3);assert.equal(HARBOR_COURTS.length,2);
console.log('PASS closed geometry, <=3.8% road grade, matching road/building/court datums');
const g=ribbon(path,-6,6,.05).toNonIndexed();g.deleteAttribute('uv');const bvh=new MeshBVH(g),ray=new T.Ray();
const world={killY:-12,raycast(o,d,far=100){ray.origin.copy(o);ray.direction.copy(d);return bvh.raycastFirst(ray,T.DoubleSide,0,far);},findGround(x,z){return this.raycast(new T.Vector3(x,20,z),new T.Vector3(0,-1,0),40);}};
const s=JSON.parse(fs.readFileSync(new URL('../../public/assets/vehicles/pocha.json',import.meta.url))),def=getVehicle('pocha'),dt=1/120,n={throttle:0,brake:0,steer:0,handbrake:false};
for(const wet of [0,1])for(const direction of [-1,1]){
  const p=new VehiclePhysics(world);Object.assign(p.params,DEFAULT_PARAMS,def.params,STUNT_POCHA_PARAMS,{collisionHalf:def.collisionHalf,bumperY:def.bumperY});
  p.attach({wheelRadius:s.wheelRadius,wheels:Object.fromEntries(Object.entries(s.wheels).map(([k,w])=>[k,{localPos:new T.Vector3(...w.hub),radius:w.radius}]))});p.place(new T.Vector3(-36,.85,-80),direction*Math.PI/2);p.wetness=wet;
  for(let i=0;i<480;i++){p.controls={...n};p.step(dt);}let distance=0,margin=99,tilt=0,last=p.position.clone();p.velocity.set(direction*75/3.6,0,0);
  for(let i=0;i<36*120;i++){
    let nearest=0,best=Infinity;for(let j=0;j<points.length;j++){const d=p.position.distanceToSquared(points[j]);if(d<best){best=d;nearest=j;}}
    const speed=Math.hypot(p.velocity.x,p.velocity.z),look=10+speed*.5;let j=nearest,walk=0;
    while(walk<look){const k=(j+direction+points.length)%points.length;walk+=points[j].distanceTo(points[k]);j=k;}
    const local=points[j].clone().sub(p.position).applyQuaternion(p.quaternion.clone().invert()),angle=Math.atan2(local.x,local.z),steering=Math.atan2(2*s.wheelbase*Math.sin(angle),look),lock=T.MathUtils.lerp(p.params.steerLockLow,p.params.steerLockHigh,Math.min(1,speed/30)),error=75/3.6-speed;
    p.controls={...n,steer:T.MathUtils.clamp(-steering/lock,-1,1),throttle:T.MathUtils.clamp(.1+error*.7,0,1),brake:T.MathUtils.clamp(-error*.5,0,1)};p.step(dt);distance+=p.position.distanceTo(last);last.copy(p.position);
    const q=points[nearest],next=points[(nearest+direction+points.length)%points.length],f=new T.Vector3(0,0,1).applyQuaternion(p.quaternion),delta=Math.atan2(f.x,f.z)-Math.atan2(next.x-q.x,next.z-q.z),deviation=Math.hypot(p.position.x-q.x,p.position.z-q.z),support=1.596*Math.abs(Math.cos(delta))+2.5*Math.abs(Math.sin(delta));margin=Math.min(margin,6-deviation-support);tilt=Math.max(tilt,Math.acos(T.MathUtils.clamp(new T.Vector3(0,1,0).applyQuaternion(p.quaternion).y,-1,1))*180/Math.PI);if(p.position.y< -2)break;
  }
  console.log(JSON.stringify({wet,direction,metres:+distance.toFixed(1),conservativeVisualClearanceM:+margin.toFixed(2),maxTilt:+tilt.toFixed(2)}));assert.ok(distance>650&&margin>.5&&tilt<25,'75 km/h loop envelope');
}
console.log('PASS dry/wet both directions with actual VehiclePhysics; scripted steering is test-only');
