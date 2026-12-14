import * as THREE from 'three';
import { tossCourt } from './toss-court.js';

// A final pose pass after the courier and native gear have updated. The
// render rig reaches for the moving props. Their physics never follows it.
export function createGearPose({player,bori,gear,activities,night,camera}) {
  const {rig}=bori,{jacket}=rig,{umbrella,tow}=gear;
  const arms=[rig.armL,rig.armR],mitts=[rig.mittL,rig.mittR];
  const point=new THREE.Vector3(),from=new THREE.Vector3(),offset=new THREE.Vector3();
  const direction=new THREE.Vector3(),rest=new THREE.Vector3(),turn=new THREE.Quaternion();
  const crate=new THREE.Matrix4(),inverse=new THREE.Matrix4();
  const {size,handle}=activities.placements[0];
  const box=new THREE.Box3(new THREE.Vector3(-size.x/2,size.y*.56,-size.z/2),
    new THREE.Vector3(size.x/2,size.y*.87,size.z/2));
  const court=tossCourt({activities,player,camera});
  const {clamp,damp,smoothstep}=THREE.MathUtils;
  let carrying=false,bowling=false,wind=0,follow=0,thrown=0;

  // The glove centre is 227 mm beyond its wrist, 32 mm in front. Lengthen
  // the puffy sleeve as needed, counter-scaling the glove at the cuff.
  function grip(i,target) {
    const arm=arms[i],mitt=mitts[i];
    direction.copy(target);
    jacket.worldToLocal(direction).sub(arm.position);
    const distance=direction.length();
    const weight=1-smoothstep(distance,.83,1.21);
    if(!weight || distance<.08)return;
    const length=clamp(Math.sqrt(distance*distance-.032**2)-.227,.15,.62);
    rest.set(0,-length-.227,.032).normalize();
    turn.setFromUnitVectors(rest,direction.normalize());
    arm.quaternion.slerp(turn,weight);
    arm.scale.y=1+(length/.201-1)*weight;
    mitt.rotation.x*=1-weight;
    mitt.scale.y=1/arm.scale.y;
  }

  function carry(first) {
    activities.world.getRenderMatrix(handle,crate);
    inverse.copy(crate).invert();
    for(let i=first;i<2;i++) {
      arms[i].getWorldPosition(from);
      point.copy(from).applyMatrix4(inverse).clamp(box.min,box.max).applyMatrix4(crate);
      point.lerp(from,Math.min(1,.058/Math.max(.01,point.distanceTo(from))));
      grip(i,point);
    }
  }

  function reel(first,attached) {
    const {model,rope}=tow;
    // Clear the chin, seat the crank in the left glove and brace the other
    // hand on the reel foot. If gliding, the right hand supports it alone.
    model.position.set(first?-.17:0,.783,.514);
    player.group.localToWorld(model.position);
    if(!first)grip(0,model.localToWorld(point.set(.28,.30,-.105)));
    grip(1,model.localToWorld(point.set(-.207,.10,-.02)));
    if(!attached)return;
    // Only the rendered first segment starts at the brass fairlead. The
    // winch still uses its own native anchor, length and tension limits.
    const a=rope.geometry.attributes.position;
    model.localToWorld(point.set(0,.16,.21));
    offset.subVectors(point,from.fromBufferAttribute(a,0));
    for(let j=0;j<a.count;j++) {
      point.fromBufferAttribute(a,j).addScaledVector(offset,1-j/(a.count-1));
      a.setXYZ(j,point.x,point.y,point.z);
    }
    a.needsUpdate=true;
  }

  return function update(dt,lane) {
    const reduced=night.preferences.reduced;
    court(reduced);
    for(let i=0;i<2;i++)arms[i].scale.y=mitts[i].scale.y=1;
    if(player.mode!=='onFoot'||player.isStunting) {
      carrying=bowling=false;wind=follow=thrown=0;
      return;
    }
    const held=player.heldProp===handle;
    const rolling=lane.inBox && lane.state==='rolling';
    if(rolling && !bowling && !reduced)follow=1;
    if(carrying && !held && !reduced && activities.snapshot().shotActive)thrown=1;
    carrying=held;bowling=rolling;
    wind=reduced ? +lane.aiming : damp(wind,lane.aiming?1:0,14,dt);
    follow=reduced?0:Math.max(0,follow-dt*2.1);
    thrown=reduced?0:Math.max(0,thrown-dt*3);
    if(wind>.001 || follow || thrown) {
      const swing=smoothstep(follow,0,.86),draw=wind*(1-swing);
      jacket.rotation.y+=.28*draw-.31*swing;
      jacket.rotation.x+=.22*draw+.23*swing+.16*thrown;
      rig.helmet.rotation.x-=.12*draw+.20*swing;
      arms[1].rotation.x+=1.22*draw-2.04*swing-1.29*thrown;
      arms[0].rotation.x-=.82*draw+1.29*thrown;
      arms[0].rotation.z+=.56*(draw+swing)+.3*thrown;
      arms[1].rotation.z-=.3*(draw+thrown);
    }
    const first=+umbrella.open;
    if(first) {
      const mount=umbrella.mount;
      mount.position.set(.572-.77*bori.visual.rotation.z,1.235,.212);
      grip(0,mount.localToWorld(point.set(0,.164,0)));
    }
    if(held)carry(first);
    if(!tow.model?.visible)return;
    const attached=tow.rope.visible;
    if(attached && tow.snapshot().source==='truck')return;
    if(held || (!attached && (first || lane.inBox)))tow.model.visible=false;
    else reel(first,attached);
  };
}
