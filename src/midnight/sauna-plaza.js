// The plaza follows the existing hill, including the slope beneath the pool.
// A painted tile sheet and a single set of moving water sprites. No colliders.
import * as THREE from 'three';
import {mulberry32} from '../core/rng.js';
import {BATH,FIELD,PLUNGE} from './sauna-site.js';

const mint='#54dac4',cream='#fff2cd',pink='#ff94a8',gold='#ffd577',ink='#242144';
const tau=Math.PI*2,span=64,door=BATH.x+BATH.depth/2-FIELD.x;
const bursts=4,drops=38,foam=22;

function texture(canvas) {
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;map.flipY=false;
  return map;
}
function circle(c,x,y,r,fill,edge,width=.1) {
  c.beginPath();c.arc(x,y,r,0,tau);
  if(fill){c.fillStyle=fill;c.fill();}
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
}
function stroke(c,d,color,width,fill) {
  const path=new Path2D(d);
  if(fill){c.fillStyle=fill;c.fill(path);}
  if(color){c.strokeStyle=color;c.lineWidth=width;c.stroke(path);}
}
function rect(c,x,y,w,h,r,fill,edge,width=.1) {
  c.beginPath();c.roundRect(x,y,w,h,r);
  if(fill){c.fillStyle=fill;c.fill();}
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
}

// A lotus and three steam curls are set into the two side panels. Keep
// large round badges away from the playing field so the only goal is blue.
function steam(c,x,y) {
  c.save();c.translate(x,y);
  for(let i=-2;i<=2;i++){
    c.save();c.rotate(i*.59);
    stroke(c,'M0 .1 Q-1 -.6 0 -1.86 Q1 -.6 0 .1Z','#486c88',.08,i%2?'#598698':'#67959d');
    c.restore();
  }
  stroke(c,'M-2 0 Q0 1.64 2 0 M-1.25 .94 Q0 1.8 1.25 .94','#91afa9',.23);
  for(const s of [-1,0,1]) {
    c.save();c.translate(.75*s,s?.05:-.18);
    stroke(c,'M0 -.08 C.75 -.8 -.53 -.86 .14 -1.73','#ccbaac',.21);
    c.restore();
  }
  c.restore();
}

function coldBath(c) {
  const r=PLUNGE.radius;
  c.save();c.translate(FIELD.z-PLUNGE.z,PLUNGE.x-FIELD.x);
  const glow=c.createRadialGradient(0,0,r,0,0,r+2.8);
  glow.addColorStop(0,'#55fff2ba');glow.addColorStop(1,'#55fff200');
  circle(c,0,0,r+2.8,glow);
  for(const [w,color] of [[.83,ink],[.71,gold],[.56,'#147d97'],[.14,ink],[.085,'#ddfff6']]){
    circle(c,0,0,r+w,color);
  }
  for(let i=0;i<56;i++) {
    c.save();c.rotate(tau*i/56);
    rect(c,-.26,-r-.5,.52,.3,.03,i%2?'#87eff0':'#ffedab');
    c.restore();
  }
  const water=c.createRadialGradient(0,0,.3,0,0,r);
  for(const [f,tone] of [[0,'#302682'],[.46,'#2c4aad'],[.76,'#137ac1'],[.94,'#0cd7d9'],[1,'#7dffdf']])
    water.addColorStop(f,tone);
  circle(c,0,0,r,water);
  c.save();c.clip();
  c.fillStyle='#a5f8ff19';
  for(let i=-11;i<=11;i++){
    c.fillRect(i*.52,-r,.038,r*2);
    c.fillRect(-r,i*.52,r*2,.038);
  }
  for(let i=0;i<23;i++) {
    c.save();c.rotate(tau*i/23);c.translate(0,-r+.33);
    stroke(c,'M-.67 -.06Q0 .67 .67 -.06','#d5ffdfaa',.1);
    if(i%2)circle(c,-.1,.73,.14,null,'#81fcef',.056);
    else circle(c,.31,.54,.078,'#bbffff');
    c.restore();
  }
  c.restore();
  circle(c,0,0,2.73,null,'#71e7ff87',.08);
  // 냉탕. The landmark keeps its lettering in either UI language.
  const sign='M-1.94 -.71V.05H-1.38 M-1.06 -.81V.1 M-1.05 -.38H-.55 M-.55 -.81V.1 '+
    'M1.09 -.72H.29V.07H1.09 M.29 -.33H1.02 M1.55 -.81V.09 M1.55 -.4H1.98';
  for(const [tone,width] of [[ink,.43],['#9afff4',.245]]){
    stroke(c,sign,tone,width);
    for(const x of [-1.14,1]){
      c.save();c.translate(x,.86);c.scale(1.59,1);
      circle(c,0,0,.395,null,tone,width*.86);c.restore();
    }
  }
  c.translate(0,-1.71);
  for(let i=0;i<6;i++){
    c.rotate(tau/6);
    stroke(c,'M0 0V-.61 M-.17 -.44L0 -.29L.17 -.44',cream,.098);
  }
  c.restore();
}

