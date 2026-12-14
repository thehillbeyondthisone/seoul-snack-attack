import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const {smoothstep}=THREE.MathUtils;

// Paint a moving pool onto the asphalt triangles. The wake is transparent
// and writes no depth. It follows the pitch and camber around the whole loop.
function seaFoam(world,bus){
  const geometry=new THREE.BufferGeometry();
  const position=new THREE.BufferAttribute(new Float32Array(2304*3),3);
  position.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position',position);
  const uniforms={center:{value:new THREE.Vector3()},forward:{value:new THREE.Vector3()},
    clock:{value:0},dive:{value:0},moving:{value:0},height:{value:0}};
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false,uniforms,
    vertexShader:`
      uniform vec3 center,forward;
      varying vec2 point;
      void main(){
        vec3 d=position-center;
        point=vec2(dot(d.xz,vec2(forward.z,-forward.x)),dot(d,forward));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float clock,dive,moving,height;
      varying vec2 point;
      float hoop(float radius, float r, float w) {
        return 1.-smoothstep(w,w+.024,abs(r-radius));
      }
      void main(){
        vec2 p=point;
        float dark=1.-smoothstep(.26,1.34,length(p/vec2(1.57,3.1)));
        float tail=clamp(-p.y*.22,0.,1.);
        float spin=clock*2.7;
        float a=atan(p.x,p.y+.00001);
        float ripple=.04*sin(8.*a+spin)+.025*cos(14.*a-spin*1.4);
        float spread=1.+.34*tail*moving+.31*dive;
        vec2 uv=p/vec2(1.74*spread,2.91+1.71*tail*moving);
        float r=length(uv)+ripple;
        float water=1.-smoothstep(.94,1.03,r);
        float white=hoop(.96,r,.018)+.64*hoop(1.05,r,.009);
        float rim=hoop(.82+.046*sin(spin),r,.045);
        float inner=hoop(.745,r,.01);
        // Pairs of sliding suckers, drawn in warm pink over the blue ink.
        vec2 tread=vec2(abs(p.x)-1.25,mod(p.y+clock*1.4+.52,1.04)-.52);
        float marks=hoop(.123,length(tread),.023)*water;
        float shimmer=(.48+.42*sin(p.y*7.+spin*3.))*rim;
        vec3 color=mix(vec3(.006,.14,.33),vec3(.02,.84,.83),rim+shimmer*.2);
        color=mix(color,vec3(.61,1.,.87),clamp(white+inner,0.,1.));
        color=mix(color,vec3(1.,.18,.26),marks);
        float shade=dark*(1.-dive)*.8;
        float alpha=max(white,water*.74+shimmer*.34);
        alpha*=1.-.86*smoothstep(1.,4.,height);
        color=mix(color,vec3(.004,.001,.014),shade);
        alpha=max(shade,alpha);
        if(alpha<.02)discard;
        gl_FragColor=vec4(color,min(.95,alpha));
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.Mesh(geometry,mat);
  mesh.name='낙지 발자국 · sea foam';
  mesh.frustumCulled=false;mesh.renderOrder=-2;
  const sphere=new THREE.Sphere(new THREE.Vector3(),6.4);
  const normal=new THREE.Vector3(),p=new THREE.Vector3(),base=new THREE.Vector3(0,-500,0);
  let count=0;
  const sample={
    intersectsBounds:box=>box.intersectsSphere(sphere),
    intersectsTriangle(tri){
      if(!sphere.containsPoint(tri.closestPointToPoint(sphere.center,p)))return;
      if(Math.abs(tri.getNormal(normal).y)<.62 || Math.abs(sphere.center.y-p.y)>1.1)return;
      if(count+3>position.count)throw Error('Octobus footprint overflow');
      tri.a.toArray(position.array,3*count++);tri.b.toArray(position.array,3*count++);tri.c.toArray(position.array,3*count++);
    }
  };
  function update(reduced){
    const {pose,wet}=bus;
    uniforms.center.value.copy(pose.position);
    uniforms.forward.value.copy(pose.forward);
    uniforms.height.value=bus.position.y-pose.position.y;
    uniforms.dive.value=1-wet;
    uniforms.clock.value=reduced?0:bus.clock;
    uniforms.moving.value=bus.speed/11.5;
    if(base.distanceToSquared(pose.position)>.35){
      count=0;base.copy(pose.position);
      sphere.center.copy(base);
      world.bvh.shapecast(sample);
      geometry.setDrawRange(0,count);
      position.clearUpdateRanges();
      position.addUpdateRange(0,3*count);
      position.needsUpdate=true;
    }
  }
  return {mesh,update};
}

export async function createOctoArt({scene,world,manager,baseUrl,night,player},bus){
  const {scene:coach}=await new GLTFLoader(manager).loadAsync(baseUrl+'midnight/midnight-octobus.glb');
  const pool=seaFoam(world,bus);
  coach.name='낙지 막차 · 08';
  scene.add(coach,pool.mesh);
  const arms=[];
  coach.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.name.match(/^octoArm([LR])(\d)$/);
    if(m)arms.push({joint:o,sign:m[1]==='L'?1:-1,phase:+m[2]*1.28+(m[1]==='L'?0:1.64),rest:o.position.y});
    o.receiveShadow=true;
  });
  const cab=coach.getObjectByName('octoCoach'),brake=coach.getObjectByName('octoBrake').material;
  cab.material.emissive.setHex(0x16101a);
  const red=brake.emissiveIntensity;
  coach.visible=pool.mesh.visible=false;
  function update(dt,beat){
    const reduced=night.preferences.reduced;
    const d=bus.pose.position.distanceToSquared(player.activePosition);
    pool.mesh.visible=d<92*92;
    coach.visible=d<165*165 && bus.wet>.03;
    if(pool.mesh.visible)pool.update(reduced);
    if(!coach.visible)return;
    coach.position.copy(bus.position);
    coach.quaternion.copy(bus.quaternion);
    brake.emissiveIntensity=red*(bus.requested || bus.speed<5 ? 2.4 : .44);
    const stride=.11+bus.speed*.009;
    for(const {joint,sign,phase,rest} of arms){
      const t=phase+bus.tide;
      joint.rotation.set(reduced?0:Math.sin(t)*stride,reduced?0:Math.cos(t)*sign*.09,
        reduced?0:sign*(.03*beat+.053*Math.sin(t+.65)));
      const z=joint.position.z;
      joint.position.y=rest+Math.max(0,Math.sign(z)*joint.rotation.x)*(Math.abs(z)>1?.58:.17);
    }
    cab.castShadow=bus.wet>.9 && d<38*38;
  }
  return {coach,pool,update};
}
