import {Vector3,Quaternion,MathUtils} from 'three';
import {capsuleSpawnIsClear} from '../world/capsule-collision.js';

const {smoothstep,clamp}=MathUtils;
const PI=Math.PI,up=new Vector3(0,1,0);
const height=.548;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const speedLimit=11.5;
export const OCTO_SEAT=new Vector3(0,2.77,-.5);

// Limit lateral acceleration, looking far enough ahead to brake smoothly
// on the hill. Precompute along the closed arc, including across the seam.
function speedProfile(route){
  const n=Math.ceil(route.length),step=route.length/n;
  const v=new Float32Array(n),a={},b={};
  for(let i=0;i<n;i++){
    const start=route.sample(i*step-2.5,a).forward;
    const end=route.sample(i*step+2.5,b).forward;
    const curvature=start.angleTo(end)/5;
    v[i]=clamp(Math.sqrt(4.4/Math.max(curvature,.001)),3.75,speedLimit);
  }
  for(let i=n+22;i>=0;i--){
    const next=v[(i+1)%n];
    v[i%n]=Math.min(v[i%n],Math.sqrt(next*next+8*step));
  }
  return s=>{
    const t=s/step,i=Math.floor(t);
    return MathUtils.lerp(v[i%n],v[(i+1)%n],t-i);
  };
}

