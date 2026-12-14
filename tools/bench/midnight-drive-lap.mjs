// Native pace test on the full circuit with active dishes. The driver only
// has WASD, or ordinary analog axes with --analog. No corrections to the
// vehicle's position, heading, wheel load or velocity after the initial park.
import * as THREE from 'three';
import { paceDriver } from './midnight-drive-input.mjs';
import assert from 'node:assert/strict';
import { marketFixture, DT } from './midnight-market-fixture.mjs';

const opt = (name, fallback) => Number(process.argv.find(a => a.startsWith('--' + name + '='))?.split('=')[1] ?? fallback);
const wet = process.argv.includes('--wet');
const reverse = process.argv.includes('--reverse');
const keys = !process.argv.includes('--analog');
const limit = opt('speed', 52);
const rate = opt('hz', 10);
const f = await marketFixture();
const { world, physics: p, market, drive } = f;
p.params.steerResponse = opt('response', p.params.steerResponse);
p.params.steerSpeedRef = opt('reference', p.params.steerSpeedRef);
const { radToDeg } = THREE.MathUtils;
const round = x => +x.toFixed(2);
const points = world.index.points.slice(0, -1);
const n = points.length;
const point = i => points[(n + i) % n];
const way = reverse ? -1 : 1;
const up = new THREE.Vector3(0, 1, 0);
const direction = i => point(i + way).clone().sub(point(i - way)).setY(0).normalize();
const axes = paceDriver(f, { way, wet, limit, rate, keys });
const entry = opt('start', 612);
const h = direction(entry);
p.wetness = +wet;
p.place(point(entry).clone().addScaledVector(up, 2), Math.atan2(h.x, h.z));
p.controls = { throttle: 0, brake: 0, steer: 0, handbrake: true };
for (let j = 0; j < 140; j++) p.step(DT);
p.place = p.resetToRoad = p.teleport = () => { throw Error('reset during native lap'); };
let last = entry, progress = 0, air = 0, slip = 0, seconds = 0, loss = 0, stalled = 0;
const peaks = {}, incidents = [];
const peak = (name, value) => {
  if (!peaks[name] || value > peaks[name].value) peaks[name] = { value, at: last };
};
p.onCrash = (severity, q) => incidents.push({ severity: round(severity), at: last, x: round(q.x), z: round(q.z) });
for (let tick = 0; tick < 120 * 300 && progress < n; tick++) {
  seconds = tick * DT;
  const pos = p.position;
  const q = world.index.nearest(pos.x, pos.z);
  let delta = q.index - last;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  progress += delta * way;
  last = q.index;
  const speed = Math.hypot(p.velocity.x, p.velocity.z);
  const lean = radToDeg(up.clone().applyQuaternion(p.quaternion).angleTo(up));
  const localVelocity = p.velocity.clone().applyQuaternion(p.quaternion.clone().invert());
  const sideslip = speed > 4 ? Math.abs(radToDeg(Math.atan2(localVelocity.x, localVelocity.z))) : 0;
  peak('kmh', p.speedKmh); peak('lean', lean); peak('slip', sideslip); peak('distance', q.distance);
  if (!p.groundedWheels) air += DT;
  if (p.groundedWheels < 3) loss += DT;
  if (sideslip > 10 && p.speedKmh > 28) slip += DT;
  stalled = speed < .5 ? stalled + DT : 0;
  if (stalled > 3 || q.distance > 8 || lean > 65) break;
  const controls = axes(tick, q);
  if (tick % Math.round(120 / rate) === 0) {
    if (process.argv.includes('--trace') && (q.distance > 2 || sideslip > 12 || p.groundedWheels < 3)) {
      console.log(last, round(seconds), round(q.distance), round(sideslip), round(p.speedKmh), controls.steer);
    }
  }
  p.controls = drive.step(DT, controls);
  p.step(DT);
  market.fixed(DT, false);
}
console.log({ wet, reverse, keys, limit, rate, response: p.params.steerResponse, reference: p.params.steerSpeedRef,
  progress, seconds: round(seconds), air: round(air), loss: round(loss),
  slip: round(slip), collisions: incidents.length, dishes: market.snapshot().smashes,
  peaks: Object.fromEntries(Object.entries(peaks).map(([k, { value, at }]) => [k, round(value) + ' at ' + at])),
  incidents: incidents.slice(0, 4) });
market.dispose();
world.dispose();
assert.ok(progress >= n, 'complete native lap');
assert.ok(!incidents.length && peaks.distance.value < 3.5, 'stays on pavement without collisions');
assert.ok(air < .15 && peaks.lean.value < 25, 'road support and rollover margin');
