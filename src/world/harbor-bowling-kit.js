import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// One original Blender GLB; native PropWorld owns every movable instance.
export async function loadHarborBowlingDefs(loader, defs, withBase) {
  const [gltf,response]=await Promise.all([
    loader.loadAsync(withBase('assets/world/harbor-bowling-kit.glb')),
    fetch(withBase('assets/world/harbor-bowling-kit.json')),
  ]);
  if(!response.ok)throw new Error(`Crate Club metadata: ${response.status}`);
  const meta=await response.json();gltf.scene.updateMatrixWorld(true);
  for(const [id,nodeName,mass,body] of [
    ['crate','bowling_crate',4,'dynamic'],['pin','bowling_pin',1.6,'dynamic'],['sign','bowling_sign',0,'decor'],
  ]){
    const root=gltf.scene.getObjectByName(nodeName);
    if(!root)throw new Error(`Crate Club template missing: ${nodeName}`);
    const pieces=[],materials=[];
    root.traverse(o=>{
      if(!o.isMesh)return;
      const g=o.geometry.clone().applyMatrix4(o.matrixWorld);
      for(const key of Object.keys(g.attributes))if(!['position','normal'].includes(key))g.deleteAttribute(key);
      // glTF creates one Three mesh per material primitive.
      if(Array.isArray(o.material))throw new Error(`Unexpected grouped Crate Club primitive: ${o.name}`);
      g.clearGroups();pieces.push(g);materials.push(o.material);
      o.material.roughness=Math.max(.5,o.material.roughness);
    });
    const geometry=mergeGeometries(pieces,true);pieces.forEach(g=>g.dispose());
    if(!geometry)throw new Error(`Crate Club geometry merge failed: ${nodeName}`);
    const key=`harbor-bowling:${id}`,size=new THREE.Vector3(...meta.templates[nodeName].size);
    defs.set(key,{key,pack:'harbor-bowling',geometry,material:materials,size,
      catalog:{volume:size.x*size.y*size.z},meta:{name:id,body,mass,shape:'box',restitution:.18,friction:.7}});
  }
}

export function harborBowlingPlacements(layout,city) {
  return [...layout.pins,...layout.crates,{id:'reset-sign',key:'harbor-bowling:sign',point:layout.resetPoint}]
    .map(p=>({...p,position:new THREE.Vector3(p.point[0],p.id==='reset-sign'?layout.groundY:city.findGround(...p.point)?.point.y??layout.groundY,p.point[1]),
      quaternion:new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),-Math.PI/2),tile:0}));
}
