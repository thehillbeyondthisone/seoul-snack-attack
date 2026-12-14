import * as THREE from 'three';
import { mulberry32 } from '../core/rng.js';

// A little firework alphabet drawn in dots, independent of installed fonts.
const words = [
  // 야식
  [[[.25,.10],[.14,.16],[.10,.32],[.14,.5],[.25,.58],[.36,.5],[.40,.32],[.36,.16],[.25,.10]],
    [[.54,.04],[.54,.7]],[[.54,.23],[.71,.23]],[[.54,.45],[.71,.45]],
    [[.85,.39],[1.05,.05],[1.26,.37]],[[1.39,.01],[1.39,.46]],[[.91,.53],[1.39,.53],[1.39,.8]]],
  // 최고
  [[[.15,.12],[.44,.12]],[[.04,.24],[.56,.24]],[[.04,.53],[.30,.24],[.56,.53]],
    [[.30,.52],[.30,.66]],[[.02,.66],[.67,.66]],[[.67,.04],[.67,.73]],
    [[.91,.14],[1.49,.14],[1.49,.56]],[[1.16,.38],[1.16,.67]],[[.84,.67],[1.59,.67]]],
  // 하트
  [[[.17,.11],[.4,.11]],[[.04,.24],[.53,.24]],
    [[.28,.34],[.16,.38],[.11,.5],[.16,.62],[.28,.66],[.4,.62],[.45,.5],[.4,.38],[.28,.34]],
    [[.6,.03],[.6,.72]],[[.6,.34],[.77,.34]],
    [[1.51,.09],[.95,.09],[.95,.49],[1.51,.49]],[[.95,.29],[1.49,.29]],[[.86,.7],[1.59,.7]]],
].map(word=>{
  const dots=[];
  for(const line of word) for(let i=1;i<line.length;i++){
    const [x,y]=line[i-1], dx=line[i][0]-x, dy=line[i][1]-y, steps=Math.ceil(Math.hypot(dx,dy)*29);
    for(let k=0;k<=steps;k++) dots.push([x+dx*k/steps-.8,.4-y-dy*k/steps]);
  }
  return dots;
});
const palette = ['#ffbf62','#50f8d9','#ff5c94','#a6a4ff','#fff3b6'].map(c=>new THREE.Color(c));
const up = new THREE.Vector3(0,1,0);

