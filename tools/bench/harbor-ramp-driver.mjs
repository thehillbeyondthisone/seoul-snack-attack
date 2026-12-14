// Shared native truck probe. One initial pose; no impulses or pose corrections.
export function driveHarborRamp({physics:p,T,layout,mode='jump',targetKmh=40,wet=0,direction=1,onStep}) {
  const dt=1/120,[ox,y,z]=layout.origin,sign=mode==='jump'?1:direction;
  const zz=mode==='jump'?z:layout.bypass.z+(sign>0?-2.8:2.8);
  const start=ox-sign*26,finish=ox+sign*25;
  p.place(new T.Vector3(start,y+.8,zz),sign*Math.PI/2);p.wetness=wet;
  const neutral={throttle:0,brake:0,steer:0,handbrake:false};
  for(let i=0;i<480;i++){p.controls=neutral;p.step(dt);}
  const oldCrash=p.onCrash,impacts=[];p.onCrash=(severity,point)=>impacts.push({severity,point:point.toArray()});
  let air=0,longestAir=0,airRun=0,maxTilt=0,maxY=p.position.y,maxError=0,peakKmh=0,takeoffKmh=null,landed=false,landingX=null,flightPose=null;
  const initial=p.position.clone();let complete=false;
  try {
    for(let i=0;i<16*120;i++) {
      const speed=p.speedKmh,error=(targetKmh-speed)/3.6,look=5+speed/3.6*.4;
      const local=new T.Vector3(p.position.x+sign*look,p.position.y,zz).sub(p.position).applyQuaternion(p.quaternion.clone().invert());
      const angle=Math.atan2(local.x,local.z),lock=T.MathUtils.lerp(p.params.steerLockLow,p.params.steerLockHigh,Math.min(1,speed/3.6/30));
      const steering=Math.atan2(2*2.9521*Math.sin(angle),look);
      p.controls={...neutral,steer:T.MathUtils.clamp(-steering/lock,-1,1),throttle:T.MathUtils.clamp(.14+error*.8,0,1),brake:T.MathUtils.clamp(-error*.7,0,1)};
      p.step(dt);
      const tilt=Math.acos(T.MathUtils.clamp(new T.Vector3(0,1,0).applyQuaternion(p.quaternion).y,-1,1))*180/Math.PI;
      maxTilt=Math.max(maxTilt,tilt);maxError=Math.max(maxError,Math.abs(p.position.z-zz));peakKmh=Math.max(peakKmh,p.speedKmh);
      if(!p.groundedWheels) {
        air+=dt;airRun+=dt;longestAir=Math.max(longestAir,airRun);
        if(takeoffKmh===null)takeoffKmh=p.speedKmh;
        if(p.position.y>maxY){maxY=p.position.y;flightPose={position:p.position.toArray(),quaternion:p.quaternion.toArray()};}
      } else {
        if(airRun>.15&&p.position.x>ox){landed=true;landingX??=p.position.x;}
        airRun=0;
      }
      onStep?.(p,i);
      if((p.position.x-finish)*sign>=0){complete=true;break;}
      if(p.position.y< -1||tilt>60)break;
    }
    return {mode,targetKmh,wet,direction:sign,complete,landed,airSeconds:+air.toFixed(3),longestAir:+longestAir.toFixed(3),maxTilt:+maxTilt.toFixed(2),maxError:+maxError.toFixed(3),maxY:+maxY.toFixed(3),peakKmh:+peakKmh.toFixed(1),takeoffKmh:takeoffKmh===null?null:+takeoffKmh.toFixed(1),landingX,initial:initial.toArray(),final:p.position.toArray(),grounded:p.groundedWheels,impacts,flightPose};
  } finally {p.onCrash=oldCrash;}
}

export function crossHarborApron({physics:p,T,layout,wet=0,enter=true}) {
  const dt=1/120,[x,y,z]=layout.origin,direction=enter?1:-1;
  const from=enter?layout.bypass.z-3:z,to=enter?z:layout.bypass.z-3;
  p.place(new T.Vector3(x-16,y+.8,from),enter?0:Math.PI);p.wetness=wet;
  for(let i=0;i<480;i++){p.controls={throttle:0,brake:0,steer:0,handbrake:false};p.step(dt);}
  const old=p.onCrash,impacts=[];p.onCrash=severity=>impacts.push(severity);
  let maxTilt=0,air=0,complete=false;
  try {
    for(let i=0;i<12*120;i++){
      const error=(12-p.speedKmh)/3.6;
      p.controls={throttle:T.MathUtils.clamp(.13+error*.8,0,1),brake:T.MathUtils.clamp(-error*.7,0,1),steer:0,handbrake:false};p.step(dt);
      maxTilt=Math.max(maxTilt,Math.acos(T.MathUtils.clamp(new T.Vector3(0,1,0).applyQuaternion(p.quaternion).y,-1,1))*180/Math.PI);
      if(!p.groundedWheels)air+=dt;
      if((p.position.z-to)*direction>=0){complete=true;break;}
    }
    return {enter,wet,complete,maxTilt,air,impacts,final:p.position.toArray()};
  } finally {p.onCrash=old;}
}
