import * as THREE from 'three';

// A small original decal sheet. White notes and stars pick up the cassette
// palette at draw time. The rice keeps its toasted edge and honey centre.
export const RICE=0, PUFF=1, STAR=2, NOTE=3, PAIR=4, CLOUD=5, RAY=6;
const cells=7;
function sheet() {
  const canvas=globalThis.document?.createElement?.('canvas');
  if(!canvas?.getContext) return null;
  canvas.width=128*cells; canvas.height=128;
  const c=canvas.getContext('2d');
  c.lineJoin='round'; c.lineCap='round';
  function shape(d,fill,stroke='#371d3b',line=6) {
    const path=new Path2D(d);
    if(stroke) { c.lineWidth=line; c.strokeStyle=stroke; c.stroke(path); }
    c.fillStyle=fill; c.fill(path);
  }
  const next=()=>c.translate(128,0);
  shape('M12 69Q10 44 30 42Q41 30 59 39Q77 33 90 43Q118 42 116 65Q114 89 94 86Q82 97 62 89Q38 97 28 85Q10 85 12 69Z','#ffbb55');
  shape('M15 64Q16 45 33 44Q45 33 59 41Q76 36 90 45Q111 43 112 61Q112 80 90 74Q76 86 58 75Q44 86 34 76Q17 79 15 64Z','#fff4be',null);
  shape('M33 58Q42 36 57 54Q46 53 33 58M69 56Q81 39 91 57Z','#fff',null);
  shape('M24 66Q26 57 31 67L25 70M58 72L66 65L64 72M94 54L104 61L97 64Z','#ffb143',null);
  next();
  shape('M16 66C10 48 22 38 34 38Q40 17 63 28Q82 11 97 38C120 36 125 67 108 76Q110 97 84 96Q67 114 48 98Q22 106 27 83Q12 84 16 66Z','#ffc465');
  shape('M18 64Q13 43 37 40Q44 20 64 31Q82 15 95 41Q124 43 106 67Q97 72 91 66Q90 87 69 80Q56 95 35 74Q15 78 18 64Z','#fff6ca',null);
  shape('M44 47Q46 26 61 39L49 49M68 56Q80 30 92 53Q85 49 68 56Z','#fff',null);
  shape('M34 62Q40 67 35 70Q29 68 34 62M77 71L84 60L83 71Z','#ef9637',null);
  next();
  shape('M64 5C70 48 79 55 118 64C75 71 72 77 63 122C58 82 49 71 8 64Q53 61 64 5Z','#fff');
  next();
  shape('M58 76L67 15L78 17C77 42 112 26 98 68Q94 48 78 47L70 96C63 118 20 119 23 97Q28 77 58 76Z','#fff',undefined,10);
  next();
  shape('M31 82L36 29L107 15L100 84Q95 105 70 100C52 92 69 71 89 72L92 45L47 54L42 94Q40 114 16 111C-3 103 9 81 31 82Z','#fff',undefined,9);
  next();
  shape('M13 78Q0 51 25 48Q24 21 50 28C69 5 108 24 100 50Q132 56 110 79Q114 102 83 99Q67 116 46 99Q15 104 13 78Z','#b5a4d2','#342846',4);
  shape('M13 69Q9 51 28 51Q28 26 54 32Q79 4 98 43Q92 37 82 39C113 59 85 86 73 62Q69 48 85 53Q77 43 66 55Q55 73 80 80Q96 86 101 56Q125 56 108 74Q88 98 60 81Q38 100 34 71Q23 84 13 69Z','#fff4d8',null);
  next();
  shape('M9 65L72 57L119 63L75 69L87 64ZM52 74L89 71L72 74Z','#fff','#2c2042',2);
  const tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;
  return tex;
}

function draw(group,name,geometry,material,order) {
  const m=new THREE.ShaderMaterial({
    toneMapped:false,depthWrite:false,transparent:true,side:THREE.DoubleSide,forceSinglePass:true,...material,
  });
  const mesh=new THREE.Mesh(geometry,m);
  mesh.name=name; mesh.frustumCulled=false; mesh.renderOrder=order; mesh.visible=false;
  group.add(mesh);
  return mesh;
}

function buffer(count,size,instanced=false) {
  const Type=instanced ? THREE.InstancedBufferAttribute : THREE.BufferAttribute;
  return new Type(new Float32Array(count*size),size).setUsage(THREE.DynamicDrawUsage);
}

