import {Vector3,Quaternion,MathUtils} from 'three';

const {smoothstep,clamp,lerp}=MathUtils;
const down=new Vector3(0,-1,0),up=new Vector3(0,1,0);

// Signed distance of the lowest point on the posed rider from a support
// plane. Transform the plane once per rigid part. Using bounding boxes here
// makes a round crash helmet wobble from corner to corner as it rolls.
function clearance(parts,point,n){
  let lowest=Infinity;
  for(const part of parts){
    const m=part.matrixWorld.elements;
    const x=m[0]*n.x+m[1]*n.y+m[2]*n.z;
    const y=m[4]*n.x+m[5]*n.y+m[6]*n.z;
    const z=m[8]*n.x+m[9]*n.y+m[10]*n.z;
    const d=(m[12]-point.x)*n.x+(m[13]-point.y)*n.y+(m[14]-point.z)*n.z;
    const p=part.geometry.attributes.position.array;
    let min=Infinity;
    for(let i=0;i<p.length;i+=3)min=Math.min(min,p[i]*x+p[i+1]*y+p[i+2]*z);
    lowest=Math.min(lowest,min+d);
  }
  return lowest;
}

export function createTumble({player,bori,world,night}) {
  const {visual,rig}=bori,shadow=player.group.userData.rig.shadow;
  const parts=Object.values(rig),origin=new Vector3(),n=new Vector3(),inverse=new Quaternion();
  const sides=['L','R'].map((s,i)=>({sign:i?-1:1,arm:rig['arm'+s],mitt:rig['mitt'+s],
    thigh:rig['thigh'+s],shin:rig['shin'+s],shoe:rig['shoe'+s]}));
  let peak=0,side=1,twist=0,last='',age=0,kick=0;
  return function pose(dt) {
    if(player.mode!=='onFoot'||!player.isStunting){
      peak=age=kick=twist=0;last='';return;
    }
    const {state,stuntTime:t,velocity:v}=player;
    const reduced=night.preferences.reduced;
    const slide=state==='tumble',rise=state==='recovering';
    if(!last||state==='dive' && last!=='dive') {
      age=peak=twist=kick=0;
    }
    age+=dt;
    peak=Math.max(peak,Math.hypot(v.x,v.z));
    if(slide && last!==state) {
      side=player.tumbleSide||1;
      kick=clamp(.25+player.tumbleImpact*.65+peak*.024,.3,1);
    }
    last=state;
    const speed=smoothstep(peak,7.5,15);
    const reach=smoothstep(age,0,.17);
    const contact=slide?smoothstep(t,0,.17):+rise;
    const getUp=rise?smoothstep(t,.015,.465):0;
    const push=rise?Math.sin(getUp*Math.PI):0;
    const prone=reach*(1-getUp);
    const rebound=slide&&!reduced?Math.sin(t*19)*Math.exp(-t*4.6)*kick:0;
    if(slide) {
      // Roll across one shoulder at ordinary dive speed. A fast bail
      // carries enough momentum to roll all the way over the insulated bag.
      const roll=peak>9.5?Math.PI*2*smoothstep(t,.04,.61):0;
      twist=side*(reduced?.16*contact:roll+.76*smoothstep(t,.015,.33)+.45*rebound);
    }
    // Continue from whichever side touched last. Do not unwind a full turn.
    const lean=rise?Math.atan2(Math.sin(twist),Math.cos(twist))*(1-getUp):twist;
    visual.rotation.set(prone*(1.42+.13*contact+.10*rebound)+.2*push,lean,0);
    // The controller's horizontal capsule extends forward from the feet by
    // 1.08 m. Put the middle of the torso over the middle of that segment.
    visual.position.z=.54*prone;
    visual.position.y=lerp(.77,.39,prone)-.19*push;
    rig.jacket.rotation.set(.12*prone+.23*push,-.13*lean*.08,.02*prone);
    rig.helmet.rotation.set(-.34*prone+.2*rebound+.09*push,side*.19*prone*contact,.09*rebound);
    rig.case.rotation.x=-.06*prone-.15*rebound;
    rig.eyes.scale.y=1-.9*clamp(2*Math.abs(rebound),0,1);
    for(const {sign,arm,mitt,thigh,shin,shoe} of sides){
      const leading=sign===side;
      const curl=prone*contact;
      arm.rotation.set(-2.63*prone+(leading?1.57:2.22)*curl+.48*rebound*sign-.55*push,
        0,sign*(.1+.51*prone-.39*curl+.18*push));
      mitt.rotation.x=-.26-.73*curl+.27*rebound;
      const fold=prone*(leading?.24:.7)+.36*rebound*sign;
      thigh.rotation.x=-fold*.35-.3*curl-1.12*push;
      shin.rotation.x=fold*.97+.24*curl+1.41*push;
      shoe.rotation.x=.42*prone-.41*push+.12*speed*prone;
    }
    origin.copy(player.position);origin.y+=.49;
    const floor=world.raycast(origin,down,1.18);
    const valid=floor?.face?.normal && Math.abs(floor.face.normal.y)>.6;
    shadow.visible=!!valid;
    if(!valid)return;
    n.copy(floor.face.normal);
    if(n.y<0)n.negate();
    visual.updateWorldMatrix(true,true);
    const gap=clearance(parts,floor.point,n)/n.y;
    const supported=player.grounded||slide||rise;
    const correction=supported?clamp(.009-gap,-.48,.72):Math.max(0,.009-gap);
    // A short bounce follows impact. Never lift the gameplay capsule.
    visual.position.y+=correction+Math.max(0,rebound)*.14;
    if(rise)visual.position.y=lerp(visual.position.y,.77,smoothstep(t,.39,.48));
    n.applyQuaternion(inverse.copy(player.group.quaternion).invert());
    shadow.position.set(0,.014+floor.point.y-player.position.y-visual.position.z*n.z/n.y,visual.position.z);
    shadow.quaternion.setFromUnitVectors(up,n);
    shadow.scale.set(.99,1,.93+prone*1.05);
    shadow.material.opacity=supported?.24:.12;
  };
}
