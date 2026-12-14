import * as THREE from 'three';
import {sticker} from './characters.js';
import {SINGERS} from './night.js';
import {isKorean,t} from './language.js';

const ink='#191d37',deep='#15495a',bay='#008b84',mint='#65efc5',paper='#fff0bf',
  gold='#ffb533',lemon='#ffea74',melon='#ff816d',red='#cf3548',pink='#ff605e';
const stations={milk:'MILK',fish:'FISH BUN',mandu:'MANDU',kimchi:'KIMCHI',cake:'TTEOKBOKKI',roll:'GIMBAP'};
const singer=id=>SINGERS.find(s=>s.id===id);
const destination=id=>t(stations[id],singer(id).ko.replace(' ',''));
const cellW=384,cellH=704;

function canvas(w,h) {
  const page=document.createElement('canvas');
  page.width=w;page.height=h;
  const c=page.getContext('2d');
  c.lineCap=c.lineJoin='round';
  c.textAlign='center';c.textBaseline='middle';
  return c;
}
function texture(c) {
  const map=new THREE.CanvasTexture(c.canvas);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  return map;
}
function box(c,x,y,w,h,r,color,outline,width=6) {
  c.beginPath();c.roundRect(x,y,w,h,r);
  c.fillStyle=color;c.fill();
  if(outline){c.lineWidth=width;c.strokeStyle=outline;c.stroke();}
}
function oval(c,x,y,w,h,color,outline,width=6) {
  c.beginPath();c.ellipse(x,y,w,h,0,0,2*Math.PI);
  c.fillStyle=color;c.fill();
  if(outline){c.lineWidth=width;c.strokeStyle=outline;c.stroke();}
}
function line(c,d,color,width,fill) {
  const path=new Path2D(d);
  if(fill){c.fillStyle=fill;c.fill(path);}
  c.lineWidth=width;c.strokeStyle=color;c.stroke(path);
}
function text(c,str,x,y,size,w,color,bold=0) {
  c.font='900 '+size+'px "Arial Black","Malgun Gothic","Apple SD Gothic Neo",sans-serif';
  if(bold){c.strokeStyle=color;c.lineWidth=bold;c.strokeText(str,x,y,w);}
  c.fillStyle=color;c.fillText(str,x,y,w);
}

// The village bus is also its own driver. Its windshield wipers double
// as sleepy eyelids, and its route badge is a tiny marine cap.
function conductor(c) {
  for(const s of [-1,1]){
    c.save();c.translate(192,0);c.scale(s,1);
    line(c,'M112 156Q171 173 167 130Q162 107 142 114',ink,36);
    line(c,'M112 156Q171 173 167 130Q162 107 142 114',pink,23);
    oval(c,164,126,5,5,paper);oval(c,159,144,5,5,paper);
    c.restore();
  }
  oval(c,192,103,96,66,pink,ink,7);
  oval(c,118,78,9,6,'#ffb678');oval(c,132,70,5,5,paper);
  oval(c,267,83,12,9,melon);
  box(c,78,87,228,139,34,'#0ab5a3',ink,8);
  box(c,88,96,208,74,20,paper);
  box(c,93,101,198,57,17,'#365377',ink,5);
  line(c,'M84 170H300',lemon,6);
  for(const s of [-1,1]){
    c.save();c.translate(192,0);c.scale(s,1);
    line(c,'M22 128Q51 181 81 123Z',ink,4,'#fffbed');
    line(c,'M30 126Q49 163 64 125Z',ink,5,ink);
    line(c,'M15 128L84 121',ink,8);
    oval(c,45,133,4.4,4.4,'white');
    oval(c,75,145,10,5,pink);
    oval(c,74,190,16,16,paper,ink,5);oval(c,74,190,9,9,lemon);
    box(c,100,127,19,31,6,mint,ink,4);
    c.restore();
  }
  oval(c,192,180,33,29,melon,ink);
  oval(c,192,180,18,15,'#642044',red,5);
  oval(c,183,160,9,3,paper);
  c.save();c.translate(187,43);c.rotate(-.115);
  oval(c,0,-5,73,26,'#ffffec',ink,7);
  box(c,-56,3,112,24,6,deep,ink,6);
  box(c,-58,18,116,7,3,gold);
  oval(c,0,29,60,9,ink);
  oval(c,0,8,18,18,gold,ink,4);
  line(c,'M0 -4V18 M-7 3H7 M-10 11Q0 24 10 11',deep,4);
  c.restore();
}