// Rolling pool of billboards. Emitters write only the initial state. Particle
// motion, arc, spin, animation and retirement live on the GPU.
export function makePuffs(group,u) {
  const limit=168, atlas=sheet();
  const geometry=new THREE.InstancedBufferGeometry();
  const quad=new THREE.PlaneGeometry(1,1);
  geometry.setIndex(quad.index);
  geometry.setAttribute('position',quad.attributes.position);
  geometry.setAttribute('uv',quad.attributes.uv);
  const root=buffer(limit,4,true), flight=buffer(limit,4,true), style=buffer(limit,4,true);
  geometry.setAttribute('origin',root);
  geometry.setAttribute('flight',flight);
  geometry.setAttribute('style',style);
  const mesh=draw(group,'뻥튀기 · puffed rice',geometry,{
    uniforms:{...u,atlas:{value:atlas}},
    vertexShader:`
      uniform float elapsed;
      uniform vec3 leftInk, rightInk;
      attribute vec4 origin, flight, style;
      varying vec2 st;
      varying vec4 ink;
      void main() {
        float age=elapsed-origin.w, t=age/flight.w;
        if(t>=1.0 || t<0.0){gl_Position=vec4(2.,2.,2.,1.);return;}
        float kind=style.x;
        bool cloud=kind>4.5 && kind<5.5;
        bool note=kind>2.5 && kind<4.5;
        bool ray=kind>5.5;
        float delay=t*(1.+(1.-t)*(note ? .32 : .86));
        vec3 path=flight.xyz*delay;
        path.y+=flight.w*flight.w*t*(1.-t)*(note ? 2.5 : cloud ? .9 : 9.);
        vec4 center=modelViewMatrix*vec4(origin.xyz+path,1.);
        vec2 dir=(mat3(modelViewMatrix)*flight.xyz).xy;
        float angle=ray ? atan(dir.y,dir.x) : style.z+style.w*age;
        float size=abs(style.y)*(cloud ? .45+t : 1.-smoothstep(.55,1.,t));
        if(ray) size*=smoothstep(.18,1.1,length(dir));
        float a=cos(angle), b=sin(angle);
        center.xy+=mat2(a,b,-b,a)*position.xy*size;
        gl_Position=projectionMatrix*center;
        st=vec2((kind+.04+uv.x*.92)/${cells}.0, .04+uv.y*.92);
        float alpha=smoothstep(1.,3.,-center.z)*(1.-smoothstep(.58,1.,t));
        vec3 tint=style.y>0. ? leftInk : rightInk;
        ink=vec4((kind<1.5 || cloud) ? vec3(1.) : tint,cloud ? .67*alpha*(1.-t) : alpha);
      }`,
    fragmentShader:`
      uniform sampler2D atlas;
      varying vec2 st;
      varying vec4 ink;
      void main() {
        gl_FragColor=texture2D(atlas,st)*ink;
        #include <colorspace_fragment>
      }`,
  },4);
  let head, until;
  function reset() {
    mesh.visible=false;
    geometry.instanceCount=head=until=0;
  }
  reset();
  function emit(kind,pos,dx,dy,dz,life,width,turn,spin) {
    root.setXYZW(head,pos.x,pos.y,pos.z,u.elapsed.value);
    flight.setXYZW(head,dx,dy,dz,life);
    style.setXYZW(head,kind,width,turn,spin);
    head=(head+1)%limit;
    geometry.instanceCount=Math.min(limit,geometry.instanceCount+1);
    until=Math.max(until,u.elapsed.value+life);
    root.needsUpdate=flight.needsUpdate=style.needsUpdate=true;
  }
  return {emit,reset,update(){
    if(u.elapsed.value>=until) reset();
    else mesh.visible=true;
    return mesh.visible;
  },dispose(){atlas?.dispose();}};
}

