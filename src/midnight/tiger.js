import {Vector3} from 'three';

const Y=new Vector3(0,1,0);
const threshold=1.35;
export const TIGER_SCALE=1.18;
const opening=.38;
export function createTigerTrial({world,physics,player,reduced=()=>false,allowed=()=>true,onAction=()=>{}}) {
  const target=new Vector3(), center=new Vector3(), across=new Vector3();
  const normal=new Vector3(), v=new Vector3(), kick=new Vector3();
  let held=0, age=0, side=0, timer=0, stage='', driving=false, count=0, hits=0;
  let lastHit=10, spicy=false, perfect=false;
  const shots=[];
  function reset() {
    age=held=side=timer=count=hits=0;
    lastHit=10;stage='';spicy=perfect=false;
    shots.length=0;
  }
  function cancel() {
    held=0;
    if(stage==='beg')reset();
  }
  function summon(origin,forward) {
    driving=player.isDriving;
    normal.copy(forward);across.crossVectors(Y,normal);
    // A spirit over an open road, never an extra collision wall. Check both
    // the view and the lane the mouth sweeps before accepting the challenge.
    center.copy(origin).addScaledVector(normal,driving?24:20);
    const floor=world.findGround(center.x,center.z);
    if(!floor || floor.point.y-origin.y>3.5)return;
    center.y=Math.max(origin.y+(driving?3.4:3.8),floor.point.y+4.25);
    for(const offset of [-4,0,4]) {
      v.copy(center).addScaledVector(across,offset).sub(origin);
      const distance=v.length();
      if(world.raycast(origin,v.normalize(),distance))return;
    }
    stage='beg';target.copy(center);
    onAction('beg');
  }
  function wind(dt,origin,forward,captured) {
    if(stage && stage!=='beg')return;
    if(!allowed() || player.isStunting || (player.isDriving?physics.speedKmh>4:player.velocity.length()>1.5) ||
      !captured.some(p=>!p.dish.jar) || (stage && (player.isDriving!==driving || normal.dot(forward)<.88))){
      cancel();return;
    }
    const prior=held;
    held+=dt;
    if(prior<threshold && held>=threshold)summon(origin,forward);
  }
  function release() {
    if(stage!=='beg' || age<opening)return false;
    stage='fly';timer=0;held=0;
    return true;
  }
  // Solve the initial velocity only. Physics, gravity, spins, bouncing
  // dishes and walls then decide what (if anything) crosses the open mouth.
  // The head holds its pose on release. The player times its sideways sway.
  function serve(p,velocity,style,now) {
    if(p.dish.jar || shots.length>=12)return;
    const depth=v.subVectors(center,p.center).dot(normal);
    if(depth<6 || depth>32)return;
    const lateral=v.dot(across);
    const speed={house:19.5,tide:13.5,spin:19,rush:28}[style];
    const duration=depth/speed;
    const gravity=style==='tide'?1.81:9.81;
    const lift=v.y/duration+.5*gravity*duration;
    velocity.copy(normal).multiplyScalar(depth).addScaledVector(across,lateral*.8);
    p.drift=0;
    if(style==='spin'){
      // Curve out from each wing, then curl back in. Sorting spin by the
      // side of the mouth avoids crossing the streams at the first metre.
      const turn=(lateral<0?-1:1)*1.22;
      const half=turn*duration*.5;
      velocity.applyAxisAngle(Y,-half).multiplyScalar(.5*turn/Math.sin(half));
      p.spinRate=turn;p.drift=now+duration;
    } else {
      velocity.divideScalar(duration);
      if(style==='tide')p.drift=now+duration;
    }
    velocity.y=lift;
    shots.push({p,depth,from:p.center.clone()});count++;
  }
  function step(dt,push,burst) {
    if(!stage)return;
    age+=dt;lastHit+=dt;
    if(stage==='beg') {
      side=(reduced()?3.4:4.9)*Math.cos((age-opening)*(reduced()?1.18:1.77));
      target.copy(center).addScaledVector(across,side);
      return;
    }
    timer+=dt;
    if(stage==='chew'){
      if(timer>1.85)reset();
      return;
    }
    for(let i=shots.length-1;i>=0;i--){
      const s=shots[i], {p}=s;
      const depth=v.subVectors(target,p.center).dot(normal);
      if(depth<=0) {
        // Sweep the full 120 Hz step, including express throws at 28 m/s.
        v.lerpVectors(s.from,p.center,s.depth/(s.depth-depth)).sub(target);
        const x=v.dot(across)/(2.8*TIGER_SCALE), y=v.y/(1.8*TIGER_SCALE);
        if(x*x+y*y<=1) {
          hits++;lastHit=0;
          spicy||=p.dish.kind==='tteokbokki-cup';
          p.drift=0;
          // The tiger keeps the filling and sneezes the plate back.
          kick.copy(normal).multiplyScalar(-10.5).addScaledVector(across,4*x);
          kick.y=8+hits%3;
          push(p,kick.sub(p.velocity).clampLength(0,43));
          burst(p.center,p.dish.color);
          onAction('bite',{hits,kind:p.dish.kind,point:p.center});
        }
        shots.splice(i,1);
      } else {s.from.copy(p.center);s.depth=depth;}
    }
    if(timer>2.15 || (!shots.length && timer>.3)){
      stage='chew';timer=0;
      perfect=hits>0 && hits===count;
      onAction('done',{hits,count,perfect,spicy,point:target});
      shots.length=0;
    }
  }
  return {step,wind,release,serve,cancel,reset,target,normal,
    get stage(){return stage;},get hits(){return hits;},get count(){return count;},
    get age(){return age;},get timer(){return timer;},get side(){return side;},
    get lastHit(){return lastHit;},get spicy(){return spicy;},get perfect(){return perfect;},
    get ready(){return stage==='beg' && age>=opening;}};
}
