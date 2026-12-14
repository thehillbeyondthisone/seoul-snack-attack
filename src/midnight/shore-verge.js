// A trail of cheongsachorong lanterns out to the mudflats. The two turnoffs
// have their own fish kite. The trails are pigment only, on the same triangles
// as the headlight and tyre shadows. Nothing is added to the collision world.
import * as THREE from 'three';
import { mulberry32 } from '../core/rng.js';
import { FLATS } from './shoal.js';

const paths = [
  [[-85,469],[-68,473],[-48,483],[-16,492],[18,497],[42,506],[51,524]],
  [[-174,473],[-192,478],[-212,491],[-237,503],[-251,518]],
];
const turnoffs = [[-74,480],[-214,483]];
const TAU = Math.PI*2;
const trails = paths.map(points=>{
  const curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)));
  return curve.getSpacedPoints(Math.ceil(curve.getLength()));
});
const tracks=trails.flat();
function nearTrack(x,z,r) {
  return tracks.some(p=>(x-p.x)**2+(z-p.z)**2<r*r);
}

export function clearOfTidalTrail({x,z,width}) {
  return z<472 || !nearTrack(x,z,2.55+width*.45);
}

export function shoreLayout(world) {
  const rng=mulberry32(0x4d6f6b), plants=[], lights=[];
  const road=(x,z)=>world.index.nearest(x,z).distance;
  const shore=(x,z)=>world.findGround(x,z)?.point.y ?? -1;
  const clear=(x,z,r)=>!FLATS.some(([px,pz])=>(x-px)**2+(z-pz)**2<(19+r)**2);
  function place(x,z,kind,w,h) {
    const y=shore(x,z);
    if(y<.09 || road(x,z)<7 || !clear(x,z,w*.5))return;
    const row={x,y,z,kind,w,h,phase:rng()};
    if(kind<4)lights.push(row);
    else plants.push(row);
  }
  for(const [i,line] of trails.entries()){
    place(...turnoffs[i],i,6.5,6.5);
    // Stagger the paper lamps so neither a rail nor a wall suggests that
    // drivers have to follow one exact line through the grass.
    for(let j=22;j<line.length;j+=10) {
      const p=line[j], v=line[j-1].clone().sub(p).normalize();
      const side=((j-22)%20 ? -1 : 1)*(i ? -1 : 1);
      const offset=side*(5.65+rng()*.75);
      const x=p.x+v.z*offset, z=p.z-v.x*offset;
      if(lights.every(l=>(l.x-x)**2+(l.z-z)**2>36))place(x,z,2+i,2,2);
    }
  }
  // Low clusters run along the natural high-water contour, leaving wide
  // gaps on either approach and around the milk singer's stop.
  for(let i=0;i<132;i++) {
    const px=-299+rng()*379;
    const pz=482+rng()*(px>-35 && px<55 ? 49 : 28);
    const plume=rng()<.52;
    for(let j=0;j<4;j++){
      const x=px+(rng()-.5)*12,z=pz+(rng()-.5)*4.5;
      if(road(x,z)<11 || (x+184)**2+(z-473)**2<15**2)continue;
      if(nearTrack(x,z,6.7))continue;
      if(lights.some(p=>(x-p.x)**2+(z-p.z)**2<2.7**2))continue;
      const k=plume && j<3 ? 4+Math.floor(rng()*3) : 7+Math.floor(rng()*3);
      const w=1.85+rng()*2.35, h=w*(k<7?.47:.25)*(.8+rng()*.45);
      place(x,z,k,w,h);
    }
  }
  return {trails,marks:[...plants,...lights]};
}

function brush(c,x,y,w,h,color,a=0) {
  c.fillStyle=color; c.beginPath();
  c.ellipse(x,y,w,h,a,0,TAU); c.fill();
}

function glow(c,x,y,w,h,tint,alpha) {
  c.save(); c.translate(x,y); c.scale(w,h);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,tint);
  g.addColorStop(.42,tint+'79');
  g.addColorStop(1,tint+'00');
  c.globalAlpha=alpha;
  brush(c,0,0,1,1,g);
  c.restore();
}

