import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { marketFixture,DT } from './midnight-market-fixture.mjs';
import { loadMarketMenu,marketLayout } from '../../src/midnight/market-menu.js';
import { marketShadows } from '../../src/midnight/market-shadows.js';

const {market,manager,world}=await marketFixture();
const name='Midnight market · shadows',batch=market.group.getObjectByName(name);
const draw=()=>batch.geometry.attributes.position.data.version;
const initial=draw(),shape=world.bvh.shapecast,ray=world.raycast;
let queries=0;
world.bvh.shapecast=function(...args){queries++;return shape.apply(this,args);};
world.raycast=function(...args){queries++;return ray.apply(this,args);};
for(let i=0;i<360;i++) {
  market.fixed(DT,false);
  const before=queries;
  market.update(DT);
  assert.equal(queries,before,'sleeping dishes must not project again');
}
assert.equal(draw(),initial,'no idle shadow uploads');
for(let i=0;i<260;i++) {
  market.fixed(DT,i===0);
  market.update(DT);
  const {attributes,drawRange}=batch.geometry;
  assert.ok(drawRange.count<=attributes.position.count);
  for(let j=0;j<drawRange.count;j++){
    assert.ok(attributes.footprint.getZ(j)>0 && attributes.footprint.getZ(j)<=Math.fround(.81));
  }
}
assert.ok(draw()>initial+100 && market.snapshot().flung>=6,'live bell physics updates shadows');
world.bvh.shapecast=shape;world.raycast=ray;
market.dispose();

const menu=await loadMarketMenu(manager,'/'),{homes}=marketLayout(world,menu);
const single=new THREE.Group(),food={center:new THREE.Vector3(),matrix:new THREE.Matrix4(),dish:null};
const probe=marketShadows(single,world,[food]),mesh=single.getObjectByName(name);
const tri=new THREE.Triangle(),nearest=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
let covered=0;
function checkSupport(point) {
  const {attributes:{position},drawRange}=mesh.geometry;
  assert.ok(mesh.visible && drawRange.count);
  for(let i=0;i<drawRange.count;i+=3){
    tri.setFromAttributeAndIndices(position,i,i+1,i+2);
    tri.closestPointToPoint(point,nearest);
    if(nearest.distanceToSquared(point)<1e-8){covered++;return;}
  }
  assert.fail('uncovered support point '+point.toArray().join(', '));
}
for(const {home,orientation,dish} of homes){
  food.dish=dish;
  food.matrix.makeRotationFromQuaternion(orientation);
  food.center.copy(up).applyQuaternion(orientation).multiplyScalar(dish.size.y*.5).add(home);
  probe.update(home);
  const support=world.findGround(home.x,home.z).point;
  checkSupport(support);
  for(let k=0;k<8;k++){
    const a=k*Math.PI/4,r=dish.size.x*.46;
    checkSupport(world.findGround(home.x+r*Math.cos(a),home.z+r*Math.sin(a)).point);
  }
  const touch=mesh.geometry.attributes.footprint;
  const density=touch.getZ(0),core=touch.getW(0);
  assert.ok(density>.70 && core>.31);
  food.center.y+=4;
  probe.update(home);
  checkSupport(support);
  const loft=mesh.geometry.attributes.footprint;
  assert.ok(loft.getZ(0)<density*.5 && loft.getW(0)<core*.5,'a softer edge and a lighter shadow');
  food.center.y+=10;
  probe.update(home);
  assert.ok(!mesh.visible);
}
probe.dispose();world.dispose();
console.log('PASS market idle queries, uploads, bell launch and road contact',{dishes:homes.length,covered});

// Exercise a high-detail court where the projection crosses many more
// triangles than a normal road. Check width changes as a bottle tips over.
const ground=new THREE.PlaneGeometry(4,4,32,32).rotateX(-Math.PI/2);
const bvh=new MeshBVH(ground),line=new THREE.Ray();
const dense={bvh,raycast(center,dir,far){
  line.set(center,dir);return bvh.raycastFirst(line,THREE.DoubleSide,0,far);
}};
food.dish=menu[0];food.matrix.identity();
const field=marketShadows(single,dense,[food]),patch=single.getObjectByName(name);
function length() {
  field.update(food.center);
  const {attributes:{position,footprint},drawRange}=patch.geometry;
  assert.ok(drawRange.count>3*512 && drawRange.count<=position.count);
  for(let i=0;i<drawRange.count;i++) {
    if(Math.abs(position.getX(i))>.5 && Math.abs(position.getZ(i))<.01) {
      return Math.abs(position.getX(i)/footprint.getX(i));
    }
  }
  assert.fail('missing long axis');
}
food.center.set(0,food.dish.size.y*.5,0);
const standing=length();
food.matrix.makeRotationZ(-Math.PI/2);food.center.y=food.dish.size.x*.5;
const rolling=length();
assert.ok(rolling>standing*1.5);
field.dispose();ground.dispose();
menu.forEach(d=>{d.geometry.dispose();d.lid?.dispose();});
console.log('PASS dense support and orientation',{standing,rolling});
