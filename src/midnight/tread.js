import * as THREE from 'three';

const {smoothstep}=THREE.MathUtils;
const capacity=1024,dryLife=16,wetLife=3.2;

// This solver has no simulated wheel RPM. Estimate lock and spin from the
// requested force before the friction ellipse clamps it. Lateral slip is
// directly measurable on the steering-adjusted tangent of each contact.
function intensity(p,w,long,lat) {
  const {controls:c,forwardSpeed:s,params:h}=p;
  const lock=c.handbrake && !w.steerable;
  const reverse=c.brake>0 && s<.6 && c.throttle===0;
  const curve=Math.max(0,1-(s/(reverse?h.reverseMaxSpeed:h.maxSpeed))**2);
  const drive=(reverse?-.55*c.brake:c.throttle)*h.engineForce*curve;
  const brake=(reverse?0:c.brake*h.brakeForce)+(lock?2*h.handbrakeForce:0);
  const force=(drive-Math.sign(long)*brake)/p.wheels.length;
  const grip=p.mu*w.load*(lock?.45:1);
  const angle=Math.atan2(Math.abs(lat),Math.max(.6,Math.abs(long)));
  const demand=Math.hypot(force/grip,Math.sin(Math.atan(h.tireStiffness*angle)));
  // Small steering corrections and the ordinary load transfer of a stop
  // should leave no ink, even when one tyre momentarily gets very light.
  const excess=Math.abs(long)>.65 && demand>1.12 ? .21+.79*smoothstep(demand,1.12,2.15) : 0;
  const slide=Math.abs(lat)>1.2 && angle>.18 ?
    .2+.8*Math.min(smoothstep(Math.abs(lat),1.2,4.2),smoothstep(angle,.18,.43)) : 0;
  // After a hard stop the rear axle often rebounds to only 500–800 N.
  // Preserve a faint trace there, breaking it completely below 350 N.
  return Math.max(excess,slide)*(.28+.72*smoothstep(w.load,350,1900));
}

