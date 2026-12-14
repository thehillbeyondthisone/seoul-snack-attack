// Native keyboard departure probes. Each trial starts where ?midnight starts.
// No path steering, injected speed, recovery or teleports during a trial.
import * as THREE from 'three';
import assert from 'node:assert/strict';
import { marketFixture, DT } from './midnight-market-fixture.mjs';
import { createMarket } from '../../src/midnight/market.js';
import { districtPoint } from '../../src/world/rural-valley.js';
import { createRoute } from '../../src/midnight/guide.js';
import { VehiclePhysics } from '../../src/vehicle/physics.js';
import { getVehicle } from '../../src/game/data/vehicles.js';
import { midnightParams, MidnightControls } from '../../src/midnight/handling.js';
import { valleyInteraction } from '../../src/game/valley-delivery.js';
import { capsuleSpawnIsClear } from '../../src/world/capsule-collision.js';

const opt = (name, fallback) => Number(process.argv.find(a => a.startsWith('--' + name + '='))?.split('=')[1] ?? fallback);
const fixture = await marketFixture({ apronBlend: opt('apron', 10) });
const diagnostic = process.argv.some(a => /^--(apron|angle|offset)=/.test(a));
const { world, rig, scene, player } = fixture;
fixture.market.dispose();
const Y = new THREE.Vector3(0, 1, 0);
const round = x => Math.round(x * 10) / 10;
const route = createRoute(world.index);
const wet = process.argv.includes('--wet');
const testOffset = opt('offset', 0);
const trials = [
  ['W', 0, 0, 0],
  ['W then D', 1.15, .65, 1],
  ['W then A', 1.15, .65, -1],
  ['W+D short', 0, 1.2, 1],
  ['W+D long', 0, 1.7, 1],
  ['W+D straighten', 0, 1.35, 1, .70],
  ['W+A short', 0, .75, -1],
  ['S', 0, 0, 0, 0, true],
];
async function probe(district, testAngle, [label, turnAt, duration, turn, counter = 0, reverse = false]) {
  const p = new VehiclePhysics(world), drive = new MidnightControls();
  Object.assign(p.params, midnightParams(getVehicle('pocha'))); p.wetness = +wet;
  p.attach({ wheelRadius: rig.wheelRadius, wheels: Object.fromEntries(Object.entries(rig.wheels).map(
    ([id, w]) => [id, { localPos: new THREE.Vector3(...w.hub), radius: w.radius }])) });
  const s = world.districtSpawn(district.id);
  if (testOffset) s.position = districtPoint(district, 0, testOffset).addScaledVector(Y, 2);
  p.place(s.position, s.heading + testAngle);
  p.controls = { throttle: 0, brake: 0, handbrake: true, steer: 0 };
  for (let i = 0; i < 140; i++) p.step(DT);
  const market = await createMarket({ world, scene, physics: p, manager: fixture.manager, player });
  let tilt = 0, air = 0, peak = 0, severity = 0, crash = 0, closest = 999, first = null;
  const target = new THREE.Vector3().fromArray(world.entrances.find(e => e.districtId !== district.id).position);
  const q = route(p.meshPosition.clone(), target, s.heading + testAngle);
  const hint = q.ahead.clone().sub(p.position).applyQuaternion(p.quaternion.clone().invert());
  let elapsed = 0;
  p.onCrash = (v, point) => {
    severity = Math.max(severity, v); crash++;
    if (!first) first = { at: round(elapsed), x: round(point.x), z: round(point.z) };
  };
  for (let i = 0; i < 120 * 4.7; i++) {
    elapsed = i * DT;
    const t = elapsed - turnAt;
    const steer = t < 0 ? 0 : t < duration ? turn : t < duration + counter ? -turn : 0;
    p.controls = drive.step(DT, { throttle: reverse ? 0 : 1, brake: reverse ? 1 : 0, handbrake: false, steer });
    p.step(DT); market.fixed(DT, false);
    const reach = world.index.nearest(p.position.x, p.position.z);
    const lean = THREE.MathUtils.radToDeg(Y.clone().applyQuaternion(p.quaternion).angleTo(Y));
    tilt = Math.max(tilt, lean); air = Math.max(air, p.airTime); peak = Math.max(peak, p.speedKmh);
    closest = Math.min(closest, reach.distance);
    if (process.argv.includes('--trace') && i % 60 === 0) console.log(label, elapsed, p.position.toArray().map(round),
      'tilt', round(lean), 'road', round(reach.distance), 'speed', round(p.speedKmh), 'support', p.groundedWheels);
  }
  const end = world.index.nearest(p.position.x, p.position.z);
  const r = { label, kph: round(p.speedKmh), peak: round(peak), tilt:round(tilt), air: +air.toFixed(2), nearest: round(closest),
    final: round(end.distance), bumper: round(severity), crash, first: first?.at ?? '-', combo: market.snapshot().best };
  if (process.argv.includes('--trace')) console.log('contacts', first);
  if (label === 'W') console.log('Guide at ' + district.name, { meters: round(q.distance), degreesRight: round(-THREE.MathUtils.radToDeg(Math.atan2(hint.x, hint.z))) });
  assert.ok(Number.isFinite(peak) && Number.isFinite(tilt));
  market.dispose();
  return r;
}

