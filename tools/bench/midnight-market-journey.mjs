// Circuit, supper and return without resetting. Driver follows a continuous
// series of surveyed road points plus the two authored forecourt transitions.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { marketFixture, DT } from './midnight-market-fixture.mjs';
import { createMokpoActivities } from '../../src/game/mokpo-activities.js';
import { createCourierGear } from '../../src/game/courier-gear.js';
import { mokpoInteraction, useMokpoInteraction } from '../../src/game/mokpo-interactions.js';
import { createOrders } from '../../src/midnight/orders.js';
import { Night, Circuit } from '../../src/midnight/night.js';
import { stationPoints } from '../../src/midnight/neighborhood.js';
import { districtPoint } from '../../src/world/rural-valley.js';

const f = await marketFixture();
const { world, physics, player, drive, rig, market, events } = f;
const activities = await createMokpoActivities(f);
player.propFacade = activities.propFacade;
const gear = await createCourierGear({ ...f, activities });
player.onModeChange = () => { drive.reset(); gear.onModeChange(); };
const circuit = new Circuit(), gates = stationPoints(world);
const night = new Night(null); night.start();
const orders = createOrders({ ...f, night, radio: { sound() {} }, say() {}, notice() {} });
orders.init();
assert.equal(orders.delivery.state, 'toPickup');
physics.place = physics.teleport = physics.resetToRoad = player.resetToRoad = () => { throw Error('warp during route'); };
physics.wetness = +process.argv.includes('--wet');

