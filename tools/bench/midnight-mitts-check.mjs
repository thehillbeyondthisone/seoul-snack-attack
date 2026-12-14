// Project both glove meshes across the rack's full range at the shipped eye
// point. Check the real dials as well as palm contact with the animated rim.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { marketFixture } from './midnight-market-fixture.mjs';
import { loadInterior } from '../../src/vehicle/interior.js';
import { dressCourier } from '../../src/midnight/courier.js';
import { createMitts } from '../../src/midnight/mitts.js';

const f = await marketFixture();
const {player,physics}=f;
const interior=await loadInterior(f.manager,player.getVehicleDef());
const bori=await dressCourier(f);
const wheel=interior.group.getObjectByName('steering_wheel');
const mitts=createMitts({interior,bori,physics});
const mount=wheel.getObjectByName('Bori · steering');
assert.equal(new Set(mount.children.map(c=>c.material)).size,1);
for(const child of mount.children) {
  assert.notEqual(child.material,bori.rig.jacket.material,'cab cutaway cannot dissolve the walking courier');
}
const camera=new THREE.PerspectiveCamera(68,16/9,.1,2200);
camera.rotation.y=Math.PI;
const needle=id=>interior.group.getObjectByName('needle_'+id).getWorldPosition(new THREE.Vector3());
const speed=needle('speed'),fuel=needle('fuel');
// The left and right dials are 36 cm apart. Include their bezels.
const dials=[[speed,.076],[fuel,.046],[fuel.clone().add(new THREE.Vector3(-.36,0,0)),.046]];
const original=['armL','armR','mittL','mittR'].map(k=>[k,bori.rig[k].matrix.clone()]);
const p=new THREE.Vector3(), projected=new THREE.Matrix4();
const elapsed=1/60;
const spans=[];
let clearance=Infinity, samples=0;
interior.setVisible(true);
for (const reduced of [false,true]) {
  let span=0,previous=-Infinity;
  for(let i=-62;i<=62;i++) {
    physics.steerAngle=i/100;
    interior.update(elapsed,physics);
    const steering=wheel.quaternion.clone();
    mitts.update(elapsed,{cockpit:true,reduced});
    assert.ok(wheel.quaternion.equals(steering) && mount.visible);
    assert.equal(physics.steerAngle,i/100);
    interior.group.updateMatrixWorld(true);
    const gloves=['L','R'].map(id=>mount.getObjectByName('driver-mitt'+id));
    for(const glove of gloves) {
      const palm=wheel.worldToLocal(p.set(0,-.227,.032).applyMatrix4(glove.matrixWorld));
      assert.ok(Math.abs(Math.hypot(palm.x,palm.z)-.185)<.0001 && Math.abs(palm.y)<.01);
    }
    const difference=gloves[1].getWorldPosition(p).y-gloves[0].getWorldPosition(new THREE.Vector3()).y;
    assert.ok(difference>=previous-1e-6,'steering never reverses the grip or crosses arms');
    previous=difference;
    span=Math.max(span,Math.abs(difference));
    // Full turn in either direction with neutral, braking or accelerating
    // head sway, corresponding to 1 g sustained in that direction.
    for(const g of [-1,0,1]) {
      camera.position.copy(interior.eye).add(new THREE.Vector3(-i/62*.018,-Math.abs(g)*.006,-g*.014));
      camera.updateMatrixWorld(true);
      const circles=dials.map(([center,r])=>{
        const c=center.clone().project(camera);
        return {x:c.x*640,y:c.y*360,r:360*r*camera.projectionMatrix.elements[5]/(center.z-camera.position.z)};
      });
      for(const glove of gloves) {
        projected.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(glove.matrixWorld);
        const pos=glove.geometry.attributes.position;
        for(let j=0;j<pos.count;j++) {
          p.fromBufferAttribute(pos,j).applyMatrix4(projected);
          for(const dial of circles) {
            const dx=p.x*640-dial.x, dy=p.y*360-dial.y;
            clearance=Math.min(clearance,Math.sqrt(dx*dx+dy*dy)-dial.r);
          }
        }
      }
      samples++;
    }
  }
  spans.push(span);
}
assert.ok(spans[0]>spans[1] && spans[1]>.03,'reduced mode keeps visible, shorter travel');
assert.ok(clearance>0,'no glove covers a dial, minimum clearance '+clearance+' px');
for (const [key,before] of original) {
  bori.rig[key].updateMatrix();
  assert.ok(before.equals(bori.rig[key].matrix),'original walk pose unchanged');
}
interior.setVisible(false);
mitts.update(0,{cockpit:true,reduced:false});
assert.equal(mount.visible,false);
console.log('PASS '+samples+' steering and sway samples, clearance '+clearance.toFixed(1)+' px at 1280×720');
f.market.dispose(); f.world.dispose();
