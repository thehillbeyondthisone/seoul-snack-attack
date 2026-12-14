import { resolveCapsule } from '../world/capsule-collision.js';
import { districtFrame } from '../world/rural-valley.js';

// The upright capsule pushes away from a slope. The ground snap then puts its
// feet back on the triangle, so even a stationary courier slides a little each
// tick. Give the two paved shopping courts static friction at rest.
export function createFootRest(player) {
  const {position,velocity,city} = player;
  const last = position.clone(), lastV = velocity.clone();
  const trial = position.clone(), trialV = velocity.clone();
  let quiet = 0, cachedStep = 0;
  let tracked, walking;

  function supported() {
    return player.mode === 'onFoot' && player.grounded && !player.isStunting &&
      !player.locomotionModifiers && !player.jumpBuffer;
  }
  function onApron(d) {
    const {along,offset} = districtFrame(d,position.x,position.z);
    return Math.abs(along) <= d.halfLength && offset >= 2 && offset <= d.depth;
  }
  function floorOnly(dt) {
    // Replay just the native zero-input brake and gravity against the static
    // BVH. A truck pushing into the capsule, a reset, a new controller profile
    // or any other discrepancy leaves the original motion completely intact.
    // Cache the prediction only while the starting pose and step stay exactly
    // the same. The actual controller still runs and must match every tick.
    if (cachedStep !== dt) {
      cachedStep = 0;
      const damping = Math.exp(-11.5 * dt);
      trialV.set(lastV.x * damping, lastV.y - 19.5 * dt, lastV.z * damping);
      trial.copy(last).addScaledVector(trialV,dt);
      const hit = resolveCapsule(city,trial,trialV);
      const slope = Math.abs(hit.ground?.face?.normal.y ?? 0);
      if (!hit.grounded || slope < .89 || slope >= 1 - 1e-10) return false;
      if (lastV.lengthSq() === 0) cachedStep = dt;
    }
    return trial.distanceToSquared(position) < 1e-16 && trialV.distanceToSquared(velocity) < 1e-16;
  }

  return function stepCourier(dt,input,forward) {
    if (!supported() || !city.districts.some(onApron)) {
      quiet = cachedStep = 0;
      return player.updateFixed(dt,input,forward);
    }
    // Observe the same sample the controller reads, including tiny analog
    // corrections. Never probe or consume a jump, grab or other edge here.
    if (!tracked || Object.getPrototypeOf(tracked) !== input) {
      tracked = Object.create(input);
      tracked.moveAxes = () => {
        const axes = input.moveAxes();
        walking = !!(axes.x || axes.y);
        return axes;
      };
    }
    // Any impulse between updates (including the tow reel) wakes the courier.
    if (!last.equals(position) || !lastV.equals(velocity)) quiet = cachedStep = 0;
    last.copy(position);
    lastV.copy(velocity);
    walking = true;
    player.updateFixed(dt,tracked,forward);
    if (walking || !supported()) {
      quiet = cachedStep = 0;
      return;
    }
    quiet += dt;
    const ready = lastV.lengthSq() === 0 || (quiet >= .35 && lastV.lengthSq() < .36 ** 2);
    if (ready && !position.equals(last) && floorOnly(dt)) {
      position.copy(last);
      velocity.set(0,0,0);
      player.group.position.copy(position);
      player.state = 'idle';
    } else cachedStep = 0;
    last.copy(position);
    lastV.copy(velocity);
  };
}