function poster(c,stop,i,image) {
  c.save();c.translate(i%3*cellW,Math.floor(i/3)*cellH);
  // Enamel post and a split paper ticket, punched once at this stop.
  box(c,177,497,30,195,9,deep,ink,6);
  box(c,181,516,7,162,3,mint);
  for(const y of [578,601,624])box(c,175,y,34,11,3,gold,ink,3);
  box(c,153,665,78,27,12,deep,ink,6);
  box(c,139,681,106,15,7,bay,ink,5);
  box(c,30,164,324,395,44,paper,ink,12);
  box(c,41,173,302,200,32,deep);
  box(c,44,378,296,165,26,'#fffbdb',gold,4);
  conductor(c);
  text(c,'08',122,281,108,136,lemon,3);
  text(c,t('LAST','낙지'),264,251,46,120,mint,2);
  text(c,t('OCTOBUS','막차'),264,295,44,126,'#fffdea',2);
  const color=singer(stop.id).color;
  box(c,66,332,252,58,18,mint,ink,5);
  text(c,t('BUS STOP','정 류 장'),192,363,41,220,ink,2);
  oval(c,104,454,51,51,color,ink,4);
  if(image)c.drawImage(image,49,399,110,110);
  else text(c,String(i+1),104,454,56,80,ink,2);
  text(c,destination(stop.id),242,451,isKorean()?48:44,158,ink,2);
  for(let j=0;j<6;j++) {
    const x=78+45*j;
    if(j<5)box(c,x,515,45,6,3,deep);
    oval(c,x,518,i===j?13:6,i===j?13:6,i===j?red:paper,deep,4);
    if(i===j)oval(c,x,518,5,5,lemon);
  }
  for(const x of [30,354])oval(c,x,368,10,12,ink);
  c.restore();
}

function waitingSign(c) {
  c.clearRect(0,0,384,512);
  box(c,14,17,356,478,95,'#113143cf',ink,14);
  box(c,22,24,340,464,86,'#0c635eaa',mint,14);
  box(c,41,43,302,426,70,'#15495a6b',paper,5);
  line(c,'M86 352H298',mint,4);
  for(const side of [-1,1]){
    c.save();c.translate(192,0);c.scale(side,1);
    c.translate(58,251);c.rotate(.12);
    box(c,-34,-99,68,125,[41,41,17,17],paper);
    box(c,-31,39,62,47,[11,11,30,30],paper);
    line(c,'M-18 -55Q0 -42 18 -55 M-18 -33Q0 -20 18 -33',bay,7);
    c.restore();
  }
  line(c,'M115 120L192 81L269 120',lemon,20);
  text(c,t('BUS 08','버스 08'),192,410,61,215,lemon,2);
}