// Draw in metres as seen from the approach (+X), with north (-Z) to
// screen right. Put the centre of the pink stripe on the exact bounce line.
function tileSheet() {
  const canvas=globalThis.document?.createElement('canvas');
  if(!canvas?.getContext)return null;
  const c=canvas.getContext('2d'),rng=mulberry32(0x5a07);
  canvas.width=canvas.height=1536;
  c.scale(canvas.width/span,canvas.height/span);c.translate(span/2,span/2);
  c.lineCap=c.lineJoin='round';
  const w=FIELD.halfZ,h=FIELD.halfX;
  const side=w+1.78,bottom=h+1.95;
  c.save();
  rect(c,-side,door-.32,2*side,bottom-door+.32,3.7,'#1e3854');c.clip();
  const indigo=['#395582','#304e76','#395879','#2f5172','#35557f','#335075'];
  for(let y=door-1;y<bottom;y++)for(let x=-25;x<25;x++){
    const shift=(y%2)*.5;
    c.fillStyle=indigo[Math.floor(rng()*indigo.length)];
    c.fillRect(x+shift+.024,y+.024,.952,.952);
    c.fillStyle='#cefcff22';c.fillRect(x+shift+.055,y+.04,.88,.04);
  }
  // Little inlaid shells along the coping and warm floor lights around
  // the entrance. Keep the middle quiet under the rolling eggs.
  for(let i=0;i<2;i++) {
    c.save();c.scale(i?-1:1,1);
    rect(c,17.25,-19.75,3.4,39.5,1.65,'#21768347','#7abec351',.15);
    for(let j=-8;j<=8;j++){
      c.save();c.translate(18.95,j*2.05);
      for(const radius of [.55,.94,1.3]){
        c.beginPath();c.arc(0,.76,radius,Math.PI,2*Math.PI);
        c.strokeStyle='#77d4cf6b';c.lineWidth=.126;c.stroke();
      }
      c.restore();
    }
    for(let y=-20;y<=20;y+=5) {
      const g=c.createRadialGradient(w+.88,y,0,w+.88,y,2.45);
      g.addColorStop(0,'#ffac6192');g.addColorStop(1,'#ff994000');
      circle(c,w+.88,y,2.45,g);
      circle(c,w+.88,y,.33,ink);
      circle(c,w+.88,y,.231,gold);
      circle(c,w+.88,y,.155,cream);
    }
    c.restore();
    steam(c,i?-12.5:12.5,1.5);
  }
  for(const s of [-1,1]) {
    for(let j=0;j<5;j++) {
      // A split trail of inlaid foam points leads into the plunge.
      const x=s*(5.05-j*.42),y=13.1-j*5.3;
      c.save();c.translate(x,y);c.rotate(-.08*s);
      stroke(c,'M-1 0L0 -.72L1 0','#72d7d980',.22);
      stroke(c,'M-.55 .48L0 .12L.55 .48','#89dbd372',.17);
      c.restore();
    }
  }
  // Low step at the doors and a towel-like cream entry mat at the drive.
  for(let i=0;i<5;i++){
    rect(c,-7.9,door+.15+i*.76,15.8,.66,.14,i%2?'#b76276':'#ef8580');
    rect(c,-7.8,door+.17+i*.76,15.6,.093,.045,'#ffda96');
  }
  rect(c,-5.45,h-.48,10.9,2.65,.66,cream,ink,.18);
  for(const s of [-1,1])for(let j=0;j<3;j++)
    rect(c,s*(4.15+j*.35)-.1,h+.24,.2,1.7,.04,[pink,mint,'#db495d'][j]);
  for(let j=-2;j<=2;j++) {
    c.save();c.translate(j*1.42,h+1.24);
    stroke(c,'M-.43 .14L0 -.21L.43 .14','#355587',.18);
    c.restore();
  }
  for(const [width,color] of [[1.54,'#ff7f873b'],[.83,'#292351'],[.59,'#de4c78'],[.36,pink],[.117,cream]])
    rect(c,-w,-h,w*2,h*2,1.75,null,color,width);
  for(const sign of [-1,1]){
    for(let j=-3;j<=3;j++){
      const x=(12+j*2.35)*sign;
      rect(c,x-.7,-h-1.04,1.4,.38,.17,j%2?mint:cream);
      if(Math.abs(x)>6)rect(c,x-.7,h+.67,1.4,.38,.17,j%2?mint:cream);
    }
  }
  coldBath(c);
  c.restore();
  rect(c,-side,door-.32,2*side,bottom-door+.32,3.7,null,ink,.25);
  rect(c,-side+.16,door-.16,2*side-.32,bottom-door,3.54,null,'#89d5c3',.095);
  return texture(canvas);
}

