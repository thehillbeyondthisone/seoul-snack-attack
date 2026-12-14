// Paper lamps lead to the salt yard. Only ink on the existing triangles
// and one sheet of paper cutouts. Driving and collisions use the bare hill.
import * as THREE from 'three';
import {mulberry32} from '../core/rng.js';
import {TURN} from './sauna-site.js';

const ink='#341936',cream='#fff1cd',pink='#ff94a8',red='#ba2c59',mint='#54dac4';
const TAU=Math.PI*2;
const west=-281,north=386,width=76,depth=28;

function lampsOnHill(world) {
  const list=[];
  function place(x,z,size,kind){
    const y=world.findGround(x,z).point.y;
    list.push({x,y,z,size,kind});
  }
  for(const [i,x] of [-275,-263,-251,-239,-227].entries()){
    const gap=i===4?6:5.7;
    for(const side of [-1,1])place(x,400+side*gap,i===4?3.5:3.05,2+i%2);
  }
  // Flank the opening at q115. Leave room for both turning arcs.
  place(-222,409,6.2,1);
  place(-217,391,6.2,0);
  return list;
}

function dot(c,x,y,w,h,color,angle=0) {
  c.beginPath();c.ellipse(x,y,w,h,angle,0,TAU);c.fillStyle=color;c.fill();
}
function brush(c,path,fill,stroke,size) {
  const p=new Path2D(path);
  if(fill){c.fillStyle=fill;c.fill(p);}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=size;c.stroke(p);}
}
function halo(c,x,y,r,color) {
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(.57,color+'57');g.addColorStop(1,color+'00');
  dot(c,x,y,r,r,g);
}

function steam(c,x,y,scale,color) {
  c.save();c.translate(x,y);c.scale(scale,scale);
  brush(c,'M-53 27 C-48 44 48 44 53 27',null,color,10);
  for(const i of [-1,0,1]){
    c.save();c.translate(i*27,i?0:-5);
    brush(c,'M0 13 C15 -4 -16 -12 1 -32',null,color,11);
    c.restore();
  }
  c.restore();
}

// A baked egg wearing a yangmeori towel. The little spirals on the roll
// ends, brow line and freckles echo the eggs at the far end of the trail.
function towelEgg(c) {
  brush(c,'M123 177 C123 13 388 15 389 176 C390 307 121 308 123 177 Z','#ffb24c',ink,10);
  for(const side of [-1,1]){
    c.save();c.translate(256,0);c.scale(side,1);
    dot(c,86,208,22,12,'#f16b55',-.22);
    dot(c,80,205,5,3,'#ffcd99',-.4);
    dot(c,44,182,16,22,ink);dot(c,39,175,6,8,'white');
    dot(c,85,175,4,4,'#af5430');dot(c,95,184,3,3,'#af5430');
    brush(c,'M27 149 Q42 138 56 147',null,'#a0472b',8);
    c.restore();
  }
  brush(c,'M234 204 Q245 223 256 205 Q267 223 278 204',null,ink,8);
  brush(c,'M115 73 Q140 2 239 25 Q331 1 397 73 L380 118 Q256 148 131 118 Z',pink,ink,9);
  for(const side of [-1,1]){
    c.save();c.translate(256,0);c.scale(side,1);
    for(const [r,color] of [[72,ink],[63,cream],[53,red],[47,'#f26491']])dot(c,147,87,r,r,color);
    brush(c,'M113 108 C87 52 177 22 182 83 C185 126 126 125 132 92 Q136 73 154 84',null,'#ffc1c9',13);
    c.restore();
  }
  brush(c,'M169 80 Q256 89 343 80 L338 119 Q256 138 174 119 Z','#ed5d84',red,7);
  brush(c,'M175 92 Q256 102 337 92',null,cream,7);
  dot(c,256,103,41,35,red);
  steam(c,256,101,.52,cream);
}

