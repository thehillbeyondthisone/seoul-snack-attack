import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {BATH} from './sauna-site.js';

function surface(w,h,draw) {
  const canvas=globalThis.document?.createElement?.('canvas');
  if(!canvas?.getContext)return null;
  canvas.width=w;canvas.height=h;
  draw(canvas.getContext('2d'));
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

function enamel() {
  const map=surface(2048,332,c=>{
    c.fillStyle='#fff0c8';c.fillRect(0,0,2048,332);
    c.textAlign='center';c.textBaseline='middle';
    c.fillStyle='#d52e40';c.beginPath();c.arc(181,166,132,0,Math.PI*2);c.fill();
    c.strokeStyle='#ffca61';c.lineWidth=6;c.stroke();
    c.fillStyle='#fff4d9';c.font='bold 122px Impact, sans-serif';c.fillText('24',181,119);
    c.font='900 64px "Malgun Gothic",sans-serif';c.fillText('시',181,222);
    c.font='900 239px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    c.lineJoin='round';c.lineWidth=10;
    [...'소금찜질방'].forEach((ch,i)=>{
      const x=493+i*257;
      c.fillStyle=c.strokeStyle='#ffac4e';c.strokeText(ch,x+7,179);c.fillText(ch,x+7,179);
      c.fillStyle=c.strokeStyle=i<2?'#d7333b':'#13454b';c.strokeText(ch,x,167);c.fillText(ch,x,167);
    });
    c.fillStyle='#1f7269';
    for(const y of [29,282])c.fillRect(1691,y,313,13);
    c.font='106px Impact,"Arial Black",sans-serif';
    c.fillText('SALT',1846,108,294);c.fillText('SAUNA',1846,219,294);
  });
  if(map)map.anisotropy=4;
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(8.2,1.32),new THREE.MeshBasicMaterial({map,toneMapped:false}));
  sign.position.set(0,6.82,5.305);
  sign.name='소금찜질방 · Salt Sauna';
  return sign;
}

// The first half of the print is a painted wisp. The second half casts
// the glow of the five actual neon tubes back onto the enamel medallion.
function print() {
  return surface(1024,512,c=>{
    const cloud=c.createRadialGradient(256,246,12,256,246,237);
    cloud.addColorStop(0,'#fff3dea0');
    cloud.addColorStop(.6,'#fcc9f33c');
    cloud.addColorStop(1,'#fde6ff00');
    c.fillStyle=cloud;c.fillRect(0,0,512,512);
    c.fillStyle='#fffad8c9';
    c.fill(new Path2D('M258 489C362 307 91 291 125 148C160 4 412 74 353 205C313 295 197 228 252 161C235 214 314 231 315 170C316 96 179 106 180 190C182 281 367 352 258 489Z'));
    c.fillStyle='#a7ffebd0';
    c.fill(new Path2D('M236 395Q239 346 171 309Q244 330 236 395M365 114Q334 51 258 51Q343 23 365 114'));
    c.translate(768,256);c.scale(101,-101);
    c.lineJoin=c.lineCap='round';
    function neon(colour,draw) {
      c.beginPath();draw();
      c.shadowColor=c.strokeStyle=colour;
      c.shadowBlur=32;c.lineWidth=.19;c.globalAlpha=.52;c.stroke();
      c.shadowBlur=56;c.lineWidth=.37;c.globalAlpha=.18;c.stroke();
    }
    neon('#55ffbb',()=>c.arc(0,0,2.019,0,Math.PI*2));
    neon('#55ffbb',()=>c.ellipse(0,-.828,1.436,.504,0,2.33,7.09));
    for(const x of [-.65,0,.65])neon('#ff3181',()=>{
      for(let i=0;i<=16;i++)c.lineTo(x+.169*Math.sin(i*Math.PI/8-.927),-.781+i*(x ? .119 : .137));
    });
  });
}

