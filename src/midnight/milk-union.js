import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Banana, strawberry, melon, blueberry and chocolate. One row per singer,
// a second column for the chorus. Paint both sides for the orbit camera.
const flavours = [
  ['#ffda48','#00876c','#fff6c4'],
  ['#ff9cae','#df164a','#ffe7df'],
  ['#9fee91','#00696b','#e9ffbe'],
  ['#c3aeff','#5935bf','#f8e3ff'],
  ['#ffb576','#893630','#fff3de']
];
const ink='#241535', paper='#fffaf0';

function label(ctx,i,chorus) {
  const [milk,cap,light]=flavours[i];
  function stripe(y,h,c) { ctx.fillStyle=c;ctx.fillRect(0,y,256,h); }
  function dot(x,y,r,c) {
    ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  function stroke(c,w,...xy) {
    ctx.lineWidth=w;ctx.strokeStyle=c;ctx.beginPath();ctx.moveTo(xy[0],xy[1]);
    for (let k=2;k<xy.length;k+=2) ctx.lineTo(xy[k],xy[k+1]);
    ctx.stroke();
  }
  ctx.lineCap='round';ctx.lineJoin='round';
  stripe(0,256,milk);
  stripe(0,34,cap);stripe(10,4,light);
  stripe(34,31,paper);stripe(62,7,cap);stripe(69,4,light);
  stripe(124,37,cap);stripe(137,6,light);stripe(151,3,ink);
  stripe(161,78,light);stripe(239,17,cap);
  for (let x=12;x<256;x+=32) {
    dot(x,132,3,paper);dot(x+16,148,3,paper);
    stroke(light,4,x,18,x,25);
  }
  // Draw 우유 with a round milk-stamp nib so no font loading is required.
  for (const x of [94,162]) {
    dot(x,184,18,cap);dot(x,184,8,light);
    stroke(cap,10,x-24,211,x+24,211);
    for (const dx of x===94?[0]:[-11,11]) stroke(cap,10,x+dx,211,x+dx,230);
  }
  for (const s of [-1,1]) {
    const x=128+34*s;
    dot(128+55*s,112,8,'#ff5960');
    if (i===1 || (i===2 && s===1)) {
      stroke(ink,8,x-11,103,x,92,x+11,103);
    } else if (i===3) {
      stroke(ink,8,x-10,95,x,101,x+10,95);
    } else {
      dot(x,98,12,ink);dot(x-3,94,4,paper);
      if (i===4) stroke(ink,6,x+11*s,81,x-9*s,90);
    }
  }
  if (chorus) {
    dot(128,109,13,ink);dot(128,114,6,'#ff7881');
  } else if (i===3) dot(128,111,6,ink);
  else stroke(ink,6,115,108,121,114,132,115,140,108);
}

function labelAtlas() {
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=256*flavours.length;
  const ctx=canvas.getContext('2d');
  for(let i=0;i<flavours.length;i++) for(let j=0;j<2;j++) {
    ctx.setTransform(1,0,0,1,j*256,i*256);
    label(ctx,i,j);
  }
  const inkMap=new THREE.CanvasTexture(canvas);
  inkMap.colorSpace=THREE.SRGBColorSpace;
  return inkMap;
}

// Bake a cylindrical label onto a copy of the actual banana milk. Split the
// UV seam per triangle. Food orders and the giant snacks keep their materials.
function bottleWrap(source) {
  const parts=[];
  source.updateWorldMatrix(true,true);
  source.traverse(o=>{
    if (!o.isMesh) return;
    const g=o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    parts.push(g);
  });
  const g=mergeGeometries(parts);
  for(const part of parts)part.dispose();
  const {position:p,normal:n}=g.attributes;
  const labels=[],colours=[];
  for(let i=0;i<p.count;i+=3) {
    const sign=p.getZ(i)+p.getZ(i+1)+p.getZ(i+2)<0?-1:1;
    for (let j=i;j<i+3;j++) {
      const u=.5+Math.atan2(sign*p.getX(j),sign*p.getZ(j))/Math.PI;
      let v=THREE.MathUtils.clamp(p.getY(j),.008,.992);
      // Flat cap triangles cross the cylinder axis. A constant sample keeps
      // the distant lids from bleeding into the next flavour's mipmaps.
      if(Math.abs(n.getY(j))>.999){
        if(v>.85 || v<.05)v=.982;
        else if(v>.72)v=.725;
        labels.push(.25,v/flavours.length);
      } else labels.push(.5*THREE.MathUtils.clamp(u,.01,.99),v/flavours.length);
      // Soft, fixed key light keeps the little faces legible under headlights.
      const shade=THREE.MathUtils.clamp(.73+.24*n.getY(j)-.12*n.getX(j)+.23*Math.abs(n.getZ(j)),.35,1);
      colours.push(shade,shade,shade);
    }
  }
  g.setAttribute('uv',new THREE.Float32BufferAttribute(labels,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setAttribute('sleeve',new THREE.InstancedBufferAttribute(new Float32Array(flavours.length*2),2));
  const mat=new THREE.MeshBasicMaterial({map:labelAtlas(),vertexColors:true,toneMapped:false});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 sleeve;\n'+shader.vertexShader.replace(
      '#include <uv_vertex>','#include <uv_vertex>\nvMapUv += sleeve;');
  };
  return new THREE.InstancedMesh(g,mat,flavours.length);
}

function contactShadows() {
  const c=document.createElement('canvas');
  c.width=c.height=48;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(24,24,0,24,24,24);
  g.addColorStop(0,'#200e31cc');g.addColorStop(.54,'#200e3188');g.addColorStop(1,'#200e3100');
  ctx.fillStyle=g;ctx.fillRect(0,0,48,48);
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false}),flavours.length);
}