function directionFlag(c,ko) {
  c.fillStyle=ink;c.fillRect(240,248,32,264);
  c.fillStyle='#a46266';c.fillRect(252,250,13,262);
  for(const y of [450,476]){
    c.fillStyle='#ffd7a4';c.fillRect(242,y,28,9);
  }
  halo(c,256,228,242,'#ff7880');
  towelEgg(c);
  brush(c,'M23 240 Q181 216 489 240 L472 286 L499 337 Q252 320 13 337 L41 286 Z',red,ink,10);
  brush(c,'M31 250 Q233 227 481 250 M29 326 Q248 309 482 326',null,'#ffb194',5);
  c.lineJoin='round';c.textAlign='center';c.textBaseline='middle';
  c.font=ko?'900 65px "Malgun Gothic",sans-serif':'900 62px "Arial Black",Arial,sans-serif';
  const title=ko?'소금찜질방':'SALT SAUNA';
  c.lineWidth=6;c.strokeStyle='#871d45';c.strokeText(title,256,283,389);
  c.fillStyle=cream;c.fillText(title,256,283,389);
  // Only this arrow is reversible. All the lettering stays right-reading.
  brush(c,'M137 391 L219 344 L219 367 L366 367 L366 415 L219 415 L219 438 Z',mint,ink,10);
  brush(c,'M186 386 L207 372 M232 379 L350 379',null,'#d6ffcb',6);
}

function lantern(c,cool) {
  const glow=cool?'#65ffcc':'#ff7b60',paper=cool?mint:pink,shade=cool?'#235076':red;
  halo(c,256,200,196,glow);
  c.fillStyle=ink;c.fillRect(239,217,34,295);
  c.fillStyle='#a86256';c.fillRect(251,217,14,295);
  for(const y of [362,382,470]){
    c.fillStyle=paper;c.fillRect(240,y,30,11);
  }
  brush(c,'M176 91 Q256 45 336 91 C397 130 398 246 330 281 Q256 318 182 281 C114 246 115 130 176 91 Z',shade,ink,10);
  dot(c,256,181,111,105,paper);
  dot(c,256,178,88,104,cool?'#c9ffcc':'#ffd7a4');
  for(let y=119;y<=244;y+=25){
    c.save();c.translate(0,y);brush(c,'M154 0 Q256 15 358 0',null,shade+'35',4);c.restore();
  }
  dot(c,256,182,71,65,cream);
  steam(c,256,180,.93,shade);
  for(const y of [59,277]){
    c.fillStyle=ink;c.beginPath();c.roundRect(183,y,146,37,10);c.fill();
    c.fillStyle='#ec8f58';c.fillRect(194,y+12,124,8);
  }
  dot(c,256,42,19,17,'#ffde82');
}

function sheet(){
  const page=document.createElement('canvas');
  page.width=page.height=1024;
  const c=page.getContext('2d');
  c.lineCap=c.lineJoin='round';
  for(let i=0;i<4;i++){
    c.save();c.translate(i%2*512,Math.floor(i/2)*512);
    c.beginPath();c.rect(4,4,504,504);c.clip();
    if(i<2)directionFlag(c,!!i);
    else lantern(c,i===3);
    c.restore();
  }
  const tex=new THREE.CanvasTexture(page);tex.colorSpace=THREE.SRGBColorSpace;
  return tex;
}

