import {Vector3,Quaternion,MathUtils} from 'three';

const {damp,clamp,smoothstep,lerp}=MathUtils;
const up=new Vector3(0,1,0);
const shorter=x=>Math.atan2(Math.sin(x),Math.cos(x));

// Ride the roof with the original courier and case. The angular offset is
// local to this ride. Exiting hands the current view back to the foot rig.
export function createOctoRider({player,bori,night,bus,world,camera,foot}){
  let yaw=0,pitch=0,base=0,started=false,request=0,pressed=false;
  const {visual,rig}=bori;
  const eye=new Vector3(),target=new Vector3(),at=new Vector3(),desired=new Vector3();
  const dir=new Vector3();
  const aim=new Vector3(),bendAxis=new Vector3(),reach=new Quaternion();
  const sleeve=-rig.mittL.position.y,forearm=Math.hypot(.227,.032);
  const wristOffset=Math.atan2(.032,.227);
  const sides=[['L',1],['R',-1]];
  // Hold the glove against the top of the red cap on the left armrest.
  // Solve in jacket space so the shoulder can lean while the hand stays put.
  function pressStop(weight){
    const {armL,mittL}=rig;
    aim.set(.554,3.015+.094,-.215).applyQuaternion(bus.quaternion).add(bus.position);
    rig.jacket.worldToLocal(aim).sub(armL.position);
    const bend=Math.acos(clamp((aim.lengthSq()-sleeve**2-forearm**2)/(2*sleeve*forearm),-1,1));
    bendAxis.set(0,-sleeve-forearm*Math.cos(bend),forearm*Math.sin(bend));
    reach.setFromUnitVectors(bendAxis.normalize(),aim.normalize());
    armL.quaternion.slerp(reach,weight);
    // Lift the knuckles clear of the rim on the way in and out.
    mittL.rotation.x=lerp(mittL.rotation.x,wristOffset-bend,weight)-1.24*weight*(1-weight);
  }
  const ready=()=>{
    if(!bus.active)return 0;
    if(bus.phase==='ride')return 1;
    if(bus.phase==='board')return smoothstep(bus.trip.age,.55,.78);
    return bus.phase==='land'?1-smoothstep(bus.trip.age,0,.18):0;
  };
  function pose(dt,beat) {
    if(!bus.active)return;
    if(bus.requested && !pressed)request=.59;
    pressed=!!bus.requested;
    request=Math.max(0,request-dt);
    const t=ready();
    if(t<=0)return;
    const pulse=night.preferences.reduced?0:beat;
    const press=smoothstep(request,0,.29)*(1-smoothstep(request,.39,.59));
    // Perch on the front of the cushion. The knees clear the piping and
    // the soles land on the tread strips at bus height 2.581 m.
    visual.position.y=lerp(visual.position.y,.77,t);
    visual.position.z=lerp(visual.position.z,.202,t);
    visual.rotation.z*=1-t;
    rig.jacket.rotation.set(lerp(rig.jacket.rotation.x,.055+.062*press+.037*pulse,t),
      lerp(rig.jacket.rotation.y,.173*press,t),lerp(rig.jacket.rotation.z,-.11*press,t));
    rig.helmet.rotation.x+=(.12*press-.06)*t;
    for(const [key,s] of sides){
      const thigh=rig['thigh'+key],shin=rig['shin'+key],shoe=rig['shoe'+key];
      const arm=rig['arm'+key],mitt=rig['mitt'+key];
      thigh.rotation.x=lerp(thigh.rotation.x,-1.57,t);
      shin.rotation.x=lerp(shin.rotation.x,.735,t);
      shoe.rotation.x=lerp(shoe.rotation.x,.835,t);
      shoe.rotation.z*=1-t;
      arm.rotation.set(lerp(arm.rotation.x,.185+.015*pulse,t),
        lerp(arm.rotation.y,-s*.25,t),lerp(arm.rotation.z,s*.051,t));
      mitt.rotation.x=lerp(mitt.rotation.x,-1.618,t);
    }
    if(press>0)pressStop(press*t);
    player.group.userData.rig.shadow.visible=false;
  }
  function frame(dt,look){
    if(!bus.active){
      if(started){
        foot.yaw=base+yaw+Math.PI;
        foot.pitch=clamp(pitch+.22,-.15,.65);
        foot.position.copy(camera.position);
        foot.look.copy(at);foot.initialized=true;
        started=false;
      }
      return false;
    }
    if(!started) {
      eye.copy(camera.position);
      at.copy(player.position);at.y+=1.3;
      base=foot.yaw-Math.PI;yaw=pitch=request=0;pressed=false;
      started=true;
    }
    // Respect free look. A fixed world-up horizon keeps steep turns from
    // rolling the passenger's view. Look ahead just enough to read a bend.
    yaw-=look.x*.00235;
    pitch=clamp(pitch+look.y*.0019,-.31,.64);
    const aboard=bus.phase==='call'?0:1;
    const aim=bus.phase==='call'?bus.trip.heading:bus.heading;
    base+=shorter(aim-base)*(1-Math.exp(-dt*(bus.phase==='board'?4.8:9)));
    const h=base+yaw;
    target.copy(player.position).y+=aboard?1.22:1.32;
    const slope=bus.phase==='ride'?bus.pose.forward.y*Math.cos(yaw):0;
    const len=aboard?8.98:4.5;
    const a=pitch+.27-slope;
    desired.set(-Math.sin(h)*Math.cos(a),Math.sin(a),-Math.cos(h)*Math.cos(a));
    desired.multiplyScalar(len).add(target);
    eye.lerp(desired,1-Math.exp(-dt*8.6));
    dir.subVectors(eye,target);
    const range=dir.length();dir.normalize();
    const wall=world.raycast(target,dir,range+.23);
    if(wall)eye.copy(target).addScaledVector(dir,Math.max(.36,wall.distance-.23));
    camera.position.copy(eye);
    if(aboard){
      const bias=clamp(Math.cos(yaw),0,1);
      target.addScaledVector(bus.pose.forward,1.35*bias);
    }
    at.lerp(target,1-Math.exp(-dt*14));
    camera.up.copy(up);camera.lookAt(at);
    camera.fov=damp(camera.fov,aboard?56:61,5,dt);
    camera.updateProjectionMatrix();
    return true;
  }
  return {pose,frame,reset(){started=false;}};
}
