// Scripted controls through the native solver/courier and the complete live
// collision world. Both this and the browser start parallel to the shortest
// road direction; court offsets are 32 m here and ~33 m in the browser. This
// check keeps parking physics running rather than using the app's parking hold.
// This is a continuous journey gate, not player/controller feel proof.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createRuralValleyWorld } from '../../src/world/rural-valley.js';
import { routeIndex } from '../../src/world/geodata-study.js';
import { adaptValleyForCourier, refreshCourierCollision } from '../../src/world/valley-courier.js';
import { generateValleySceneryLayout, valleySceneryCollision, VALLEY_SCENERY_ASSETS } from '../../src/world/rural-valley-scenery.js';
import { ValleyDelivery, valleyInteraction } from '../../src/game/valley-delivery.js';
import { VehiclePhysics } from '../../src/vehicle/physics.js';
import { studyPochaParams, StudyDriveControls } from '../../src/vehicle/rural-profile.js';
import { getVehicle } from '../../src/game/data/vehicles.js';

globalThis.localStorage = {
  getItem() { throw new Error('Journey read a persistent save'); },
  setItem() { throw new Error('Journey changed a persistent save'); },
};
globalThis.document = { createElement: () => ({ style: {}, textContent: '' }),
  body: { appendChild() {}, classList: { contains: () => false } } };
const { PlayerCharacter } = await import('../../src/character/controller.js');
const json = file => JSON.parse(fs.readFileSync(file));
const data = json('public/data/yangpyeong-valley.json');
const metadata = Object.fromEntries([...new Set(data.valley.placements.map(p => p.id))]
  .map(id => [id, json(`public/assets/world/${id}.json`)]));
const world = adaptValleyForCourier(createRuralValleyWorld(data, { metadata, scenery: false }));
const layout = generateValleySceneryLayout(data, { heightAt: world.benchHeight,
  groundAt: (x, z) => world.findGround(x, z), entrances: world.entrances });
const sceneryMetadata = Object.fromEntries(Object.values(VALLEY_SCENERY_ASSETS)
  .map(id => [id, json(`public/assets/world/${id}.json`)]));
const sceneryParts = valleySceneryCollision(layout, sceneryMetadata);
world.addCollisionParts(sceneryParts);
sceneryParts.forEach(part => part.dispose());
refreshCourierCollision(world);

const dt = 1 / 120, up = new THREE.Vector3(0, 1, 0);
const neutral = { throttle: 0, brake: 0, steer: 0, handbrake: false };
const parkedControls = { ...neutral, handbrake: true };
const def = getVehicle('pocha'), rig = json('public/assets/vehicles/pocha.json');
const physics = new VehiclePhysics(world), driveControls = new StudyDriveControls();
Object.assign(physics.params, studyPochaParams(def));
physics.attach({ wheelRadius: rig.wheelRadius,
  wheels: Object.fromEntries(Object.entries(rig.wheels).map(([id, wheel]) => [id,
    { localPos: new THREE.Vector3(...wheel.hub), radius: wheel.radius }])) });
const player = new PlayerCharacter({ scene: new THREE.Scene(), city: world, phys: physics,
  getVehicleDef: () => def, hud: { toast() {} } });
const events = [];
const delivery = new ValleyDelivery({ world, player, onEvent: event => events.push(event.type) });
const pickupDistrict = world.districts.find(d => d.id === delivery.pickup.districtId);
const dropoffDistrict = world.districts.find(d => d.id === delivery.dropoff.districtId);
assert.equal(delivery.route.direction, -1, 'benchmark follows the shortest continuous road direction');

// Authored court entry/exit lanes follow the same normals as the live surface.
// Park parallel to the road, 11 m from the real door; taper to the road over
// 110 m. No fixture move occurs between collection and delivery.
const points = world.index.points, N = points.length - 1;
function lanePoint(index, offset, side) {
  const i = (index + N) % N, point = points[i].clone();
  const a = points[(i + N - 1) % N], b = points[(i + 1) % N];
  const heading = Math.atan2(b.x - a.x, b.z - a.z);
  point.add(new THREE.Vector3(-Math.cos(heading) * offset * side, 0,
    Math.sin(heading) * offset * side));
  point.y = world.findGround(point.x, point.z).point.y;
  return point;
}
const path = [], courtEnd = 22;
for (let j = 0; j <= courtEnd; j++) path.push(lanePoint(pickupDistrict.index - j,
  32 * Math.cos(j / courtEnd * Math.PI / 2) ** 2, pickupDistrict.side));
