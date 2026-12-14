import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {TIGER_SCALE} from './tiger.js';

const {smoothstep}=THREE.MathUtils;
// The mouth origin is the plane tested by the prop simulation. The upper
// and lower halves meet around it only after the last plate has crossed.
export async function createTigerArt({scene,manager,baseUrl},tiger) {
  const {scene:root}=await new GLTFLoader(manager).loadAsync(baseUrl+'midnight/midnight-tiger.glb');
  root.visible=false;
  root.name='떡 하나만 · magpie and tiger';
  const part=name=>root.getObjectByName(name);
  const top=part('upper'),jaw=part('jaw'),mouth=part('mouth');
  const bird=part('magpie'),birdRest=bird.position.y;
  const eyes=[part('eyeL'),part('eyeR')],ears=[part('earL'),part('earR')];
  const tassels=[part('tasselL'),part('tasselR')];
  const material=top.material;
  // The paper spirit glows through its painted surface. Keep the ink black.
  material.fog=false;
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance *= diffuseColor.rgb;');
  };
  const warm=new THREE.Color(.74,.62,.52),hot=new THREE.Color(2.65,.29,.1);
  scene.add(root);
  const focus=new THREE.Vector3(),inverse=new THREE.Quaternion();
  let attention=0,angle=0,rate=0,previous=0,speed=0;
  function frame(camera,cockpit,reduced){
    if(!attention || reduced)return;
    if(cockpit) {
      camera.translateZ(-.315*attention);
      camera.translateX(.09*attention);
      camera.translateY(-.052*attention);
      return;
    }
    focus.copy(tiger.target);focus.y+=2.6;
    focus.sub(camera.position).applyQuaternion(inverse.copy(camera.quaternion).invert());
    // Respect free look, including when the player points away.
    if(focus.z>=0)return;
    const center=1-smoothstep(Math.abs(focus.x/focus.z),.22,.6);
    const pitch=Math.atan2(focus.y,-focus.z);
    camera.rotateX(Math.min(.145,Math.max(0,pitch-.1))*center*attention);
  }
  function update(dt,reduced) {
    const {stage,age,side,timer,lastHit,hits,spicy}=tiger;
    root.visible=!!stage;
    if(!stage){attention=angle=rate=previous=speed=0;return;}
    const response=stage==='chew';
    const smack=1-smoothstep(lastHit,0,.28);
    const enter=smoothstep(age,0,.38),fade=response?smoothstep(timer,1.37,1.83):0;
    const chomp=response?smoothstep(timer,.01,.16):0;
    const swallow=chomp*(1-.13*Math.sin(Math.max(0,timer-.16)*15)**2);
    const h=reduced?0:smack;
    const sneeze=response && hits && !reduced?Math.exp(-((timer-.55)**2)/.02):0;
    const hop=response && hits && !reduced?Math.max(0,Math.sin((timer-.4)*5.6)):0;
    root.position.copy(tiger.target);
    root.rotation.y=Math.atan2(-tiger.normal.x,-tiger.normal.z);
    root.rotation.z=reduced?0:stage==='beg'?-.018*side:response?(hits?.045:-.18)*chomp:0;
    const reveal=reduced?Number(enter>.25 && fade<.65):enter*(1-fade);
    attention=reveal;
    root.scale.setScalar(Math.max(.001,reveal*TIGER_SCALE));
    root.position.y+=reduced?0:fade*7+.48*hop;
    const shut=1-enter+(reduced?chomp:swallow);
    top.position.y=-1.95*shut+.16*h;
    jaw.position.y=1.95*shut-.25*h;
    jaw.position.z=-.3*shut;
    mouth.scale.y=1-.86*shut;
    const blink=1-Math.max(sneeze,h*.56);
    const lateral=side*reveal;
    // A short damped pendulum on each cheek. Clamp the impulse when the
    // animal freezes to catch a throw. Integrate in small substeps.
    if(dt>0) {
      const next=THREE.MathUtils.clamp((lateral-previous)/dt,-10,10);
      rate+=.31*(next-speed);
      previous=lateral;speed=next;
      for(let left=dt;left>0;left-=1/120) {
        const t=Math.min(left,1/120);
        rate+=(-15*Math.sin(angle)-3.5*rate)*t;
        angle=THREE.MathUtils.clamp(angle+rate*t,-.56,.56);
      }
    }
    for(const [i,eye] of eyes.entries()){
      eye.scale.y=Math.max(.018,blink);
      tassels[i].rotation.z=reduced?0:angle+(i?1:-1)*(.1+.29*h);
      ears[i].rotation.z=reduced?0:(i?-1:1)*(.1*Math.sin(4*age)+.41*h+.25*sneeze);
    }
    bird.position.y=birdRest+.62*h+1.3*hop;
    bird.rotation.z=reduced?0:.08*Math.sin(5*age)-.3*hop;
    material.emissive.copy(warm).lerp(hot,(spicy?.58:0)+.4*h);
  }
  return {root,update,frame,get attention(){return attention;}};
}