const park = { throttle: 0, steer: 0, brake: 0, handbrake: true };
const aim = new THREE.Vector3(), input = { moveAxes: () => ({ x: 0, y: 0 }), held: () => false, pressed: () => false };
let seconds = 0, km = 0, maxError = 0, maxTilt = 0, bestLap = 0, tick = 0;
const seen = new Set(), last = physics.position.clone(), up = new THREE.Vector3(0, 1, 0);
function step(pedals = park, target = null) {
  physics.controls = drive.step(DT, pedals);
  if (!player.isDriving && physics.groundedWheels >= 2 && physics.speedKmh < 2) {
    physics.velocity.set(0, 0, 0); physics.angularVelocity.set(0, 0, 0);
  } else physics.step(DT);
  gear.beforeCharacterFixed(DT);
  input.moveAxes = () => ({ x: 0, y: target ? 1 : 0 });
  if (target) aim.subVectors(target, player.position).setY(0).normalize();
  player.updateFixed(DT, input, aim);
  activities.updateFixed(DT);
  gear.afterPhysicsFixed(DT);
  const gate = player.isDriving ? gates.findIndex(p => physics.meshPosition.distanceToSquared(p) < 144) : -1;
  // Ring once per singer on the first pass, drive into dishes on the next.
  const ring = gate !== -1 && !seen.has(gate);
  if (ring) seen.add(gate);
  market.fixed(DT, ring);
  orders.delivery.stepFood(DT);
  bestLap ||= circuit.step(DT, gate, player.isDriving);
  if (++tick % 2 === 0) {
    activities.update(2 * DT);
    gear.update(2 * DT);
    market.update(2 * DT);
    orders.update(2 * DT);
  }
  maxTilt = Math.max(maxTilt, THREE.MathUtils.radToDeg(up.clone().applyQuaternion(physics.quaternion).angleTo(up)));
  seconds += DT;
  km += physics.position.distanceTo(last) / 1000;
  last.copy(physics.position);
  if (!Number.isFinite(km) || physics.position.y <= world.killY || maxTilt >= 24) {
    assert.fail(JSON.stringify({ km, maxTilt, position: physics.position, controls: physics.controls, speed: physics.speedKmh, seconds, at: world.index.nearest(physics.position.x, physics.position.z), lastEvent: events.at(-1) }));
  }
}
function walk(target, done) {
  for (let i = 0; i < 2400 && !done(); i++) step(park, target);
  assert.ok(done(), JSON.stringify({ target: target.toArray(), position: player.position.toArray() }));
}
function serve() {
  const delivery = orders.delivery, ctx = { player, delivery, activities }, target = delivery.site.point;
  if (player.isDriving) {
    for (let i = 0; i < 180; i++) step();
    assert.ok(player.exitVehicle(), 'native parking and exit');
    const origin = physics.meshPosition.clone();
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(physics.quaternion).setY(0).normalize();
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(physics.quaternion).setY(0).normalize();
    const a = Math.sign(player.position.clone().sub(origin).dot(side)), b = Math.sign(target.clone().sub(origin).dot(side));
    if (a !== b) for (const sign of [a, b]) {
      const waypoint = origin.clone().addScaledVector(forward, 4).addScaledVector(side, sign * 2.5);
      walk(waypoint, () => Math.hypot(player.position.x - waypoint.x, player.position.z - waypoint.z) < .35);
    }
  }
  walk(target, () => mokpoInteraction(ctx)?.owner === 'delivery');
  assert.ok(useMokpoInteraction(ctx), 'real door, facing and line of sight');
}
function board() {
  const truck = physics.meshPosition.clone();
  walk(truck, () => player.position.distanceTo(truck) < 4.5);
  assert.ok(player.beginEnterVehicle());
  for (let j = 0; j < 300 && !player.isDriving; j++) step();
  assert.ok(player.isDriving);
}
function driveTo(fromId, toId, extraCircuit) {
  const parking = id => id === 'mokpo-pickup' ? world.spawn.position
    : districtPoint(world.districts.find(d => d.id === id), 0, 10);
  const from = parking(fromId), to = toId === 'mokpo-pickup'
    ? districtPoint(world.districts.find(d => d.id === toId), 0, 3) : parking(toId);
  const a = world.index.nearest(from.x, from.z), b = world.index.nearest(to.x, to.z);
  const points = world.index.points, n = points.length - 1;
  const steps = (b.index - a.index + n) % n + (extraCircuit ? n : 0);
  const offset = (p, q) => -(p.x - q.x) * Math.cos(q.heading) + (p.z - q.z) * Math.sin(q.heading);
  const lane = Array.from({ length: steps + 1 }, (_, j) => {
    const i = (a.index + j) % n;
    const side = offset(from, a) * Math.max(0, 1 - j / 13) ** 2 +
      offset(to, b) * Math.max(0, 1 - (steps - j) / 16) ** 2;
    const direction = points[(i + 1) % n].clone().sub(points[(i - 1 + n) % n]).setY(0).normalize();
    const p = points[i].clone().addScaledVector(new THREE.Vector3(-direction.z, 0, direction.x), side);
    p.y = world.findGround(p.x, p.z).point.y;
    return p;
  });
  const lengths = [0];
  for (let i = 1; i < lane.length; i++) lengths.push(lengths[i - 1] + lane[i].distanceTo(lane[i - 1]));
  // Search locally to disambiguate the second approach to the first district.
  let near = 0;
  const clamp = THREE.MathUtils.clamp;
  for (let j = 0; j < 550 * 120; j++) {
    const pos = physics.position;
    let best = Infinity, k = near;
    for (let i = Math.max(0, near - 2); i <= Math.min(steps, near + 6); i++) {
      const d = Math.hypot(lane[i].x - pos.x, lane[i].z - pos.z);
      if (d < best) { best = d; k = i; }
    }
    near = k;
    maxError = Math.max(maxError, best);
    assert.ok(best < 4, 'route deviation ' + JSON.stringify({ near, best, pos, speed: physics.speedKmh }));
    const speed = Math.hypot(physics.velocity.x, physics.velocity.z);
    const remain = lengths[steps] - lengths[near];
    if (remain < 2.2 && speed < .7) return;
    const look = 4 + speed * .4;
    let ahead = near;
    while (ahead < steps && lengths[ahead] - lengths[near] < look) ahead++;
    const local = lane[ahead].clone().sub(pos).applyQuaternion(physics.quaternion.clone().invert());
    const angle = Math.atan2(local.x, local.z), steer = Math.atan2(2 * rig.wheelbase * Math.sin(angle), look);
    const lock = THREE.MathUtils.lerp(physics.params.steerLockLow, physics.params.steerLockHigh,
      Math.min(1, speed / physics.params.steerSpeedRef));
    const s = clamp(-steer / lock, -1, 1);
    const targetSpeed = Math.min((near < 35 || remain < 72 ? 12 : 23) / 3.6, Math.sqrt(2.4 * Math.max(0, remain - 1)));
    const error = targetSpeed - speed;
    step({ steer: Math.sign(s) * Math.abs(s) ** .8, throttle: clamp(.17 + error * .8, 0, 1),
      brake: clamp(-error * .7, 0, 1), handbrake: false });
  }
  assert.fail('driver failed to park, last station ' + near);
}

serve(); assert.equal(orders.delivery.state, 'delivering'); board();
driveTo('mokpo-pickup', 'mokpo-upper', true);
assert.ok(bestLap > 0 && seen.size === 6, 'full rolling six-singer circuit');
serve();
assert.ok(night.has('supper') && night.run.stats.sales === 1);
assert.ok(orders.choose('return'));
serve(); assert.equal(orders.delivery.state, 'delivering'); board();
driveTo('mokpo-upper', 'mokpo-pickup', false);
serve();
assert.ok(night.has('return') && night.run.stats.sales === 2);
assert.equal(events.filter(e => e.id === 'bell').length, 6);
for (const id of ['chain', 'smash', 'ferment', 'pop']) assert.ok(events.some(e => e.id === id), id);
assert.ok(market.snapshot().recovered > 20 && km > 2.6);
console.log('PASS Midnight native round trip with market and full singer circuit, no resets', {
  wet: physics.wetness, km, seconds, bestLap, maxError, maxTilt, sold: night.run.stats.sales, market: market.snapshot(),
});
market.dispose(); gear.dispose(); activities.dispose(); world.dispose();
