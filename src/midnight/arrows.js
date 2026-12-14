import * as THREE from 'three';

// Painted directions stay anchored to the asphalt, even on the banked turns.
// All eight chevrons share one draw. Their vertices follow the collision mesh.
export function roadPaint(world,scene,bends=new Set()) {
  const slotCount=8;
  const down=new THREE.Vector3(0,-1,0), origin=new THREE.Vector3();
  const position=new THREE.BufferAttribute(new Float32Array(slotCount*6*3),3);
  const colors=new THREE.BufferAttribute(new Float32Array(slotCount*6*4),4);
  const geometry=new THREE.BufferGeometry();
  const indices=[];
  for(let i=0;i<slotCount;i++) {
    const k=i*6;
    indices.push(k,k+1,k+3,k,k+3,k+2,k+2,k+3,k+5,k+2,k+5,k+4);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position',position.setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color',colors.setUsage(THREE.DynamicDrawUsage));
  const paint=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,toneMapped:false,
    side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
  }));
  paint.material.forceSinglePass=true;
  paint.name='길 안내 · directions';
  paint.visible=false;paint.frustumCulled=false;
  scene.add(paint);
  const v=new THREE.Vector3(), last=new THREE.Vector3(Infinity,0,0);
  let previous;
  const form=[[-1.1,-.58],[-1.1,-.16],[0,.04],[0,.61],[1.1,-.58],[1.1,-.16]];
  function update(route) {
    if (!route?.dir) {paint.visible=false;previous=null;return;}
    const {path,dir,index}=route;
    const start=path[0];
    if(previous===dir && paint.visible && last.distanceToSquared(start)<.01)return;
    previous=dir;last.copy(start);
    let count=0;
    for(let i=1;i<path.length-1 && count<slotCount;i++) {
      if((index+dir*i)%4!==0)continue;
      const p=path[i],d=p.distanceTo(start);
      if(d<4 || d>64)continue;
      const reach=THREE.MathUtils.smoothstep(d,4,11)*(1-THREE.MathUtils.smoothstep(d,30,64));
      const n=world.index.points.length-1;
      const turn=bends.has((n+index+dir*i)%n);
      v.subVectors(path[i+1],path[i-1]).setY(0).normalize();
      let clear=true;
      for(let j=0;j<6;j++) {
        const [side,fwd]=form[j];
        origin.set(p.x+v.x*fwd-v.z*side,p.y+3,p.z+v.z*fwd+v.x*side);
        const ground=world.raycast(origin,down,6);
        if(!ground || Math.abs(ground.face.normal.y)<.62) {clear=false;break;}
        const k=count*6+j;
        position.setXYZ(k,origin.x,ground.point.y+.066,origin.z);
        if(turn)colors.setXYZW(k,1,j%2?.79:.28,j%2?.08:.012,reach*(j%2?.98:.84));
        else colors.setXYZW(k,j%2?.8:.028,1,.83,reach*(j%2?.92:.52));
      }
      if(clear)count++;
    }
    geometry.setDrawRange(0,count*12);
    paint.visible=count>0;
    colors.needsUpdate=position.needsUpdate=true;
  }
  return {paint,update};
}
