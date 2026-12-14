import * as THREE from 'three';

// The yellow floor ring is the scoring area. Lift its bullseye above the
// helmet from the normal follow view and point the feet down the same lane.
function paint(width,height,draw) {
  const c=document.createElement('canvas');
  c.width=width;c.height=height;
  const ctx=c.getContext?.('2d');
  if(!ctx)return null;
  ctx.lineCap='round';ctx.lineJoin='round';
  draw(ctx);
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  return map;
}
const ink='#361936',gold='#ffd24a',ivory='#fff6d6',mint='#62ffe3';
function dot(c,x,y,r,color) {
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();
}
function mark(c) {
  c.translate(256,128);
  for(const s of [-1,1]) {
    c.save();c.scale(s,1);
    c.beginPath();c.moveTo(102,-99);c.lineTo(217,-99);c.lineTo(217,40);
    c.lineTo(174,86);c.lineTo(88,86);
    for(const [color,w] of [[ink,25],[gold,15]]) {
      c.strokeStyle=color;c.lineWidth=w;c.stroke();
    }
    c.translate(66,-3);c.rotate(.13);
    c.beginPath();c.roundRect(-31,-58,62,86,26);c.fillStyle=mint;c.fill();
    c.beginPath();c.roundRect(-25,35,50,34,11);c.fillStyle=ivory;c.fill();
    c.restore();
  }
  c.beginPath();c.moveTo(-39,-65);c.lineTo(0,-107);c.lineTo(39,-65);
  c.strokeStyle=gold;c.lineWidth=20;c.stroke();
}
function bullseye(c,hit) {
  const rim=hit?mint:gold;
  for(let i=0;i<4;i++) {
    dot(c,160,288+i*54,14-i*2,ink);
    dot(c,160,288+i*54,10-i*2,rim);
  }
  for(const [r,color] of [[121,ink],[113,rim],[102,ink],[92,ivory],[80,'#ec3658'],[59,ivory]]) {
    dot(c,160,135,r,color);
  }
  dot(c,160,135,48,hit?'#137a7a':'#1663ac');
  c.save();c.translate(160,135);c.rotate(.49);
  c.beginPath();c.arc(0,0,48,Math.PI,2*Math.PI);c.fillStyle=hit?mint:'#ec3658';c.fill();
  dot(c,-24,0,24,c.fillStyle);dot(c,24,0,24,hit?'#137a7a':'#1663ac');
  c.restore();
  for(const s of [-1,1])for(let j=-1;j<=1;j++){
    c.beginPath();c.moveTo(160+128*s,135+39*j);c.lineTo(160+149*s,135+54*j);
    c.lineWidth=11;c.strokeStyle=rim;c.stroke();
  }
}

export function tossCourt({activities,player,camera}) {
  const {launch,target,direction}=activities.layout.toss;
  const feet=paint(512,256,mark);
  if(!feet)return ()=>{};
  const maps=[false,true].map(hit=>paint(320,480,c=>bullseye(c,hit)));
  const options={transparent:true,depthWrite:false,toneMapped:false};
  const pad=new THREE.Mesh(new THREE.PlaneGeometry(2.09,1.045).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({...options,map:feet}));
  pad.name='Harbor toss · footprints';
  pad.position.copy(launch).addScaledVector(direction,.39);
  pad.position.y+=.026;
  pad.rotation.y=Math.atan2(direction.x,direction.z)+Math.PI;
  const flag=new THREE.Sprite(new THREE.SpriteMaterial({...options,map:maps[0]}));
  flag.name='Harbor toss · taegeuk';
  flag.position.copy(target);flag.position.y+=1.34;
  pad.visible=flag.visible=false;
  activities.group.add(pad,flag);
  return function update(reduced) {
    const near=player.mode==='onFoot' && player.position.distanceToSquared(launch)<16**2;
    pad.visible=near;
    flag.visible=near && player.position.distanceToSquared(target)>2.15**2 &&
      (!camera || camera.position.distanceToSquared(flag.position)>3.5**2);
    if(!flag.visible)return;
    const {targetFlash}=activities.snapshot();
    flag.material.map=maps[+(targetFlash>0)];
    const burst=reduced?0:.2*Math.sin(Math.PI*THREE.MathUtils.clamp((1.60-targetFlash)/.44,0,1));
    flag.scale.set(1.66+burst,2.49+1.5*burst,1);
  };
}
