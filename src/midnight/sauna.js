import {Vector3,Quaternion,MathUtils} from 'three';
import {FIELD,PLUNGE} from './sauna-site.js';

const {clamp}=MathUtils;
// Offset the first face from the centerline so it clears the roof sign
// even for someone driving straight in on the stripe.
const homes=[[-290,402.6],[-302,385],[-307,414]];
const radius=.99, height=1.14, bellReach=10;
const down=new Vector3(0,-1,0);
const near=(p,q,r)=>(p.x-q.x)**2+(p.z-q.z)**2<=r*r;

// A short rolling game off the route. The bath's lip keeps eggs in play.
// Their mass is negligible next to the van's so impacts transfer one way.
// The permanent bit mask survives replay, even halfway through a new round.
export function eggRoll({world,physics,player,night,onSplash=()=>{},onKnock=()=>{},onReplay=()=>{}}){
  const eggs=homes.map(([x,z],i)=>({
    i,mask:1<<i,home:new Vector3(x,0,z),
    nest:new Vector3(PLUNGE.x-2+(i===1?-1.3:0),0,PLUNGE.z+(i-1)*2.92),
    center:new Vector3(),velocity:new Vector3(),rotation:new Quaternion(),
  }));
  const point=new Vector3(),n=new Vector3(),local=new Vector3(),closest=new Vector3();
  const v=new Vector3(),target=new Vector3(),axis=new Vector3(),turn=new Quaternion(),inv=new Quaternion();
  let replay=false,clock=0,lastSplash=-Infinity;
  function ground(e) {
    point.set(e.center.x,16,e.center.z);
    const hit=world.raycast(point,down,20);
    e.floor=hit.point.y;
    e.normal.copy(hit.face.normal);
    if(e.normal.y<0)e.normal.negate();
  }
  function place(e,cool){
    e.cool=cool;
    e.normal??=new Vector3();
    e.center.copy(cool?e.nest:e.home);
    ground(e);
    e.center.y=e.floor+height;
    e.velocity.set(0,0,0);
    e.rotation.identity();
    e.hit=-Infinity;
    e.dipped=-Infinity;
    e.rolling=false;
  }
  function reset() {
    replay=false;
    lastSplash=-Infinity;
    for(const e of eggs)place(e,!!(night.run.spa&e.mask));
  }
  reset();
  const count=()=>Number(eggs[0].cool)+Number(eggs[1].cool)+Number(eggs[2].cool);
  function pool(){
    return near(player.activePosition,PLUNGE,PLUNGE.radius) && player.activePosition.y<8;
  }
  function closestEgg(){
    const p=player.activePosition;
    let best=null,range=bellReach*bellReach;
    for(const e of eggs){
      if(e.cool)continue;
      const d=e.center.distanceToSquared(p);
      if(d<range){range=d;best=e;}
    }
    return best;
  }
  function knock(e,speed){
    if(clock-e.hit>.23 && speed>1.4){
      e.hit=clock;
      onKnock(e.i,speed);
    }
  }
  function ring(charged){
    if(!near(player.activePosition,FIELD,47))return false;
    if(charged && count()===3 && pool() && clock-lastSplash>2){
      replay=true;
      for(const e of eggs)place(e,false);
      onReplay();
      return true;
    }
    // Short rings push radially for bank shots. One long ring calls the
    // nearest egg towards the pool. The van and other eggs can still block it.
    const e=closestEgg();
    if(!e)return false;
    const p=e.center;
    if(charged)n.set(PLUNGE.x-p.x,0,PLUNGE.z-p.z);
    else n.subVectors(p,player.activePosition).setY(0);
    if(n.lengthSq()<.01)n.set(-1,0,0);
    e.velocity.copy(n.normalize()).multiplyScalar(charged?19:11.7).setY(charged?4:2.4);
    e.rolling=true;
    knock(e,9);
    return true;
  }
  function dip(e){
    e.cool=true;
    e.dipped=lastSplash=clock;
    e.velocity.set(0,0,0);
    const first=!(night.run.spa&e.mask);
    if(first){night.run.spa|=e.mask;night.save();}
    onSplash(e.center,count(),first);
  }
  function reflect(e,limit,axis,mid){
    const d=e.center[axis]-mid;
    if(Math.abs(d)<=limit)return;
    const s=Math.sign(d);
    e.center[axis]=mid+limit*s;
    if(s*e.velocity[axis]>0){
      knock(e,s*e.velocity[axis]);
      e.velocity[axis]*=-.78;
    }
  }
  function bump(e,velocity,overlap,fromTruck){
    const speed=n.dot(velocity)-n.dot(e.velocity);
    e.center.addScaledVector(n,overlap);
    if(speed>.05) {
      e.velocity.addScaledVector(n,Math.min(29,Math.max(4,speed*(fromTruck?1.58:2.45))));
      e.velocity.clampLength(0,30);
      e.velocity.y=Math.max(e.velocity.y,Math.min(5,speed*.43));
      knock(e,speed);
    }
    e.rolling=true;
  }
  function collide(e) {
    const c=e.center,h=physics.params.collisionHalf;
    if(c.distanceToSquared(physics.position)<25){
      local.subVectors(c,physics.position).applyQuaternion(inv);
      closest.set(clamp(local.x,-h.x,h.x),clamp(local.y,-h.y,h.y),clamp(local.z,-h.z,h.z));
      n.subVectors(local,closest);
      const d=n.length();
      if(d<radius){
        // Resolve in the plane, so an egg under a landing truck squirts
        // sideways rather than lodging below the field.
        if(n.x*n.x+n.z*n.z<.00001)n.set(Math.sign(local.x)||1,0,0);
        n.applyQuaternion(physics.quaternion).setY(0).normalize();
        closest.applyQuaternion(physics.quaternion);
        v.crossVectors(physics.angularVelocity,closest).add(physics.velocity);
        bump(e,v,radius-d+.002,true);
      }
    }
    if(!player.isDriving && Math.abs(c.y-player.position.y-.8)<1.54){
      const d=n.subVectors(c,player.position).setY(0).length();
      if(d<radius+.4){
        if(d<.001)n.set(-1,0,0);
        n.normalize();
        bump(e,player.velocity,radius+.4-d+.002,false);
      }
    }
  }
  function pair(a,b){
    const d=n.subVectors(a.center,b.center).length();
    if(d>=radius*2)return;
    if(d<.001)n.set(-1,0,0);
    n.normalize();
    a.center.addScaledVector(n,radius-d*.5);
    b.center.addScaledVector(n,d*.5-radius);
    a.rolling=b.rolling=true;
    const approach=v.subVectors(b.velocity,a.velocity).dot(n);
    if(approach>0){
      knock(a,approach);
      a.velocity.addScaledVector(n,approach*.91);
      b.velocity.addScaledVector(n,-approach*.91);
    }
  }
  function roll(e,dt){
    const v=e.velocity, c=e.center;
    const flat=Math.hypot(v.x,v.z);
    if(flat>.03){
      axis.set(v.z/flat,0,-v.x/flat);
      e.rotation.premultiply(turn.setFromAxisAngle(axis,flat*dt/radius)).normalize();
    }else e.rotation.slerp(turn.identity(),1-Math.exp(-5*dt));
    v.y-=15*dt;
    c.addScaledVector(v,dt);
    reflect(e,FIELD.halfX-radius,'x',FIELD.x);
    reflect(e,FIELD.halfZ-radius,'z',FIELD.z);
    ground(e);
    const gap=c.y-e.floor-height;
    if(gap<0){
      c.y=e.floor+height;
      v.y=v.y<-2?-v.y*.38:0;
      // Rolling friction beats the slight grade even in rain, so the
      // unattended eggs stay put between visits.
      v.x+=6.8*dt*e.normal.x;
      v.z+=6.8*dt*e.normal.z;
      const speed=Math.hypot(v.x,v.z);
      const loss=(night.preferences.wet?1.38:1.8)+.27*speed;
      const keep=Math.max(0,1-dt*loss/Math.max(.0001,speed));
      v.x*=keep;v.z*=keep;
      if(!keep && v.y<.001 && Math.abs(e.rotation.w)>.99999){
        e.rotation.identity();e.rolling=false;
      }
    }
    if(near(c,PLUNGE,PLUNGE.radius) && gap<.54)dip(e);
  }
  function fixed(dt) {
    if(!near(player.activePosition,FIELD,86) && !near(physics.position,FIELD,86))return;
    clock+=dt;
    inv.copy(physics.quaternion).invert();
    for(const e of eggs) {
      if(e.cool){
        if(clock-e.dipped<2.5){
          e.center.lerp(e.nest,1-Math.exp(-4.6*dt));
          ground(e);
          e.center.y=e.floor+height;
          e.rotation.slerp(turn.identity(),1-Math.exp(-6*dt));
        }
        continue;
      }
      collide(e);
      for(let i=0;i<e.i;i++)if(!eggs[i].cool)pair(e,eggs[i]);
    }
    for(const e of eggs)if(!e.cool && e.rolling)roll(e,dt);
    if(replay && !near(player.activePosition,FIELD,68))reset();
  }
  return {eggs,ring,fixed,reset,closestEgg,
    get inField(){return near(player.activePosition,FIELD,36) && player.activePosition.y<12;},
    get replay(){return replay;},get time(){return clock;},get count(){return count();},
    get complete(){return night.run.spa===7;},get canReplay(){return count()===3 && pool() && clock-lastSplash>2;}};
}
