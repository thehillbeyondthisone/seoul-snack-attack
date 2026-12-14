import {Vector3,Quaternion} from 'three';

// A one-way contact is deliberate. These paper lanterns are much too
// light to steer a truck. Project onto a fixed length after each impulse.
const length=1.88;
export function makeChimes(site){
  return site.map(({at,k,side,i})=>{
    const anchor=at(2.82,3.34,4.23);
    const tip=anchor.clone();tip.y-=length;
    return {anchor,tip,k,i,side,velocity:new Vector3(),flash:0,cool:0,touching:false};
  });
}

export function chimePhysics(chimes,{player,physics,radio,percussion,camera}){
  const offset=new Vector3(),normal=new Vector3(),local=new Vector3(),inverse=new Quaternion();
  let origin=0,radius=Infinity,style='house',strikes=0,answers=0,age=10;
  const tunes={
    house:[0,2,3,4,5,4,3,2,0],tide:[1,3,4,6,7,6,4,3,1],
    spin:[0,3,1,4,2,5,3,6,4],rush:[5,4,3,1,0,2,3,4,5],
  };
  function close(){
    const {x,z}=player.activePosition;
    return x>-183 && x< -67 && z>450 && z<493;
  }
  function ring(){
    if(!close() || age<.42)return;
    origin=player.activePosition.x;radius=0;age=0;style=radio.style;
  }
  function play(c,power,tape){
    c.cool=.31;c.flash=.48;
    const n=tunes[tape][c.i%9];
    const pan=Math.max(-1,Math.min(1,offset.subVectors(c.tip,player.activePosition)
      .dot(normal.set(1,0,0).applyQuaternion(camera.quaternion))/8));
    percussion.strike(c.side>0?'gim':'tteok',pan,power,c.k%2===0);
    radio.chime(n,0,power*.56);
  }
  function fixed(dt){
    age+=dt;
    if(!close() && age>4 && !chimes.some(c=>c.cool>0 || c.velocity.lengthSq()>.0001))return;
    const next=radius+dt*44;
    const driving=player.isDriving;
    const pos=driving?physics.meshPosition:player.position;
    if(driving)inverse.copy(physics.quaternion).invert();
    for(const c of chimes){
      const {anchor,tip,velocity:v}=c;
      c.flash=Math.max(0,c.flash-dt);c.cool=Math.max(0,c.cool-dt);
      const d=Math.abs(origin-anchor.x);
      if(d>=radius && d<next && d<42){
        v.x+=Math.sign(anchor.x-origin)*2.6;v.z+=c.side*1.45;
        if(!c.cool){
          play(c,.62*(1-d/60),style);answers++;
        }
      }
      local.subVectors(tip,pos);
      if(driving)local.applyQuaternion(inverse);
      // The pocha origin is 2.36 m above the wheels. Contact is with
      // the cab, excluding the loose parcels and decorations above it.
      const hit=driving?Math.abs(local.x+.25)<1.47 && Math.abs(local.z+.19)<2.46 && local.y> -2.46 && local.y<.68
        :Math.hypot(local.x,local.z)<.89 && local.y>-.12 && local.y<2.04;
      if(hit && !c.touching && !c.cool){
        normal.subVectors(tip,pos).setY(0).normalize();
        v.addScaledVector(normal,driving?4.1:2.85);
        if(driving)v.addScaledVector(physics.velocity,.27).clampLength(0,8);
        play(c,1,radio.style);strikes++;
        // A stationary courier should not keep playing the same note.
      }
      if(hit)c.touching=true;
      else if(Math.hypot(anchor.x-pos.x,anchor.z-pos.z)>(driving?3.3:1.31))c.touching=false;
      v.y-=dt*12.5;
      v.multiplyScalar(Math.exp(-1.64*dt));
      tip.addScaledVector(v,dt);
      normal.subVectors(tip,anchor).normalize();
      tip.copy(anchor).addScaledVector(normal,length);
      v.addScaledVector(normal,-normal.dot(v));
    }
    radius=next;
  }
  return {ring,fixed,get wave(){return radius;},get source(){return origin;},
    get status(){return {strikes,answers,style,age};}};
}
