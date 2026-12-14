import * as THREE from 'three';
import { mulberry32 } from '../core/rng.js';

const {smoothstep,clamp}=THREE.MathUtils;

// The terrain has 8 m cells split along their NE–SW diagonals. Sample the
// exact same triangles under the brush strokes. Even an airborne bead is
// clipped at the bank and the last row of the real heightfield.
function shore(world) {
  const p=world.group.children.find(o=>o.name.startsWith('Copernicus crop')).geometry.attributes.position;
  const sea=world.group.getObjectByName('Sea level · visual').geometry.attributes.position.getY(0);
  let cols=1;
  while(cols<p.count && p.getZ(cols)===p.getZ(0))cols++;
  const rows=p.count/cols;
  const minX=p.getX(0),minZ=p.getZ(0),maxX=p.getX(cols-1),maxZ=p.getZ(p.count-1);
  const depth=new Float32Array(p.count);
  for(let i=0;i<p.count;i++)depth[i]=sea-p.getY(i);
  const texture=new THREE.DataTexture(depth,cols,rows,THREE.RedFormat,THREE.FloatType);
  texture.name='갯벌 · depth at terrain vertices';
  texture.needsUpdate=true;
  const grid=new THREE.Vector4(minX,minZ,(cols-1)/(maxX-minX),(rows-1)/(maxZ-minZ));
  const wet=at=>at && at.y<sea && at.x>=minX && at.z>=minZ && at.x<maxX && at.z<maxZ;
  return {sea,wet,grid,texture};
}

const bank=/* glsl */ `
  uniform highp sampler2D depthGrid;
  uniform vec4 grid;
  varying vec2 ground;
  float water() {
    vec2 p=(ground-grid.xy)*grid.zw;
    ivec2 cell=ivec2(floor(p));
    if(any(lessThan(cell,ivec2(0))) || any(greaterThanEqual(cell,textureSize(depthGrid,0)-1)))return 0.;
    vec2 uv=fract(p);
    bool se=uv.x+uv.y>1.;
    vec2 f=se ? 1.-uv : uv;
    float a=texelFetch(depthGrid,cell+ivec2(se?1:0),0).r;
    float b=texelFetch(depthGrid,cell+ivec2(1,0),0).r;
    float c=texelFetch(depthGrid,cell+ivec2(0,1),0).r;
    float depth=mix(a,b,se?f.y:f.x)+(c-a)*(se?f.x:f.y);
    return smoothstep(.0001,.014,depth);
  }
`;

function draw(group,name,g,uniforms,vertexShader,fragmentShader) {
  const m=new THREE.ShaderMaterial({
    uniforms,vertexShader,fragmentShader:bank+fragmentShader,toneMapped:false,
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
  });
  const mesh=new THREE.Mesh(g,m);
  mesh.name=name;
  mesh.renderOrder=group.children.length+1;
  mesh.visible=mesh.frustumCulled=false;
  group.add(mesh);
  return mesh;
}

