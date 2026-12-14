import * as THREE from 'three';
import {mulberry32} from '../core/rng.js';

// A tiled volume in world space. Drive through a shower or pan a postcard
// without dragging the drops around with the camera. Wraps are outside the
// visible cylinder and time comes from the simulation, including for poses.
export function addShower(group,uniforms) {
  const count=7104, rng=mulberry32(5364);
  const drops=new Float32Array(count*4);
  for(let i=0;i<drops.length;i++)drops[i]=rng();
  const geo=new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1,1));
  geo.setAttribute('drop',new THREE.InstancedBufferAttribute(drops,4));
  const mat=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:/* glsl */`
      attribute vec4 drop;
      uniform float clockTime;
      varying float veil;
      varying vec2 v;
      void main() {
        vec3 span=vec3(36.,25.,36.);
        vec3 vel=vec3(1.35,-10.-drop.w*5.,.43);
        vec3 offset=mod(drop.xyz*span-cameraPosition+clockTime*vel+.5*span,span)-.5*span;
        vec3 flow=mat3(viewMatrix)*vel;
        vec2 across=normalize(vec2(flow.y,-flow.x)+vec2(.001));
        vec3 eye=mat3(viewMatrix)*offset;
        float d=length(offset);
        float safe=smoothstep(1.8,4.7,d)*(1.-smoothstep(10.,17.6,d));
        safe*=1.-smoothstep(8.,12.45,abs(offset.y));
        veil=(.14+.29*drop.w)*safe;
        eye+=flow*position.y*(.013+.009*drop.w);
        eye.xy+=position.x*across*(.021+.0021*d);
        v=uv;
        gl_Position=projectionMatrix*vec4(eye,1.);
      }`,
    fragmentShader:/* glsl */`
      varying float veil;
      varying vec2 v;
      void main() {
        float fade=(1.-smoothstep(.08,.5,abs(v.x-.5)))*smoothstep(0.,.68,v.y)*(1.-smoothstep(.78,1.,v.y));
        gl_FragColor=vec4(.57,.79,1.,fade*veil);
        #include <colorspace_fragment>
      }`,
  });
  const rain=new THREE.Mesh(geo,mat);
  rain.name='소나기 · harbor shower';
  rain.visible=false;
  rain.frustumCulled=false;
  rain.renderOrder=4;
  group.add(rain);
  return (wet,reduced,low)=>{
    uniforms.downpour.value=wet?1:0;
    rain.visible=wet && !reduced;
    geo.instanceCount=low?count/2:count;
  };
}

// Mirror the nine-lantern strings already suspended at each circuit phase.
// Gradients of the road coordinates convert a reflection ray into a point
// along that string. No mirror pass and no added lights or decal geometry.
const strings=/* glsl */`
  vec2 q=lightData.xy;
  vec2 dx=dFdx(courtPosition.xz),dz=dFdy(courtPosition.xz);
  float det=dx.x*dz.y-dx.y*dz.x;
  vec2 ray=reflect(incoming,pavement).xz*min(58.,7.55/max(.12,viewCos));
  vec2 uvStep=vec2(dot(ray,vec2(dz.y,-dz.x)),dot(ray,vec2(-dx.y,dx.x)));
  q+=(dFdx(q)*uvStep.x+dFdy(q)*uvStep.y)/(abs(det)>.000000001?det:.000000001);
  float laneIndex=floor(q.x+.5);
  float across=q.y*(4./11.8)*9.+4.+grain*.24;
  float crossIndex=floor(across+.5);
  float kind=mod(laneIndex+crossIndex,8.);
  vec3 ink=vec3(1.,.22,.046);
  if(kind==1. || kind==5. || kind==7.)ink=vec3(.05,.83,.76);
  if(kind==3.)ink=vec3(1.,.67,.17);
  if(kind==6.)ink=vec3(.87,.055,.32);
  vec2 shine=vec2((q.x-laneIndex)*4.5,(across-crossIndex)*2.4);
  shine.x+=grain*.22;
  float flare=exp(-dot(shine,shine)*2.6);
  float width=1.-smoothstep(4.1,5.2,abs(across));
  reflection+=ink*width*flare*(.13+.28*wetFilm+.12*fresnel)*smoothstep(.06,.23,viewCos);
`;
export function rainFilm(road) {
  return /* glsl */`
    if(downpour>.5) {
      vec3 incoming=normalize(courtPosition-cameraPosition);
      vec3 pavement=normalize(cross(dFdx(courtPosition),dFdy(courtPosition)));
      float viewCos=clamp(abs(dot(pavement,incoming)),.001,1.);
      float fresnel=pow(1.-viewCos,3.);
      vec2 xy=courtPosition.xz;
      float grain=0.;
      #ifdef USE_MAP
        grain=clamp((texture2D(map,vMapUv).g-.54)*3.,-1.,1.);
      #endif
      vec2 p=xy*.8+sin(xy.yx*1.58)*.25;
      float patches=sin(p.x*1.38+p.y*.84+sin(xy.x*.56))*cos(p.y*1.8)+cos(p.x*.81+p.y*.33);
      float wetFilm=smoothstep(-1.,1.3,patches+grain*.91);
      vec3 reflection=mix(vec3(.026,.026,.055),vec3(.15,.070,.12),fresnel);
      ${road?strings:''}
      // Local raindrop rings break the shine at walking distance.
      vec2 cell=floor(xy*1.4);
      vec2 salt=fract(sin(vec2(dot(cell,vec2(88.3,26.7)),dot(cell,vec2(3.1,117.3))))*1743.71);
      float t=fract(rainTime*1.57+salt.x);
      float radius=length(fract(xy*1.4)-.28-.44*salt);
      float ripple=(1.-smoothstep(.002,.022,abs(radius-.26*t)))*(1.-t);
      float nearRain=1.-smoothstep(6.,16.,distance(cameraPosition,courtPosition));
      reflection+=vec3(.42,.62,.93)*ripple*nearRain*rainMotion*.24;
      outgoingLight=outgoingLight*(.78-.2*wetFilm)+reflection*(.19+.53*wetFilm+.16*fresnel);
    }
  `;
}
