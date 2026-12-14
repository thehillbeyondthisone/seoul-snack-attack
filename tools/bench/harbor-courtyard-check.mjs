import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { harborCourtyardLayout } from '../../src/world/harbor-courtyard-layout.js';
import { CourtyardDiscovery } from '../../src/game/courtyard-discovery.js';
import { walkHarborCourtyard } from './harbor-courtyard-driver.mjs';
import { inspectGlb } from '../blender/inspect.mjs';

const l=harborCourtyardLayout(),meta=JSON.parse(fs.readFileSync('public/assets/world/harbor-courtyard.json')),[ox,oy,oz]=l.origin;
const parts=meta.collision.map(b=>new T.BoxGeometry(...b.size).translate(b.center[0]+ox,b.center[1]+oy,b.center[2]+oz));
parts.push(new T.BoxGeometry(100,.2,100).translate(ox,oy-1.55,oz));
// Existing Dumpling foundation at the far end of the new threshold apron.
parts.push(new T.BoxGeometry(10,.5,12).translate(21,6.025,60.6));
for(const m of meta.collisionMeshes){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(m.positions.flatMap(p=>[p[0]+ox,p[1]+oy,p[2]+oz]),3));g.setIndex(m.indices);g.computeVertexNormals();parts.push(g);}
const meshes=parts.map(g=>{const n=g.index?g.toNonIndexed():g.clone();n.deleteAttribute('uv');return n;}),g=mergeGeometries(meshes),bvh=new MeshBVH(g),ray=new T.Ray(),identity=new T.Matrix4();
const city={bvh,killY:-12,grid:{count:1,matrices:[identity],inverses:[identity],cellBounds:[new T.Box3(new T.Vector3(-50,-10,-50),new T.Vector3(60,40,110))]},raycast(o,d,far=100){ray.set(o,d);return bvh.raycastFirst(ray,T.DoubleSide,0,far);},findGround(x,z){return this.raycast(new T.Vector3(x,24,z),new T.Vector3(0,-1,0),40);}};
globalThis.document={createElement:()=>({style:{}}),body:{appendChild(){}}};
const { PlayerCharacter }=await import('../../src/character/controller.js');
const player=new PlayerCharacter({scene:new T.Scene(),city,phys:{position:new T.Vector3(),meshPosition:new T.Vector3(),velocity:new T.Vector3(),quaternion:new T.Quaternion(),speedKmh:0},getVehicleDef:()=>({collisionHalf:{x:1,z:2}}),gameplayProfile:'stunt'});
let discoveries=0;const tracker=new CourtyardDiscovery(l,()=>discoveries++);
for(const reverse of [false,true])for(const sprint of [false,true]){
  tracker.cancel();const r=walkHarborCourtyard({player,city,T,layout:l,reverse,sprint,onStep:p=>tracker.update(p.position)});
  console.log(JSON.stringify(r));assert.ok(r.complete&&r.grounded&&r.maxStep<.12,'courier walks/sprints through both narrow gates without a jump');
}
assert.equal(discoveries,1);assert.equal(tracker.traversals,4,'both directions complete the discovery path');
tracker.reset();for(const p of l.checkpoints)tracker.update(p,{onFoot:false});assert.equal(tracker.discovered,false,'truck proximity cannot discover the foot route');
tracker.update(l.checkpoints[0]);tracker.update(l.checkpoints[1]);tracker.update(l.checkpoints[2]);assert.equal(tracker.discovered,false,'warping between checkpoints does not discover the route');
tracker.reset();for(const p of l.route)tracker.update(p,{paused:true});assert.equal(tracker.direction,0,'pause does not track progress');
assert.ok(meta.gateWidth>.64&&meta.gateWidth<1.9,'courier fits; even the narrow van cannot fit');
const asset=await inspectGlb('public/assets/world/harbor-courtyard.glb');
assert.ok(asset.tris<35000&&asset.bytes<2300000);assert.equal(asset.cameras,0);assert.equal(asset.lights,0);
for(const name of Object.values(meta.animatedNodes))assert.ok(asset.nodes.some(n=>n.name===name),'each animated part survives export');
assert.ok(fs.statSync('tools/blender/previews/harbor-courtyard.png').size>20000);
console.log(`PASS native walking/sprinting, reversible discovery, pause/warp gates and MCP asset: ${asset.tris} triangles / ${asset.bytes} bytes`);