function carpSheet() {
  const canvas=globalThis.document?.createElement('canvas');
  if(!canvas?.getContext)return null;
  canvas.width=canvas.height=512;
  const c=canvas.getContext('2d');
  c.lineJoin=c.lineCap='round';c.translate(256,256);
  for(let i=0;i<2;i++) {
    const body=i?'#ffaf45':'#fff2cd',spot=i?'#cf415d':'#ff7654',shadow='#174079';
    c.save();c.rotate(i*Math.PI);c.translate(0,-167);
    for(let j=0;j<6;j++)circle(c,-93-j*7,16+j*6,3.1-j*.29,'#d3fff5aa');
    stroke(c,'M-34 1Q-61 -26 -85 -11Q-78 10 -61 13Q-86 22 -80 39Q-52 33 -34 10Z',shadow,4,body);
    for(const side of [-1,1]) {
      c.save();c.scale(1,side);
      stroke(c,'M8 14Q5 36 -20 36Q-17 25 -9 12Z',shadow,3,spot);
      c.restore();
    }
    stroke(c,'M52 -6C49 -37 -16 -27 -48 5Q-15 18 5 19C34 21 57 11 52 -6Z',shadow,4,body);
    stroke(c,'M-35 0Q-18 1 -8 12Q-1 8 3 5Q-9 1 0 -18L-13 -13L-18 -4Z',null,0,spot);
    circle(c,25,-6,12,spot);circle(c,19,8,5,spot);
    for(const s of [-1,1])circle(c,38,-4+s*12,3.3,ink);
    stroke(c,'M51 -5L59 -8 M51 1L59 4','#ffeca5',2);
    c.restore();
  }
  return texture(canvas);
}

