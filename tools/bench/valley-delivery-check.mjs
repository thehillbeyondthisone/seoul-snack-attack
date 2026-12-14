// Real transformed valley entrances/BVH and local native courier interaction.
// The continuous road journey is covered separately by valley-journey-check.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createRuralValleyWorld } from '../../src/world/rural-valley.js';
import { adaptValleyForCourier, refreshCourierCollision } from '../../src/world/valley-courier.js';
import { moveCapsuleSwept, capsuleSpawnIsClear } from '../../src/world/capsule-collision.js';
import { ValleyDelivery, valleyInteraction, VALLEY_JOB } from '../../src/game/valley-delivery.js';
import { getVehicle } from '../../src/game/data/vehicles.js';

globalThis.localStorage = { getItem() { throw new Error('Valley job read a persistent save'); }, setItem() { throw new Error('Valley job changed a persistent save'); } };
globalThis.document = { createElement: () => ({ style: {}, textContent: '' }),
  body: { appendChild() {}, classList: { contains: () => false } } };
const { PlayerCharacter } = await import('../../src/character/controller.js');
const data = JSON.parse(fs.readFileSync('public/data/yangpyeong-valley.json'));
const metadata = Object.fromEntries([...new Set(data.valley.placements.map(p => p.id))]
  .map(id => [id, JSON.parse(fs.readFileSync(`public/assets/world/${id}.json`))]));
const world = adaptValleyForCourier(createRuralValleyWorld(data, { metadata, scenery: false }));
const originalBVH = world.bvh;
assert.equal(world.grid.count, 1);
assert.ok(world.grid.matrices[0].equals(new THREE.Matrix4()));
refreshCourierCollision(world);
assert.equal(world.bvh, originalBVH, 'courier adapter reuses the existing shared BVH');

const def = getVehicle('pocha');
const physics = { meshPosition: new THREE.Vector3(), velocity: new THREE.Vector3(), quaternion: new THREE.Quaternion(), speedKmh: 0 };
const player = new PlayerCharacter({ scene: new THREE.Scene(), city: world, phys: physics,
  getVehicleDef: () => def, hud: { toast() {} } });
const events = [];
const job = new ValleyDelivery({ world, player, onEvent: event => events.push(event.type) });
assert.equal(job.pickup.entranceId, VALLEY_JOB.pickupEntranceId);
assert.equal(job.dropoff.entranceId, VALLEY_JOB.dropoffEntranceId);
assert.equal(job.order.dish.models[0], 'tteokbokki-cup', 'existing menu supplies food models');
assert.ok(job.route.distance > 3300 && job.route.distance < 3500, 'route accounts for road and shop access');
assert.ok(job.route.forwardDistance > 3900 && job.route.reverseDistance > 3200);
assert.equal(job.route.direction, -1);
job.update(900);
assert.equal(job.state, 'toPickup');
assert.equal(job.order.timer, 480, 'uncollected order has no running timer');
assert.equal(job.elapsed, 0);
console.log('PASS stable entrance bindings, existing dish/menu, circuit route distance, and untimed collection');

const down = new THREE.Vector3(0, -1, 0);
function groundAt(point) {
  const hit = world.raycast(point.clone().add(new THREE.Vector3(0, 2, 0)), down, 5);
  assert.ok(hit, 'courier approach has support below feet');
  return hit.point.y;
}
function standInFront(site, distance = 1.2) {
  player.position.copy(site.point).addScaledVector(site.front, distance);
  player.position.y = groundAt(player.position);
  player.velocity.set(0, 0, 0);
  player.mode = 'onFoot';
  player.state = 'idle';
  player.grounded = true;
  return player.position;
}
for (const site of [job.pickup, job.dropoff]) {
  standInFront(site, 1.2);
  assert.ok(capsuleSpawnIsClear(world, player.position), `clear courier capsule outside ${site.entranceId}`);
  assert.ok(valleyInteraction(world, player, site.point).allowed, `clear on-foot door LOS at ${site.entranceId}`);
  standInFront(site, 2.05);
  assert.equal(valleyInteraction(world, player, site.point).allowed, false, 'door reach remains two metres');
  standInFront(site, 1.2);
  player.mode = 'driving';
  physics.meshPosition.copy(player.position);
  assert.equal(valleyInteraction(world, player, site.point).allowed, false, 'vehicle cannot collect or deliver');
  player.mode = 'entering';
  assert.equal(valleyInteraction(world, player, site.point).allowed, false, 'vehicle entry cannot collect');
}
// A real rotated party wall must block an otherwise nearby delivery LOS and a
// high-speed swept capsule. This detects a missing identity-grid/BVH adapter.
const lot = world.placements.find(p => p.key === VALLEY_JOB.dropoffEntranceId);
const transform = new THREE.Matrix4().makeRotationY(lot.angle).setPosition(lot.x, lot.y, lot.z);
const outsideWall = new THREE.Vector3(3.6, .325, 0).applyMatrix4(transform);
const insideWall = new THREE.Vector3(2.2, .325, 0).applyMatrix4(transform);
player.position.copy(outsideWall);
player.mode = 'onFoot';
assert.equal(valleyInteraction(world, player, insideWall).reason, 'blocked');
const sweepPosition = new THREE.Vector3(4, .325, 0).applyMatrix4(transform);
const sweepVelocity = new THREE.Vector3(-15, 0, 0).transformDirection(transform).multiplyScalar(15);
moveCapsuleSwept(world, sweepPosition, sweepVelocity, .3);
const resolvedLocal = sweepPosition.clone().applyMatrix4(transform.clone().invert());
assert.ok(resolvedLocal.x > 3.3, `native courier crossed rotated party wall: x=${resolvedLocal.x}`);
console.log('PASS real door support/LOS, exact 2 m eligibility, mode restrictions and rotated wall capsule blocking');

