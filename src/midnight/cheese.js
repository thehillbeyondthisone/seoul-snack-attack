import {Vector3,MathUtils} from 'three';

const cap=5;
const {clamp}=MathUtils;

// Cheese stretches but cannot push. Each link applies an equal and opposite
// impulse to the two dishes through PropWorld. Bori's reel supplies the
// first link's pull and a little side bias to keep the chain out of the cab.
export function cheesePull({player,physics,active,forward,left,push,stick}) {
  const anchor=new Vector3(),v=new Vector3(),dir=new Vector3(),delta=new Vector3(),force=new Vector3();
  const aim=new Vector3(),axis=new Vector3(),near=new Vector3();
  const links=[],points=[];
  let side=1,driving=false,wait=false,cooldown=0,stretch=0;
  function attachPoint(){
    if(driving) {
      anchor.set(-.25+side*.96,-1.49,-2.44).applyQuaternion(physics.quaternion).add(physics.meshPosition);
      v.copy(physics.velocity);
    }else{
      anchor.copy(player.position).addScaledVector(forward,-.43).addScaledVector(left,side*.17);
      anchor.y+=.91;v.copy(player.velocity);
    }
  }
  // The solver uses a stable anchor. For the exposed case follow its
  // animated clasp, including Bori's lean, breathing and dive animation.
  function pose(bag) {
    if(bag && !driving && links.length)bag.localToWorld(anchor.set(side*.208,.081,-.33));
  }
  function add(p,index){
    links.splice(index,0,p);points.splice(index+1,0,p.center);
    p.drift=0;cooldown=.22;stick(p,links.length);
  }
  function start(captured) {
    if(links.length||!captured.length)return false;
    driving=player.isDriving;
    const pos=driving?physics.position:player.position;
    let best,distance=Infinity;
    for(const p of captured){
      if(p.due)continue;
      let d=delta.subVectors(p.center,pos).lengthSq();
      if(d>24**2)continue;
      if(!driving){
        // Avoid drawing a strand straight over the helmet when there
        // is also a dish beside us or behind the pack.
        const forwardOfBag=delta.dot(forward)+.43;
        if(forwardOfBag>0)d+=10*Math.max(0,1-Math.abs(delta.dot(left)))+Math.max(0,delta.y-1.8)*3;
      }
      if(d<distance){best=p;distance=d;}
    }
    if(!best)return false;
    side=delta.subVectors(best.center,pos).dot(left)<0?-1:1;
    attachPoint();points.push(anchor);
    add(best,0);wait=true;
    return true;
  }
  function clear(){
    links.length=points.length=0;
    stretch=cooldown=0;wait=false;
  }
  function collect(){
    // Pick up what the moving cheese actually brushes. Use the whole strand,
    // not a radius around the player. Inserting into that segment preserves
    // the order when a long train doubles back across itself.
    for(let i=links.length-1;i>=0;i--){
      const a=points[i],b=points[i+1];
      axis.subVectors(b,a);
      const len=axis.lengthSq();
      if(len<.01)continue;
      for(const p of active){
        if(p.due||links.includes(p))continue;
        const t=delta.subVectors(p.center,a).dot(axis)/len;
        if(t<0)continue;
        near.copy(a).addScaledVector(axis,Math.min(1,t));
        const reach=p.dish.size.x*.5+(t>=1?links[i].dish.size.x*.5+.3:.55);
        if(near.distanceToSquared(p.center)>reach**2)continue;
        add(p,t>=1?i+1:i);
        return;
      }
    }
  }
  function step(dt,time) {
    if(!links.length)return;
    if(driving!==player.isDriving||!driving && player.mode!=='onFoot'){clear();return;}
    attachPoint();cooldown-=dt;
    stretch=0;
    for(let i=0;i<links.length;i++){
      const p=links[i],lead=links[i-1],mass=p.dish.mass;
      const dist=dir.subVectors(points[i],p.center).length();
      if(dist>26 || anchor.distanceToSquared(p.center)>34**2 || p.due){
        links.length=i;points.length=i?i+1:0;
        if(!i)clear();
        return;
      }
      p.touched=time;p.cooldown=time+.33;
      dir.divideScalar(Math.max(.01,dist));
      const slack=lead?3.55:driving?4.25:3.5;
      const strain=Math.max(0,dist-slack);
      stretch=Math.max(stretch,clamp(strain/4.5,0,1));
      const closing=delta.subVectors(p.velocity,lead?lead.velocity:v).dot(dir);
      const tug=strain>0?clamp(68*strain-12*closing,0,122):0;
      force.copy(dir).multiplyScalar(tug*dt);
      push(p,delta.copy(force));
      if(lead)push(lead,delta.copy(force).multiplyScalar(-mass/lead.dish.mass));
      // The first plate sweeps around the corner of the truck. The others
      // retain their own lateral velocity through each turn and impact.
      if(!lead){
        aim.copy(anchor).addScaledVector(left,side*(driving?3.25:2.5)).addScaledVector(forward,driving?-2.4:-1.8);
        aim.y+=.54;
        force.subVectors(aim,p.center).multiplyScalar(3.6).clampLength(0,13).add(v).sub(p.velocity)
          .multiplyScalar(3.2).clampLength(0,49);
      }else force.subVectors(v,p.velocity).multiplyScalar(.48).clampLength(0,12);
      force.y+=8.1;
      push(p,force.multiplyScalar(dt));
    }
    if(links.length<cap && cooldown<=0 && v.lengthSq()>1.1)collect();
  }
  return {start,clear,step,pose,links,points,get side(){return side;},get stretch(){return stretch;},
    get held(){return wait;},arm(){wait=false;}};
}
