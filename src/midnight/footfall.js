import * as THREE from 'three';

const {clamp,damp,smoothstep,lerp}=THREE.MathUtils;
const up=new THREE.Vector3(0,1,0), down=new THREE.Vector3(0,-1,0);

// Soften the original projected disc. Vertex alpha interpolates from its
// central vertex to the rim. No extra objects, atlas, draws or lights.
function soften(shadow) {
  const p=shadow.geometry.attributes.position;
  const colors=new Float32Array(p.count*4).fill(1);
  for(let i=0;i<p.count;i++)if(Math.hypot(p.getX(i),p.getZ(i))>.01)colors[4*i+3]=0;
  shadow.geometry.setAttribute('color',new THREE.BufferAttribute(colors,4));
  shadow.material.vertexColors=true;
  shadow.material.needsUpdate=true;
}

// Bori's legs are three rigid meshes with authored hip, knee and ankle
// pivots. Pose those hinges only after the courier's own animation. Keep
// the same phase as the sleeves and foley, even through a jump or a dive.
export function createFootfall({player,bori,world,night}) {
  const {visual,rig}=bori, {shadow}=player.group.userData.rig;
  const center=-rig.jacket.parent.position.y;
  const top=-rig.shinL.position.y,bottom=-rig.shoeL.position.y;
  const lengthSq=(top+bottom-.003)**2;
  const legs=['L','R'].map((s,offset)=>({
    thigh:rig['thigh'+s],shin:rig['shin'+s],shoe:rig['shoe'+s],offset:1-offset,
    z:0,drop:0,pitch:0,bank:0,ratio:1,
  }));
  const previous=new THREE.Vector3(Infinity,0,0), origin=new THREE.Vector3();
  const normal=new THREE.Vector3(), local=new THREE.Vector3(), slope=new THREE.Vector3();
  const inverse=new THREE.Quaternion();
  let plane=0,stride=0,planted=false;
  soften(shadow);

  function onApron({center:[x,,z],depth}) {
    const p=player.position;
    return (p.x-x)**2+(p.z-z)**2<depth*depth;
  }

  function support(p) {
    if(!previous.equals(p)) {
      origin.copy(p);origin.y+=.25;
      const hit=world.raycast(origin,down,.49);
      if(!hit || Math.abs(hit.face.normal.y)<.82)return false;
      normal.copy(hit.face.normal);
      if(normal.y<0)normal.negate();
      plane=(hit.point.y-p.y)*normal.y;
      previous.copy(p);
    }
    local.copy(normal).applyQuaternion(inverse.copy(player.group.quaternion).invert());
    shadow.quaternion.setFromUnitVectors(up,local);
    shadow.position.y=.012+plane/normal.y;
    shadow.material.opacity=.57;
    shadow.scale.set(1.13,1,1.28);
    return true;
  }

  return function footfall(dt) {
    // The base animation writes fresh X angles and a new hip pose. Unwind
    // only our cross-slope correction before any handoff to the stunt rig.
    if(planted) {
      for(const leg of legs)if(leg.shoe.rotation.z===leg.bank)leg.shoe.rotation.z=0;
      shadow.quaternion.identity();shadow.position.y=.012;
    }
    const speed=Math.hypot(player.velocity.x,player.velocity.z);
    if(player.mode!=='onFoot' || !player.grounded || player.isStunting ||
       Math.abs(visual.rotation.x)>.035 || !support(player.position)) {
      planted=false;
      return;
    }
    // One step per half cycle. The controller caps cadence at sprint
    // speed, so lengthen the flight phase instead of sliding the stance.
    const step=player.state==='idle'?0:Math.PI*speed/clamp(speed*3.4,4.8,15.4);
    stride=planted ? damp(stride,Math.min(1.2,step),20,dt) : Math.min(1.2,step);
    planted=true;
    const reduced=night.preferences.reduced;
    const strength=Math.min(1,stride/.84), run=smoothstep(stride,.92,1.18);
    const stance=clamp(.625/Math.max(.01,stride),.5,1.04)-run*.04;
    const phase=bori.phase/Math.PI;
    const roll=reduced ? 0 : .025*Math.cos(bori.phase)*strength;
    visual.rotation.z+=roll;
    inverse.copy(player.group.quaternion).multiply(visual.quaternion).invert();
    const probe=step>.05 && (normal.y<.995 || world.districts?.some(onApron));
    let height=visual.position.y-.018-.032*strength;
    for(const leg of legs) {
      const t=(phase+leg.offset)%2;
      const s=clamp(t/stance,0,1), u=Math.max(0,(t-stance)/(2-stance));
      const arc=Math.sin(Math.PI*u);
      const heel=-.18*strength, toe=.55*strength;
      const angle=t<=stance ?
        heel*(1-smoothstep(s,0,.28))+toe*smoothstep(s,.61,1) :
        lerp(toe,heel,smoothstep(u,.19,.8))+.19*arc*strength;
      // Relative to the hip the flat part of stance retreats at ground
      // speed. A Hermite return meets both ends with that same derivative.
      const sweep=t<=stance ? stance*.5-t :
        stance*(smoothstep(u,0,1)-.5)+(2-stance)*u*(1-u)*(u**8-(1-u)**8);
      const lift=arc**1.32*strength*(.134+.051*run);
      // Roll about the actual heel and toe edges. The outsole has a second
      // bevel 25 mm further out, 10 mm above the flat contact patch.
      const edge=angle<0 ? -.099 : .181;
      const sin=Math.sin(angle),cos=Math.cos(angle);
      const sole=.155*cos+edge*sin+Math.max(0,.025*Math.abs(sin)-.01*cos);
      leg.z=stride*sweep-.042*strength+.155*sin+edge*(1-cos);
      const hip=leg.thigh.position;
      // One planted shoe can already be on the next triangle of a steep
      // apron. Probe that ankle near touchdown, ignoring walls and kerbs.
      let floor=plane;
      slope.copy(normal);
      if(probe && lift<.08) {
        local.copy(normal).applyQuaternion(inverse);
        const y=(plane+sole+.002+lift-local.x*hip.x-local.z*leg.z-height*normal.y)/local.y;
        origin.set(hip.x,y,leg.z).applyQuaternion(visual.quaternion)
          .add(visual.position).applyQuaternion(player.group.quaternion).add(player.position);
        origin.y=player.position.y+.32;
        const hit=world.raycast(origin,down,.64);
        if(hit && Math.abs(hit.face.normal.y)>.82) {
          origin.subVectors(hit.point,player.position);
          if(Math.abs(origin.dot(normal)-plane)<.065) {
            slope.copy(hit.face.normal);
            if(slope.y<0)slope.negate();
            floor=origin.dot(slope);
          }
        }
      }
      local.copy(slope).applyQuaternion(inverse);
      leg.pitch=Math.atan2(local.z,local.y)+angle;
      leg.bank=-Math.asin(clamp(local.x,-1,1));
      // Work in the tilted body's coordinates. Both legs share a single
      // pelvis height, limited by whichever leg reaches full extension.
      leg.ratio=slope.y/local.y;
      leg.drop=hip.y-center-(floor+sole+.002+lift-local.x*hip.x-local.z*leg.z)/local.y;
      const reach=Math.sqrt(Math.max(.001,lengthSq-leg.z*leg.z));
      const limit=(reach-leg.drop)/leg.ratio;
      const ease=Math.max(0,1-Math.abs(height-limit)/.048);
      height=Math.min(height,limit)-.012*ease*ease;
    }
    visual.position.y=Math.max(center-.14,height);
    for(const leg of legs) {
      const drop=leg.drop+visual.position.y*leg.ratio;
      const knee=Math.acos(clamp((drop*drop+leg.z*leg.z-top*top-bottom*bottom)/(2*top*bottom),-1,1));
      const hip=Math.atan2(-leg.z,drop)-Math.atan2(bottom*Math.sin(knee),top+bottom*Math.cos(knee));
      leg.thigh.rotation.x=hip;
      leg.shin.rotation.x=knee;
      leg.shoe.rotation.x=leg.pitch-hip-knee;
      leg.shoe.rotation.z=leg.bank;
    }
  };
}