function pavement(world,uniforms,cut) {
  const {attributes,index}=world.group.children.find(o=>o.name.startsWith('Copernicus crop')).geometry;
  const p=attributes.position,positions=[];
  for(let j=0;j<index.count;j+=3) {
    const i=index.getX(j);
    if(Math.abs(p.getX(i)-FIELD.x)>span/2+8 || Math.abs(p.getZ(i)-FIELD.z)>span/2+8)continue;
    for(let k=j;k<j+3;k++){
      const n=index.getX(k);positions.push(p.getX(n),p.getY(n),p.getZ(n));
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  const m=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetUnits:-1,toneMapped:false,
    uniforms:{...uniforms,cut,tiles:{value:tileSheet()},carp:{value:carpSheet()},
      center:{value:new THREE.Vector2(FIELD.x,FIELD.z)},
      pocha:{value:new THREE.Vector3()},axis:{value:new THREE.Vector3()}},
    vertexShader: /* glsl */ `
      uniform vec2 center;
      varying vec2 coord;
      varying vec3 point;
      varying float fade;
      void main(){
        point=position;
        coord=vec2(center.y-position.z,position.x-center.x)/${span}.+.5;
        fade=1.-smoothstep(68.,141.,distance(position,cameraPosition));
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tiles,carp;
      uniform vec3 target,pocha,axis;
      uniform vec4 splashes[${bursts}];
      uniform float tide,motion,cut;
      varying vec2 coord;
      varying vec3 point;
      varying float fade;
      void main(){
        vec2 q=vec2(target.y-point.z,point.x-target.x)/target.z;
        float r=length(q);
        vec2 uv=coord;
        vec2 wave=vec2(0.);
        if(r<1.){
          wave=sin(q.yx*11.+vec2(1.5,-1.9)*tide)*.008*motion;
          uv+=wave*.067*(1.-smoothstep(.82,1.,r));
        }
        vec4 pigment=texture2D(tiles,uv);
        if(pigment.a<.018)discard;
        if(r<1.){
          float a=.33*tide;
          mat2 rot=mat2(cos(a),-sin(a),sin(a),cos(a));
          vec2 fish=rot*q+wave;
          vec4 koi=texture2D(carp,.5+fish*.5);
          pigment.rgb=mix(pigment.rgb,koi.rgb,koi.a*.94);
          float ripple=sin(r*30.-tide*3.+wave.x*24.);
          float sheen=smoothstep(.92,1.,ripple)*smoothstep(.27,.74,r);
          float lattice=sin(q.x*37.+tide+wave.y*90.)+sin(q.y*44.-tide*1.2+wave.x*59.);
          pigment.rgb+=vec3(.075,.32,.24)*(sheen*.7+smoothstep(1.36,2.,lattice)*.46);
        }
        if(r<2.1){
          for(int i=0;i<${bursts};i++){
            vec4 hit=splashes[i];
            if(hit.w<0. || hit.w>=1.2)continue;
            float t=hit.w/1.2;
            float radius=mix(1.38,.45+5.*t*(1.32-.54*t),motion);
            float d=distance(hit.xz,point.xz)-radius;
            float crest=1.-smoothstep(.05,.26,abs(d));
            float foam=1.-smoothstep(.03,.135,abs(d+.42));
            float strength=(1.-t)*(.33+.52*motion);
            pigment.rgb=mix(pigment.rgb,vec3(.75,1.,.93),strength*(crest+.45*foam));
          }
        }
        vec3 v=point-pocha;
        vec2 d=abs(vec2(dot(v.xz,axis.zx*vec2(1.,-1.)),dot(v.xz,axis.xz)));
        float under=length(max(vec2(0.),d-vec2(.86,1.97)));
        pigment.rgb*=1.-.85*(1.-cut)*(1.-smoothstep(.0,1.05,under))*(1.-smoothstep(.5,2.6,abs(v.y)));
        gl_FragColor=vec4(pigment.rgb,pigment.a*fade*(r<1.16?.987:.89));
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(g,m);
  mesh.name='소금찜질방 · glazed court and cold plunge';
  mesh.renderOrder=-9;
  return mesh;
}

// Pool bubbles and splash arcs share a single camera-facing sheet. Bake
// the idle bubbles' floor heights once. Only an impact needs a fresh ray.
function fountain(world,uniforms) {
  const rng=mulberry32(0x1a30),bases=[],params=[];
  for(let i=0;i<foam;i++){
    const a=tau*i/foam,r=PLUNGE.radius*(.68+rng()*.27);
    const x=PLUNGE.x+r*Math.cos(a),z=PLUNGE.z+r*Math.sin(a);
    bases.push(x,world.findGround(x,z).point.y,z);
    params.push(a,rng(),rng(),-1);
  }
  for(let slot=0;slot<bursts;slot++)for(let i=0;i<drops;i++){
    bases.push(0,0,0);params.push((i+rng())*tau/drops,rng(),rng(),slot);
  }
  const g=new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1,1));
  g.setAttribute('base',new THREE.InstancedBufferAttribute(new Float32Array(bases),3));
  g.setAttribute('spec',new THREE.InstancedBufferAttribute(new Float32Array(params),4));
  const m=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,uniforms,
    vertexShader: /* glsl */ `
      uniform vec4 splashes[${bursts}];
      uniform float tide;
      attribute vec3 base;
      attribute vec4 spec;
      varying vec2 coord;
      varying float alpha,bubble,tone;
      void main(){
        vec3 p=base;
        vec2 scale,up=vec2(0.,1.);
        coord=uv*2.-1.;
        tone=spec.z;
        if(spec.w<0.){
          float life=fract(spec.z+tide*(.37+.39*spec.y));
          scale=vec2(.16+.32*spec.y);
          p.y+=.08+life*(.8+1.63*spec.y);
          p.xz+=.24*vec2(sin(spec.x+tide*2.),cos(spec.x*2.+tide*1.7));
          alpha=sin(life*3.14159)*.79;
          bubble=1.;
        } else {
          vec4 hit=splashes[int(spec.w+.5)];
          float t=hit.w-.09*spec.z;
          vec2 dir=vec2(cos(spec.x),sin(spec.x));
          float speed=2.4+4.*spec.z;
          float jump=6.4+spec.y*6.4;
          float rise=t*(jump-11.8*t);
          if(t<0. || rise<0.){gl_Position=vec4(3.,3.,3.,1.); return;}
          p=hit.xyz+vec3(dir.x*(.46+speed*t),rise,dir.y*(.46+speed*t));
          vec3 vel=mat3(viewMatrix)*vec3(dir.x*speed,jump-23.6*t,dir.y*speed);
          up=normalize(vel.xy+vec2(0.,.0001));
          bubble=step(.72,spec.z);
          scale=vec2(1.,1.+(1.-bubble)*length(vel.xy)*.122)*(.24+.37*spec.y);
          alpha=smoothstep(.025,.41,rise);
        }
        vec4 eye=viewMatrix*vec4(p,1.);
        alpha*=smoothstep(1.,3.,-eye.z)*(1.-smoothstep(45.,90.,-eye.z));
        eye.xy+=mat2(up.y,-up.x,up.x,up.y)*position.xy*scale;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 coord;
      varying float alpha,bubble,tone;
      void main(){
        float r=length(coord);
        if(r>=1. || alpha<.015)discard;
        float edge=smoothstep(.64,.89,r);
        float glint=1.-smoothstep(.13,.34,distance(coord,vec2(-.32,.39)));
        vec3 hue=mix(vec3(.018,.51,.97),vec3(.31,1.,.81),tone);
        vec3 color=mix(hue,vec3(.95,1.,1.),max(edge*.73,glint));
        float fill=mix(1.,max(edge+.21,.22+glint),bubble);
        gl_FragColor=vec4(color,alpha*min(1.,fill)*(1.-smoothstep(.89,1.,r)));
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(g,m);
  mesh.name='냉탕 · foam and droplets';
  mesh.frustumCulled=false;
  mesh.renderOrder=3;
  return mesh;
}

export function createSaunaPlaza({scene,world,player,night,festival}) {
  const group=new THREE.Group();
  group.name='소금찜질방 · egg court';
  const hits=Array.from({length:bursts},()=>new THREE.Vector4(0,0,0,-1));
  const uniforms={tide:{value:0},motion:{value:1},splashes:{value:hits},
    target:{value:new THREE.Vector3(PLUNGE.x,PLUNGE.z,PLUNGE.radius)}};
  const floor=pavement(world,uniforms,festival?.cut??{value:0}),spray=fountain(world,uniforms);
  const {axis,pocha,tiles,carp}=floor.material.uniforms;
  group.add(floor,spray);scene.add(group);
  let cursor=0;
  function splash(point) {
    const hit=hits[cursor];
    const y=world.findGround(point.x,point.z)?.point.y ?? BATH.y;
    hit.set(point.x,y+.04,point.z,0);
    cursor=(cursor+1)%bursts;
  }
  function update(dt,reduced=night.preferences.reduced) {
    const p=player.isDriving?player.phys.position:(player.position??player.activePosition);
    group.visible=Math.abs(p.x-FIELD.x)<187 && Math.abs(p.z-FIELD.z)<187;
    let count=foam;
    for(let i=0;i<bursts;i++) {
      const hit=hits[i];
      if(hit.w<0)continue;
      hit.w+=dt;
      if(!group.visible||hit.w>=1.2)hit.w=-1;
      else count=foam+drops*(i+1);
    }
    if(!group.visible)return;
    uniforms.motion.value=reduced?0:1;
    if(!reduced)uniforms.tide.value+=dt;
    spray.visible=!reduced && Math.abs(p.x-PLUNGE.x)<102 && Math.abs(p.z-PLUNGE.z)<102;
    spray.geometry.instanceCount=count;
    if(player.phys) {
      const truck=player.phys;
      pocha.value.set(-.25,-2.36,-.19).applyQuaternion(truck.quaternion).add(truck.meshPosition);
      axis.value.set(0,0,1).applyQuaternion(truck.quaternion).setY(0).normalize();
    }
  }
  function dispose() {
    group.removeFromParent();
    tiles.value?.dispose();carp.value?.dispose();
    for(const mesh of group.children){mesh.geometry.dispose();mesh.material.dispose();}
  }
  update(0);
  return {group,update,splash,dispose};
}