let index = (pickupDistrict.index - courtEnd - 1 + N) % N;
const destinationApproach = (dropoffDistrict.index + courtEnd) % N;
while (index !== destinationApproach) {
  path.push(points[index].clone());
  index = (index + N - 1) % N;
  assert.ok(path.length <= N, 'continuous shortest route terminates');
}
for (let j = courtEnd; j >= 0; j--) path.push(lanePoint(dropoffDistrict.index + j,
  32 * Math.cos(j / courtEnd * Math.PI / 2) ** 2, dropoffDistrict.side));
const pathIndex = routeIndex({ points: path.map(p => p.toArray()) });
const distances = [0];
for (let i = 1; i < path.length; i++) distances[i] = distances[i - 1] + path[i].distanceTo(path[i - 1]);

const heading = Math.atan2(path[1].x - path[0].x, path[1].z - path[0].z);
physics.place(path[0].clone().add(new THREE.Vector3(0, 2.5, 0)), heading);
// Any solver recovery or scripted fixture teleport makes this gate fail.
const forbidWarp = () => { throw new Error('Journey attempted reset/teleport after its initial spawn'); };
physics.place = forbidWarp;
physics.teleport = forbidWarp;
physics.resetToRoad = forbidWarp;
player.resetToRoad = forbidWarp;
let simulatedSeconds = 0, drivenM = 0, peakKmh = 0, maxTiltDeg = 0;
let lastVehiclePosition = physics.meshPosition.clone(), previousFoot = null, walkedM = 0;
function step(raw = parkedControls, walking = false, forward = up, accept = false) {
  physics.controls = driveControls.step(dt, raw);
  physics.step(dt);
  const input = { moveAxes: () => ({ x: 0, y: walking ? 1 : 0 }),
    held: () => false, pressed: action => action === 'accept' && accept };
  player.updateFixed(dt, input, forward);
  delivery.update(dt, input);
  const position = physics.meshPosition.clone();
  drivenM += Math.hypot(position.x - lastVehiclePosition.x, position.z - lastVehiclePosition.z);
  lastVehiclePosition.copy(position);
  if (!player.isDriving && previousFoot) walkedM += Math.hypot(player.position.x - previousFoot.x, player.position.z - previousFoot.z);
  previousFoot = player.isDriving ? null : player.position.clone();
  simulatedSeconds += dt;
  peakKmh = Math.max(peakKmh, physics.speedKmh);
  const tilt = Math.acos(THREE.MathUtils.clamp(up.clone().applyQuaternion(physics.quaternion).y, -1, 1)) * 180 / Math.PI;
  maxTiltDeg = Math.max(maxTiltDeg, tilt);
  assert.ok(Number.isFinite(position.x) && position.y > world.killY + 10, 'native truck retains world support');
  assert.ok(simulatedSeconds < 470, 'journey completes inside a generous bounded simulation');
}
function walkUntil(target, done, label) {
  const started = simulatedSeconds;
  while (!done() && simulatedSeconds - started < 20) {
    const forward = target.clone().sub(player.position).setY(0).normalize();
    step(parkedControls, true, forward);
  }
  assert.ok(done(), `${label} is reachable using native courier collision: ${JSON.stringify({courier:player.position.toArray(),target:target.toArray(),eligibility:valleyInteraction(world,player,target)})}`);
}
function walkAroundTruckTo(site) {
  const origin = physics.meshPosition.clone();
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(physics.quaternion).setY(0).normalize();
  const side = new THREE.Vector3(1, 0, 0).applyQuaternion(physics.quaternion).setY(0).normalize();
  const fromSide = Math.sign(player.position.clone().sub(origin).dot(side));
  const targetSide = Math.sign(site.point.clone().sub(origin).dot(side));
  if (fromSide !== targetSide) {
    for (const sign of [fromSide, targetSide]) {
      const waypoint = origin.clone().addScaledVector(forward, def.collisionHalf.z + 1.4)
        .addScaledVector(side, sign * (def.collisionHalf.x + 1.1));
      waypoint.y = world.findGround(waypoint.x, waypoint.z).point.y;
      walkUntil(waypoint, () => Math.hypot(player.position.x - waypoint.x, player.position.z - waypoint.z) < .3,
        'clear path around actual truck bumper');
    }
  }
  walkUntil(site.point, () => valleyInteraction(world, player, site.point).allowed, site.entranceId);
}
for (let i = 0; i < 6 * 120; i++) step();
assert.ok(physics.speedKmh < 1 && physics.groundedWheels >= 3, 'initial truck settles on pickup court');
assert.ok(player.exitVehicle(), 'native courier exits the actual parked pickup truck');
walkAroundTruckTo(delivery.pickup);
assert.equal(delivery.state, 'toPickup');
step(parkedControls, false, up, true);
assert.equal(delivery.state, 'delivering', 'E collects at the authored Patchwork Pocha entrance');
assert.ok(delivery.elapsed < dt * 2 && delivery.order.timer > 479.9);
walkUntil(physics.meshPosition.clone(), () => player.position.distanceTo(physics.meshPosition) < 4.5, 'same parked truck');
assert.ok(player.beginEnterVehicle(), 'native courier can enter the same parked truck');
for (let i = 0; i < 300 && !player.isDriving; i++) step();
assert.ok(player.isDriving, 'native vehicle entry completes');
console.log('PASS native exit → real pickup door → E collection → walk → same truck entry; no fixture warps');

