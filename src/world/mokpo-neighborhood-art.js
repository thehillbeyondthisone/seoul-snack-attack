// Mokpo-only interpretation of the KTO Sihwa / Borimadang photographs.
// All signs/textures are original. Source footprint coordinates are untouched;
// roofs, openings, businesses and street furniture are deliberately authored.
import * as THREE from 'three';
import { mulberry32 } from '../core/rng.js';
import { fbm, makeTexture, normalDataTexture } from './proc/textures.js';

const Y = new THREE.Vector3(0, 1, 0);
const plaster = ['#d6cdb7', '#d7d7cd', '#c7cbbb', '#c3d1cd', '#d2bba5', '#d3c9bc', '#c3c6ca'];
const roofs = ['#2869a1', '#347d99', '#338477', '#53645c', '#a76648', '#52769a', '#666c70'];
const shops = ['바다슈퍼', '보리세탁', '해안분식', '동네철물', '목포수선', '유달문구', '골목식당', '싱싱수산'];
function hash(s) { let n = 2166136261; for (const c of s) n = Math.imul(n ^ c.charCodeAt(0), 16777619); return n >>> 0; }
const point = (x, y, z) => new THREE.Vector3(x, y, z);

// Shared metre-scale plaster, mortar and folded-metal maps. No per-building
// textures or image downloads. Keeping this optional makes native checks DOM-free.
export function createMokpoArtTextures() {
  const size = 256, noise = fbm(size, 0x6d6f6b, { baseCells: 31, octaves: 3 });
  function surface(kind) {
    const rgba = new Uint8Array(size * size * 4), relief = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, n = noise[i]; let v = .83 + (n - .5) * .22, h = n * .2;
      if (kind === 'brick') {
        const row = Math.floor(y / 16), joint = y % 16 < 2 || (x + (row % 2) * 24) % 48 < 2;
        v = joint ? .50 : .78 + (n - .5) * .24; h = joint ? .08 : .5 + n * .1;
      } else if (kind === 'stone') {
        const row = Math.floor(y / 43), joint = y % 43 < 3 || (x + (row % 2) * 32) % 85 < 3;
        v = joint ? .45 : .78 + (n - .5) * .28; h = joint ? .03 : .4 + n * .3;
      } else if (kind === 'roof') {
        const rib = Math.cos(x / size * Math.PI * 2 * 32);
        v = .83 + rib * .075 + (n - .5) * .09; h = .5 + rib * .4;
      }
      const b = Math.round(THREE.MathUtils.clamp(v, 0, 1) * 255);
      rgba.set([b, b, b, 255], i * 4); relief[i] = h;
    }
    const map = makeTexture(rgba, size); map.colorSpace = THREE.SRGBColorSpace;
    const normal = makeTexture(normalDataTexture(relief, size, kind === 'roof' ? 2 : 1.8), size);
    map.name = `Mokpo original ${kind}`; return { map, normal };
  }
  const stripe = new Uint8Array(64 * 64 * 4);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const v = x < 32 ? 250 : 120; stripe.set([v, v, v, 255], (y * 64 + x) * 4);
  }
  const awning = makeTexture(stripe, 64); awning.colorSpace = THREE.SRGBColorSpace;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d');
  const texts = [...shops, '천천히', '30', '골목길', '서행', '분리수거', '골목의 작은 쉼터', '따뜻한 하루', '유달 꽃집'];
  const bg = ['#244b43', '#c4b79d', '#a34d3b', '#3d6680', '#e2d8b5', '#385846', '#eee6cf', '#315779'];
  for (let i = 0; i < texts.length; i++) {
    const x = i % 4 * 256, y = Math.floor(i / 4) * 256;
    c.fillStyle = i === 8 || i === 9 ? '#ffffff' : bg[i % 8]; c.fillRect(x, y, 256, 256);
    c.strokeStyle = '#d6c9aa'; c.lineWidth = 5; c.strokeRect(x + 9, y + 52, 238, 151);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = i === 8 || i === 9 ? '#333333' : i % 8 === 1 || i % 8 === 4 || i % 8 === 6 ? '#30443d' : '#f0e8cf';
    c.font = `700 ${i === 9 ? 126 : texts[i].length > 6 ? 29 : 56}px "Malgun Gothic", "Noto Sans KR", sans-serif`;
    c.fillText(texts[i], x + 128, y + 124, 226);
    if (i < 8) { c.font = '18px "Malgun Gothic", sans-serif'; c.fillText('우리 동네 · 어서 오세요', x + 128, y + 173); }
  }
  const signs = new THREE.CanvasTexture(canvas); signs.colorSpace = THREE.SRGBColorSpace; signs.anisotropy = 4;
  signs.name = 'Mokpo fictional neighborhood signs';
  const paintCanvas=document.createElement('canvas');paintCanvas.width=paintCanvas.height=1024;
  const p=paintCanvas.getContext('2d');p.fillStyle='#eee7cf';p.textAlign='center';p.textBaseline='middle';
  p.font='700 155px "Malgun Gothic", sans-serif';p.fillText('30',384,640,226);
  p.font='700 52px "Malgun Gothic", sans-serif';p.fillText('천천히',128,640,236);
  const roadPaint=new THREE.CanvasTexture(paintCanvas);roadPaint.colorSpace=THREE.SRGBColorSpace;
  roadPaint.name='Mokpo original Korean advisory paint';
  return { plaster: surface('plaster'), brick: surface('brick'), stone: surface('stone'), roof: surface('roof'), awning, signs, roadPaint };
}

