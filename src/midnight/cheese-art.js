import * as THREE from 'three';

const links=5, sides=8, steps=22;
const {smoothstep,clamp}=THREE.MathUtils;
const Y=new THREE.Vector3(0,1,0);
const cos=Array.from({length:sides},(_,j)=>Math.cos(j*Math.PI*2/sides));
const sin=Array.from({length:sides},(_,j)=>Math.sin(j*Math.PI*2/sides));
// Profile of a suspended drop, from the shoulder through a thin neck.
const bead=[1,.64,.52,.66,.95,1.05,.94,.68,0];

function coating() {
  return new THREE.ShaderMaterial({
    transparent:true,toneMapped:false,
    vertexShader:/* glsl */`
      varying vec3 eye, surface;
      void main() {
        vec4 p=modelViewMatrix*vec4(position,1.);
        surface=normalMatrix*normal;
        eye=-p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:/* glsl */`
      varying vec3 eye, surface;
      void main(){
        // Keep the chase view clear if a trailing dish swings through it.
        float alpha=smoothstep(.95,2.65,eye.z);
        if(alpha<.014)discard;
        vec3 n=normalize(surface),v=normalize(eye);
        vec3 light=normalize(vec3(-.42,.78,.54));
        float front=dot(n,v);
        float sun=dot(n,light);
        // Warm translucent shadow, toasted edges, a band of butter gloss.
        vec3 dye=mix(vec3(.95,.35,.055),vec3(1.,.75,.135),smoothstep(-.85,.09,sun));
        dye=mix(dye,vec3(1.,.94,.57),smoothstep(.09,.71,sun));
        float shine=dot(n,normalize(light+v));
        float aa=min(.065,.55*fwidth(shine));
        dye=mix(dye,vec3(1.,1.,.93),smoothstep(.92-aa,.965+aa,shine));
        dye=mix(vec3(.53,.16,.077),dye,smoothstep(.04,.34,front));
        gl_FragColor=sRGBTransferEOTF(vec4(dye,alpha));
        #include <colorspace_fragment>
      }`,
  });
}

// One fixed buffer for five pulls. Each pull has a thicker center, a
// pair of finer strands which split and rejoin it, and a pendant bead.
export function createCheeseArt(group) {
  const geometry=new THREE.BufferGeometry();
  const count=links*(3*(steps+1)+bead.length)*sides;
  const attribute=()=>new THREE.BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage);
  const position=attribute(),normal=attribute(),indices=[];
  geometry.setAttribute('position',position);
  geometry.setAttribute('normal',normal);
  let base=0;
  for(let i=0;i<links;i++)for(const n of [steps,steps,steps,bead.length-1]) {
    for(let k=0;k<n;k++,base+=sides)for(let j=0;j<sides;j++) {
      const a=base+j,b=base+(j+1)%sides;
      indices.push(a,b,a+sides,b,b+sides,a+sides);
    }
    base+=sides;
  }
  geometry.setIndex(indices);
  geometry.setDrawRange(0,0);
  const mesh=new THREE.Mesh(geometry,coating());
  mesh.name='치즈 추가 · cheese pull';
  mesh.frustumCulled=mesh.visible=false;
  group.add(mesh);
  const state=Array.from({length:links},()=>({
    live:false,mid:new THREE.Vector3(),speed:new THREE.Vector3(),
    bend:new THREE.Vector3(),swing:new THREE.Vector3(),side:new THREE.Vector3(),
  }));
  const points=Array.from({length:steps+1},()=>new THREE.Vector3()),radii=new Float32Array(steps+1);
  const tangent=new THREE.Vector3(),u=new THREE.Vector3(),v=new THREE.Vector3();
  const middle=new THREE.Vector3(),velocity=new THREE.Vector3(),axis=new THREE.Vector3();
  const across=new THREE.Vector3(),lift=new THREE.Vector3(),drop=new THREE.Vector3();
  let time=0,cursor=0,disposed=false;

  // Sweep the profile in the local tangent frame. Radius gradients tip
  // the normals around the rounded shoulders and the tip of each drop.
  function sweep(side,n) {
    for(let i=0;i<=n;i++) {
      const lo=i?i-1:0,hi=i<n?i+1:n;
      tangent.subVectors(points[hi],points[lo]);
      const length=Math.max(.00001,tangent.length());
      tangent.multiplyScalar(1/length);
      u.copy(side).projectOnPlane(tangent).normalize();
      v.crossVectors(tangent,u);
      const slope=(radii[hi]-radii[lo])/length;
      const inv=1/Math.sqrt(1+slope*slope),p=points[i],r=radii[i];
      for(let j=0;j<sides;j++) {
        const x=u.x*cos[j]+v.x*sin[j],y=u.y*cos[j]+v.y*sin[j],z=u.z*cos[j]+v.z*sin[j];
        position.setXYZ(cursor,p.x+r*x,p.y+r*y,p.z+r*z);
        normal.setXYZ(cursor++,(x-tangent.x*slope)*inv,(y-tangent.y*slope)*inv,(z-tangent.z*slope)*inv);
      }
    }
  }

  function pull(s,a,b,index,dt,reduced) {
    const length=axis.subVectors(b,a).length();
    if(!(length>.08 && length<80)){s.live=false;return false;}
    axis.multiplyScalar(1/length);
    middle.lerpVectors(a,b,.5);
    const fresh=!s.live || s.mid.distanceToSquared(middle)>16;
    const tight=smoothstep(length,2.4,7.2),scale=smoothstep(length,0,1.45);
    const thickness=scale*clamp(Math.sqrt(3.25/length),.46,1.2);
    if(fresh || reduced) {
      s.bend.set(0,0,0);s.swing.set(0,0,0);s.speed.set(0,0,0);
    } else if(dt>0) {
      // Accelerating throws the middle of the pull out of line. A taut
      // strand snaps back more quickly.
      velocity.subVectors(middle,s.mid).multiplyScalar(1/dt).clampLength(0,45);
      s.swing.addScaledVector(s.speed,.14).addScaledVector(velocity,-.14).clampLength(0,4);
      s.speed.copy(velocity);
      const sub=Math.ceil(dt*120),h=dt/sub;
      for(let i=0;i<sub;i++) {
        s.swing.addScaledVector(s.bend,-(225+340*tight)*h).multiplyScalar(1-13*h);
        s.bend.addScaledVector(s.swing,h);
      }
      s.bend.clampLength(0,.18);
    }
    s.mid.copy(middle);
    across.crossVectors(Y,axis);
    const flat=across.length();
    if(flat<.0001) {
      if(fresh)across.set(1,0,0);
      else across.copy(s.side);
      across.projectOnPlane(axis);
    }
    across.normalize();
    if(!fresh && across.dot(s.side)<0)across.negate();
    s.side.copy(across);s.live=true;
    // The vertical pull narrows back into a single thread. This also
    // keeps the two forks from swapping sides as a dish swings overhead.
    const split=smoothstep(flat,0,.26);
    lift.crossVectors(axis,across);
    lift.multiplyScalar(lift.y<0?-split:split);
    const phase=index*2.39,clock=reduced?0:time,beat=clock*3.6+phase;
    const slack=scale*(.24-.16*tight)*flat;
    const neck=.45+.105*Math.sin(phase+clock*.7);
    const spread=(.21+.04*Math.sin(phase))*thickness*split;
    for(let strand=0;strand<3;strand++) {
      for(let i=0;i<=steps;i++) {
        const t=i/steps,arc=4*t*(1-t),wave=Math.sin(beat-5*t);
        const bulb=Math.exp(-130*(t-neck)*(t-neck));
        let wide=0,height=0,r=.08+.011*wave+.024*bulb;
        if(strand===1) {
          wide=spread*(.92+.23*wave);
          height=thickness*(-.144-.057*bulb+.028*wave);
          r=.033+.004*wave+.028*bulb;
        } else if(strand===2) {
          wide=-spread*(.63+.48*t);
          height=thickness*(.124+.085*Math.sin(5*t+phase));
          r=.021+.005*wave+.018*(1-t);
        }
        const p=points[i].lerpVectors(a,b,t)
          .addScaledVector(s.bend,arc*scale)
          .addScaledVector(across,(wide+.017*wave*scale*split)*arc)
          .addScaledVector(lift,height*arc);
        p.y-=arc*(slack+.016*scale*Math.sin(beat+7*t));
        const shoulder=Math.exp(-1.72*length*Math.min(t,1-t));
        radii[i]=i && i<steps ? thickness*(r+shoulder*(strand ? .08 : .19)) : 0;
      }
      if(strand===1) {
        const i=Math.floor(neck*steps);
        drop.lerpVectors(points[i],points[i+1],neck*steps-i);
      }
      sweep(across,steps);
    }
    const drip=thickness*(.124+.134*flat+.045*Math.sin(beat*.62));
    for(let i=0;i<bead.length;i++) {
      const t=i/(bead.length-1);
      const p=points[i].copy(drop).addScaledVector(across,.032*t*t*scale*split*Math.sin(beat));
      p.y-=t*drip;
      radii[i]=bead[i]*.058*thickness;
    }
    sweep(across,bead.length-1);
    return true;
  }

  function update(dt,chain,reduced=false) {
    if(disposed)return;
    if(chain.length<2 && !mesh.visible)return;
    dt=clamp(dt,0,.1);
    if(!reduced)time+=dt;
    cursor=0;
    let drawn=0;
    for(let i=0;i<links;i++) {
      if(i+1>=chain.length)state[i].live=false;
      else if(pull(state[i],chain[i],chain[i+1],i,dt,reduced))drawn++;
    }
    mesh.visible=drawn>0;
    geometry.setDrawRange(0,drawn*geometry.index.count/links);
    if(drawn) {
      position.needsUpdate=normal.needsUpdate=true;
    }
  }
  return {update,dispose(){
    if(disposed)return;
    disposed=true;
    mesh.removeFromParent();geometry.dispose();mesh.material.dispose();
  }};
}