function paperSigns(lamps) {
  const geometry=new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1,1,2,4));
  const pins=[],styles=[];
  for(const {x,y,z,size,kind} of lamps){
    pins.push(x,y-.075,z);styles.push(size,kind);
  }
  geometry.setAttribute('pin',new THREE.InstancedBufferAttribute(new Float32Array(pins),3));
  geometry.setAttribute('style',new THREE.InstancedBufferAttribute(new Float32Array(styles),2));
  geometry.instanceCount=lamps.length;
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{paper:{value:sheet()},clock:{value:0},motion:{value:1},hangul:{value:0}},
    vertexShader:/* glsl */`
      attribute vec3 pin;
      attribute vec2 style;
      uniform float clock, motion;
      varying vec2 coord;
      varying float opacity, light, mirrorArrow, kind;
      void main() {
        vec3 right=normalize(vec3(viewMatrix[0].x,0.,viewMatrix[2].x));
        kind=style.y;
        bool flag=kind<1.5;
        // West is screen-left heading north, screen-right going south.
        // Looking up the drive, both signs point inwards.
        float west=abs(right.x)>.28 ? -right.x : right.z*(1.-2.*kind);
        mirrorArrow=step(0.,west);
        float phase=pin.x*.66+pin.z*.37;
        float wave=sin(phase+clock*1.75)*motion;
        float drift=wave*smoothstep(.35,1.,uv.y)*(flag?.011:.024);
        vec3 p=pin+right*((position.x+drift)*style.x)+vec3(0.,uv.y*style.x,0.);
        vec4 eye=viewMatrix*vec4(p,1.);
        float range=length(pin-cameraPosition);
        float fade=smoothstep(1.8,flag?5.:3.5,-eye.z);
        opacity=fade*(1.-smoothstep(68.,135.,range));
        light=flag?1.0:1.05+wave*.105;
        coord=uv;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:/* glsl */`
      uniform sampler2D paper;
      uniform float hangul;
      varying vec2 coord;
      varying float opacity, light, mirrorArrow, kind;
      void main(){
        // An interpolated lamp index can be just below 2. Round before
        // selecting the tile to avoid sampling fragments of a paper flag.
        float tile=floor(kind+.5);
        bool flag=tile<1.5;
        vec2 uv=coord;
        if(flag && uv.y<.337 && mirrorArrow>.5) uv.x=1.-uv.x;
        vec2 page=flag?vec2(hangul,1.):vec2(tile-2.,0.);
        vec4 samplePaper=texture2D(paper,(page+mix(vec2(.009),vec2(.991),uv))*.5);
        if(samplePaper.a<.02)discard;
        gl_FragColor=vec4(samplePaper.rgb*light,samplePaper.a*opacity);
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='소금찜질방 · towel flags and bath lanterns';
  // The translucent courtyard tiles (-9) sit behind the last pair of lamps.
  mesh.frustumCulled=false;mesh.renderOrder=-7;
  return mesh;
}

function saltLane(lamps) {
  const canvas=document.createElement('canvas'),rng=mulberry32(0x4ad1);
  canvas.width=1536;canvas.height=576;
  const c=canvas.getContext('2d');
  c.scale(canvas.width/width,canvas.height/depth);c.translate(-west,-north);
  c.lineCap=c.lineJoin='round';
  const centre=x=>400+.35*Math.sin((x+279)*.15);
  function track(offset,w,color) {
    c.beginPath();
    for(let x=-280;x<-211;x+=.5)c.lineTo(x,centre(x)+offset);
    c.strokeStyle=color;c.lineWidth=w;c.stroke();
  }
  // Worn edges give way to grass. Two pairs of tracks snake gently
  // between the lamps and arrive on the cream rug of the courtyard.
  track(0,9.8,'#d380801e');track(0,8.8,'#ffb38736');track(0,7,'#ffcfa62c');
  for(let i=0;i<1850;i++){
    const x=-281+rng()*72,z=centre(x)+(rng()-.5)*9;
    dot(c,x,z,.1+rng()*1.6,.025+rng()*.35,i%3?'#ffe4a41c':'#743c5a37',rng()*.26-.13);
  }
  for(const lane of [-1,1])for(const wheel of [-1,1]){
    const stripe=lane*1.95+wheel*1.04;
    track(stripe,1.04,'#54254825');track(stripe,.54,'#51234147');
    for(let x=-279;x<-212;x+=.46) {
      const z=centre(x)+stripe;
      for(const side of [-1,1]){
        if(rng()<.27)continue;
        dot(c,x,z+side*.09,.14,.053,'#39203858',side*.73);
      }
    }
  }
  for(let i=0;i<2000;i++){
    const x=-281+rng()*72,size=.02+rng()*.10;
    dot(c,x,centre(x)+(rng()-.5)*10,size,size*.61,i%3?'#ffe9ae72':'#73345970',rng()*TAU);
  }
  for(const {x,z,kind} of lamps){
    halo(c,x,z,kind<2?3.65:2.85,kind===3?'#51dacc':'#ff8068');
    dot(c,x,z,.85,.53,'#351735aa',-.4);
  }
  const tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;tex.flipY=false;tex.anisotropy=4;
  return tex;
}