const X=-312,Z=452,W=416,H=104;
function wetSand({marks,trails}) {
  const rng=mulberry32(0x706f), canvas=document.createElement('canvas');
  canvas.width=2048; canvas.height=512;
  const c=canvas.getContext('2d');
  c.scale(canvas.width/W,canvas.height/H);c.translate(-X,-Z);
  c.lineCap='round';
  // Broken washes and glints. Cool tide pools interrupt the warm flats.
  for(let i=0;i<288;i++) {
    const x=-290+rng()*360, z=482+rng()*(x>-33 && x<60?52:29);
    const w=4+rng()*18,h=w*(.14+.36*rng());
    glow(c,x,z,w,h,['#874b59','#499693','#d09d75','#23243f'][i%4],.2);
    for(let j=0;j<22;j++) {
      const dx=x+(rng()-.5)*w*2,dz=z+(rng()-.5)*h*2;
      brush(c,dx,dz,.12+rng()**3*1.35,.08+rng()*.17,j%3?'#211e432e':'#ffdb9949',-.16);
    }
  }
  for(const trail of trails) {
    for(let i=2;i<trail.length;i++){
      const {x,z}=trail[i];
      c.save();c.translate(x,z);c.rotate(Math.atan2(z-trail[i-1].z,x-trail[i-1].x));
      glow(c,0,0,3.3,7+rng()*2,'#d09168',.12);
      for(const side of [-1,1]) {
        brush(c,0,1.09*side,.9,.29,'#2c213751');
        if(rng()>.23)brush(c,0,1.42*side,.92,.18,'#ffde9b55');
        for(let j=0;j<5;j++)brush(c,rng()-.5,(2+rng()*3)*side,.2+rng()*.47,.14,'#ffd98e40');
      }
      c.restore();
    }
  }
  for(const {x,z,w,kind} of marks) {
    if(kind<4) {
      glow(c,x,z,4,4,'#ff882e',.56);
      glow(c,x,z,1.4,1.4,'#ffcb60',.71);
    }
    glow(c,x,z,w*.53,w*.28,'#171431',.8);
    for(let j=0;j<7;j++) {
      const px=x+(rng()-.5)*w*1.7,pz=z+(rng()-.5)*w;
      const size=.12+rng()**2*.32;
      brush(c,px,pz,size,size*.71,'#10173194');
      brush(c,px,pz-.12,size*.68,size*.37,j%3?'#99aeac85':'#ffe2a190');
    }
  }
  // Thin out near the milk singer's ring.
  c.globalCompositeOperation='destination-out';
  glow(c,-184,473,10,10,'#ffffff',1);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;map.flipY=false;map.anisotropy=4;
  return map;
}

