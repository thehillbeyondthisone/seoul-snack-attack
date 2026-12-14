// New route geometry, real route guidance and actual truck physics.
import { driveHarborCircuit } from './harbor-route-driver.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { harborPath, HARBOR_PLACEMENTS, HARBOR_COURTS } from '../../src/world/harbor-layout.js';
import { BUILDINGS } from '../../src/world/building-catalog.js';
import { ribbon } from '../../src/world/building-assembly.js';
import { HARBOR_LANES, HARBOR_JUNCTIONS, harborLaneGeometry, harborJunctionGeometry, harborRoutesHeightAt, harborRoutesGraph, openHarborJunctions } from '../../src/world/harbor-routes.js';
import { createRoadGraph } from '../../src/world/road-network.js';
import { VehiclePhysics, DEFAULT_PARAMS } from '../../src/vehicle/physics.js';
import { getVehicle } from '../../src/game/data/vehicles.js';
import { STUNT_POCHA_PARAMS } from '../../src/vehicle/stunt-profile.js';

const coast = harborPath(), data = harborRoutesGraph();
const bounds = new T.Box3(new T.Vector3(-140,-6,-110),new T.Vector3(140,35,110));
const graph = createRoadGraph({ ...data, nodes: data.nodes.map(n=>({...n,position:new T.Vector3(...n.position)})), bounds });
assert.equal(data.edges.length-data.nodes.length+1,3,'three independent loops');
assert.equal([...graph.adjacency.values()].filter(a=>a.length===3).length,4,'four welded junctions');
const bays = { south:new T.Vector3(24,0,-80), north:new T.Vector3(21,6,80) };
const route = graph.findRoute(bays.south,bays.north);
assert.ok(route.edgeIds.some(id=>id.startsWith('market-cut')),'guidance uses the market cut');
assert.ok(route.distance<225,'a materially shorter north/south route');
for(const p of [...HARBOR_PLACEMENTS,...HARBOR_COURTS])assert.ok(Math.abs(harborRoutesHeightAt(p.x,p.z)-p.y)<.001,'existing lots remain supported');
const parts=[ribbon(coast,-6,6,.05),...HARBOR_LANES.map(l=>harborLaneGeometry(l.points,l.width)),...HARBOR_JUNCTIONS.map(harborJunctionGeometry)];
for(const lane of HARBOR_LANES){
  const g=harborLaneGeometry(lane.points,lane.width);
  assert.equal(g.index.count,(lane.points.length-1)*6,'open strip has no closing triangle');g.dispose();
  for(const [x,z,y] of lane.points){
    assert.ok(Math.abs(harborRoutesHeightAt(x,z)-y)<.001,'road matches terrain');
    for(const lot of HARBOR_PLACEMENTS){
      const spec=BUILDINGS.find(b=>b.id===lot.id);
      const dx=Math.max(Math.abs(x-lot.x)-(spec.footprint[0]/2+1),0),dz=Math.max(Math.abs(z-lot.z)-7,0);
      assert.ok(Math.hypot(dx,dz)>lane.width/2+2,'lane clears building foundation and door approach');
    }
  }
}
// The same index removal is used by both visual pavement and its collision.
const pavement=ribbon(coast,6,8.4,.275);openHarborJunctions(pavement,coast);
for(let i=0;i<pavement.index.count;i++){
  const v=Math.floor(pavement.index.array[i]/2),p=coast[v];
  assert.ok(!HARBOR_JUNCTIONS.some(j=>Math.hypot(p[0]-j.point[0],p[1]-j.point[1])<j.radius),'no raised junction barrier');
}
pavement.dispose();
const nonIndexed=parts.map(g=>{const n=g.toNonIndexed();n.deleteAttribute('uv');return n;}),geo=mergeGeometries(nonIndexed);
parts.forEach(g=>g.dispose());nonIndexed.forEach(g=>g.dispose());
const bvh=new MeshBVH(geo),ray=new T.Ray();
const world={killY:-12,raycast(o,d,far=100){ray.origin.copy(o);ray.direction.copy(d);return bvh.raycastFirst(ray,T.DoubleSide,0,far);},findGround(x,z){return this.raycast(new T.Vector3(x,20,z),new T.Vector3(0,-1,0),40);}};
const spec=JSON.parse(fs.readFileSync(new URL('../../public/assets/vehicles/pocha.json',import.meta.url))),def=getVehicle('pocha');
for(const lane of HARBOR_LANES)for(const wet of [0,1])for(const direction of [-1,1]){
  const p=new VehiclePhysics(world);Object.assign(p.params,DEFAULT_PARAMS,def.params,STUNT_POCHA_PARAMS,{collisionHalf:def.collisionHalf,bumperY:def.bumperY});
  p.attach({wheelRadius:spec.wheelRadius,wheels:Object.fromEntries(Object.entries(spec.wheels).map(([k,w])=>[k,{localPos:new T.Vector3(...w.hub),radius:w.radius}]))});
  const report=driveHarborCircuit({physics:p,T,coast,lane,spec,wet,direction});
  console.log(JSON.stringify(report));
  assert.ok(report.complete&&report.maxError<3&&report.maxTilt<20&&report.airSeconds<.2,'full route including joins, without terrain hiding an off-road excursion');
}
console.log(`PASS three loops, welded joins, shorter guidance, unchanged shop support; ${route.distance.toFixed(1)} m Hotteok/Dumpling road route`);
