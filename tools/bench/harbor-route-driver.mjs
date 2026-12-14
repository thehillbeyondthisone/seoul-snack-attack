// Scripted physics driver shared by road-only and complete-scene checks.
export function driveHarborCircuit({physics:p,T,coast,lane,spec,wet,direction}) {
  const point=q=>new T.Vector3(q[0],q[2]+.055,q[1]);
  const points=lane.points.map(point);let ci=(lane.end+1)%coast.length;
  while(ci!==lane.start){points.push(point(coast[ci]));ci=(ci+1)%coast.length;}
  if(direction<0)points.reverse();
  // Initial setup only; every subsequent pose is native vehicle integration.
  const start=6,a=points[start],b=points[start+1];p.place(a.clone().add(new T.Vector3(0,.8,0)),Math.atan2(b.x-a.x,b.z-a.z));p.wetness=wet;
  const neutral={throttle:0,brake:0,steer:0,handbrake:false},dt=1/120;
  for(let i=0;i<480;i++){p.controls=neutral;p.step(dt);}
  let previous=start,progress=0,travel=0,last=p.position.clone(),maxError=0,maxTilt=0,airTime=0,peak=0;
  for(let i=0;i<100*120&&progress<points.length;i++){
    let nearest=0,best=Infinity;
    for(let j=0;j<points.length;j++){const d=Math.hypot(p.position.x-points[j].x,p.position.z-points[j].z);if(d<best){best=d;nearest=j;}}
    let delta=nearest-previous;if(delta>points.length/2)delta-=points.length;if(delta< -points.length/2)delta+=points.length;
    progress+=delta;previous=nearest;
    const speed=Math.hypot(p.velocity.x,p.velocity.z),look=5+speed*.42;let j=nearest,walk=0;
    while(walk<look){const k=(j+1)%points.length;walk+=points[j].distanceTo(points[k]);j=k;}
    const local=points[j].clone().sub(p.position).applyQuaternion(p.quaternion.clone().invert()),angle=Math.atan2(local.x,local.z);
    const steering=Math.atan2(2*spec.wheelbase*Math.sin(angle),look),lock=T.MathUtils.lerp(p.params.steerLockLow,p.params.steerLockHigh,Math.min(1,speed/30));
    // Slow before the 90-degree joins; the service roads are a deliberate turn.
    let scan=0,k=nearest,turnAhead=0;
    const initial=points[(k+1)%points.length].clone().sub(points[k]).setY(0).normalize();
    while(scan<10+speed*1.5){
      const next=(k+1)%points.length,dir=points[next].clone().sub(points[k]).setY(0).normalize();
      turnAhead=Math.max(turnAhead,Math.acos(T.MathUtils.clamp(dir.dot(initial),-1,1)));
      scan+=points[k].distanceTo(points[next]);k=next;
    }
    const target=turnAhead>.55||Math.abs(angle)>.45?18:lane.targetKmh,error=target/3.6-speed;
    p.controls={...neutral,steer:T.MathUtils.clamp(-steering/lock,-1,1),throttle:T.MathUtils.clamp(.13+error*.7,0,1),brake:T.MathUtils.clamp(-error*.6,0,1)};p.step(dt);
    travel+=p.position.distanceTo(last);last.copy(p.position);maxError=Math.max(maxError,best);peak=Math.max(peak,p.speedKmh);
    maxTilt=Math.max(maxTilt,Math.acos(T.MathUtils.clamp(new T.Vector3(0,1,0).applyQuaternion(p.quaternion).y,-1,1))*180/Math.PI);
    if(!p.groundedWheels)airTime+=dt;
    if(p.position.y< -2)break;
  }
  const report={lane:lane.id,wet,direction,complete:progress>=points.length,metres:+travel.toFixed(1),maxError:+maxError.toFixed(2),maxTilt:+maxTilt.toFixed(2),airSeconds:+airTime.toFixed(2),peakKmh:+peak.toFixed(1)};
  return report;
}