// Four contact paths, batched in one rolling strip buffer. The outside
// stroke opens into a fan, the second curls low in the hollow below it.
function crests(group,u) {
  const limit=384,g=new THREE.BufferGeometry(),indices=[];
  const points=new THREE.BufferAttribute(new Float32Array(limit*12),3).setUsage(THREE.DynamicDrawUsage);
  const lines=new THREE.BufferAttribute(new Float32Array(limit*16),4).setUsage(THREE.DynamicDrawUsage);
  for(let i=0;i<limit*4;i+=4)indices.push(i,i+1,i+2,i+1,i+3,i+2);
  g.setIndex(indices);
  g.setAttribute('position',points);
  g.setAttribute('stroke',lines);
  const mesh=draw(group,'너울 · wheel wakes',g,u,/* glsl */ `
    uniform float clock,sea;
    attribute vec4 stroke;
    varying vec2 ground;
    varying vec4 mark;
    void main() {
      float age=clock-stroke.z;
      float speed=abs(stroke.w);
      float bow=step(0.,stroke.w);
      float t=age/(.46+speed*.44+.26*bow);
      float reach=(.3+speed*1.26+.41*bow)*(1.-exp(-4.1*max(age,0.)));
      ground=position.xz+stroke.xy*mix(-.23,.26+reach,position.y);
      gl_Position=projectionMatrix*(viewMatrix*vec4(ground.x,sea+.011,ground.y,1.));
      mark=vec4(position.y,age,t,speed);
    }`,/* glsl */ `
    varying vec4 mark;
    void main() {
      float x=mark.x,age=mark.y,t=mark.z,speed=mark.w;
      if(t>=1.)discard;
      vec2 p=ground*vec2(8.6,9.4);
      float curl=sin(p.x+p.y+sin(p.y*1.34)+age*4.2);
      float wash=sin(.47*p.x-.81*p.y-age*5.1);
      float bubbles=sin(p.x*2.2+3.*wash)*sin(p.y*1.9+age*9.);
      float q=x+.033*curl+.057*wash+.019*bubbles;
      float aa=clamp(fwidth(q)*.55,.009,.09);
      float lip=.77-.11*t;
      float crest=1.-smoothstep(.027,.074+aa,abs(q-lip));
      float inner=(1.-smoothstep(.012,.049+aa,abs(q-.42-.072*curl)))*smoothstep(-.68,.25,wash);
      float lace=smoothstep(.34,.8,bubbles+.22*curl)*(1.-smoothstep(.08,.36,abs(q-.58)));
      float body=smoothstep(.05,.63,q)*(1.-smoothstep(lip,lip+.045+aa,q));
      float ink=crest+inner*.76+lace;
      vec3 col=mix(vec3(.046,.33,.42),vec3(.18,.81,.87),body);
      col=mix(col,mix(vec3(.68,.99,.96),vec3(1.,.95,.74),max(0.,wash*curl)),min(1.,ink));
      float alpha=max(body*.52,ink)*(.55+.45*speed)*(1.-smoothstep(.025,1.,t));
      gl_FragColor=sRGBTransferEOTF(vec4(col,min(1.,alpha)*water()));
      #include <colorspace_fragment>
    }`);
  let head=0,until=0;
  function reset() {
    head=until=0;mesh.visible=false;g.setDrawRange(0,0);
  }
  function end(i,a) {
    points.setXYZ(i,a.x,0,a.z);points.setXYZ(i+1,a.x,1,a.z);
    lines.setXYZW(i,a.nx,a.nz,a.time,a.power);lines.setXYZW(i+1,a.nx,a.nz,a.time,a.power);
  }
  reset();
  return {reset,add(a,b) {
    end(head*4,a);end(head*4+2,b);
    g.drawRange.count=Math.max(g.drawRange.count,6*(head+1));
    head=(head+1)%limit;
    points.needsUpdate=lines.needsUpdate=true;
    until=u.clock.value+1.16;
  },flush() {
    if(u.clock.value>=until)reset();
    else mesh.visible=true;
    return mesh.visible;
  }};
}