function vapour() {
  const geo=new THREE.InstancedBufferGeometry(),quad=new THREE.PlaneGeometry(1,1);
  geo.setIndex(quad.index);
  geo.setAttribute('position',quad.attributes.position);
  geo.setAttribute('uv',quad.attributes.uv);
  // Coordinates include the GLB's two metres of buried tile.
  const data=[0,10.371,5.075,-1,-5.63,16.20,-1.56,-2];
  for(let i=0;i<6;i++)data.push(-5.63,16.2,-1.56,(i+.21)/6);
  for(const [x,y,z] of [[4.48,10.63,-1.67],[5.51,10.31,-2.09]]){
    for(let i=0;i<3;i++)data.push(x,y,z,(i+(x<5?.18:.66))/3);
  }
  geo.setAttribute('source',new THREE.InstancedBufferAttribute(new Float32Array(data),4));
  geo.instanceCount=data.length/4;
  const mat=new THREE.ShaderMaterial({
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,
    uniforms:{sheet:{value:print()},time:{value:0},heat:{value:0}},
    vertexShader:/* glsl */`
      attribute vec4 source;
      uniform float time,heat;
      varying vec2 coord;
      varying float opacity;
      void main(){
        vec3 pos=source.xyz;
        vec4 eye;
        if(source.w< -1.5) {
          // Keep the plume attached to the mouth between rising puffs.
          eye=modelViewMatrix*vec4(pos,1.);
          vec2 d=position.xy+vec2(0.,.39);
          d.x+=.135*d.y*sin(time*2.2);
          eye.xy+=d*(1.96+.12*sin(time*2.7));
          coord=vec2(.5*uv.x,uv.y);
          opacity=.34;
        } else if(source.w<0.) {
          pos.xy+=position.xy*5.069;
          eye=modelViewMatrix*vec4(pos,1.);
          coord=vec2(.5+.5*uv.x,uv.y);
          opacity=.58+.21*heat;
        } else {
          bool large=source.x<0.;
          float age=fract(source.w+time*(large?.187:.345));
          float a=source.w*91.+age*3.;
          float f=large?1.:.36;
          pos.x+=f*age*(2.85+1.25*sin(a));
          pos.y+=f*age*7.8;
          pos.z+=f*age*cos(a);
          eye=modelViewMatrix*vec4(pos,1.);
          float tilt=.22*sin(a)-.24;
          vec2 local=position.xy;
          local.x*=sin(32.*source.w)>0.?1.:-1.;
          local.y+=.09;
          local=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*local;
          eye.xy+=local*f*(1.56+age*3.24);
          coord=vec2(.5*uv.x,uv.y);
          opacity=.51*smoothstep(0.,.12,age)*(1.-smoothstep(.32,1.,age));
        }
        opacity*=smoothstep(.9,3.,-eye.z)*(1.-smoothstep(95.,226.,length(eye.xyz)));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:/* glsl */`
      uniform sampler2D sheet;
      varying vec2 coord;
      varying float opacity;
      void main(){
        gl_FragColor=texture2D(sheet,coord);
        gl_FragColor.a*=opacity;
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(geo,mat);
  mesh.name='김이 모락모락 · salt steam';
  geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,15,0),14);
  return mesh;
}

export async function createSaunaHouse({scene,player,night,manager,baseUrl=''}) {
  const {scene:group}=await new GLTFLoader(manager).loadAsync(baseUrl+'midnight/midnight-sauna.glb');
  group.position.set(BATH.x,BATH.y-2,BATH.z);
  group.rotation.y=Math.PI/2;
  group.name='소금찜질방 · Salt Sauna';
  const tile=group.getObjectByName('saunaTile');
  tile.castShadow=tile.receiveShadow=true;
  const lamp=group.getObjectByName('saunaGlass').material;
  const mint=group.getObjectByName('saunaMint').material;
  const pink=group.getObjectByName('saunaPink').material;
  for(const mat of [mint,pink]){
    mat.toneMapped=false;
    mat.color.multiplyScalar(.35);
  }
  const steam=vapour(),uniforms=steam.material.uniforms;
  group.add(enamel(),steam);
  scene.add(group);
  function update(dt,reduced=night.preferences.reduced) {
    const d=player.activePosition.distanceTo(group.position);
    group.visible=d<340;
    if(!group.visible)return;
    steam.visible=d<235;
    steam.geometry.instanceCount=night.preferences.low?8:14;
    if(!reduced)uniforms.time.value+=dt;
    const t=uniforms.time.value;
    const near=1-THREE.MathUtils.smoothstep(d,11,33);
    const heat=near*.55+(reduced?0:.29*Math.sin(t*2.4)+.16*Math.sin(t*1.42));
    uniforms.heat.value=heat;
    lamp.emissiveIntensity=.82+.19*near;
    pink.emissiveIntensity=1.07+.31*heat;
    mint.emissiveIntensity=.86+.21*heat;
  }
  update(0);
  return {group,update,dispose(){
    group.removeFromParent();
    uniforms.sheet.value?.dispose();
    group.traverse(m=>{
      if(!m.isMesh)return;
      m.geometry.dispose();m.material.map?.dispose();m.material.dispose();
    });
  }};
}
