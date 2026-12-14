import * as THREE from 'three';

// Measure the heading change over the ten metres on either side. Coalesce
// adjacent samples into one corner, including the one across the lap seam.
export function sharpBends(points) {
  const n=points.length-1;
  const at=i=>points[(i+n)%n];
  const angle=points.slice(0,n).map((p,i)=>{
    const a=p.clone().sub(at(i-5)).setY(0), b=at(i+5).clone().sub(p).setY(0);
    return Math.atan2(a.z*b.x-a.x*b.z,a.dot(b));
  });
  const bends=[];
  for(const [i,a] of angle.entries()) {
    if(Math.abs(a)<.61)continue;
    let peak=true;
    for(let j=-12;j<=12;j++) {
      const v=angle[(i+j+n)%n];
      if(Math.abs(v)>Math.abs(a) || (j<0 && Math.abs(v)===Math.abs(a)))peak=false;
    }
    if(!peak)continue;
    const side=Math.sign(a), markers=[];
    for(const k of [-3,0,3]){
      const tangent=at(i+k+1).clone().sub(at(i+k-1)).setY(0).normalize();
      const road=at(i+k);
      markers.push(road.clone().add(new THREE.Vector3(-tangent.z*side*4.96,1.52,tangent.x*side*4.96)));
    }
    bends.push({i,side,markers,point:at(i),angle:a});
  }
  return bends;
}

// Roadside navigation is a short strip of illuminated chevrons printed on
// paper. Each points into the turn, whichever way around the loop we drive.
function print(left,main) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const c=canvas.getContext('2d');
  c.translate(128,128);
  c.fillStyle='#251532';c.strokeStyle='#fff1b3';c.lineWidth=6;
  c.beginPath();c.roundRect(-101,main?-116:-84,202,main?232:168,25);c.fill();c.stroke();
  c.beginPath();c.roundRect(-89,main?-104:-72,178,144,17);
  c.fillStyle='#ffca27';c.fill();
  c.save();c.translate(0,main?-32:0);
  if(left)c.scale(-1,1);
  c.fillStyle='#211831';
  c.beginPath();c.moveTo(-58,-65);c.lineTo(15,-65);c.lineTo(74,0);c.lineTo(15,65);
  c.lineTo(-58,65);c.lineTo(1,0);c.closePath();c.fill();c.restore();
  if(main) {
    c.textAlign='center';c.fillStyle='#fff4d5';c.font='900 48px "Malgun Gothic", sans-serif';
    c.fillText('천천히',0,95,168);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}
export function bendSigns(world,scene) {
  const {index}=world;
  const bends=sharpBends(index.points);
  const sheets=[false,true].map(left=>[false,true].map(main=>print(left,main)));
  const tags=[0,1,2].map(i=>{
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:sheets[0][0],toneMapped:false,depthWrite:false}));
    sp.scale.setScalar(i===1?2.57:2.1);sp.visible=false;
    sp.name='천천히 · corner '+i;
    scene.add(sp);return sp;
  });
  const n=index.points.length-1;
  const approaches=new Set();
  for(const b of bends)for(let j=-6;j<=6;j++)approaches.add((b.i+j+n)%n);
  let active=null;
  function update(pose,enabled) {
    const pos=pose.position;
    const b=enabled && bends.find(b=>b.point.distanceToSquared(pos)<85*85);
    if(!b) {
      if(active)for(const sp of tags)sp.visible=false;
      active=null;return;
    }
    const q=index.nearest(pos.x,pos.z);
    const dir=Math.cos(pose.heading-q.heading)>0?1:-1;
    const d=(((b.i-q.index-q.t)*dir+1.5*n)%n-.5*n)*2;
    if(d< -15 || d>84 || q.distance>9){
      if(active)for(const sp of tags)sp.visible=false;
      active=null;return;
    }
    active=b;
    for(const [i,sp] of tags.entries()){
      const gap=d+dir*(i-1)*6;
      sp.position.copy(b.markers[i]);
      sp.material.map=sheets[+(b.side*dir>0)][+(i===1)];
      sp.material.opacity=THREE.MathUtils.smoothstep(gap,-7,1)*(1-THREE.MathUtils.smoothstep(d,62,84));
      sp.visible=sp.material.opacity>.005;
    }
  }
  return {bends,approaches,update,get active(){return active;}};
}
