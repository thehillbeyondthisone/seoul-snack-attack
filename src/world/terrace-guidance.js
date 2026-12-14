// Route paint only. It changes neither collision nor the truck's controls.
import * as THREE from 'three';

export function createTerraceGuidance(layout) {
  const group = new THREE.Group(); group.name = 'Terrace Air · driving cues';
  const gold = new THREE.MeshBasicMaterial({color:'#efc46f',side:THREE.DoubleSide,depthWrite:false});
  const cream = new THREE.MeshBasicMaterial({color:'#efe9d5',side:THREE.DoubleSide,depthWrite:false});
  function surfaceMesh(points, indices, material, name) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(points.flatMap(p=>[p.x,(layout.surfaceAt(p.x,p.z)?.y??p.y)+.022,p.z]),3));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.renderOrder=2;group.add(mesh);return mesh;
  }
  function arrow(pointAt, station, cross, direction=1, material=gold) {
    const shape=[[-.18,-1.5],[.18,-1.5],[.18,.2],[.85,.2],[0,1.5],[-.85,.2],[-.18,.2]];
    const vertices=shape.map(([c,s])=>pointAt(station+s*direction,cross+c*direction));
    const shape2=shape.map(([c,s])=>new THREE.Vector2(c,s));
    surfaceMesh(vertices,THREE.ShapeUtils.triangulateShape(shape2,[]).flat(),material,'Terrace direction arrow');
  }
  function label(word, station, cross, width=6, color='#efc46f', direction=1) {
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=160;
    const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='800 88px Segoe UI, sans-serif';ctx.fillText(word,512,83);
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
    const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,side:THREE.DoubleSide});
    const depth=width*160/1024;
    // The image top faces the incoming driver; all four corners use the grade.
    const points=[[-width/2,depth/2],[width/2,depth/2],[-width/2,-depth/2],[width/2,-depth/2]]
      .map(([c,s])=>layout.baseSample(station+s*direction,cross-c*direction));
    const mesh=surfaceMesh(points,[0,2,1,1,2,3],material,`Terrace paint/${word}`);
    mesh.geometry.setAttribute('uv',new THREE.Float32BufferAttribute([0,1,1,1,0,0,1,0],2));
  }
  for(const station of [12,32,49]) arrow(layout.baseSample,station,0);
  label('35–45 km/h',22,0,7);
  label('LAND',82,0,6,'#efe9d5');
  label('BRAKE',94,0,6,'#efe9d5');
  label('STOP · BACK TO TURN',113,0,12,'#efe9d5');
  for(const station of [89,62,30]) {
    const returnPath=layout.paths.return;
    const pointAt=(s,c)=>{
      const f=layout.frame(returnPath[0]),last=layout.frame(returnPath.at(-1));
      const t=THREE.MathUtils.clamp((f.station-s)/(f.station-last.station),0,1);
      const center=returnPath[0].clone().lerp(returnPath.at(-1),t),point=layout.baseSample(s,c);
      point.y=center.y+layout.bank*(c-16);return point;
    };
    arrow(pointAt,station,16,-1,cream);
  }
  // Access follows the actual graded source branch / connector centreline.
  for(const id of ['sourceBranchAccess','entry','exit','sourceBranchReturn']) {
    const points=layout.paths[id];
    for(let i=8;i<points.length-2;i+=12) {
      const p=points[i],a=points[i-1],b=points[i+1],forward=b.clone().sub(a).setY(0).normalize(),side=new THREE.Vector3(forward.z,0,-forward.x);
      const pointAt=(s,c)=>p.clone().addScaledVector(forward,s).addScaledVector(side,c);
      arrow(pointAt,0,0,1,id==='sourceBranchReturn'||id==='exit'?cream:gold);
    }
  }
  return group;
}