// Exercise actual exit, camera-relative walk and re-entry at the pickup court.
const parked = job.pickup.point.clone().addScaledVector(job.pickup.front, 11);
parked.y = groundAt(parked) + 2.5;
physics.meshPosition.copy(parked);
physics.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-job.pickup.front.x, -job.pickup.front.z));
player.mode = 'driving';
assert.ok(player.exitVehicle(), 'native parked truck exit clears the facade');
const initialDistance = player.position.distanceTo(job.pickup.point);
const walking = { moveAxes: () => ({ x: 0, y: 1 }), held: () => false, pressed: () => false };
for (let i = 0; i < 12 * 120 && !valleyInteraction(world, player, job.pickup.point).allowed; i++) {
  const forward = job.pickup.point.clone().sub(player.position).setY(0).normalize();
  player.updateFixed(1 / 120, walking, forward);
}
assert.ok(valleyInteraction(world, player, job.pickup.point).allowed, 'native courier can walk from parked truck to actual pickup');
assert.ok(player.position.distanceTo(job.pickup.point) < initialDistance - 5);
let accept = true;
job.update(0, { pressed: action => action === 'accept' && accept && (accept = false, true) });
assert.equal(job.state, 'delivering');
assert.equal(job.order.timer, 480, 'timer begins only on collection');
job.update(20);
assert.equal(job.order.timer, 460);
job.paused = true;
job.update(50, { pressed: () => true });
assert.equal(job.order.timer, 460, 'pause preserves deadline');
job.paused = false;
// Walk back to the same parked truck using native control, rather than replacing
// the enter/exit state machine with a delivery-specific transition.
for (let i = 0; i < 12 * 120 && player.position.distanceTo(physics.meshPosition) > 4.5; i++) {
  const forward = physics.meshPosition.clone().sub(player.position).setY(0).normalize();
  player.updateFixed(1 / 120, walking, forward);
}
assert.ok(player.beginEnterVehicle(), 'native courier enters the same parked truck');
for (let i = 0; i < 300 && !player.isDriving; i++) player.updateFixed(1 / 120, walking, job.pickup.front);
assert.ok(player.isDriving);
console.log('PASS native exit → walk → E collection → walk → vehicle entry, with pause and collection timer');

// The full 7.23 km road drive is validated independently by rural-valley-check;
// move the fixture to the destination to exercise completion eligibility here.
standInFront(job.dropoff, 1.2);
assert.ok(job.interact());
assert.equal(job.state, 'result');
assert.equal(job.result.elapsed, 20);
assert.ok(job.result.timeTip > 0);
assert.equal(job.interact(), false);
assert.equal(events.filter(event => event === 'delivered').length, 1, 'completion is exactly once');
job.restart();
assert.equal(job.state, 'toPickup');
assert.equal(job.order.timer, 480);
assert.equal(job.result, null);
assert.equal(job.interact(), false, 'restart requires collection at pickup again');
standInFront(job.pickup);
job.interact();
job.update(500);
assert.equal(job.order.timer, 0);
standInFront(job.dropoff);
assert.ok(job.interact(), 'late food can still be delivered');
assert.equal(job.result.lateBy, 20);
assert.equal(job.result.timeTip, 0);
job.freePlay();
assert.equal(job.target, null);
assert.equal(job.active, false);
job.update(100, { pressed: () => true });
assert.equal(job.state, 'freePlay');
job.restart();
assert.equal(job.state, 'toPickup');
console.log('PASS session-only on-time/late result, exactly-once completion, free play and deterministic restart');
console.log(JSON.stringify({ routeM: Math.round(job.route.distance), forwardRoadM: Math.round(job.route.forwardDistance), reverseRoadM: Math.round(job.route.reverseDistance), seconds: job.duration }));
// Scenery loads after the base world. Rebuilding that single BVH must also
// refresh the courier's tile bounds, rather than silently retaining old ground.
const rebuiltWallX = world.grid.cellBounds[0].max.x + 5;
const rebuiltWallY = job.pickup.point.y;
const rebuiltWallZ = job.pickup.point.z;
const newWall = new THREE.BoxGeometry(.2, 3, 6).translate(rebuiltWallX, rebuiltWallY + 1.5, rebuiltWallZ);
world.addCollisionParts([newWall]);
newWall.dispose();
refreshCourierCollision(world);
assert.notEqual(world.bvh, originalBVH);
assert.ok(world.grid.cellBounds[0].max.x > rebuiltWallX);
const afterRebuild = new THREE.Vector3(rebuiltWallX - 1, rebuiltWallY, rebuiltWallZ);
moveCapsuleSwept(world, afterRebuild, new THREE.Vector3(12, 0, 0), .2);
assert.ok(afterRebuild.x < rebuiltWallX - .4, 'courier collision follows late scenery BVH and bounds');
console.log('PASS shared scenery collision rebuild updates native courier BVH and bounds');
world.dispose();