// Verify the release BVH at all activity anchors and across the full lane.
if (!diagnostic) {
  const { lookout, toss, planters } = world.activityLayout;
  const floor = p => world.findGround(p.x, p.z).point.y;
  for (const p of [toss.home, toss.target, toss.resetPoint, ...planters.map(p => p.approach), ...lookout.route]) {
    assert.ok(Math.abs(p.y - floor(p)) < .03, 'paint and activity anchors sit at ground level');
  }
  for (const e of world.entrances) {
    const point = new THREE.Vector3(...e.position);
    const p = point.clone().addScaledVector(new THREE.Vector3(...e.front), 1.2);
    p.y = floor(p);
    assert.ok(capsuleSpawnIsClear(world, p), 'room to approach ' + e.id);
    assert.ok(valleyInteraction(world, { position: p, mode: 'onFoot', state: 'idle', grounded: true }, point).allowed, e.id);
  }
  const points = world.index.points, n = points.length - 1;
  let ledge = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const p = points[i], q = points[i + 1], h = Math.atan2(q.x - p.x, q.z - p.z);
    for (const side of [-3, 0, 3]) {
      const y = floor({ x: p.x - Math.cos(h) * side, z: p.z + Math.sin(h) * side });
      assert.ok(Math.abs(p.y - y) < .18, 'road obstructed at ' + i + '/' + side);
    }
    const u = q.clone().sub(points[(i - 1 + n) % n]).setY(0).normalize();
    for (const side of [-1, 1]) {
      const v = new THREE.Vector3(u.z, 0, -u.x).multiplyScalar(side);
      const top = floor(p.clone().addScaledVector(v, 5.95));
      const bottom = floor(p.clone().addScaledVector(v, 6.05));
      ledge = Math.max(ledge, Math.abs(top - bottom));
    }
  }
  assert.ok(ledge < .12, 'shoulder drop ' + ledge);
  console.log('PASS walk, planter and toss heights, shop access and', 3 * n, 'lane probes, worst shoulder step', ledge);
}
for (const d of world.districts) {
  if (process.argv.includes('--harbor') && d.id !== 'mokpo-pickup') continue;
  if (process.argv.includes('--hill') && d.id !== 'mokpo-upper') continue;
  const testAngle = opt('angle', d.id === 'mokpo-upper' ? -.5 : 0);
  let worst = 0, worstAt;
  for (let a = -d.halfLength; a <= d.halfLength; a += .25) for (let o = 3; o <= 14; o += .2) {
    const p = districtPoint(d, a, o);
    const hit = world.findGround(p.x, p.z);
    if (!hit) continue;
    const slope = THREE.MathUtils.radToDeg(Math.acos(Math.min(1, Math.abs(hit.face.normal.y))));
    if (slope > worst) { worst = slope; worstAt = [a, o].map(round); }
  }
  console.log(d.id, 'steepest apron join', round(worst), 'degrees at', worstAt, { wet, testAngle, testOffset });
  const output = [];
  for (const trial of (process.argv.includes('--straight') ? trials.slice(0, 1) : trials)) output.push(await probe(d, testAngle, trial));
  console.table(output);
  if (!diagnostic) {
    const [takeoff, right] = output;
    assert.ok(worst < 28, 'no severe apron grade under the truck');
    assert.ok(takeoff.kph > 45 && takeoff.final < 3.6 && !takeoff.crash && takeoff.air < .2, 'W reaches the lane unaided');
    if (d.id === 'mokpo-pickup') {
      assert.ok(takeoff.combo >= 6, 'first takeoff chains snacks');
      if (right) {
        assert.ok(right.tilt < 20 && right.nearest < 1, 'casual right crosses the apron');
        const reverse = output.at(-1);
        assert.ok(reverse.tilt < 28 && reverse.kph > 8 && !reverse.crash, 'reverse clears the crest');
      }
    }
  }
}
world.dispose();