function trail(world,lamps,cut) {
  const positions=[],uvs=[];
  for(const o of world.group.children){
    // Both underlying crop and verge triangles share the same coordinates.
    // The shader stays away from the shoulder and painted edge line.
    if(!o.name.startsWith('Copernicus crop'))continue;
    const {attributes,index}=o.geometry;
    const p=attributes.position;
    for(let j=0;j<index.count;j+=3){
      const first=index.getX(j);
      if(p.getX(first)<west-10 || p.getX(first)>west+width+10 ||
         p.getZ(first)<north-10 || p.getZ(first)>north+depth+10)continue;
      for(let i=j;i<j+3;i++){
        const n=index.getX(i),x=p.getX(n),z=p.getZ(n);
        positions.push(x,p.getY(n),z);
        uvs.push((x-west)/width,(z-north)/depth);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-.15,polygonOffsetUnits:-2,
    uniforms:{cut,sand:{value:saltLane(lamps)},pocha:{value:new THREE.Vector3()},heading:{value:new THREE.Vector3()}},
    vertexShader:/* glsl */`
      varying vec3 point;
      varying vec2 coord;
      varying float mist;
      void main(){
        point=position;
        coord=uv;
        mist=1.-smoothstep(55.,108.,distance(position,cameraPosition));
        vec4 eye=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:/* glsl */`
      varying vec3 point;
      varying vec2 coord;
      varying float mist;
      uniform sampler2D sand;
      uniform vec3 pocha,heading;
      uniform float cut;
      void main(){
        vec4 pigment=texture2D(sand,coord);
        float apron=smoothstep(-279.,-277.5,point.x);
        float verge=-point.x-214.-.27*(point.z-400.);
        pigment.a*=mist*apron*smoothstep(.4,5.,verge);
        if(pigment.a<.008) discard;
        // Keep the truck's shadow and wheel contacts dark in the pale sand.
        vec3 d=point-pocha;
        vec2 offset=abs(vec2(dot(d.xz,heading.zx*vec2(1.,-1.)),dot(d.xz,heading.xz)));
        float edge=length(max(vec2(0.),offset-vec2(.86,1.97)));
        float shadow=(1.-smoothstep(.0,1.04,edge))*(1.-smoothstep(.5,2.6,abs(d.y)));
        pigment.a*=1.-.96*shadow*(1.-cut);
        gl_FragColor=pigment;
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='소금길 · blush sand and tyre prints';
  mesh.renderOrder=-12;
  return mesh;
}

export function createSaunaDrive({world,scene,player,night,festival}) {
  const group=new THREE.Group(),lamps=lampsOnHill(world);
  group.name='소금찜질방 · west turn';
  const signs=paperSigns(lamps),ground=trail(world,lamps,festival?.cut??{value:0});
  group.add(ground,signs);scene.add(group);
  const {clock,hangul,motion}=signs.material.uniforms;
  const {pocha,heading}=ground.material.uniforms;
  function update(dt,reduced=night.preferences.reduced) {
    const pos=player.activePosition;
    group.visible=Math.abs(pos.z-TURN.z)<162 && pos.x<TURN.x+158;
    if(!group.visible)return;
    hangul.value=+!!night.preferences.korean;
    motion.value=reduced?0:1;
    clock.value+=dt*motion.value;
    const p=player.phys;
    pocha.value.set(-.25,-2.36,-.19).applyQuaternion(p.quaternion).add(p.meshPosition);
    heading.value.set(0,0,1).applyQuaternion(p.quaternion).setY(0).normalize();
  }
  function dispose(){
    group.removeFromParent();
    signs.material.uniforms.paper.value.dispose();
    ground.material.uniforms.sand.value.dispose();
    for(const o of group.children){o.geometry.dispose();o.material.dispose();}
  }
  update(0);
  return {group,update,dispose};
}
