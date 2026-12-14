import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const {damp,clamp,lerp}=THREE.MathUtils;
const limbs=['helmet','eyes','jacket','case','armL','armR','mittL','mittR','thighL','thighR','shinL','shinR','shoeL','shoeR'];

export async function dressCourier({player,manager,baseUrl}) {
  const {scene}=await new GLTFLoader(manager).loadAsync(baseUrl+'midnight/midnight-courier.glb');
  return rigCourier(player,scene);
}

// The Blender rest pose contains rigid joints with world-space pivots.
// Preserve their local offsets as we bind them. One draw per moving part.
export function rigCourier(player,source) {
  const root=player.group, old=root.userData.rig;
  const rig={}, visual=new THREE.Group(), body=new THREE.Group();
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.56,emissive:0x180c1d});
  source.updateMatrixWorld(true);
  for(const id of limbs) {
    const joint=source.getObjectByName(id);
    if (!joint) throw Error('Missing courier joint '+id);
    const geometry=[];
    const origin=joint.getWorldPosition(new THREE.Vector3());
    joint.traverse(o=>{
      if(!o.isMesh)return;
      const g=o.geometry.clone().applyMatrix4(o.matrixWorld).translate(-origin.x,-origin.y,-origin.z);
      const colors=new Float32Array(g.attributes.position.count*3);
      for(let k=0;k<colors.length;k+=3)o.material.color.toArray(colors,k);
      g.setAttribute('color',new THREE.BufferAttribute(colors,3));
      geometry.push(g);
    });
    const part=rig[id]=new THREE.Mesh(mergeGeometries(geometry),material);
    part.name=id; part.position.copy(origin);
    part.castShadow=true;
    body.add(part);
    geometry.forEach(g=>g.dispose());
  }
  source.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
  rig.helmet.attach(rig.eyes);
  for(const s of ['L','R']) {
    rig['arm'+s].attach(rig['mitt'+s]);
    rig['thigh'+s].attach(rig['shin'+s]);
    rig['shin'+s].attach(rig['shoe'+s]);
    rig.jacket.attach(rig['arm'+s]);
  }
  rig.jacket.attach(rig.helmet);rig.jacket.attach(rig.case);
  old.visual.removeFromParent();
  old.visual.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
  visual.add(body);
  const center=.77;
  body.position.y=-center;
  visual.position.y=center;
  root.add(visual);
  let clock=0,phase=0,air=0,weight=0,roll=0,land=0,wasGrounded=true,beat=0,gear=null;
  let carry=0,glide=0,ring=0,kick=0;
  function animate(dt,state) {
    const {speed,grounded,turn}=state;
    const running=state.state==='sprint';
    clock+=dt;
    phase+=dt*clamp(speed*3.4,4.8,15.4);
    const walk=clamp(speed/3.3,0,1);
    if (grounded && !wasGrounded) land=1;
    wasGrounded=grounded;
    land*=Math.exp(-dt*11);
    air=damp(air,grounded?0:1,14,dt);
    weight=damp(weight,grounded?walk:0,14,dt);
    roll=damp(roll,clamp(-turn*.052,-.17,.17),9,dt);
    carry=damp(carry,player.heldProp!=null?1:0,12,dt);
    glide=damp(glide,gear?.umbrella.open?1:0,16,dt);
    ring*=Math.exp(-dt*6);
    kick*=Math.exp(-dt*8);
    const idle=Math.sin(clock*3.3)*.012*(1-weight);
    const down=Math.abs(Math.sin(phase));
    const bob=(.042*down-.034)*weight;
    // Tumble and stance are fitted to the terrain after this base pose.
    visual.position.set(0,center+idle+bob-.082*land+beat*.017,0);
    visual.rotation.set(0,0,roll);
    rig.jacket.rotation.set(.13*weight+(.06*running)-kick*.28,
      .14*Math.cos(phase)*weight-.13*ring,Math.sin(phase)*.047*weight);
    rig.helmet.rotation.set(-rig.jacket.rotation.x*.68 + .035*Math.sin(clock*3)+beat*.06-.21*glide,
      .24*Math.sin(clock*1.22)*(1-weight) - roll*.45, -roll*.35+.075*Math.sin(clock*2.31));
    rig.eyes.scale.y=.06+.94*clamp(Math.abs(clock%3.12-1.08)*14,0,1);
    rig.case.rotation.x=-.06*weight*down-.13*land;
    for(const [s,sign] of [['L',1],['R',-1]]) {
      const thigh=rig['thigh'+s], shin=rig['shin'+s], shoe=rig['shoe'+s], arm=rig['arm'+s], mitt=rig['mitt'+s];
      const swing=sign*Math.sin(phase)*weight, fold=Math.max(0,sign*Math.cos(phase))*weight;
      const bent=land*.85+fold*(running?1.15:.72)+air*(sign>0?.83:.52);
      thigh.rotation.x=-swing*(running?.77:.58)-bent*.5+air*sign*.23;
      shin.rotation.x=bent+.025;
      shoe.rotation.x=clamp(-thigh.rotation.x-bent,-.62,.6);
      const reach=sign>0?Math.max(glide,ring*.55):0;
      const walking=swing*(running?.78:.44)+.13-air*.29;
      arm.rotation.set(lerp(lerp(walking,-1.03,carry),-2.63,reach),0,
        sign*(.088+.61*air*(1-reach)-.23*carry));
      mitt.rotation.x=-.32-weight*(running?.73:.21)-carry*.55-.27*reach-.49*ring;
    }
    const shadow=old.shadow;
    shadow.material.opacity=grounded?.34:.115;
    shadow.position.z=0;
    shadow.scale.setScalar(grounded?.95:.62);
    shadow.visible=grounded;
  }
  root.userData.rig={visual:body,shadow:old.shadow,animate};
  return {rig,visual,get phase(){return phase;},update(nextBeat,nextGear) {beat=nextBeat;gear=nextGear;},
    cheer(){ring=1;kick=1;}};
}
