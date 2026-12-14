import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {KEEP_LEVEL_TILT_RADIANS,KEEP_LEVEL_AIR_SECONDS} from '../game/keep-level-food.js';
import {dishPaint} from './market-menu.js';

// A second copy of the existing spring tray serves as a fold-out luggage
// shelf. Bake its enamel colors into one draw. The playable tray, the hitch
// and the actual grade-compensated damage sample stay independent.
function rack(model) {
  const parts=[];
  model.traverse(o=>{
    if(!o.isMesh)return;
    const g=o.geometry.clone();
    const colors=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3)o.material.color.toArray(colors,i);
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));
    parts.push(g);
  });
  const mesh=new THREE.Mesh(mergeGeometries(parts),new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:.56,emissive:0x122928,side:THREE.DoubleSide,
  }));
  for(const g of parts)g.dispose();
  mesh.name='야식 배달 · fold-out rack';
  mesh.scale.set(.91,.72,.7);
  mesh.position.set(-.25,-1.86,-2.76);
  mesh.visible=false;
  return mesh;
}

export function createCargo({truck,physics,player,night,gear,bori}) {
  const shelf=rack(gear.tray.visual);
  truck.group.add(shelf);
  const Y=new THREE.Vector3(0,1,0), bag=new THREE.Matrix4();
  const mount=new THREE.Vector3(),scale=new THREE.Vector3();
  const materials=new WeakMap();
  let model=null,offset=0,rate=0;
  function dress(food) {
    const first=food.models[0];
    if(!first || model===first)return;
    model=first;
    // The food shelf uses shared template materials. Tint just the order
    // clones so the cup matches the giant gochujang cups on the road.
    const paint=dishPaint(food.root.userData.foodModelId);
    first.traverse(node=>{
      if(!node.isMesh)return;
      const source=node.material;
      if(!materials.has(source)){
        const m=source.clone();
        if(paint[source.name])m.color.set(paint[source.name]);
        m.emissive.copy(m.color).multiplyScalar(.24);
        materials.set(source,m);
      }
      node.material=materials.get(source);
      node.receiveShadow=true;
    });
  }
  function update(dt,order,food) {
    dress(food);
    const root=food.root, inTransit=order.state==='delivering';
    shelf.visible=inTransit && player.isDriving && root.visible;
    if(!shelf.visible) {
      offset=rate=0;
      if(!inTransit || player.isDriving || !root.visible)return;
      // Keep the dish seated on the moving lid of Bori's insulated case
      // even through the jacket's sprint, dive and umbrella poses.
      bori.rig.jacket.updateMatrix();bori.rig.case.updateMatrix();
      bag.multiplyMatrices(bori.rig.jacket.matrix,bori.rig.case.matrix);
      bag.decompose(root.position,root.quaternion,scale);
      root.position.copy(mount.set(-.19,.182,-.249).applyMatrix4(bag));
      root.scale.setScalar(.18);
      return;
    }
    const reduced=night.preferences.reduced;
    const level=order.order.dish.type==='level';
    const sample=order.foodSample;
    const spilling=level && (sample.tiltRadians>KEEP_LEVEL_TILT_RADIANS || sample.airSeconds>KEEP_LEVEL_AIR_SECONDS);
    shelf.material.emissive.setHex(spilling?0xb91c0e:0x102029);
    const target=reduced?0:THREE.MathUtils.clamp(-physics.latG*.11,-.18,.18);
    for(let left=dt;left>0;left-=1/120) {
      const t=Math.min(left,1/120);
      rate+=((target-offset)*105-rate*13)*t;
      offset+=rate*t;
    }
    if(reduced)offset=rate=0;
    const stretch=!reduced && physics.groundedWheels===0?.95:.72;
    shelf.scale.y=THREE.MathUtils.damp(shelf.scale.y,stretch,18,dt);
    // Tray deck in the original kit is 180 mm above the base.
    root.position.copy(shelf.position).addScaledVector(Y,.18*shelf.scale.y);
    root.position.x+=offset;
    root.position.applyQuaternion(physics.quaternion).add(physics.meshPosition);
    root.quaternion.copy(physics.quaternion);
    root.scale.setScalar(level?.72:.65);
  }
  return {shelf,update};
}
