import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function loadHarborRamp(manager,group,collision,collisionMeshes,layout) {
  const [gltf,response]=await Promise.all([
    new GLTFLoader(manager).loadAsync('assets/world/harbor-loading-ramp.glb'),
    fetch('assets/world/harbor-loading-ramp.json'),
  ]);
  if(!response.ok)throw new Error(`Harbor loading ramp metadata: ${response.status}`);
  const meta=await response.json(),origin=new THREE.Vector3(...layout.origin);
  gltf.scene.name='Air Mail · optional workshop loading jump';
  gltf.scene.position.copy(origin);group.add(gltf.scene);
  const transform=p=>new THREE.Vector3(...p).add(origin).toArray();
  for(const m of meta.collisionMeshes)collisionMeshes.push({...m,name:layout.id+'/'+m.name,positions:m.positions.map(transform)});
  for(const b of meta.collision)collision.push({...b,name:layout.id+'/'+b.name,center:transform(b.center)});
  addHarborRampPaint(group,layout);
  return {...layout,width:meta.width,height:meta.height,profile:meta.profile};
}

function addHarborRampPaint(group,ramp) {
  const gold=new THREE.MeshBasicMaterial({color:0xe6b65e,side:THREE.DoubleSide});
  const cream=new THREE.MeshBasicMaterial({color:0xf0dfc0,side:THREE.DoubleSide});
  const [ox,y,z]=ramp.origin;
  const paint=(g,m,name)=>{const o=new THREE.Mesh(g,m);o.name=name;group.add(o);};
  const stripe=(x,zz,w,d,m)=>paint(new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2).translate(x,y+.014,zz),m,'Workshop route paint');
  const arrow=(x,zz,m,direction=1)=>{
    const s=new THREE.Shape();s.moveTo(-1.2,-.17);s.lineTo(.25,-.17);s.lineTo(.25,-.6);s.lineTo(1.1,0);s.lineTo(.25,.6);s.lineTo(.25,.17);s.lineTo(-1.2,.17);s.closePath();
    paint(new THREE.ShapeGeometry(s).rotateX(-Math.PI/2).rotateY(direction<0?Math.PI:0).translate(x,y+.015,zz),m,'Workshop choice arrow');
  };
  for(const x of [-19.5,-10.5])arrow(ox+x,z,gold);
  for(const x of [-20,-10,0,10,20])arrow(ox+x,ramp.bypass.z-2.8,cream);
  for(const x of [-18,-6,6,18])arrow(ox+x,ramp.bypass.z+2.8,cream,-1);
  const land=ramp.landing;
  for(const side of [-1,1])stripe((land.minX+land.maxX)/2,z+side*land.width/2,land.maxX-land.minX,.12,gold);
  for(const x of [land.minX,land.maxX])stripe(x,z,.12,land.width,gold);
  function label(word,x,zz,width,materialColor) {
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=192;
    const ctx=canvas.getContext('2d');ctx.fillStyle=materialColor;ctx.font='900 96px Segoe UI, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(word,512,101);
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
    paint(new THREE.PlaneGeometry(width,width*192/1024).rotateX(-Math.PI/2).translate(x,y+.016,zz),new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:THREE.DoubleSide}),'Workshop '+word+' road cue');
  }
  label('JUMP  >',ox-15,z,5.4,'#e6b65e');
  label('COAST  >',ox-15,ramp.bypass.z-2.8,6,'#f0dfc0');
  label('LAND HERE',ox+11,z,6,'#e6b65e');
}