export function addFireworks(group, uniforms, shot) {
  const capacity=6144, rng=mulberry32(0x8239f), geometry=new THREE.BufferGeometry();
  function attr(name,size) {
    const a=new THREE.BufferAttribute(new Float32Array(capacity*size),size);
    a.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name,a);
    return a;
  }
  const origins=attr('position',3), colors=attr('sparkColor',3);
  const velocities=attr('velocity',3), timing=attr('timing',4);
  const material=new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, toneMapped:false,
    vertexShader: /* glsl */ `
      uniform float clockTime, pixels;
      attribute vec4 timing;
      attribute vec3 velocity, sparkColor;
      varying vec3 tint;
      varying float alpha;
      void main() {
        float t = clockTime-timing.x;
        if(t<0. || t>=timing.y){
          gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=1.; return;
        }
        float q = 1. - exp(-3.4*t);
        vec3 p = position + velocity*q;
        p.y -= timing.w*(t-q/3.4);
        vec4 eye = viewMatrix*vec4(p,1.);
        gl_Position = projectionMatrix*eye;
        gl_PointSize = clamp(pixels*timing.z/max(2.,-eye.z),1.,32.);
        tint = sparkColor;
        alpha = smoothstep(.0,.17,t)*(1.-smoothstep(.48,1.,t/timing.y));
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 tint;
      varying float alpha;
      void main() {
        float d = length(gl_PointCoord-.5)*2.;
        float core = 1.-smoothstep(.05,.36,d);
        gl_FragColor = vec4(tint+core*.13,alpha*(core+.63*pow(max(0.,1.-d),2.)));
        #include <colorspace_fragment>
      }`,
  });
  const cloud=new THREE.Points(geometry,material);
  cloud.name='달빛 노래방 · sugar fireworks';
  cloud.frustumCulled=false;
  cloud.renderOrder=5;
  group.add(cloud);
  let head=0, last=-Infinity, automatic=-Infinity, hits=0;
  function particle(origin, velocity, color, start, life, size, drop) {
    const i=head;
    head=(head+1)%capacity;
    origins.setXYZ(i,origin.x,origin.y,origin.z);
    velocities.setXYZ(i,velocity.x,velocity.y,velocity.z);
    colors.setXYZ(i,color.r,color.g,color.b);
    timing.setXYZW(i,start,life,size,drop);
  }
  function changed(start, endTime) {
    for(const a of [origins,velocities,colors,timing]){
      const from=start*a.itemSize;
      if(head<start) a.addUpdateRange(from,a.array.length-from);
      const offset=head<start ? 0 : from;
      a.addUpdateRange(offset,head*a.itemSize-offset);
      a.needsUpdate=true;
    }
    last=Math.max(last,endTime);
    cloud.visible=true;
  }
  const v=new THREE.Vector3();
  function chrysanthemum(p,radius,size,delay=0) {
    const start=head, time=uniforms.clockTime.value+delay;
    const main=palette[Math.floor(rng()*palette.length)];
    for(let i=0;i<96;i++){
      const h=rng()*2-1, a=rng()*Math.PI*2, r=Math.sqrt(1-h*h);
      v.set(r*Math.cos(a),h,r*Math.sin(a)).multiplyScalar(radius*(i%3 ? .78+.22*rng() : .55));
      const life=1.10+.59*rng();
      for(let trail=0;trail<4;trail++){
        particle(p,v,i%7 ? main : palette[4],time+.054*trail,life,size*(1-trail*.16),radius*.45);
      }
    }
    changed(start,time+2);
  }
  // Fire in world space, towards the stage camera. They still obey real scene
  // depth and keep their trajectories if the player leaves karaoke early.
  function chorus(power, success) {
    const {position,target,fov,aspect}=shot();
    const ahead=target.clone().sub(position).normalize(), east=ahead.clone().cross(up).normalize();
    const north=east.clone().cross(ahead), extent=53*Math.tan(fov*Math.PI/360);
    const narrow=aspect<1.05, side=hits%2 ? -1 : 1, width=Math.min(1.78,aspect);
    function at(x,y) {
      return position.clone().addScaledVector(ahead,53).addScaledVector(east,x*extent).addScaledVector(north,y*extent);
    }
    const x=(.43+.3*rng())*width*side, y=(narrow ? .62 : .02)+rng()*(narrow ? .15 : .55);
    const size=extent*(.19+.17*power)*Math.min(1,width+.23);
    chrysanthemum(at(x,y),size,.69);
    if(!success) return;
    hits++;
    const p=at(-side*width*.54,narrow ? -.03 : .31), start=head;
    const word=hits%2===0 && !narrow && words[(hits/2-1)%words.length];
    const time=uniforms.clockTime.value+.11;
    const count=word ? word.length : 124;
    for(let i=0;i<count;i++) {
      const a=i*Math.PI*2/count;
      const [u,h]=word ? word[i] : [
        .81*Math.sin(a)**3,
        .65*Math.cos(a)-.25*Math.cos(2*a)-.1*Math.cos(3*a)-.053*Math.cos(4*a),
      ];
      v.copy(east).multiplyScalar(u).addScaledVector(north,h).multiplyScalar(size*(word ? 1.55 : 1.15));
      particle(p,v,word ? palette[1] : palette[2],time,1.48,.58,1);
    }
    changed(start,time+1.5);
  }
  function burst(position,power=1) {
    if(!uniforms.motion.value) return;
    if(uniforms.feast.value>0) chorus(power,true);
    else chrysanthemum(position.clone().addScaledVector(up,1.4+power),1.5+power*1.7,.16);
  }
  function update(finale) {
    const t=uniforms.clockTime.value;
    if(!uniforms.motion.value) {
      cloud.visible=false;
      return;
    }
    if(finale && t>=automatic) {
      chorus(.64,false);
      automatic=t+1.32;
    } else if(!finale) {
      hits=0;
      automatic=-Infinity;
    }
    cloud.visible=last>t;
  }
  return {burst,update};
}
