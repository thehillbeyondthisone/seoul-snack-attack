import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {tapePose} from './lap-tape.js';

// Print the existing shell and tyres onto the same translucent layer. Read
// normalized GLB attributes as floats before applying the source node scales.
// No cabin, courier, props, lights or colliders are cloned for the recording.
function ghostShell(truck) {
  truck.group.updateWorldMatrix(true,true);
  const inverse=truck.group.matrixWorld.clone().invert(), transform=new THREE.Matrix4();
  const parts=[];
  truck.body.parent.traverse(o=>{
    if(!o.isMesh)return;
    const source=o.geometry;
    const g=new THREE.BufferGeometry();
    if(source.index)g.setIndex(new THREE.Uint32BufferAttribute(source.index.array,1));
    for(const key of ['position','normal']){
      const a=source.attributes[key];
      const floats=new THREE.Float32BufferAttribute(new Float32Array(a.count*3),3);
      for(let i=0;i<a.count;i++)floats.setXYZ(i,a.getX(i),a.getY(i),a.getZ(i));
      g.setAttribute(key,floats);
    }
    g.applyMatrix4(transform.multiplyMatrices(inverse,o.matrixWorld));
    parts.push(g);
  });
  const geometry=mergeGeometries(parts);
  for(const g of parts)g.dispose();
  return geometry;
}

export function ghostTruck({scene,truck,camera,physics,night}) {
  let echo;
  const nextP=new THREE.Vector3(),nextQ=new THREE.Quaternion();
  const fade={value:0}, clock={value:0};
  function create() {
    const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,
      uniforms:{fade,clock},
      vertexShader:/* glsl */`
        varying vec3 p, normalV, eye;
        void main(){
          p=position;
          normalV=normalMatrix*normal;
          vec4 v=modelViewMatrix*vec4(position,1.);
          eye=-v.xyz;
          gl_Position=projectionMatrix*v;
        }`,
      fragmentShader:/* glsl */`
        varying vec3 p, normalV, eye;
        uniform float fade,clock;
        void main(){
          float rim=pow(1.-clamp(dot(normalize(normalV),normalize(eye)),0.,1.),2.4);
          float bands=.5+.5*cos(27.*p.y);
          float stripe=1.-smoothstep(.02,.13,abs(p.y+.64));
          float scan=pow(max(0.,cos(1.25*p.y-clock)),28.);
          vec3 ink=mix(vec3(.01,.46,.55),vec3(.38,1.,.89),rim+.48*scan);
          ink=mix(ink,vec3(1.,.74,.16),stripe);
          float a=.23+.13*bands+.4*rim+.23*scan+.34*stripe;
          gl_FragColor=vec4(ink,fade*min(.9,a));
          #include <colorspace_fragment>
        }`});
    echo=new THREE.Mesh(ghostShell(truck),material);
    echo.name='야간 일주 · ghost';
    scene.add(echo);
  }

  function frame(cue,elapsed) {
    if(!cue || elapsed>=cue.length) {
      if(echo)echo.visible=false;
      return;
    }
    if(!echo)create();
    const {smoothstep}=THREE.MathUtils;
    const seam=tapePose(cue,elapsed,echo.position,echo.quaternion,nextP,nextQ);
    const away=echo.position.distanceTo(physics.meshPosition);
    const depth=echo.position.distanceTo(camera.position);
    fade.value=smoothstep(away,.9,5)*smoothstep(depth,4,8)*(1-smoothstep(depth,90,145))*
      smoothstep(Math.min(elapsed,cue.length-elapsed,seam),0,.26);
    echo.visible=fade.value>.005;
    clock.value=night.preferences.reduced?0:elapsed*2;
  }
  return {frame,get mesh(){return echo;}};
}
