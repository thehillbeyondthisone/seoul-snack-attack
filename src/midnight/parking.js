// A static handbrake on the two sloping forecourts. A moving truck still
// coasts under the normal suspension solver. Any drive request, jump or
// substantial external impulse wakes it, including on the first tick back.
export function createParking(physics,drive) {
  const p=physics, rest=p.position.clone(), attitude=p.quaternion.clone();
  let held=false;
  function lock() {
    held=true;
    rest.copy(p.position);
    attitude.copy(p.quaternion);
    p.velocity.set(0,0,0);
    p.angularVelocity.set(0,0,0);
    p.forwardSpeed=0;
  }
  function settle(dt) {
    held=false;
    drive.reset();
    p.controls={throttle:0,brake:0,steer:0,handbrake:true};
    for(let i=0;i<140;i++) p.step(dt);
    if(p.groundedWheels>=3 && Math.abs(p.velocity.y)<.5 && p.angularVelocity.lengthSq()<.1)lock();
  }
  function step(dt,raw,driving,jumping) {
    p.controls=drive.step(dt,raw);
    if(raw.throttle || raw.brake || jumping) held=false;
    else if(held) {
      // A flying milk bottle can nudge the stationary van. Static friction
      // absorbs these small kicks, or the truck rolls 100 m down the hill
      // while the player is still aiming the very next plate.
      held=rest.equals(p.position) && attitude.equals(p.quaternion) &&
        p.velocity.lengthSq()<.45**2 && p.angularVelocity.lengthSq()<.16**2;
      if(held) {p.velocity.set(0,0,0);p.angularVelocity.set(0,0,0);}
    } else if(raw.handbrake && p.speedKmh<2 && p.angularVelocity.lengthSq()<.02 &&
      p.groundedWheels>=(driving?3:2))lock();
    if(!held)p.step(dt);
    else {
      // Match the native zero-speed rack without advancing the suspension.
      const target=-p.controls.steer*p.params.steerLockLow;
      p.steerAngle+=(target-p.steerAngle)*Math.min(1,dt*p.params.steerResponse);
    }
  }
  return {settle,step,get held(){return held;}};
}