let progress = 0, maxTrackingErrorM = 0, stopped = false;
const driveStart = simulatedSeconds;
for (let count = 0; count < 400 * 120; count++) {
  const position = physics.meshPosition.clone(), q = pathIndex.nearest(position.x, position.z);
  assert.ok(Number.isFinite(q.distance) && q.distance < 5, 'scripted drive stays on its continuous supported lane');
  progress = Math.max(progress, distances[q.index] + (distances[q.index + 1] - distances[q.index]) * q.t);
  maxTrackingErrorM = Math.max(maxTrackingErrorM, q.distance);
  const remaining = distances.at(-1) - progress;
  const speed = Math.hypot(physics.velocity.x, physics.velocity.z);
  if (remaining < 2.5 && speed < .65) { stopped = true; break; }
  const look = 8 + speed * .5;
  let aimIndex = q.index, walk = 0;
  while (aimIndex < path.length - 1 && walk < look) { walk += path[aimIndex].distanceTo(path[aimIndex + 1]); aimIndex++; }
  const local = path[aimIndex].clone().sub(physics.position).applyQuaternion(physics.quaternion.clone().invert());
  const angle = Math.atan2(local.x, local.z), steering = Math.atan2(2 * rig.wheelbase * Math.sin(angle), look);
  const lock = THREE.MathUtils.lerp(physics.params.steerLockLow, physics.params.steerLockHigh,
    Math.min(1, speed / physics.params.steerSpeedRef));
  const steer = THREE.MathUtils.clamp(-steering / lock, -1, 1);
  const court = q.index < courtEnd + 4 || q.index > path.length - courtEnd - 5;
  const target = Math.min((court ? 30 : 80) / 3.6, Math.sqrt(2 * 1.8 * Math.max(0, remaining - 1.5)));
  const error = target - speed;
  step({ ...neutral, steer: Math.sign(steer) * Math.abs(steer) ** (1 / 1.25),
    throttle: THREE.MathUtils.clamp(.1 + error * .7, 0, 1), brake: THREE.MathUtils.clamp(-error * .5, 0, 1) });
}
assert.ok(stopped, 'truck physically parks at the Hill Village endpoint');
const driveSeconds = simulatedSeconds - driveStart;
for (let i = 0; i < 2 * 120; i++) step();
assert.ok(physics.speedKmh < 2, 'truck remains parked for native courier exit');
const destinationParkingM = Math.hypot(physics.meshPosition.x - delivery.dropoff.point.x,
  physics.meshPosition.z - delivery.dropoff.point.z);
assert.ok(destinationParkingM < 12, 'truck parks beside the real Moon Hotteok door');
assert.ok(delivery.order.timer > 0, 'complete road drive remains within the real deadline');
assert.ok(player.exitVehicle(), 'native courier exits at the destination court');
walkAroundTruckTo(delivery.dropoff);
step(parkedControls, false, up, true);
assert.equal(delivery.state, 'result', 'E delivers at the authored Moon Hotteok entrance');
assert.ok(delivery.result.elapsed < 480 && delivery.result.timeTip > 0 && delivery.result.lateBy === 0);
assert.equal(events.filter(type => type === 'collected').length, 1);
assert.equal(events.filter(type => type === 'delivered').length, 1);
assert.ok(drivenM > 3200 && peakKmh > 78 && maxTiltDeg < 25);
console.log(JSON.stringify({ automated: true, sceneryCollisionParts: sceneryParts.length,
  initialParking: 'parallel to reverse road direction; court offset 32 m vs browser ~33 m; native parking physics without app hold',
  roadDirection: delivery.route.direction, drivenM: +drivenM.toFixed(1), walkedM: +walkedM.toFixed(1),
  driveSeconds: +driveSeconds.toFixed(1), deliverySeconds: +delivery.result.elapsed.toFixed(1),
  remainingSeconds: +delivery.order.timer.toFixed(1), peakKmh: +peakKmh.toFixed(1),
  destinationParkingM: +destinationParkingM.toFixed(2),
  maxTrackingErrorM: +maxTrackingErrorM.toFixed(2), maxTiltDeg: +maxTiltDeg.toFixed(2) }));
console.log('PASS continuous native pickup → vehicle journey → parked exit → on-foot delivery with full scenery collision; no save access. Player/controller feel remains human review.');
world.dispose();