// Both batches share one shader. The signs turn around the base of each
// post. The paint uses the actual shoulder triangles, including their grade.
function platforms(world,route,uniforms,posters,paint) {
  const pins=[],positions=[],uvs=[],ids=[];
  const sphere=new THREE.Sphere(),near=new THREE.Vector3(),normal=new THREE.Vector3();
  const slope=new THREE.Plane();
  route.stops.forEach(({drop,point},i)=>{
    const right=drop.clone().sub(point).setY(0).normalize();
    const forward=new THREE.Vector3(right.z,0,-right.x);
    const site=drop.clone().addScaledVector(right,.66).addScaledVector(forward,2.15);
    const pin=world.findGround(site.x,site.z).point;
    pins.push(pin.x,pin.y-.045,pin.z,i);
    sphere.center.copy(drop);sphere.radius=2.4;
    slope.setFromNormalAndCoplanarPoint(world.findGround(drop.x,drop.z).face.normal,drop);
    function vertex(p) {
      const x=p.x-drop.x,z=p.z-drop.z;
      positions.push(p.x,p.y,p.z);
      uvs.push(.5+(x*right.x+z*right.z)/2.67,.5+(x*forward.x+z*forward.z)/3.55);
      ids.push(i);
    }
    world.bvh.shapecast({
      intersectsBounds:box=>box.intersectsSphere(sphere),
      intersectsTriangle:tri=>{
        tri.closestPointToPoint(drop,near);
        if(sphere.containsPoint(near) && Math.abs(slope.distanceToPoint(near))<.18 &&
           Math.abs(tri.getNormal(normal).y)>.7){
          vertex(tri.a);vertex(tri.b);vertex(tri.c);
        }
        return false;
      },
    });
  });
  const flags=new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1,1));
  flags.setAttribute('pin',new THREE.InstancedBufferAttribute(new Float32Array(pins),4));
  flags.instanceCount=route.stops.length;
  const marks=new THREE.BufferGeometry();
  marks.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  marks.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  marks.setAttribute('stopId',new THREE.Float32BufferAttribute(ids,1));
  return [flags,marks].map((geometry,i)=>{
    const ground=!!i;
    const material=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,toneMapped:false,forceSinglePass:true,
      side:ground?THREE.DoubleSide:THREE.FrontSide,
      polygonOffset:ground,polygonOffsetUnits:-2,polygonOffsetFactor:-.65,
      uniforms:{...uniforms,sheet:{value:ground?paint:posters}},
      defines:ground?{ON_GROUND:1}:{},
      vertexShader:/* glsl */`
        varying vec2 coord;
        varying float fade,light;
        uniform float focus,pulse;
        #ifdef ON_GROUND
          attribute float stopId;
        #else
          attribute vec4 pin;
          uniform vec3 rider;
        #endif
        void main(){
          #ifdef ON_GROUND
            float id=stopId;
            coord=uv;
            vec3 p=position;
          #else
            float id=pin.w;
            vec3 right=normalize(vec3(viewMatrix[0].x,0.,viewMatrix[2].x));
            vec3 p=pin.xyz+right*(position.x*2.37)+vec3(0.,uv.y*4.345,0.);
            coord=(vec2(mod(pin.w,3.),1.-floor(pin.w/3.))+uv)/vec2(3.,2.);
          #endif
          float activeStop=1.-step(.5,abs(id-focus));
          light=.98+activeStop*(.24+pulse*.19);
          vec4 eye=viewMatrix*vec4(p,1.);
          fade=1.-smoothstep(68.,121.,length(p-cameraPosition));
          #ifndef ON_GROUND
            // Fade the entire notice together whenever it comes between
            // the lens and Bori, including the rising seat and photo orbit.
            vec2 toRider=rider.xz-cameraPosition.xz;
            vec2 along=toRider/max(length(toRider),.01);
            vec2 toPost=pin.xz-cameraPosition.xz;
            float past=dot(toPost,along)-length(toRider);
            float across=abs(dot(toPost,vec2(-along.y,along.x)));
            fade*=max(smoothstep(.45,1.55,past),smoothstep(1.66,2.45,across));
            float depth=-(viewMatrix*vec4(pin.xyz+vec3(0.,2.17,0.),1.)).z;
            fade*=smoothstep(3.,5.3,depth);
          #endif
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:/* glsl */`
        uniform sampler2D sheet;
        varying vec2 coord;
        varying float fade,light;
        void main(){
          #ifdef ON_GROUND
            if(max(abs(coord.x-.5),abs(coord.y-.5))>.5)discard;
          #endif
          vec4 pigment=texture2D(sheet,coord);
          if(pigment.a*fade<.02)discard;
          gl_FragColor=vec4(pigment.rgb*light,pigment.a*fade);
          #include <colorspace_fragment>
        }`,
    });
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=ground?'타는 곳 · boarding marks':'낙지 막차 · stop flags';
    mesh.renderOrder=ground?-3:1;mesh.frustumCulled=false;
    return mesh;
  });
}

// A small dot matrix keeps strokes legible in close photographs. Tint the
// cells from a low-resolution text mask only when the destination changes.
function writeLED(c,id,requested) {
  c.clearRect(0,0,768,192);
  box(c,0,0,768,128,14,ink);
  box(c,4,4,760,120,12,requested?'#571525':'#0a2f39');
  const mask=canvas(128,21);
  const split=requested?35:29;
  mask.fillStyle='white';
  mask.font='700 18px Arial,"Malgun Gothic","Apple SD Gothic Neo",sans-serif';
  mask.letterSpacing='1px';
  function write(str,x,width) {
    const {actualBoundingBoxAscent:a,actualBoundingBoxDescent:d}=mask.measureText(str);
    mask.fillText(str,x,(21+a-d)/2,width);
  }
  write(requested?t('STOP','하차'):'08',split/2,split-5);
  write(destination(id),split+(128-split)/2,122-split);
  const data=mask.getImageData(0,0,128,21).data;
  box(c,split*6-2,16,4,96,2,requested?melon:bay);
  for(let y=1;y<20;y++)for(let x=1;x<127;x++){
    const a=data[(128*y+x)*4+3]/255;
    if(a<.08)continue;
    const color=x<split?lemon:requested?'#fffbe1':'#9affa8';
    const px=3+6*x,py=4+6*y;
    c.globalAlpha=Math.min(1,a*1.24);
    box(c,px-2.75,py-2.75,5.5,5.5,1.9,color);
  }
  c.globalAlpha=1;
  // The rear stop bell lights up underneath the passenger window.
  box(c,0,132,768,60,24,requested?'#ff1632':'#58152c');
  for(const x of [35,67,99,669,701,733])oval(c,x,162,11,11,requested?lemon:red);
  text(c,requested?'STOP  ·  하차벨':'08   낙지 막차',384,164,47,485,requested?'white':melon,2);
}

// Keep front, back, both flanks and the stop lamp in one decal draw. The
// glTF's positive Z end is the nose. Flip the rear so nobody reads it mirrored.
function fascia(map) {
  const p=[],uv=[],indices=[];
  function panel(x,y,z,yaw,w,h,strip=false) {
    const start=p.length/3;
    for(const t of [0,1])for(const s of [0,1]){
      const u=(s-.5)*w;
      p.push(x+Math.cos(yaw)*u,y+(t-.5)*h,z-Math.sin(yaw)*u);
      uv.push(s,strip?t*60/192:1-(1-t)*128/192);
    }
    indices.push(start,start+1,start+2,start+1,start+3,start+2);
  }
  for(const sign of [-1,1]){
    panel(0,2.245,2.494*sign,sign===1?0:Math.PI,1.52,.255);
    panel(1.124*sign,2.255,1.35,sign*Math.PI/2,1.30,.21);
  }
  panel(0,1.17,-2.459,Math.PI,1.09,.088,true);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  const material=new THREE.MeshBasicMaterial({map,alphaTest:.38,toneMapped:false,
    polygonOffset:true,polygonOffsetUnits:-1,polygonOffsetFactor:-.5});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='08 · destination blinds and stop bell';
  return mesh;
}

export function createOctoSigns({scene,world,night,player,route}) {
  const group=new THREE.Group();
  group.name='낙지 막차 · Route 08';
  const page=canvas(cellW*3,cellH*2),mat=canvas(384,512),led=canvas(768,192);
  const posters=texture(page),paint=texture(mat),display=texture(led);
  const uniforms={focus:{value:-1},pulse:{value:0},rider:{value:new THREE.Vector3()}};
  const [flags,marks]=platforms(world,route,uniforms,posters,paint);
  group.add(flags,marks);scene.add(group);
  const signs=fascia(display);
  let time=0,language,lastId,lastRequest,images,disposed=false;
  function draw() {
    page.clearRect(0,0,page.canvas.width,page.canvas.height);
    route.stops.forEach((stop,i)=>poster(page,stop,i,images?.[i]));
    posters.needsUpdate=true;
  }
  const ready=Promise.all(route.stops.map(async stop=>{
    const image=new Image();
    image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(sticker(stop.id));
    await image.decode();
    return image;
  })).then(set=>{if(!disposed){images=set;draw();}});
  function mount(busRoot) {
    if(signs.parent!==busRoot)busRoot.add(signs);
  }
  function update(dt,bus,reduced=night.preferences.reduced) {
    const changed=language!==isKorean();
    if(changed){
      language=isKorean();draw();waitingSign(mat);paint.needsUpdate=true;
    }
    const requested=!!bus?.requested;
    const id=(bus?.requested??bus?.next??route.stops[0]).id;
    if(changed || id!==lastId || requested!==lastRequest) {
      lastId=id;lastRequest=requested;
      writeLED(led,id,requested);display.needsUpdate=true;
    }
    if(!reduced)time+=dt;
    const pulse=reduced?.5:.5+.5*Math.sin(time*4);
    signs.material.color.setScalar(requested?1.18+.28*pulse:1);
    const pos=player.activePosition;
    group.visible=route.stops.some(s=>s.drop.distanceToSquared(pos)<146**2);
    if(!group.visible)return;
    uniforms.rider.value.copy(pos);
    const focus=bus?.requested??(bus?.active?bus.next:bus?.available());
    uniforms.focus.value=focus?route.stops.indexOf(focus):-1;
    uniforms.pulse.value=pulse;
  }
  function dispose() {
    disposed=true;
    group.removeFromParent();signs.removeFromParent();
    for(const mesh of [flags,marks,signs]){mesh.geometry.dispose();mesh.material.dispose();}
    for(const map of [posters,paint,display])map.dispose();
  }
  update(0);
  return {group,update,mount,ready,dispose};
}