export function createMilkUnion({group,bottle,world,camera,truck}) {
  const band=bottleWrap(bottle),shadows=contactShadows(),sleeve=band.geometry.attributes.sleeve;
  band.name='Milk union';shadows.name='Milk union · contact';
  for(const mesh of [band,shadows]) {
    mesh.visible=false;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
  }
  const members=flavours.map(()=>({x:0,z:0,floor:null,voice:0}));
  const up=new THREE.Vector3(0,1,0),normal=new THREE.Vector3(),local=new THREE.Vector3();
  const body=new THREE.Object3D(),slope=new THREE.Quaternion(),inverse=new THREE.Matrix4();
  const sight=new THREE.Line3(),closest=new THREE.Vector3();
  const {smoothstep,clamp}=THREE.MathUtils;
  let driving;
  return function update(dt,pose,{time,beat,energy,small,gather,show}) {
    if(!show) {
      band.visible=shadows.visible=false;
      return;
    }
    const pos=pose.position,sin=Math.sin(pose.heading),cos=Math.cos(pose.heading);
    const reset=!band.visible || driving!==pose.driving;
    driving=pose.driving;
    band.visible=shadows.visible=true;
    if(!driving && truck)inverse.copy(truck.group.matrixWorld).invert();
    sight.start.copy(camera.position);sight.end.copy(pos);
    if(!driving)sight.end.y+=1;
    let count=0;
    for(let i=0;i<members.length;i++) {
      const m=members[i],row=Math.floor(i/2),side=i%2?-1:1;
      const beside=side*(driving ? 2.37+.24*row : 1.11+.18*row);
      const behind=driving ? 2.13+row*.87 : -.19+row*.78;
      const tx=pos.x-sin*behind+cos*beside,tz=pos.z-cos*behind-sin*beside;
      const dx=m.x-tx,dz=m.z-tz,error=Math.hypot(dx,dz);
      // Limit the trail at speed. A late member must never run into the lens.
      const lag=reset||error>10 ? 0 : Math.min(Math.exp(-dt*(13-i)),(driving ? .94 : .45)/Math.max(.01,error));
      const x=tx+dx*lag,z=tz+dz*lag;
      if (reset || Math.abs(m.x-x)+Math.abs(m.z-z)>.002) {
        m.x=x;m.z=z;m.floor=world.findGround(x,z);
      }
      const floor=m.floor;
      if(!floor || floor.point.y>pos.y+1.45) continue;
      let clearance=1;
      if(!driving && truck) {
        local.copy(floor.point).applyMatrix4(inverse);
        const gap=Math.max(Math.abs(local.x)-1.84,Math.abs(local.z)-2.68,Math.abs(local.y)-3);
        clearance=smoothstep(gap,0,.36);
        if(!clearance)continue;
      }
      normal.copy(floor.face.normal);
      if(normal.y<0)normal.negate();
      if(normal.y<.5)continue;
      slope.setFromUnitVectors(up,normal);
      // Delayed responses make the verse travel down each side of the line.
      const lead=i<2 ? beat : members[i-2].voice;
      m.voice=small ? 0 : THREE.MathUtils.damp(m.voice,lead,i<2?25:10,dt);
      const phase=time*(5.2+row*.2)-i*.72;
      const flip=small?0:clamp((1-gather-.048*i)/.74,0,1);
      const cheer=Math.sin(Math.PI*flip);
      const sway=small?0:Math.sin(phase)*(.062+energy*.12);
      const hop=small?0:cheer*.56+m.voice*.23+.061*Math.max(0,Math.sin(phase))**2;
      const height=(.81-.061*i)*(driving?1.13:1);
      const centre=local.copy(floor.point).addScaledVector(normal,.5*height+hop);
      sight.closestPointToPoint(centre,true,closest);
      const guard=clearance*smoothstep(centre.distanceTo(camera.position),1.32,2.1)
        *smoothstep(centre.distanceTo(closest),.46,.85);
      if(guard<.02)continue;
      const size=height*guard;
      body.position.copy(floor.point).addScaledVector(normal,.02);
      body.quaternion.copy(slope);
      body.scale.setScalar(size*(.87-.43*hop));
      body.updateMatrix();
      shadows.setMatrixAt(count,body.matrix);
      const stretch=small?0:m.voice*.13;
      body.scale.set(size*(1-stretch*.5),size*(1+stretch),size*(1-stretch*.5));
      body.position.addScaledVector(normal,body.scale.y*.5+hop+Math.abs(sway)*size*.21);
      body.rotateY(Math.atan2(camera.position.x-m.x,camera.position.z-m.z));
      body.rotateZ(sway+side*Math.PI*2*smoothstep(flip,0,1));
      body.translateY(-body.scale.y*.5);
      body.updateMatrix();
      band.setMatrixAt(count,body.matrix);
      sleeve.setXY(count,m.voice>.20 || cheer>.18 ? .5:0,(members.length-1-i)/members.length);
      count++;
    }
    band.count=shadows.count=count;
    sleeve.needsUpdate=band.instanceMatrix.needsUpdate=shadows.instanceMatrix.needsUpdate=true;
  };
}