function wash(world,layout) {
  const positions=[], uv=[];
  for(const o of world.group.children){
    if(!o.name.startsWith('Copernicus crop'))continue;
    const {attributes,index}=o.geometry;
    const p=attributes.position;
    for(let j=0;j<index.count;j+=3) {
      const i=index.getX(j);
      if(p.getX(i)<X-10 || p.getX(i)>X+W+10 || p.getZ(i)<Z-10 || p.getZ(i)>Z+H+10)continue;
      for(let k=j;k<j+3;k++) {
        const n=index.getX(k), x=p.getX(n), z=p.getZ(n), y=p.getY(n);
        positions.push(x,y,z);
        uv.push((x-X)/W,(z-Z)/H);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const m=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    polygonOffset:true,polygonOffsetUnits:-1,
    uniforms:{sand:{value:wetSand(layout)},pocha:{value:new THREE.Vector3()},heading:{value:new THREE.Vector3()}},
    vertexShader: /* glsl */ `
      varying vec2 coord;
      varying vec3 point;
      varying float fade;
      void main(){
        coord=uv;
        point=position;
        fade=1.-smoothstep(60.,147.,distance(point,cameraPosition));
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D sand;
      uniform vec3 pocha,heading;
      varying vec2 coord;
      varying vec3 point;
      varying float fade;
      void main(){
        vec4 paint=texture2D(sand,coord);
        paint.a*=fade*smoothstep(.09,.68,point.y);
        if(paint.a<.01)discard;
        // Keep the native tyre contacts visible through the sand on grades.
        vec3 d=point-pocha;
        vec2 offset=abs(vec2(dot(d.xz,heading.zx*vec2(1.,-1.)),dot(d.xz,heading.xz)));
        float edge=length(max(vec2(0.),offset-vec2(.86,1.97)));
        float shade=(1.-smoothstep(.0,1.03,edge))*(1.-smoothstep(.5,2.6,abs(d.y)));
        paint.rgb*=1.-.96*shade;
        gl_FragColor=paint;
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(g,m);
  mesh.renderOrder=-12;
  mesh.name='갯벌 · damp sand and shell beds';
  return mesh;
}

function outline(c,d,color,stroke,width=5) {
  const path=new Path2D(d);
  if(color){c.fillStyle=color;c.fill(path);}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke(path);}
}

function lantern(c,blue) {
  glow(c,128,124,125,128,'#ff9440',.73);
  glow(c,128,119,76,69,'#ffe384',.82);
  c.fillStyle='#492842';c.fillRect(122,152,12,104);
  c.fillStyle='#d37555';c.fillRect(122,152,4,104);
  c.fillStyle='#f0a05a';c.fillRect(122,209,12,8);
  const top=blue?'#5abafe':'#ff5b4d',base=blue?'#ff6746':'#6ad8d9';
  outline(c,'M93 79 L163 79 L176 92 L176 154 L158 169 L98 169 L80 154 L80 92Z','#ffbb44');
  c.fillStyle='#fff5a7'; c.fillRect(87,100,82,40);
  outline(c,'M79 96 L92 77 H164 L177 96 V102 H79Z',top);
  outline(c,'M80 144 H176 V154 L160 166 H96 L80 154Z',base);
  c.fillStyle='#542439'; c.fillRect(90,70,76,9); c.fillRect(90,166,76,10);
  for(const x of [90,106,148,164]) {
    c.fillStyle='#d450324a';c.fillRect(x,93,3,62);
  }
  glow(c,128,122,85,84,'#fff5bc',.52);
  brush(c,128,120,11,11,'#fffde0');
}

// An embroidered fish, complete with the little cheek and browned scale
// marks of the actual bungeoppang. The pole is the anchor for wind and yaw.
function pennant(c,blue) {
  const cap=blue?'#3374df':'#ff3247',hi=blue?'#57f5f5':'#ff9b37',trim='#ffe682',ink='#59173d';
  c.fillStyle=ink;c.fillRect(55,43,14,469);
  c.fillStyle='#de7247';c.fillRect(57,43,7,469);
  c.fillStyle=trim;
  for(let y=53;y<493;y+=53)c.fillRect(56,y,11,11);
  glow(c,62,35,66,65,'#ffb24c',1);
  brush(c,62,35,17,17,trim);
  brush(c,59,30,9,8,'#fffce4');
  // Saekdong cloth tails fly behind the fish.
  for(let j=0;j<4;j++){
    c.save();c.translate(-j*13,17*j);
    outline(c,'M354 124 Q409 204 494 155 Q450 206 355 182Z',
      ['#fff5da','#f9ba44','#29dee6','#ed394a'][j],ink,3);
    c.restore();
  }
  outline(c,'M61 107 L151 67 M61 107 L137 195',null,trim,4);
  outline(c,'M199 90 Q281 5 332 86 L303 95 Z M202 173 Q266 259 323 187 L295 168Z',cap,ink);
  outline(c,'M322 105 Q372 57 444 53 L394 118 L459 162 Q399 187 325 143Z',cap,ink,6);
  outline(c,'M324 112 Q397 72 417 71 Q401 94 359 117 L418 151 Q378 157 326 132Z',trim);
  const form='M109 135 Q119 63 207 55 Q268 46 365 112 Q381 123 366 136 Q263 227 162 198 Q108 180 109 135Z';
  outline(c,form,hi);
  c.save();c.clip(new Path2D(form));
  brush(c,233,210,166,49,trim,-.12);
  for(let i=0;i<4;i++) {
    c.save();c.translate(36*i,0);
    outline(c,'M150 29 Q265 125 178 221',null,i%2?cap:trim,31);
    c.restore();
  }
  brush(c,160,126,61,79,'#ffb133');
  brush(c,149,152,59,37,'#ffd271');
  c.restore();
  outline(c,form,null,trim,10);outline(c,form,null,ink,4);
  outline(c,'M222 133 Q263 150 273 180 Q216 185 213 151Z',cap,ink,4);
  outline(c,'M225 147 L254 169',null,trim,5);
  brush(c,166,116,21,23,'#fffad3');
  brush(c,166,117,17,20,ink);
  brush(c,160,109,6,7,'#ffffff');
  brush(c,176,146,14,8,'#ff6251');
  outline(c,'M118 145 Q134 165 147 145',null,ink);
  c.save();c.translate(6,174);c.scale(.44,.44);lantern(c,blue);c.restore();
}

function reed(c,kind,rng) {
  const plumes=kind<7, accent=kind===4 || kind===8;
  const colors=accent?['#322542','#86374a','#d65b49','#ffa450']
    :['#151e3c','#23454c','#478079','#a8b780'];
  for(let j=0;j<85;j++){
    const layer=j%4,x=80+rng()*96,top=21+rng()*180;
    const reach=14+rng()*228, y=Math.min(231,top+Math.abs(reach-128)*.71);
    c.fillStyle=colors[layer]; c.beginPath(); c.moveTo(x,256);
    c.quadraticCurveTo((x+reach)/2,y,reach,y+15);
    c.quadraticCurveTo((x+reach)/2+9,y+13,x+7,256);
    c.fill();
  }
  if(!plumes)return;
  for(let j=0;j<12;j++) {
    const x=17+rng()*168,y=14+rng()*103+(j%3)*12;
    const w=rng()*24+16;
    c.strokeStyle='#ab8863'; c.lineWidth=2.2;
    c.beginPath(); c.moveTo(76+rng()*109,256);
    c.quadraticCurveTo(x-16,y+32,x+w,y);c.stroke();
    for(let k=0;k<27;k++) {
      const t=rng();
      brush(c,x+w*t,y+(1-t)*30+(rng()-.5)*12,1.8,3+rng()*6,
        k%4 ? accent?'#fda25e':'#e4b998' : '#fff3bf',.31+rng()*.78);
    }
  }
}

function atlas() {
  const canvas=document.createElement('canvas'), rng=mulberry32(0xbc5);
  canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d');
  c.lineCap='round';c.lineJoin='round';
  for(let k=0;k<10;k++) {
    c.save();
    const size=k<2?512:256;
    c.translate(k<2?512*k:(k-2)%4*256,k<2?0:k<6?512:768);
    c.beginPath(); c.rect(3,3,size-6,size-6); c.clip();
    if(k<2)pennant(c,!!k);
    else if(k<4)lantern(c,k===3);
    else reed(c,k,rng);
    c.restore();
  }
  const tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;
  return tex;
}

function sprites(layout) {
  const g=new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1,1,3,2));
  const roots=[],styles=[];
  for(const m of layout.marks) {
    roots.push(m.x,m.y-(m.kind<4?.04:m.h*.14),m.z);
    styles.push(m.w,m.h,m.kind,m.phase);
  }
  g.setAttribute('foot',new THREE.InstancedBufferAttribute(new Float32Array(roots),3));
  g.setAttribute('style',new THREE.InstancedBufferAttribute(new Float32Array(styles),4));
  g.instanceCount=layout.marks.length;
  const m=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{sheet:{value:atlas()},time:{value:0},wind:{value:1}},
    vertexShader: /* glsl */ `
      uniform float time,wind;
      attribute vec3 foot;
      attribute vec4 style;
      varying vec2 coord;
      varying float tint,opacity;
      void main(){
        vec3 right=normalize(vec3(viewMatrix[0].x,0.,viewMatrix[2].x));
        float k=style.z;
        bool flag=k<2.;
        vec2 page=flag ? vec2(k,1.) : vec2(mod(k-2.,4.),1.-floor((k-2.)*.25));
        vec2 local=uv;
        if(k==1. || (k>=4. && style.w>.5))local.x=1.-uv.x;
        coord=(page+mix(vec2(.012),vec2(.988),local))*(flag?.5:.25);
        float t=sin(foot.x*.32-foot.z*.15+time*2.27)*wind;
        vec2 d=vec2(uv.x-(flag?(k==1.?.888:.112):.5),uv.y);
        if(flag) {
          d.y+=wind*.044*sin(time*4.3-local.x*5.)*local.x*uv.y;
        } else if(k>=4.) {
          d.x+=.038*t*uv.y*uv.y;
        }
        vec3 p=foot+right*d.x*style.x+vec3(0.,d.y*style.y,0.);
        vec4 eye=viewMatrix*vec4(p,1.);
        float dist=length(foot-cameraPosition);
        float nearFade=flag ? smoothstep(3.,7.,-eye.z):smoothstep(1.3,3.8,-eye.z);
        tint=k<4.?1.04:mix(.4,.94,style.w);
        opacity=nearFade*(1.-smoothstep(75.,155.,dist));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D sheet;
      varying vec2 coord;
      varying float tint,opacity;
      void main(){
        vec4 color=texture2D(sheet,coord);
        color.a*=opacity;
        if(color.a<.018)discard;
        gl_FragColor=vec4(color.rgb*tint,color.a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(g,m);
  mesh.frustumCulled=false;
  mesh.name='청사초롱 · fish kites, trail lamps and reeds';
  mesh.renderOrder=-11;
  return mesh;
}

export function createShoreVerge({scene,world,player,night,physics}) {
  const group=new THREE.Group();
  group.name='목포 · tidal trail';
  const layout=shoreLayout(world);
  const grass=sprites(layout),ground=wash(world,layout);
  const {time,wind}=grass.material.uniforms;
  const {pocha,heading,sand}=ground.material.uniforms;
  group.add(ground,grass);scene.add(group);
  function update(dt) {
    const p=player.activePosition;
    group.visible=p.z>288 && p.x<284;
    if(!group.visible)return;
    pocha.value.set(-.25,-2.36,-.19).applyQuaternion(physics.quaternion).add(physics.meshPosition);
    heading.value.set(0,0,1).applyQuaternion(physics.quaternion).setY(0).normalize();
    wind.value=night.preferences.reduced ? 0 : 1;
    time.value+=dt*wind.value;
  }
  function dispose() {
    group.removeFromParent();
    sand.value.dispose();
    grass.material.uniforms.sheet.value.dispose();
    for(const m of group.children){m.material.dispose();m.geometry.dispose();}
  }
  update(0);
  return {group,update,dispose};
}