// The two rear tire paths share one draw. Each quad owns its endpoints so it
// can start and end cleanly at grip changes, single-wheel lifts and teleports.
export function makeTracks(group,u) {
  const limit=256, geometry=new THREE.BufferGeometry();
  const points=buffer(limit*4,3), line=buffer(limit*4,4), indices=[];
  for(let i=0;i<limit*4;i+=4) indices.push(i,i+1,i+2,i+1,i+3,i+2);
  geometry.setIndex(indices);
  geometry.setAttribute('position',points);
  geometry.setAttribute('line',line);
  const mesh=draw(group,'두 줄 · twin tracks',geometry,{
    uniforms:u,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`
      attribute vec4 line;
      varying vec4 v;
      void main() {
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        v=line;
      }`,
    fragmentShader:`
      uniform float elapsed, bass;
      uniform vec3 leftInk, rightInk;
      varying vec4 v;
      void main() {
        float age=elapsed-v.z;
        float power=abs(v.w);
        float fade=1.-smoothstep(.10,.33+.89*power,age);
        float rough=.018*sin(v.y*24.+v.x*3.)+.009*sin(v.y*44.-v.x*11.);
        float x=abs(v.x)+rough;
        float wing=1.-smoothstep(.023,.083,abs(x-.64));
        float inner=1.-smoothstep(.31,.48,x);
        float shine=1.-smoothstep(.02,.095,abs(x-.22));
        float tick=smoothstep(.82,.98,sin(6.*v.y+v.x*.6));
        vec3 base=v.w>0. ? leftInk : rightInk;
        vec3 body=mix(vec3(.074,.018,.083),base,.48+.45*inner+.06*bass);
        body=mix(body,vec3(1.,.97,.74),shine*.88+tick*wing);
        float glow=max(1.-smoothstep(.1,1.,x),.94*wing);
        gl_FragColor=vec4(body,glow*fade*min(.96,power*1.24));
        #include <colorspace_fragment>
      }`,
  },1);
  let head, until;
  function reset(){
    mesh.visible=false; head=until=0; geometry.setDrawRange(0,0);
  }
  reset();
  function pair(index,{at,width,time,distance,power}) {
    points.setXYZ(index,at.x-width.x,at.y-width.y,at.z-width.z);
    points.setXYZ(index+1,at.x+width.x,at.y+width.y,at.z+width.z);
    line.setXYZW(index,-1,distance,time,power);
    line.setXYZW(index+1,1,distance,time,power);
  }
  function append(a,b) {
    pair(head*4,a); pair(head*4+2,b);
    head=(head+1)%limit;
    points.needsUpdate=line.needsUpdate=true;
    geometry.drawRange.count=Math.min(limit*6,geometry.drawRange.count+6);
    until=Math.max(until,b.time+.33+.89*Math.max(Math.abs(a.power),Math.abs(b.power)));
  }
  return {append,reset,update(){
    if(u.elapsed.value>=until) reset();
    else mesh.visible=true;
    return mesh.visible;
  }};
}

// Short pen strokes in clip space, with their tips confined to the outer
// quarter of the frame. Nothing samples the scene or changes the camera.
export function makeStreaks(group,u) {
  const geometry=new THREE.BufferGeometry(), params=[];
  for(let i=0;i<46;i++) {
    const y=((i*39)%46)/23-.96;
    const x=i%2 ? 1 : -1;
    for(const k of [0,1,-1]) params.push(x,y,k);
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(params,3));
  return draw(group,'질주 · edge strokes',geometry,{
    depthTest:false,uniforms:u,
    vertexShader:`
      uniform float elapsed, rush, bend, aspect;
      uniform vec3 leftInk, rightInk;
      varying vec4 ink;
      void main(){
        vec2 d=position.xy;
        float seed=fract(d.y*11.71+d.x*.29);
        float t=fract(seed*7.7+elapsed*(1.8+seed*1.4));
        float along=abs(position.z);
        float strength=rush*(.9+.1*d.x*bend);
        float reach=.27+.16*seed+.05*strength;
        float frac=.86+.29*t-reach*(1.-along)*strength;
        vec2 tip=vec2(.22*bend,.16);
        vec2 pt=mix(tip,d,frac);
        pt.y+=position.z*(.003+.015*seed*seed)*min(1.,aspect*1.6);
        float pulse=sin(t*3.14159265);
        ink=vec4(seed<.57 ? vec3(1.,.95,.75) : (d.x>0. ? leftInk : rightInk),strength*pulse*along);
        gl_Position=vec4(pt,0.,1.);
      }`,
    fragmentShader:`
      varying vec4 ink;
      void main() {
        gl_FragColor=ink;
        #include <colorspace_fragment>
      }`,
  },18);
}