// A material batch, rather than a Mesh for each window/pipe. Original source ids
// stay on the building records; these buffers contain only the visual shell.
class Batch {
  constructor(material) { this.material = material; this.p = []; this.uv = []; this.c = []; }
  tri(a, b, c, color, uv = [[0, 0], [1, 0], [1, 1]]) {
    const col = new THREE.Color(color);
    for (let i = 0; i < 3; i++) { const p = [a, b, c][i]; this.p.push(p.x, p.y, p.z); this.uv.push(...uv[i]); this.c.push(col.r, col.g, col.b); }
  }
  quad(a, b, c, d, color, w = 1, h = 1, uv = null) {
    const q = uv ?? [[0, 0], [w, 0], [w, h], [0, h]];
    this.tri(a, b, c, color, [q[0], q[1], q[2]]); this.tri(a, c, d, color, [q[0], q[2], q[3]]);
  }
  box(center, size, color, u = point(1, 0, 0), n = point(0, 0, 1)) {
    const p = (a, b, c) => center.clone().addScaledVector(u, a * size[0] / 2).addScaledVector(Y, b * size[1] / 2).addScaledVector(n, c * size[2] / 2);
    const a=p(-1,-1,1),b=p(1,-1,1),c=p(1,1,1),d=p(-1,1,1),e=p(-1,-1,-1),f=p(1,-1,-1),g=p(1,1,-1),h=p(-1,1,-1);
    this.quad(a,b,c,d,color,size[0],size[1]); this.quad(f,e,h,g,color,size[0],size[1]);
    this.quad(e,a,d,h,color,size[2],size[1]); this.quad(b,f,g,c,color,size[2],size[1]);
    this.quad(d,c,g,h,color,size[0],size[2]); this.quad(e,f,b,a,color,size[0],size[2]);
  }
  geometry(g, color) {
    const flat = g.index ? g.toNonIndexed() : g, p = flat.attributes.position, uv = flat.attributes.uv, c = new THREE.Color(color);
    for (let i = 0; i < p.count; i++) { this.p.push(p.getX(i),p.getY(i),p.getZ(i));this.uv.push(uv?.getX(i)??0,uv?.getY(i)??0);this.c.push(c.r,c.g,c.b); }
    if (flat !== g) flat.dispose(); g.dispose();
  }
  finish(name, group) {
    if (!this.p.length) { this.material.dispose(); return; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));g.computeVertexNormals();g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g,this.material);mesh.name=`mokpo-art/${name}`;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
  }
}
function atlasUV(id, sign=false) { const x=id%4/4,y=1-Math.floor(id/4)/4,top=y-(sign ? .048 : 0),bottom=y-.25+(sign ? .048 : 0);return [[x,bottom],[x+.25,bottom],[x+.25,top],[x,top]]; }
function inside(p, poly) {
  let yes=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes;}
  return yes;
}
function cylinder(a,b,r,color,batch,rTop=r) {
  const v=b.clone().sub(a),q=new THREE.Quaternion().setFromUnitVectors(Y,v.clone().normalize());
  batch.geometry(new THREE.CylinderGeometry(rTop,r,v.length(),8).applyQuaternion(q).translate(...a.clone().add(b).multiplyScalar(.5).toArray()),color);
}