// The last village bus swims through the asphalt. Empty, it sounds and
// dives out of traffic. With a passenger it breaches over a parked truck.
// Its roof seat and virtual stop bell live entirely inside a roaming shift.
export function createLastBus({world,player,physics,night,route,onEvent=()=>{}}){
  const {stops,length}=route;
  const limit=speedProfile(route);
  const wrap=s=>(s%length+length)%length;
  const gap=(a,b)=>wrap(b-a);
  const point=new Vector3(),direction=new Vector3(),seat=new Vector3(),prev=new Vector3();
  const roll=new Quaternion(),xAxis=new Vector3(1,0,0);
  const position=new Vector3(),quaternion=new Quaternion();
  // Begin in the far half of the market so a first departure has room.
  let meter=length*.52,speed=speedLimit,clock=0,tide=0,wait=0,soak=0;
  let departure=null;
  let trip=null,requested=null,next=stops[0],remaining=0,heading=0,wet=0;
  const pose=route.sample(meter);
  function itinerary(){
    remaining=Infinity;
    for(const stop of stops) {
      const d=gap(meter,stop.s);
      if(d<.001 && stop!==requested)continue;
      if(d<remaining){remaining=d;next=stop;}
    }
  }
  function available(){
    if(wait>0 || trip || player.mode!=='onFoot' || player.isStunting || !player.grounded)return null;
    return stops.find(stop=>player.position.distanceToSquared(stop.drop)<3.5**2) || null;
  }
  function screen() {
    route.sample(meter,pose);
    const reduced=night.preferences.reduced;
    const {forward,position:p}=pose;
    heading=Math.atan2(forward.x,forward.z);
    position.copy(p);quaternion.copy(pose.quaternion);
    const d=distance(p,physics.position);
    const nearTruck=1-smoothstep(d,5.8,18);
    if(!trip){
      const nearFoot=player.isDriving?0:1-smoothstep(distance(player.position,p),4.3,8.5);
      const dip=Math.max(nearTruck,nearFoot,soak);
      position.y-=5*dip;
      wet=1-dip;
      if(departure) {
        // On a jump the departing coach is still directly below Bori.
        // Let it submerge over a few frames instead of vanishing.
        const blend=smoothstep(.9-wait,0,.46);
        wet=MathUtils.lerp(departure.wet,wet,blend);
        position.y=MathUtils.lerp(departure.y,position.y,blend);
        if(blend===1)departure=null;
      }
      if(!reduced && dip>0){
        const approach=direction.subVectors(physics.position,p).dot(forward);
        roll.setFromAxisAngle(xAxis,clamp(approach*.033,-.25,.25)*Math.sin(PI*dip));
        quaternion.multiply(roll);
      }
    }else{
      // Don't occupy the truck even if it is parked directly in a stop.
      position.y+=nearTruck*5.05;
      const phase=trip.phase;
      const depth=phase==='call'?1-smoothstep(trip.age,.44,1.32):0;
      wet=1-depth;
      position.y-=depth*6;
    }
    const sway=reduced?0:Math.sin(tide)*(.026+.056*speed/speedLimit);
    position.y+=.19+sway;
    seat.copy(OCTO_SEAT).addScaledVector(up,-height).applyQuaternion(quaternion).add(position);
  }
  function board(stop){
    if(!stop || stop!==available())return false;
    trip={phase:'call',stop,age:0,start:player.position.clone(),heading:player.heading,from:wet};
    speed=0;requested=null;
    player.velocity.set(0,0,0);
    player.jumpBuffer=player.coyote=0;
    onEvent('hail',stop);
    return true;
  }
  function request(){
    if(trip?.phase!=='ride' || requested)return false;
    // A ring very close to the stop catches the next one. Announce the
    // actual destination immediately so there's no ambiguity on a bend.
    const braking=speed*speed/18;
    requested=remaining>=braking+.35?next:stops[(stops.indexOf(next)+1)%stops.length];
    onEvent('stop',requested);
    return true;
  }
  function phase(id){
    trip.phase=id;trip.age=0;
    trip.start.copy(player.position);trip.heading=player.heading;
  }
  function landing(stop){
    // Normally this is the painted circle. If the pickup is parked there,
    // try the neighboring clear shoulder before falling back to open road.
    if(distance(stop.drop,physics.position)>4.5)return stop.drop;
    const f=pose.forward;
    for(const delta of [4,-4,6,-6,8,-8]){
      point.copy(stop.drop).addScaledVector(f,delta);
      const hit=world.findGround(point.x,point.z);
      if(!hit || hit.face.normal.y<.75 || Math.abs(hit.point.y-stop.drop.y)>2 ||
          distance(hit.point,physics.position)<4.5)continue;
      if(capsuleSpawnIsClear(world,hit.point,{height:1.72,radius:.32}))return hit.point.clone();
    }
    return null;
  }
  function detach(grounded){
    player.heading=grounded?Math.atan2(pose.position.x-player.position.x,pose.position.z-player.position.z):heading;
    player.group.rotation.set(0,player.heading,0);
    player.group.position.copy(player.position);
    player.grounded=grounded;
    player.velocity.set(0,0,0);
    player.state=grounded?'idle':'jump';
    player.turnRate=0;
    player.jumpBuffer=player.coyote=0;
    trip=requested=null;wait=.9;
    departure={wet,y:position.y};
    // Once Bori is off, the next sweep through the lane must be clear.
    soak=1;
  }
  function leap(){
    if(trip?.phase!=='ride')return false;
    detach(false);
    player.velocity.copy(pose.forward).multiplyScalar(speed*.82);
    player.velocity.y=7.9;
    player.velocity.x-=Math.cos(heading)*2.55;
    player.velocity.z+=Math.sin(heading)*2.55;
    onEvent('leap');
    return true;
  }
  function reset(){
    if(trip)detach(false);
    trip=requested=null;
    wait=0;departure=null;
  }
  function ride(dt){
    const a=trip;
    const p=player.position;
    if(a.phase==='call'){
      // Dive at the old position, then surface at the stop. Never move a
      // visible bus around the loop in a single frame.
      if(a.age<.44){
        wet=a.from*(1-smoothstep(a.age,0,.43));
        position.copy(pose.position).addScaledVector(up,-6*(1-wet));
        return;
      }
      meter=a.stop.s;
      screen();
      if(a.age>=1.33){phase('board');onEvent('open',a.stop);}
      return;
    }
    if(a.phase==='ride'){
      // Brake against the true remaining arc rather than a straight line.
      const dist=requested?gap(meter,requested.s):Infinity;
      speed=Math.min(speed+dt*5.8,limit(meter),Math.sqrt(18*dist));
      const halt=dist<.01 || speed*dt>=dist;
      meter=halt?requested.s:wrap(meter+speed*dt);
      screen();
      p.copy(seat);
      player.heading=heading;
      if(halt){
        speed=0;
        const drop=landing(requested);
        if(!drop){leap();return;}
        phase('land');a.drop=drop;a.stop=requested;
        onEvent('arrive',requested);
      }
      return;
    }
    screen();
    const boarding=a.phase==='board',t=Math.min(1,a.age/(boarding?.78:.83));
    const target=boarding?seat:a.drop;
    const ease=t*t*(3-2*t),turn=heading-a.heading;
    p.lerpVectors(a.start,target,ease);
    p.y+=4*t*(1-t)*(night.preferences.reduced?.73:1.64);
    player.heading=a.heading+Math.atan2(Math.sin(turn),Math.cos(turn))*ease;
    if(t>=1){
      if(boarding){phase('ride');onEvent('board',a.stop);}
      else {detach(true);onEvent('land',a.stop);}
    }
  }
  function fixed(dt){
    clock+=dt;tide+=dt*(2.9+.35*speed);
    wait=Math.max(0,wait-dt);
    if(trip){
      trip.age+=dt;
      prev.copy(player.position);
      ride(dt);
      if(trip){
        player.velocity.subVectors(player.position,prev).divideScalar(dt);
        player.grounded=false;player.state='idle';player.turnRate=0;
        player.group.position.copy(player.position);
        if(trip.phase==='ride')player.group.quaternion.copy(quaternion);
        else player.group.rotation.set(0,player.heading,0);
      }
    }else{
      speed=Math.min(limit(meter),speed+dt*5.8);
      meter=wrap(meter+dt*speed);
      soak=Math.max(0,soak-dt*1.08);
      screen();
    }
    itinerary();
  }
  screen();itinerary();
  return {route,position,quaternion,pose,available,board,request,reset,leap,fixed,
    get active(){return !!trip;},get phase(){return trip?.phase;},get trip(){return trip;},
    get next(){return requested||next;},get requested(){return requested;},
    get remaining(){return requested?gap(meter,requested.s):remaining;},
    get meter(){return meter;},get heading(){return heading;},get speed(){return speed;},
    get clock(){return clock;},get tide(){return tide;},get wet(){return wet;}};
}