// One bounded set of world-space strips. Each quad owns both ends so a
// lifting wheel, puddle edge or recovery cannot pull a line across the map.
export function createTread({scene,physics:p,world,night}) {
  const g=new THREE.BufferGeometry(),indices=[];
  const points=new THREE.BufferAttribute(new Float32Array(capacity*12),3).setUsage(THREE.DynamicDrawUsage);
  const marks=new THREE.BufferAttribute(new Float32Array(capacity*16),4).setUsage(THREE.DynamicDrawUsage);
  for(let i=0;i<capacity*4;i+=4)indices.push(i,i+1,i+2,i+1,i+3,i+2);
  g.setIndex(indices);
  g.setAttribute('position',points);
  g.setAttribute('mark',marks);
  const clock={value:0},opacity={value:1};
  const material=new THREE.ShaderMaterial({
    uniforms:{clock,opacity},toneMapped:false,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-.15,polygonOffsetUnits:-1,
    side:THREE.DoubleSide,forceSinglePass:true,
    vertexShader:/* glsl */ `
      attribute vec4 mark;
      varying vec4 stroke;
      void main() {
        stroke=mark;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:/* glsl */ `
      uniform float clock,opacity;
      varying vec4 stroke;
      void main() {
        float x=stroke.x,d=stroke.y;
        bool wet=stroke.w<0.;
        float life=wet ? ${wetLife} : ${dryLife}.;
        float age=(clock-stroke.z)/life;
        if(age>=1.)discard;
        float tooth=sin(d*31.+x*2.6)*sin(d*7.2+x*17.);
        float side=abs(x+.022*tooth);
        float aa=clamp(fwidth(x)*.53,.012,.23);
        float margin=1.-smoothstep(.77-aa,.98+aa,side);
        float rib=1.-smoothstep(.015,.064+aa,abs(side-.38));
        float tread=1.-.32*rib-.14*abs(tooth);
        float fade=1.-smoothstep(wet?.05:.43,1.,age);
        vec3 colour=vec3(.045,.028,.063);
        if(wet) {
          // A film of rain closes over the wiped track from the shoulders.
          float rim=1.-smoothstep(.025,.14+aa,abs(side-.76+.32*age));
          colour=mix(vec3(.045,.051,.12),vec3(.55,.74,.79),rim*.57);
          tread*=.76;
        }
        gl_FragColor=sRGBTransferEOTF(vec4(colour,.76*tread*margin*abs(stroke.w)*fade*opacity));
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(g,material);
  mesh.name='타이어 자국 · skid marks';
  mesh.frustumCulled=false;
  scene.add(mesh);
  const sample=()=>({at:new THREE.Vector3(),side:new THREE.Vector3(),distance:0,time:0,power:0});
  const tires=p.wheels.map(w=>({w,prev:sample(),cur:sample(),rolling:false}));
  const velocity=new THREE.Vector3(),arm=new THREE.Vector3(),up=new THREE.Vector3();
  const forward=new THREE.Vector3(),right=new THREE.Vector3(),last=new THREE.Vector3();
  const water=world.group.getObjectByName('Sea level · visual').geometry.attributes.position.getY(0);
  let head=0,until=0;
  function reset() {
    g.setDrawRange(0,0);mesh.visible=false;head=until=0;
    for(const tire of tires)tire.rolling=false;
    points.clearUpdateRanges();marks.clearUpdateRanges();
  }
  reset();
  function pair(i,{at:a,side:b,distance,time,power}) {
    points.setXYZ(i,a.x-b.x,a.y-b.y,a.z-b.z);
    points.setXYZ(i+1,a.x+b.x,a.y+b.y,a.z+b.z);
    marks.setXYZW(i,-1,distance,time,power);
    marks.setXYZW(i+1,1,distance,time,power);
  }
  function append(a,b) {
    pair(head*4,a);pair(head*4+2,b);
    // Rendering usually clears these each frame. Keep the queue bounded
    // even when a disabled viewport runs more than a full buffer behind.
    if(points.updateRanges.length>=capacity) {
      points.clearUpdateRanges();marks.clearUpdateRanges();
      points.addUpdateRange(0,points.array.length);marks.addUpdateRange(0,marks.array.length);
    }
    points.addUpdateRange(head*12,12);marks.addUpdateRange(head*16,16);
    points.needsUpdate=marks.needsUpdate=true;
    g.drawRange.count=Math.max(g.drawRange.count,(head+1)*6);
    head=(head+1)%capacity;
    until=Math.max(until,b.time+(b.power<0?wetLife:dryLife));
    mesh.visible=true;
  }
  function sampleWheel(t) {
    const {w,prev,cur}=t,n=w.normal;
    if(!w.grounded || !n || n.y<.68 || w.load<=350 || !w.contact || w.contact.y<=water)return false;
    const steer=w.steerable?p.steerAngle:0;
    forward.set(0,0,1).applyQuaternion(p.quaternion).applyAxisAngle(up,steer).projectOnPlane(n).normalize();
    right.set(1,0,0).applyQuaternion(p.quaternion).applyAxisAngle(up,steer).projectOnPlane(n).normalize();
    arm.subVectors(w.contact,p.position);
    velocity.crossVectors(p.angularVelocity,arm).add(p.velocity);
    const power=intensity(p,w,velocity.dot(forward),velocity.dot(right));
    if(power<.07 || world.surfaceAt(w.contact).id!=='asphalt')return false;
    cur.at.copy(w.contact).addScaledVector(n,.008);
    cur.side.crossVectors(n,velocity).setLength(.166);
    cur.power=p.wetness>.5?-power:power;
    cur.time=clock.value;cur.distance=0;
    if(t.rolling && cur.power*prev.power>0) {
      const d=cur.at.distanceTo(prev.at);
      if(d<.14 && cur.time-prev.time<.09)return true;
      if(d>.015 && d<2.8 && cur.side.dot(prev.side)>.012) {
        cur.distance=prev.distance+d;
        append(prev,cur);
      }
    }
    t.prev=cur;t.cur=prev;
    return true;
  }
  function update(dt) {
    if(!(dt>0))return;
    clock.value+=dt;
    if(last.distanceToSquared(p.position)>36)reset();
    last.copy(p.position);
    opacity.value=night.preferences.reduced ? .68 : 1;
    if(mesh.visible && clock.value>=until) {
      mesh.visible=false;head=until=0;g.setDrawRange(0,0);
    }
    up.set(0,1,0).applyQuaternion(p.quaternion);
    for(const t of tires)t.rolling=sampleWheel(t);
  }
  return {update,reset,dispose(){mesh.removeFromParent();g.dispose();material.dispose();}};
}
