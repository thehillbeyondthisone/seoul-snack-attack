// Follow the mapped road entirely through player inputs. Choose speed from
// the curve ahead and update decisions every 100 ms by default.
import * as THREE from 'three';

export function paceDriver({ world, physics: p, rig }, { way, wet, limit, rate = 10, keys = true }) {
  const { clamp, lerp } = THREE.MathUtils;
  const points = world.index.points.slice(0, -1);
  const n = points.length;
  const point = i => points[(n + i) % n];
  const direction = i => point(i + way).clone().sub(point(i - way)).setY(0).normalize();
  const pace = points.map((p, i) => {
    const u = direction(i - 2), v = direction(i + 2);
    const curvature = u.angleTo(v) / point(i - 2).distanceTo(point(i + 2));
    return Math.min(limit / 3.6, Math.sqrt((wet ? 3 : 4) / Math.max(.0001, curvature)));
  });
  let steer = 0;
  const controls = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  return function axes(tick, q) {
    if (tick % Math.round(120 / rate) !== 0) return controls;
    const pos = p.position, last = q.index, speed = Math.hypot(p.velocity.x, p.velocity.z);
    const look = 3.7 + speed * .54;
    let k = last + (way > 0 ? 1 : 0), goal = pace[last];
    const road = new THREE.Vector3(q.x, q.y, q.z);
    let span = road.distanceTo(point(k)), aim;
    while (span < Math.max(look, 8 + speed * 2.5)) {
      const next = point(k + way);
      const length = point(k).distanceTo(next);
      if (span < look && span + length >= look) aim = point(k).clone().lerp(next, (look - span) / length);
      const v = pace[(k + n) % n];
      goal = Math.min(goal, Math.sqrt(v * v + 2 * 3 * Math.max(0, span - speed * .3)));
      k += way;
      span += length;
    }
    const local = aim.sub(pos).applyQuaternion(p.quaternion.clone().invert());
    const angle = Math.atan2(local.x, local.z);
    const wheel = Math.atan2(2 * rig.wheelbase * Math.sin(angle), look);
    const lock = lerp(p.params.steerLockLow, p.params.steerLockHigh, Math.min(1, speed / p.params.steerSpeedRef));
    const s = clamp(-wheel / lock, -1, 1);
    const error = goal - speed;
    if (keys) {
      // Accumulating demand gives realistic A/D taps with neutral intervals.
      steer += s;
      controls.steer = Math.abs(steer) > .5 ? Math.sign(steer) : 0;
      steer -= controls.steer;
      controls.throttle = +(error > -.05);
      controls.brake = +(error < -.7);
    } else {
      controls.steer = Math.sign(s) * Math.abs(s) ** .8;
      controls.throttle = clamp(.18 + error * .7, 0, 1);
      controls.brake = clamp(-error * .7, 0, 1);
    }
    return controls;
  };
}
