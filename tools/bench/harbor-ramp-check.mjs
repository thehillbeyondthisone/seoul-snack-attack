import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VehiclePhysics, DEFAULT_PARAMS } from '../../src/vehicle/physics.js';
import { getVehicle } from '../../src/game/data/vehicles.js';
import { STUNT_POCHA_PARAMS } from '../../src/vehicle/stunt-profile.js';
import { harborRampLayout, openHarborRampApron } from '../../src/world/harbor-ramp-layout.js';
import { harborPath } from '../../src/world/harbor-layout.js';
import { openHarborJunctions, harborJunctionAt } from '../../src/world/harbor-routes.js';
import { ribbon } from '../../src/world/building-assembly.js';
import { driveHarborRamp } from './harbor-ramp-driver.mjs';
import { inspectGlb } from '../blender/inspect.mjs';

const layout=harborRampLayout(),meta=JSON.parse(fs.readFileSync('public/assets/world/harbor-loading-ramp.json'));
const [ox,y,z]=layout.origin;
assert.equal(layout.workshopId,'quay-workshop');
assert.ok(Math.abs(z-layout.bypass.z)>meta.width/2+layout.bypass.width/2,'the entire coast road clears the ramp');
const path=harborPath(),curb=openHarborRampApron(openHarborJunctions(ribbon(path,6,8.4,.275),path),path,layout);
for(const i of curb.index.array){const p=path[Math.floor(i/2)];assert.ok(!(p[1]===-80&&Math.abs(p[0]-ox)<20),'raised pavement removed from loading entrance');}
const retainedSegments=new Set(Array.from(curb.index.array).filter((_,i)=>i%6===0).map(i=>i/2));
for(let i=0;i<path.length;i++){
  const a=path[i],b=path[(i+1)%path.length],inLoading=p=>p[1]===-80&&Math.abs(p[0]-ox)<=22;
  const cut=harborJunctionAt(...a)||harborJunctionAt(...b)||inLoading(a)||inLoading(b);
  assert.equal(retainedSegments.has(i),!cut,'apron and junction cuts compose without removing unrelated pavement');
}
curb.dispose();
const parts=[new T.PlaneGeometry(100,50).rotateX(-Math.PI/2).translate(0,y,-75)];
for(const m of meta.collisionMeshes){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(m.positions.flatMap(p=>[p[0]+ox,p[1]+y,p[2]+z]),3));g.setIndex(m.indices);g.computeVertexNormals();parts.push(g);}
for(const b of meta.collision)parts.push(new T.BoxGeometry(...b.size).translate(b.center[0]+ox,b.center[1]+y,b.center[2]+z));
const nonIndexed=parts.map(g=>{const n=g.toNonIndexed();n.deleteAttribute('uv');return n;}),geo=mergeGeometries(nonIndexed),bvh=new MeshBVH(geo),ray=new T.Ray();
const world={killY:-12,raycast(o,d,far=100){ray.origin.copy(o);ray.direction.copy(d);return bvh.raycastFirst(ray,T.DoubleSide,0,far);},findGround(x,z){return this.raycast(new T.Vector3(x,24,z),new T.Vector3(0,-1,0),40);}};
const spec=JSON.parse(fs.readFileSync('public/assets/vehicles/pocha.json')),def=getVehicle('pocha'),p=new VehiclePhysics(world);
Object.assign(p.params,DEFAULT_PARAMS,def.params,STUNT_POCHA_PARAMS,{collisionHalf:def.collisionHalf,bumperY:def.bumperY});
p.attach({wheelRadius:spec.wheelRadius,wheels:Object.fromEntries(Object.entries(spec.wheels).map(([k,w])=>[k,{localPos:new T.Vector3(...w.hub),radius:w.radius}]))});
for(const wet of [0,1])for(const speed of [35,40,45]){
  const r=driveHarborRamp({physics:p,T,layout,targetKmh:speed,wet});console.log(JSON.stringify(r));
  assert.ok(r.complete&&r.landed&&r.longestAir>=.3&&r.maxTilt<25&&r.maxError<.3&&r.grounded>=3,'recommended pace earns a controlled native jump and stable landing');
  assert.equal(r.impacts.length,0,'no bumper impact on the loading lip');
}
for(const wet of [0,1])for(const direction of [-1,1]){
  const r=driveHarborRamp({physics:p,T,layout,mode:'bypass',targetKmh:75,wet,direction});
  assert.ok(r.complete&&r.airSeconds<.05&&r.maxTilt<3&&r.impacts.length===0,'clear bypass both directions');
}
const asset=await inspectGlb('public/assets/world/harbor-loading-ramp.glb');
assert.ok(asset.tris<12000&&asset.bytes<700000);assert.equal(asset.cameras,0);assert.equal(asset.lights,0);
assert.ok(fs.statSync('tools/blender/previews/harbor-loading-ramp.png').size>10000,'required preview exists');
console.log(`PASS MCP ramp: ${asset.tris} triangles / ${asset.bytes} bytes; six native jumps, four coast bypasses and an open loading apron`);