// Ripples lie in the water plane. Spray is a school of tapered strokes
// pointing along ballistic arcs, with a dark cool edge and warm tips.
function spray(group,u) {
  const g=new THREE.InstancedBufferGeometry(),plane=new THREE.PlaneGeometry(1,1),limit=176;
  g.setIndex(plane.index);
  g.setAttribute('position',plane.attributes.position);
  const roots=new THREE.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(THREE.DynamicDrawUsage);
  const paths=new THREE.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('origin',roots);
  g.setAttribute('flight',paths);
  const mesh=draw(group,'물보라 · spray and ripples',g,u,/* glsl */ `
    uniform float clock,sea;
    attribute vec4 origin,flight;
    varying vec2 ground;
    varying vec4 ink;
    void main() {
      float t=(clock-origin.z)/origin.w;
      if(t<0.||t>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec3 at=vec3(origin.x,sea+.012,origin.y);
      vec2 p=position.xy*2.;
      float size=flight.z;
      if(size<0.) {
        at.xz-=p*size;
      } else {
        float rise=4.9*origin.w*origin.w;
        at+=vec3(flight.x,rise*(1.-t),flight.y)*t;
        vec2 v=normalize((mat3(viewMatrix)*vec3(flight.x,rise*(1.-2.*t),flight.y)).xy+vec2(.0001));
        vec2 offset=(v*p.y+vec2(v.y,-v.x)*p.x*.47)*size*(1.-.63*t);
        at+=(vec3(offset,0.)*mat3(viewMatrix));
      }
      ground=at.xz;
      ink=vec4(p,t,size<0.?-1.:flight.w);
      gl_Position=projectionMatrix*(viewMatrix*vec4(at,1.));
    }`,/* glsl */ `
    varying vec4 ink;
    void main() {
      vec2 p=ink.xy;
      float t=ink.z;
      float alpha;
      vec3 col;
      if(ink.w<0.) {
        float radius=length(p);
        float a=atan(p.y,p.x);
        float lip=radius-.084-.83*t*(1.52-.52*t)+.009*sin(5.*a+6.*t);
        float aa=clamp(fwidth(radius)*.59,.012,.073);
        float arc=1.-smoothstep(.008,.024+aa,abs(lip));
        float echo=(1.-smoothstep(.005,.019+aa,abs(lip+.143)))*smoothstep(.05,.25,t);
        float light=.5+.5*sin(a*2.+t*1.1);
        alpha=(arc+echo*.62)*(.43+.57*light)*(1.-smoothstep(.08,1.,t));
        col=mix(vec3(.28,.9,.98),vec3(1.,.98,.8),light);
      } else {
        p.x+=.13*sin(p.y*2.9+ink.w*6.);
        p.x*=1.43-.76*p.y;
        float r=length(p);
        alpha=(1.-smoothstep(.75,.94,r))*(1.-smoothstep(.65,1.,t));
        col=mix(vec3(.1,.55,.72),vec3(.68,.98,1.),smoothstep(-.84,.52,p.y));
        if(r<.64 && p.y>.04)col=mix(vec3(.97,1.,1.),vec3(1.,.86,.57),step(.82,ink.w));
      }
      if(alpha<.008)discard;
      gl_FragColor=sRGBTransferEOTF(vec4(col,alpha*water()));
      #include <colorspace_fragment>
    }`);
  let head,until;
  function reset() {
    g.instanceCount=head=until=0;
    mesh.visible=false;
  }
  reset();
  return {reset,add(x,z,dx,dz,size,life,shade=0) {
    roots.setXYZW(head,x,z,u.clock.value,life);
    paths.setXYZW(head,dx,dz,size,shade);
    head=(head+1)%limit;
    g.instanceCount=Math.min(limit,g.instanceCount+1);
    roots.needsUpdate=paths.needsUpdate=true;
    until=Math.max(until,u.clock.value+life);
  },flush() {
    if(u.clock.value>=until)reset();
    else mesh.visible=true;
    return mesh.visible;
  }};
}

// Overlapping short grains of hiss with a few pitched bubbles. A parked
// vehicle has no running source. The same effects bus handles volume/mute.
function wash(radio,camera) {
  const rand=mulberry32(11671), voices=new Set(),samples=[];
  let context,until=0;
  function render(ctx,rolling) {
    const rate=24000,duration=rolling?.38:.32,buffer=ctx.createBuffer(1,rate*duration,rate);
    const data=buffer.getChannelData(0);
    let low=0,mid=0,pitch=0,age=1;
    for(let i=0;i<data.length;i++) {
      const n=rand()*2-1,t=i/rate;
      low+=(n-low)*.071;mid+=(n-mid)*.51;
      if(rand()<.0025) {pitch=220+rand()*950;age=0;}
      age+=1/rate;
      const bubble=Math.sin(6.283*age*pitch*(1+age*18))*Math.exp(-age*163);
      const hiss=(mid-low)*.85+low*1.3;
      // A broad overlap gives rolling tyres one sustained wash. Shoes and
      // landings have a soft attack followed by a few individual bubbles.
      data[i]=rolling ? (hiss+bubble*.18)*Math.sin(Math.PI*t/duration)*.46 :
        (hiss*.81+bubble*.84)*Math.min(1,42*t)*Math.exp(-5.9*t)*(1-t/duration);
    }
    return buffer;
  }
  function quiet() {
    for(const node of voices) {
      const t=context.currentTime;
      node.gain.gain.setTargetAtTime(0,t,.004);
      node.source.stop(t+.024);
    }
    voices.clear();until=0;
  }
  function play(at,speed,impact,step) {
    const ctx=radio?.ctx;
    if(!ctx || ctx.state!=='running' || !radio.master || voices.size>=6)return;
    if(!step && !impact && (speed<1.4 || ctx.currentTime<until))return;
    if(context!==ctx) {quiet();context=ctx;samples.length=0;}
    const power=smoothstep(speed,1.4,20);
    if(!step)until=ctx.currentTime+.124-.044*power;
    const source=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner?.();
    const rolling=!step&&!impact,key=(rolling?0:3)+Math.floor(rand()*3);
    source.buffer=samples[key]??=render(ctx,rolling);
    source.playbackRate.value=.77+rand()*.39+.22*power-(impact?.15:0);
    gain.gain.value=impact?.163:step?.066:.018+.056*power;
    source.connect(gain);
    if(pan){
      const e=camera.matrixWorld.elements;
      pan.pan.value=clamp(((at.x-camera.position.x)*e[0]+(at.z-camera.position.z)*e[2])*.22,-.63,.63);
      gain.connect(pan).connect(radio.master);
    } else gain.connect(radio.master);
    const node={source,gain};
    voices.add(node);
    source.onended=()=>{voices.delete(node);source.disconnect();gain.disconnect();pan?.disconnect();};
    source.start();
  }
  return {quiet,play};
}