export function createMokpoNeighborhoodArt({ records, index, groundY, sample, districts, placements, courtY, metadata, textures = null }) {
  const group=new THREE.Group();group.name='Mokpo photo-informed neighborhood art · authored';
  const parts=[], stats={buildings:records.length,pitchedRoofs:0,shopfronts:0,windows:0,poles:0,retainingSegments:0,gardens:0};
  const material = (family=null,more={})=>new THREE.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:.9,side:THREE.DoubleSide,...(textures?.[family]?.map?{map:textures[family].map,normalMap:textures[family].normal,normalScale:new THREE.Vector2(.3,.3)}:{}),...more});
  const wall=new Batch(material('plaster')),brick=new Batch(material('brick')),stone=new Batch(material('stone')),
    roof=new Batch(material('roof',{roughness:.72,metalness:.08})),trim=new Batch(material(null,{roughness:.72})),
    glass=new Batch(material(null,{roughness:.31,metalness:.22})),fabric=new Batch(material(null,{map:textures?.awning??null})),
    signs=new Batch(material(null,{map:textures?.signs??null,roughness:.85})),paint=new Batch(material(null,{map:textures?.roadPaint??null,alphaTest:.45,polygonOffset:true,polygonOffsetFactor:-1})),plants=new Batch(material()),wire=new Batch(material(null,{roughness:.85}));
  function boxCollider(center,size,u=point(1,0,0),n=point(0,0,1)) {
    const matrix=new THREE.Matrix4().makeBasis(u,Y,n).setPosition(center);
    parts.push(new THREE.BoxGeometry(...size).applyMatrix4(matrix));
  }
  function plaque(id,center,width,height,u,n,color='#ffffff') {
    const a=center.clone().addScaledVector(u,-width/2).addScaledVector(Y,-height/2),b=a.clone().addScaledVector(u,width),c=b.clone().addScaledVector(Y,height),d=a.clone().addScaledVector(Y,height);
    trim.box(center.clone().addScaledVector(n,-.055),[width+.09,height+.09,.10],'#585d53',u,n);
    signs.quad(a,b,c,d,color,1,1,atlasUV(id,true));
  }
  function awning(center,width,u,n,color) {
    const back=center.clone().addScaledVector(u,-width/2),other=back.clone().addScaledVector(u,width);
    const a=back.clone().addScaledVector(n,1.15).addScaledVector(Y,-.24),b=other.clone().addScaledVector(n,1.15).addScaledVector(Y,-.24);
    fabric.quad(a,b,other,back,color,width/1.1,1);
    fabric.quad(a.clone().addScaledVector(Y,-.25),b.clone().addScaledVector(Y,-.25),b,a,color,width/1.1,.2);
    for(const end of [back,other])cylinder(end.clone().addScaledVector(Y,-.8),end.clone().addScaledVector(n,1.1).addScaledVector(Y,-.28),.025,'#73776c',trim);
  }
  function planter(center,r=.32) {
    cylinder(center,center.clone().addScaledVector(Y,.48),r,'#98684c',trim,r*1.2);
    trim.geometry(new THREE.CylinderGeometry(r*.95,r*.95,.04,8).translate(center.x,center.y+.48,center.z),'#554e3b');
    for(let i=0;i<4;i++)plants.geometry(new THREE.IcosahedronGeometry(r*.8,0).scale(1,.8,1).translate(center.x+Math.cos(i*2.4)*r*.45,center.y+.61+i*.07,center.z+Math.sin(i*2.4)*r*.45),i%2?'#527555':'#788c59');
  }

  for(const b of records){
    const rng=mulberry32(hash(b.id)),poly=b.poly,near=index.nearest(b.cx,b.cz,true),top=b.floor+b.h;
    const tint=plaster[Math.floor(rng()*plaster.length)],isBrick=rng()<.23,body=isBrick?brick:wall,bodyColor=isBrick?(rng()<.5?'#b98c75':'#c0ad8f'):tint;
    let longest=0,axis;
    for(let i=0;i<poly.length;i++){const a=poly[i],q=poly[(i+1)%poly.length],len=Math.hypot(q[0]-a[0],q[1]-a[1]);if(len>longest){longest=len;axis=point((q[0]-a[0])/len,0,(q[1]-a[1])/len);}}
    const cross=point(-axis.z,0,axis.x),project=p=>p[0]*cross.x+p[1]*cross.z;
    const min=Math.min(...poly.map(project)),max=Math.max(...poly.map(project)),half=(max-min)/2,mid=(max+min)/2;
    const pitched=b.area<210&&rng()<.72&&!b.holes?.length,raise=pitched?Math.min(1.55,half*.28):0;
    if(pitched)stats.pitchedRoofs++;
    const roofHeight=p=>top+.12+(pitched?raise*(1-Math.abs(project(p)-mid)/half):0),roofColor=roofs[Math.floor(rng()*roofs.length)];
    const signed=poly.reduce((s,p,i)=>{const q=poly[(i+1)%poly.length];return s+p[0]*q[1]-q[0]*p[1];},0);
    let shopEdge=-1,shopDistance=Infinity;
    for(let i=0;i<poly.length;i++){
      const a=poly[i],q=poly[(i+1)%poly.length],len=Math.hypot(q[0]-a[0],q[1]-a[1]),dist=index.nearest((a[0]+q[0])/2,(a[1]+q[1])/2,true).distance;
      if(len>4.2&&dist<shopDistance){shopDistance=dist;shopEdge=i;}
    }
    const isShop=shopDistance<26&&b.area>35&&(b.h>5||rng()<.32);
    if(isShop)stats.shopfronts++;
    for(let i=0;i<poly.length;i++){
      const a=poly[i],q=poly[(i+1)%poly.length],len=Math.hypot(q[0]-a[0],q[1]-a[1]);if(len<.15)continue;
      const u=point((q[0]-a[0])/len,0,(q[1]-a[1])/len),n=point(u.z,0,-u.x).multiplyScalar(Math.sign(signed));
      const at=(t,y,push=.035)=>point(a[0],y,a[1]).addScaledVector(u,t).addScaledVector(n,push);
      body.quad(at(0,b.base,0),at(len,b.base,0),at(len,top,0),at(0,top,0),bodyColor,len/2,(top-b.base)/2);
      body.quad(at(0,b.floor+.22,.007),at(len,b.floor+.22,.007),at(len,b.floor+.58,.007),at(0,b.floor+.58,.007),new THREE.Color(bodyColor).multiplyScalar(.78),len/2,.3);
      stone.quad(at(0,b.base,.012),at(len,b.base,.012),at(len,b.floor+.22,.012),at(0,b.floor+.22,.012),'#a09b8c',len/2,(b.floor+.22-b.base)/2);
      const ah=roofHeight(a),bh=roofHeight(q);
      body.quad(at(0,top,0),at(len,top,0),at(len,bh,0),at(0,ah,0),bodyColor,len/2,1);
      if(pitched&&(project(a)-mid)*(project(q)-mid)<0){
        const t=(mid-project(a))/(project(q)-project(a));
        body.tri(at(0,ah,0),at(len,bh,0),at(t*len,top+.12+raise,0),bodyColor,[[0,0],[len/2,0],[t*len/2,raise/2]]);
      }
      // Narrow eaves and a weathered gutter follow the detected outline.
      const pa=at(0,ah,.08),pb=at(len,bh,.08);
      cylinder(pa,pb,.055,'#787e76',trim);
      if(!pitched){trim.box(at(len/2,top+.25,0),[len,.36,.19],'#bdc0b1',u,n);}
      const storeys=b.h>5?2:1, bays=Math.max(1,Math.floor(len/3.6));
      for(let floor=0;floor<storeys;floor++)for(let bay=0;bay<bays;bay++){
        if(len<2.8||i===shopEdge&&floor===0&&(isShop||bay===Math.floor(bays/2)))continue;
        const x=(bay+.5)*len/bays,y=b.floor+1.7+floor*2.75,w=Math.min(1.7,len/bays*.61),h=1.18;
        const center=at(x,y,.065);
        trim.box(center,[w+.16,h+.16,.09],'#dadace',u,n);
        const qa=at(x-w/2,y-h/2,.12),qb=at(x+w/2,y-h/2,.12),qc=at(x+w/2,y+h/2,.12),qd=at(x-w/2,y+h/2,.12);
        glass.quad(qa,qb,qc,qd,rng()<.2?'#797a68':'#46636a');
        glass.quad(at(x-w/2,y+.04,.125),at(x+w/2,y+.04,.125),qc,qd,'#78908f');
        trim.box(at(x,y,.14),[.045,h,.04],'#c7ccc3',u,n);trim.box(at(x,y-h/2-.08,.18),[w+.28,.09,.28],'#b3b6aa',u,n);stats.windows++;
        if(rng()<.22){for(let k=-1;k<=1;k++)trim.box(at(x+k*w/3,y,.23),[.022,h+.04,.025],'#858f85',u,n);}
      }
      if(i===shopEdge&&isShop){
        const width=Math.min(len-1,6.8),center=at(len/2,b.floor+3.03,.1),label=hash(b.id)%shops.length;
        plaque(label,center,width,.75,u,n);awning(at(len/2,b.floor+2.65,.2),width+.15,u,n,label%3?'#83b2a1':'#be8572');
        const front=at(len/2,b.floor+1.35,.09);
        trim.box(front,[width,2.35,.09],'#777d70',u,n);
        glass.quad(at((len-width)/2,b.floor+.3,.15),at((len+width)/2,b.floor+.3,.15),at((len+width)/2,b.floor+2.5,.15),at((len-width)/2,b.floor+2.5,.15),'#4a605e');
        for(let k=-1;k<=1;k++)trim.box(at(len/2+k*width/3,b.floor+1.4,.18),[.06,2.2,.06],'#d0cbb9',u,n);
        trim.box(at(len/2,b.floor+.45,.20),[width,.65,.08],'#959f92',u,n);
      }else if(i===shopEdge&&len>2.8){
        // Blue/green steel gates, silver frames and a small entry light are
        // more useful at driving height than another wall-colour variation.
        const x=(Math.floor(bays/2)+.5)*len/bays,door=at(x,b.floor+1.18,.08);
        trim.box(door,[1.05,2.12,.1],'#bebfb0',u,n);trim.box(door.clone().addScaledVector(n,.07),[.91,1.98,.035],rng()<.5?'#5c867e':'#547892',u,n);
        trim.box(at(x+.32,b.floor+1.08,.19),[.035,.15,.055],'#dedbc8',u,n);
        glass.quad(at(x-.32,b.floor+1.55,.18),at(x+.32,b.floor+1.55,.18),at(x+.32,b.floor+1.95,.18),at(x-.32,b.floor+1.95,.18),'#657b7a');
        trim.box(at(x+.82,b.floor+1.8,.12),[.27,.16,.04],'#396a92',u,n);
        trim.box(at(x,b.floor+2.45,.2),[.27,.12,.29],'#d9d2b9',u,n);
      }
      if(i===shopEdge&&near.distance<80&&len>3){
        // A narrow paved threshold and low side returns tie the source shell
        // into the street. Sample the existing ground, with no new truck road.
        const start=Math.max(0,len/2-4.5),end=Math.min(len,len/2+4.5),depth=2.5;
        const paved=(t,d)=>{const p=at(t,0,d);p.y=groundY(p.x,p.z)+.035;return p;};
        const front=paved(len/2,depth);
        if(index.nearest(front.x,front.z,true).distance>6.4&&!districts.some(d=>Math.hypot(front.x-d.center[0],front.z-d.center[2])<d.depth+8)){
          for(let j=0;j<2;j++)for(let k=0;k<4;k++){
            const x0=start+(end-start)*k/4,x1=start+(end-start)*(k+1)/4,z0=.18+(depth-.18)*j/2,z1=.18+(depth-.18)*(j+1)/2;
            wall.quad(paved(x0,z0),paved(x1,z0),paved(x1,z1),paved(x0,z1),'#c0beb0',(x1-x0)/2,(z1-z0)/2);
          }
          for(const t of [start+.12,end-.12]){
            const p=paved(t,1.4).addScaledVector(Y,.34);stone.box(p,[.20,.62,2.3],'#b5af9a',u,n);trim.box(p.clone().addScaledVector(Y,.36),[.30,.10,2.4],'#d1cbb9',u,n);boxCollider(p,[.20,.62,2.3],u,n);
          }
          if(rng()<.28)planter(paved(start+.6,1.1),.26);
        }
      }
      // A few service pipes, meter boxes and condenser grilles keep the sides
      // inhabited without making every house an identical shop.
      if(len>4&&rng()<.47){
        const x=.38,pipe=at(x,b.floor+1.65,.15);trim.box(pipe,[.065,3.05,.065],'#afb8aa',u,n);
        trim.box(at(x+.35,b.floor+1.35,.15),[.35,.48,.17],'#a0a69a',u,n);
        if(rng()<.6){const ac=at(len-.85,b.floor+.8,.38);trim.box(ac,[.95,.64,.57],'#c6c8b9',u,n);for(let k=0;k<5;k++)trim.box(ac.clone().addScaledVector(Y,(k-2)*.09).addScaledVector(n,.3),[.72,.027,.025],'#6b7b74',u,n);}
      }
    }
    // Triangles are clipped at the ridge so even irregular source outlines
    // receive a continuous pitched cap, never a rectangular roof over a void.
    const contour=poly.map(p=>new THREE.Vector2(...p)),holes=(b.holes??[]).map(h=>h.slice(0,-1).map(p=>new THREE.Vector2(...p)));
    const all=[...contour,...holes.flat()],triangles=THREE.ShapeUtils.triangulateShape(contour,holes);
    function cap(vertices){for(let i=1;i<vertices.length-1;i++){const tri=[vertices[0],vertices[i],vertices[i+1]],ps=tri.map(p=>point(p[0],roofHeight(p),p[1]));roof.tri(...ps,roofColor,tri.map(p=>[(p[0]*axis.x+p[1]*axis.z)/3,project(p)/3]));}}
    for(const tri of triangles){const verts=tri.map(i=>[all[i].x,all[i].y]);if(!pitched){cap(verts);continue;}
      for(const side of [-1,1]){const out=[];for(let i=0;i<3;i++){const a=verts[i],b=verts[(i+1)%3],da=(project(a)-mid)*side,db=(project(b)-mid)*side;if(da>=0)out.push(a);if((da>0)!==(db>0)){const t=da/(da-db);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}}if(out.length>=3)cap(out);}
    }
    if(!pitched&&b.area>45&&rng()<.48){
      const p=[b.cx,b.cz];if(inside(p,poly)&&!(b.holes??[]).some(h=>inside(p,h))){
        cylinder(point(p[0],top+.15,p[1]),point(p[0],top+1.12,p[1]),.55,'#6f9696',trim,.5);
        trim.geometry(new THREE.SphereGeometry(.5,8,5).scale(1,.25,1).translate(p[0],top+1.12,p[1]),'#789c99');
      }
    }
    if(pitched&&rng()<.2&&inside([b.cx,b.cz],poly)){
      const p=point(b.cx,roofHeight([b.cx,b.cz]),b.cz);cylinder(p,p.clone().addScaledVector(Y,1.45),.019,'#879087',trim);
      for(let k=0;k<3;k++){const c=p.clone().addScaledVector(Y,1.1+k*.13);cylinder(c.clone().addScaledVector(axis,-.48),c.clone().addScaledVector(axis,.48),.014,'#a2aaa1',trim);}
    }
  }

  function inCourt(x,z,extra=3){return districts.some(d=>{const dx=x-d.center[0],dz=z-d.center[2],along=dx*Math.sin(d.heading)+dz*Math.cos(d.heading),offset=(-dx*Math.cos(d.heading)+dz*Math.sin(d.heading))*d.side;return Math.abs(along)<d.halfLength+extra&&offset>-extra&&offset<d.depth+extra;});}
  function clear(x,z,r=.6){return index.nearest(x,z,true).distance>6+r&&!inCourt(x,z)&&!records.some(b=>inside([x,z],b.poly)||Math.hypot(x-b.cx,z-b.cz)<r+1);}
  const points=index.points, poles=[];let walk=0,nextPole=14,nextPaint=55,nextDrain=0;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],step=a.distanceTo(b);walk+=step;
    const u=b.clone().sub(a).setY(0).normalize(),n=point(-u.z,0,u.x);
    if(walk>=nextPole){
      nextPole+=43;
      const side=sample(b.x+n.x*16,b.z+n.z*16)>sample(b.x-n.x*16,b.z-n.z*16)?1:-1;
      let pos=b.clone().addScaledVector(n,7.2*side);
      if(clear(pos.x,pos.z,.15)){
        pos.y=groundY(pos.x,pos.z);const tip=pos.clone().addScaledVector(Y,7.5);
        cylinder(pos,tip,.14,'#a0a498',trim,.10);parts.push(new THREE.CylinderGeometry(.10,.14,7.5,8).translate(pos.x,pos.y+3.75,pos.z));
        cylinder(tip.clone().addScaledVector(u,-.7),tip.clone().addScaledVector(u,.7),.05,'#5e716c',trim);
        trim.box(pos.clone().addScaledVector(Y,3.4),[.29,.5,.22],'#727e76');
        for(const offset of [-.5,0,.5])cylinder(tip.clone().addScaledVector(u,offset),tip.clone().addScaledVector(u,offset).addScaledVector(Y,.17),.035,'#d5d5bc',trim);
        // Warm safety bands and a curved street lamp, as in the reference alleys.
        for(let k=0;k<3;k++)cylinder(pos.clone().addScaledVector(Y,.65+k*.22),pos.clone().addScaledVector(Y,.76+k*.22),.146,k%2?'#bd9b49':'#515e55',trim);
        const lamp=tip.clone().addScaledVector(n,-side*1.25).addScaledVector(Y,-.6);
        cylinder(tip.clone().addScaledVector(Y,-.9),lamp,.045,'#7e8e82',trim);trim.box(lamp,[.38,.12,.74],'#dedcc5');
        if(stats.poles%3===0)plaque(stats.poles%2?10:11,pos.clone().addScaledVector(Y,4.8).addScaledVector(n,-side*.19),1.2,.38,u,n.clone().multiplyScalar(-side));
        poles.push({tip,index:i});stats.poles++;
      }
    }
    if(walk>=nextDrain){nextDrain+=26;for(const side of [-1,1]){const pos=b.clone().addScaledVector(n,5.1*side);if(inCourt(pos.x,pos.z))continue;pos.y=b.y+.012;
      trim.box(pos,[.45,.025,.7],'#56615b',n,u);for(let k=-2;k<=2;k++)trim.box(pos.clone().addScaledVector(u,k*.12).addScaledVector(Y,.018),[.37,.012,.025],'#929a8c',n,u);
    }}
    if(walk>=nextPaint){nextPaint+=155;
      // Localised road paint follows the road's actual incline. The same shared
      // atlas supplies fictional storefronts and the two familiar Korean marks.
      const tangent=b.clone().sub(a).normalize(),lat=point(-tangent.z,0,tangent.x);
      for(const [id,offset,length] of [[9,0,3.1],[8,4.3,2.2]]){
        const center=b.clone().addScaledVector(tangent,offset).addScaledVector(lat,-1.65).addScaledVector(Y,.025),w=1.35;
        const pa=center.clone().addScaledVector(lat,-w/2).addScaledVector(tangent,-length/2),pb=pa.clone().addScaledVector(lat,w),pc=pb.clone().addScaledVector(tangent,length),pd=pa.clone().addScaledVector(tangent,length);
        paint.quad(pa,pb,pc,pd,'#ffffff',1,1,atlasUV(id));
      }
    }
    // Retaining faces explain the authored road benches. Keep both access
    // aprons and the entire 8 m carriageway/2 m shoulders open.
    if(i%4===0){for(const side of [-1,1]){
      const p=b.clone().addScaledVector(n,7.15*side),raw=sample(p.x+n.x*side*9,p.z+n.z*side*9);
      if(raw<b.y+2||inCourt(p.x,p.z,6)||!clear(p.x,p.z,.1))continue;
      const startIndex=Math.max(0,i-4),startDirection=points[Math.min(points.length-1,startIndex+1)].clone().sub(points[Math.max(0,startIndex-1)]).setY(0).normalize();
      const start=points[startIndex].clone().addScaledVector(point(-startDirection.z,0,startDirection.x),7.15*side);
      if(!clear(start.x,start.z,.1))continue;start.y=groundY(start.x,start.z);p.y=groundY(p.x,p.z);
      const h=THREE.MathUtils.clamp((raw-b.y)*.32,.7,1.85),length=start.distanceTo(p),along=p.clone().sub(start).setY(0).normalize(),normal=point(-along.z,0,along.x);
      const corners=[start.clone().addScaledVector(normal,.19),p.clone().addScaledVector(normal,.19),p.clone().addScaledVector(normal,-.19),start.clone().addScaledVector(normal,-.19)];
      const cap=corners.map(v=>v.clone().addScaledVector(Y,h)),vertices=[];
      for(let k=0;k<4;k++){
        const j=(k+1)%4;stone.quad(corners[k],corners[j],cap[j],cap[k],'#aaa493',length/2,h/2);
        for(const v of [corners[k],corners[j],cap[j],corners[k],cap[j],cap[k]])vertices.push(...v.toArray());
      }
      stone.quad(...cap,'#c8c4b0',length/2,.2);for(const v of [cap[0],cap[1],cap[2],cap[0],cap[2],cap[3]])vertices.push(...v.toArray());
      const collision=new THREE.BufferGeometry();collision.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));parts.push(collision);stats.retainingSegments++;
    }}
  }
  for(let i=1;i<poles.length;i++){
    const a=poles[i-1],b=poles[i];if(a.tip.distanceTo(b.tip)>85)continue;
    for(const offset of [-.25,0,.25]){
      const start=a.tip.clone().addScaledVector(Y,offset),end=b.tip.clone().addScaledVector(Y,offset),mid=start.clone().add(end).multiplyScalar(.5).addScaledVector(Y,-1.1);
      wire.geometry(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([start,mid,end]),14,.018,3,false),'#414c49');
    }
  }

  // Sparse planted pockets behind the frontages, rather than a generic tree
  // avenue. Planting is authored; it is not evidence of a vacant mapped lot.
  const gardenRng=mulberry32(0x426f7269);
  for(const b of records){
    if(gardenRng()>.32)continue;
    const q=index.nearest(b.cx,b.cz,true);if(q.distance>100)continue;
    const angle=gardenRng()*Math.PI*2,r=Math.sqrt(b.area)*.7+2.7,x=b.cx+Math.cos(angle)*r,z=b.cz+Math.sin(angle)*r;
    if(!clear(x,z,1.5)||sample(x,z)<2)continue;
    const p=point(x,groundY(x,z),z),height=1.6+gardenRng()*1.3;
    cylinder(p,p.clone().addScaledVector(Y,height),.07,'#847459',trim,.045);
    for(let j=0;j<3;j++)plants.geometry(new THREE.IcosahedronGeometry(.72+gardenRng()*.45,1).scale(1,.8,1).translate(x+Math.cos(j*2.1)*.4,p.y+height-.1+j*.21,z+Math.sin(j*2.1)*.4),j%2?'#6c8258':'#839364');
    stats.gardens++;
  }

  // The two deliberately generous stopping aprons need a readable boundary.
  // Low stone-and-metal garden edges frame their outer sides; the road opening,
  // central driving/parking area and the metadata-bound doors stay clear.
  for(const d of districts){
    const u=point(Math.sin(d.heading),0,Math.cos(d.heading)),n=point(-Math.cos(d.heading)*d.side,0,Math.sin(d.heading)*d.side);
    const at=(along,offset,lift=0)=>{const p=point(d.center[0],0,d.center[2]).addScaledVector(u,along).addScaledVector(n,offset);p.y=courtY(d,p.x,p.z)+lift;return p;};
    const edge=d.halfLength-.5,backStart=d.buildingDistance+1;
    function boundary(a,b){
      const c=a.clone().add(b).multiplyScalar(.5),len=a.distanceTo(b),axis=b.clone().sub(a).setY(0).normalize(),normal=point(-axis.z,0,axis.x);
      stone.box(c.clone().addScaledVector(Y,.32),[len,.64,.35],'#b2ac97',axis,normal);trim.box(c.clone().addScaledVector(Y,.68),[len,.12,.46],'#cbc5ad',axis,normal);boxCollider(c.clone().addScaledVector(Y,.32),[len,.64,.35],axis,normal);
      cylinder(a.clone().addScaledVector(Y,1.12),b.clone().addScaledVector(Y,1.12),.035,'#578275',trim);
      const count=Math.ceil(len/1.5);for(let i=0;i<=count;i++)cylinder(a.clone().lerp(b,i/count).addScaledVector(Y,.73),a.clone().lerp(b,i/count).addScaledVector(Y,1.15),.025,'#638c7c',trim);
    }
    boundary(at(-edge,d.depth-.6),at(edge,d.depth-.6));
    for(const side of [-1,1]){
      boundary(at(side*edge,backStart),at(side*edge,d.depth-.6));
      const inner=side*(edge-1.9),outer=side*(edge-.25);
      const a=at(inner,backStart,.04),b=at(outer,backStart,.04),c=at(outer,d.depth-1,.04),e=at(inner,d.depth-1,.04);
      plants.quad(a,b,c,e,'#849867',2,(d.depth-backStart-1)/3);
      for(let offset=backStart+1;offset<d.depth-2;offset+=4.5){
        const p=at(side*(edge-.95),offset,.35);
        plants.geometry(new THREE.IcosahedronGeometry(.66,1).scale(1,.6,1).translate(...p.toArray()),offset%2>1?'#6c875e':'#81996b');
      }
    }
    // An unraised outline gives the truck an obvious stopping space while
    // keeping the whole court usable. These are fictional delivery bays.
    const along=-5.5,offset=Math.min(13,d.buildingDistance-7),width=3.1,depth=5.6;
    for(const side of [-1,1]){
      const p=at(along+side*width/2,offset,.018);trim.box(p,[.08,.012,depth],'#e7e2c8',u,n);
    }
    trim.box(at(along,offset+depth/2,.018),[width,.012,.08],'#e7e2c8',u,n);
  }

  // The kit shops retain their entrances and colliders. Dress only the two
  // outer display pockets, keeping a generous corridor around each real door.
  for(const lot of placements){
    const u=point(Math.cos(lot.angle),0,-Math.sin(lot.angle)),n=point(Math.sin(lot.angle),0,Math.cos(lot.angle)),base=point(lot.x,lot.y,lot.z),w=lot.footprint[0],entry=metadata[lot.id].entry.center;
    const at=(x,z,y=0)=>base.clone().addScaledVector(u,x).addScaledVector(n,z).addScaledVector(Y,y);
    for(const x of [-w/2+.55,w/2-.55]){
      if(Math.abs(x-entry[0])<1.8)continue;
      const p=at(x,6.4);p.y=courtY(districts.find(d=>d.id===lot.districtId),p.x,p.z)+.03;planter(p,.38);
      const crate=p.clone().addScaledVector(n,.95);trim.box(crate.clone().addScaledVector(Y,.22),[.7,.44,.55],'#668d79',u,n);
      for(let j=0;j<3;j++)trim.box(crate.clone().addScaledVector(Y,.08+j*.12).addScaledVector(n,.29),[.63,.035,.02],'#afba99',u,n);
      boxCollider(crate.clone().addScaledVector(Y,.22),[.7,.44,.55],u,n);
    }
    const signX=entry[0]>0?-w/2+.8:w/2-.8,p=at(signX,7.45);p.y=courtY(districts.find(d=>d.id===lot.districtId),p.x,p.z);
    plaque(14,p.clone().addScaledVector(Y,.85),.66,1.05,u,n);
    for(const dx of [-.25,.25])trim.box(p.clone().addScaledVector(u,dx).addScaledVector(Y,.38),[.055,.76,.07],'#7a6b51',u,n);
    boxCollider(p.clone().addScaledVector(Y,.66),[.7,1.3,.2],u,n);
    // A long wooden sitting bench in the side pocket, well away from the door.
    const bench=at(w/2+1.4,1.8);bench.y=groundY(bench.x,bench.z);
    for(let slat=0;slat<3;slat++)trim.box(bench.clone().addScaledVector(n,(slat-1)*.17).addScaledVector(Y,.47),[1.8,.085,.14],'#9d8963',u,n);
    for(const dx of [-.65,.65])trim.box(bench.clone().addScaledVector(u,dx).addScaledVector(Y,.24),[.1,.48,.43],'#617063',u,n);
    boxCollider(bench.clone().addScaledVector(Y,.24),[1.8,.48,.55],u,n);
  }
  for(const [name,batch] of Object.entries({plaster:wall,brick,stone,roof,trim,glass,fabric,signs,paint,plants,wire}))batch.finish(name,group);
  group.userData={authored:true,photoReferences:'KTO Borimadang & Sihwa Village gallery',stats};
  return {group,parts,stats};
}
