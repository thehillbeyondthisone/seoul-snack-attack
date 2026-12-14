import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function loadHarborCourtyard(manager,group,collision,collisionMeshes,layout) {
  const [gltf,response]=await Promise.all([
    new GLTFLoader(manager).loadAsync('assets/world/harbor-courtyard.glb'),
    fetch('assets/world/harbor-courtyard.json'),
  ]);
  if(!response.ok)throw new Error(`Harbor courtyard metadata: ${response.status}`);
  const meta=await response.json(),origin=new THREE.Vector3(...layout.origin);
  gltf.scene.name="Cat's Cut · pedestrian courtyard";gltf.scene.position.copy(origin);group.add(gltf.scene);
  // Blender suffixes rebuilt objects; GLTFLoader also sanitizes punctuation.
  // Bind by the source name retained in userData, then assign runtime names.
  const animatedNodes={};
  for(const [role,name] of Object.entries(meta.animatedNodes)){
    let part;gltf.scene.traverse(o=>{if(o.userData.name===name||o.name===name)part=o;});
    if(!part)throw new Error(`Courtyard asset is missing ${role}`);
    part.name='harbor-courtyard-'+role;animatedNodes[role]=part.name;
  }
  const transform=p=>new THREE.Vector3(...p).add(origin).toArray();
  for(const b of meta.collision)collision.push({...b,name:layout.id+'/'+b.name,center:transform(b.center)});
  for(const m of meta.collisionMeshes)collisionMeshes.push({...m,name:layout.id+'/'+m.name,positions:m.positions.map(transform)});
  const heart=gltf.scene.getObjectByName(animatedNodes.heart);heart.visible=false;
  return {...layout,gateWidth:meta.gateWidth,gateHeight:meta.gateHeight,animatedNodes};
}