export function createTidalWake({scene,world,physics:p,player,night,radio,camera}) {
  const {sea,wet,grid,texture}=shore(world),rand=mulberry32(81791);
  const group=new THREE.Group();
  group.name='갯벌 · tidal wake';
  group.visible=false;
  scene.add(group);
  const u={sea:{value:sea},clock:{value:0},depthGrid:{value:texture},grid:{value:grid}};
  const waves=crests(group,u), drops=spray(group,u), sound=wash(radio,camera);
  const tires=p.wheels.map(w=>({w,prev:{},cur:{},wet:false,spray:0,sign:Math.sign(w.localPos.x)}));
  const arm=new THREE.Vector3(),velocity=new THREE.Vector3(),right=new THREE.Vector3();
  const foot=new THREE.Vector3(),last=new THREE.Vector3(),washCenter=new THREE.Vector3();
  let wetCount=0,topSpeed=0;
  let time=0,phase=0,fall=0,truckFall=0,lastStep=-1,impactAt=-1;
  let wading=false,reduced=false,disposed=false;
  function reset() {
    waves.reset();drops.reset();sound.quiet();
    group.visible=false;
    for(const t of tires){t.rolling=t.wet=false;t.spray=0;}
    wading=false;
    lastStep=impactAt=-1;
    fall=truckFall=0;
  }
  function splash(at,size,count,carry) {
    if(reduced)return;
    drops.add(at.x,at.z,0,0,-size,.47+.33*size);
    const radius=carry ? Math.min(.46,.32*size) : .047;
    for(let i=0;i<count;i++) {
      const a=i*2.39996+rand()*.51, r=size*(.19+.57*rand());
      const dx=Math.sin(a),dz=Math.cos(a);
      const life=.16+(.08+rand()*.29)*size;
      const push=carry ? life*(.19+.44*rand()) : 0;
      drops.add(at.x+dx*radius,at.z+dz*radius,dx*r+(carry?.x??0)*push,dz*r+(carry?.z??0)*push,
        size*(.048+.127*rand()),life,rand());
    }
  }
  function wheel(t,dt) {
    const {w,sign,prev,cur}=t;
    if(!w.grounded || w.normal?.y<.53 || !wet(w.contact)) {
      t.wet=t.rolling=false;t.spray=0;
      return;
    }
    const at=w.contact;
    arm.subVectors(at,p.position);
    velocity.crossVectors(p.angularVelocity,arm).add(p.velocity);
    const speed=Math.hypot(velocity.x,velocity.z);
    const power=smoothstep(speed,.3,15);
    const impact=!t.wet && (truckFall>2.1 || speed>3);
    if(impact) {
      splash(at,.69+power*.31,7);
      if(time-impactAt>.21) {sound.play(at,speed,true,false);impactAt=time;}
    }
    t.wet=true;
    if(speed<.47) {t.rolling=false;t.spray=0;return;}
    wetCount++;topSpeed=Math.max(topSpeed,speed);washCenter.add(at);
    if(reduced) {t.rolling=false;t.spray=0;return;}
    // Use the velocity at this wheel, including yaw. Turn both fans outward
    // even while backing up, and break the line when changing direction.
    const nx=velocity.z/speed,nz=-velocity.x/speed;
    const face=(nx*right.x+nz*right.z)>=0?1:-1;
    cur.x=at.x;cur.z=at.z;cur.nx=nx*face*sign;cur.nz=nz*face*sign;
    cur.time=time;
    cur.power=(.095+.905*power)*(w.steerable===(face>0)?1:-1);
    if(t.rolling) {
      const distance=Math.hypot(cur.x-prev.x,cur.z-prev.z);
      if(distance<.145 && time-prev.time<.046)return;
      if(distance<3.7 && distance>.002 && cur.nx*prev.nx+cur.nz*prev.nz>.3 && cur.power*prev.power>0) {
        waves.add(prev,cur);
        t.spray+=Math.min(.1,time-prev.time)*(6+36*power);
        while(t.spray>=1) {
          t.spray--;
          const offset=rand(),r=(.26+.86*power)*(.39+rand()),life=.17+(.11+power*.27)*rand();
          const carry=life*(rand()*.16-.12);
          drops.add(cur.x+(prev.x-cur.x)*offset,cur.z+(prev.z-cur.z)*offset,
            cur.nx*r+velocity.x*carry,cur.nz*r+velocity.z*carry,
            (.065+.17*power)*(.38+.74*rand()),life,rand());
        }
      }
    }
    t.prev=cur;t.cur=prev;t.rolling=true;
  }
  function steps(dt) {
    const pos=player.position,v=player.velocity;
    const speed=Math.hypot(v.x,v.z);
    const previous=Math.floor(phase/Math.PI);
    phase+=dt*clamp(speed*3.4,4.8,15.4);
    if(!player.grounded) {
      fall=Math.max(fall,-v.y);
      wading=false;
      return;
    }
    const wetFeet=wet(pos),sliding=player.state==='tumble' || player.state==='dive';
    const impact=!wading && (sliding || fall>1.72);
    fall=0;
    if(wetFeet) {
      if(impact || (sliding && speed>1 && time-lastStep>.173)) {
        // In the horizontal tumble pose the chest strikes the flat first.
        // Carry some forward motion into the spray while its ring stays put.
        foot.copy(pos);
        if(sliding) {
          foot.x+=.54*Math.sin(player.heading);
          foot.z+=.54*Math.cos(player.heading);
        }
        splash(foot,impact?1.48:.65,impact?17:5,sliding?v:null);
        sound.play(pos,speed,impact,true);
        lastStep=time+rand()*.079;
      } else if(!player.isStunting && speed>.5 && time-lastStep>.124 &&
        (!wading || previous!==Math.floor(phase/Math.PI))) {
        // The planted ankle at this phase of the courier's walk cycle.
        const ankle=player.group?.getObjectByName(previous%2===0?'shoeL':'shoeR');
        if(ankle)ankle.getWorldPosition(foot);else foot.copy(pos);
        splash(foot,.55+.23*smoothstep(speed,2,5),4);
        sound.play(foot,speed,false,true);
        lastStep=time;
      }
    }
    wading=wetFeet;
  }
  function update(dt) {
    if(disposed)return;
    if(!(dt>0)) {sound.quiet();return;}
    const at=player.isDriving?p.position:player.position;
    reduced=night.preferences.reduced;
    if(at.distanceToSquared(last)>36)reset();
    last.copy(at);
    time+=dt;
    u.clock.value=time;
    if(p.position.distanceToSquared(at)<1600) {
      wetCount=topSpeed=0;washCenter.set(0,0,0);
      right.set(1,0,0).applyQuaternion(p.quaternion);
      for(const t of tires)wheel(t,dt);
      if(wetCount)sound.play(washCenter.divideScalar(wetCount),topSpeed,false,false);
      truckFall=p.groundedWheels?0:Math.max(truckFall,-p.velocity.y);
    }
    if(!player.isDriving)steps(dt);
    else {wading=false;fall=0;}
    if(reduced){waves.reset();drops.reset();}
    const foam=waves.flush(),flying=drops.flush();
    group.visible=foam||flying;
  }
  function dispose() {
    if(disposed)return;
    reset();disposed=true;
    group.removeFromParent();
    for(const m of group.children){m.geometry.dispose();m.material.dispose();}
    texture.dispose();
  }
  return {update,reset,dispose};
}
