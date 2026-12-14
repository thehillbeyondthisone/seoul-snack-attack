import assert from 'node:assert/strict';
import * as THREE from 'three';
import { routeIndex } from '../../src/world/geodata-study.js';
import { ValleyDelivery, VALLEY_JOB, createValleyDeliveryVisuals } from '../../src/game/valley-delivery.js';
import { KEEP_LEVEL_DISH, KEEP_LEVEL_DISH_ID, RESTAURANTS, SNACK_STREET_RESTAURANTS } from '../../src/game/data/restaurants.js';
import { keepLevelDamage, keepLevelVehicleSample } from '../../src/game/keep-level-food.js';
import { Orders } from '../../src/game/orders.js';

globalThis.localStorage = { getItem() { throw Error('Food test read storage'); }, setItem() { throw Error('Food test wrote storage'); } };
const near = (a, b, name) => assert.ok(Math.abs(a - b) < 1e-8, `${name}: ${a} vs ${b}`);
const axes = { pitch: new THREE.Vector3(1, 0, 0), roll: new THREE.Vector3(0, 0, 1), yaw: new THREE.Vector3(0, 1, 0) };
const vehicle = (axis, angle, airTime = 0) => ({ quaternion: new THREE.Quaternion().setFromAxisAngle(axes[axis], angle), airTime, rollAngle: 0 });
for (const axis of ['pitch', 'roll']) {
  near(keepLevelVehicleSample(vehicle(axis, .25)).tiltRadians, .25, `${axis} samples body tilt`);
  near(keepLevelVehicleSample(vehicle(axis, Math.PI)).tiltRadians, Math.PI, `${axis} inverted pose`);
  assert.equal(keepLevelDamage(1, keepLevelVehicleSample(vehicle(axis, .16))).qualityLoss, 0, 'exact tilt boundary is safe');
}
near(keepLevelVehicleSample(vehicle('yaw', 2)).tiltRadians, 0, 'heading does not count as tilt');
const supported = (grade, bodyAngle = grade) => {
  const normal = new THREE.Vector3(0, 1, 0).applyQuaternion(vehicle('pitch', grade).quaternion);
  return { ...vehicle('pitch', bodyAngle), groundedWheels: 4,
    wheels: Array.from({ length: 4 }, () => ({ grounded: true, normal: normal.clone() })) };
};
const gradeOptions = { compensateGroundGrade: true }, slope = supported(.45);
const slopeSample = keepLevelVehicleSample(slope, gradeOptions);
near(slopeSample.tiltRadians, 0, 'settled sloped road is a level supported tray');
near(slopeSample.bodyTiltRadians, .45, 'world tilt remains available for review');
assert.equal(slopeSample.gradeCompensated, true);
assert.equal(keepLevelDamage(2, slopeSample).qualityLoss, 0, 'grade alone does not damage isolated tray');
near(keepLevelVehicleSample(slope).tiltRadians, .45, 'ordinary orders retain their default world reference');
const leaning = keepLevelVehicleSample(supported(.45, .65), gradeOptions);
near(leaning.tiltRadians, .2, 'suspension lean is measured relative to grade');
assert.equal(keepLevelDamage(1, leaning).qualityLoss, 14, 'relative body lean still spills');
slope.wheels[1].normal.negate(); slope.wheels[3].normal.negate();
near(keepLevelVehicleSample(slope, gradeOptions).tiltRadians, 0, 'mixed triangle winding stays in world-up hemisphere');
const edge = supported(.45); edge.groundedWheels = 1; edge.wheels.slice(1).forEach(w => w.grounded = false);
assert.equal(keepLevelVehicleSample(edge, gradeOptions).gradeCompensated, false, 'one wheel is not a support plane');
edge.groundedWheels = 3; edge.wheels[1].grounded = true; edge.wheels[1].normal.set(0, 0, 0);
assert.equal(keepLevelVehicleSample(edge, gradeOptions).gradeCompensated, false, 'counter alone cannot replace valid wheel normals');
const wall = supported(Math.acos(.3));
assert.equal(keepLevelVehicleSample(wall, gradeOptions).gradeCompensated, false, 'near-wall contacts cannot supply a reference');
const upsideDown = supported(0, Math.PI); upsideDown.wheels.forEach(w => w.normal.negate());
const invertedSupport = keepLevelVehicleSample(upsideDown, gradeOptions);
assert.equal(invertedSupport.gradeCompensated, false); near(invertedSupport.tiltRadians, Math.PI, 'inversion cannot borrow down-facing wheel support');
const inAir = supported(.45); inAir.groundedWheels = 0; inAir.wheels.forEach(w => w.grounded = false); inAir.airTime = .5;
const airborneSample = keepLevelVehicleSample(inAir, gradeOptions);
assert.equal(airborneSample.gradeCompensated, false); near(airborneSample.tiltRadians, .45, 'airborne body returns to world reference');
assert.equal(keepLevelDamage(1, airborneSample).qualityLoss, 14);
for (const sample of [{ tiltRadians: .16, airSeconds: .25 }, { tiltRadians: 0, airSeconds: 0 }]) assert.equal(keepLevelDamage(5, sample).qualityLoss, 0);
assert.equal(keepLevelDamage(1, { tiltRadians: .16001 }).qualityLoss, 14);
assert.equal(keepLevelDamage(1, { airSeconds: .25001 }).spillGain, 30);
assert.equal(keepLevelDamage(1, { tiltRadians: .3, airSeconds: 1 }).qualityLoss, 14, 'combined hazards do not double-charge');
for (const dt of [0, -1, NaN, Infinity]) assert.equal(keepLevelDamage(dt, { tiltRadians: .3 }).qualityLoss, 0);
for (const hz of [30, 60, 120, 240]) {
  let loss = 0; for (let i = 0; i < hz * 2; i++) loss += keepLevelDamage(1 / hz, { tiltRadians: .3 }).qualityLoss;
  near(loss, 28, `two-second exposure at ${hz} Hz`);
}
assert.ok(RESTAURANTS.find(r => r.id === 'tteokbokki').dishes.includes(KEEP_LEVEL_DISH));
assert.ok(SNACK_STREET_RESTAURANTS.find(r => r.id === 'patchwork-pocha').dishes.includes(KEEP_LEVEL_DISH));
console.log('PASS open-tray menu entry, pitch/roll/inverted samples, thresholds and subdivision-independent damage');
console.log('PASS supported road grade, relative suspension lean, mixed winding and invalid/inverted/air support rejection');

const world = {
  index: routeIndex({ points: [[0, 0, 0], [100, 0, 0], [100, 0, 100], [0, 0, 100], [0, 0, 0]] }),
  entrances: [
    { id: VALLEY_JOB.pickupEntranceId, asset: 'patchwork-pocha', position: [0, 0, 0], front: [0, 0, 1] },
    { id: VALLEY_JOB.dropoffEntranceId, asset: 'moon-hotteok', position: [100, 0, 100], front: [0, 0, 1] },
  ], raycast: () => null,
};
const physics = { ...vehicle('roll', .3), meshPosition: new THREE.Vector3() };
const player = { mode: 'onFoot', position: new THREE.Vector3(0, 0, 1), phys: physics, isStunting: false };
const job = new ValleyDelivery({ world, player, timing: 'relaxed', dishId: KEEP_LEVEL_DISH_ID });
const stand = site => { player.mode = 'onFoot'; player.position.copy(site.point).addScaledVector(site.front, 1); };
assert.equal(job.order.dish, KEEP_LEVEL_DISH);
job.stepFood(10); near(job.quality, 100, 'pickup leg has no carried food');
assert.ok(job.interact());
job.update(9999); job.stepFood(10); near(job.quality, 100, 'walking and relaxed time cannot damage tray');
player.mode = 'driving'; physics.quaternion.identity();
job.stepFood(100); near(job.quality, 100, 'upright vehicle idle has no decay');
Object.assign(physics, supported(.45)); job.stepFood(10);
near(job.quality, 100, 'isolated delivery opts into supported-grade compensation');
assert.equal(job.snapshot().gradeCompensated, true); near(job.snapshot().bodyTiltDegrees, .45 * 180 / Math.PI, 'QA retains body tilt');
physics.groundedWheels = 0;
physics.quaternion.copy(vehicle('pitch', .3).quaternion);
job.stepFood(1); near(job.quality, 86, 'real pitched vehicle sample damages carried tray');
job.paused = true; job.stepFood(100); near(job.quality, 86, 'pause freezes food'); job.paused = false;
player.mode = 'entering'; job.stepFood(100); near(job.quality, 86, 'entry animation is not vehicle travel');
player.mode = 'onFoot'; job.stepFood(100); near(job.quality, 86, 'walking retains partial damage');
const prior = { state: job.state, dish: job.order.dish, timing: job.timing, quality: job.quality, target: job.target };
assert.throws(() => job.restart({ timing: 'timed', dishId: 'missing-dish' }), /Unknown pickup dish/);
assert.deepEqual({ state: job.state, dish: job.order.dish, timing: job.timing, quality: job.quality, target: job.target }, prior, 'invalid dish restart is atomic');
assert.throws(() => job.restart({ timing: 'invalid', dishId: KEEP_LEVEL_DISH_ID }), /timing/);
stand(job.dropoff); assert.ok(job.interact());
near(job.result.condition, .86, 'result carries final condition'); near(job.result.qualityLost, 14, 'result carries quality loss');
assert.equal(job.result.elapsed, null); assert.equal(job.result.timeTip, 0);
assert.equal(job.result.total, job.order.payout, 'isolated prototype does not invent a new payout economy');
job.stepFood(5); near(job.quality, 86, 'completed result cannot accrue damage');
console.log('PASS pickup/pause/walking/entry/result gates, relaxed time, exact physical loss and atomic dish selection');

stand(job.pickup); job.restart({ timing: 'timed', dishId: KEEP_LEVEL_DISH_ID }); assert.ok(job.interact());
player.mode = 'driving'; physics.quaternion.copy(vehicle('roll', Math.PI).quaternion); job.stepFood(1);
const carriedDish = job.order.dish, damaged = job.quality; job.update(10);
assert.ok(job.continueRelaxed()); assert.equal(job.order.dish, carriedDish); near(job.quality, damaged, 'continue relaxed retains damage');
job.stepFood(20); near(job.quality, 0, 'damage clamps at zero');
physics.quaternion.identity(); job.stepFood(20); near(job.quality, 0, 'stable driving never heals food');
stand(job.dropoff); assert.ok(job.interact(), 'zero-quality food remains deliverable'); assert.equal(job.result.condition, 0);
job.restart({ dishId: KEEP_LEVEL_DISH_ID }); near(job.quality, 100, 'fresh collection restores a new tray');
assert.equal(job.state, 'toPickup'); job.freePlay(); player.mode = 'driving'; job.stepFood(10); near(job.quality, 100, 'free play freezes old food state');
job.restart(); assert.equal(job.order.dish.models[0], 'tteokbokki-cup', 'default job keeps original dish');
assert.equal(job.snapshot().condition, null); assert.equal(job.snapshot().foodStatus, null);
stand(job.pickup); assert.ok(job.interact()); player.mode = 'driving'; physics.quaternion.copy(vehicle('roll', Math.PI).quaternion); job.stepFood(10); near(job.quality, 100, 'default study dish has no new condition rules');
console.log('PASS relaxed conversion preserves tray, zero-quality delivery, reset/free-play and default job isolation');

// Exercise the actual main-order quality handler, keeping its baseline decay
// and unrelated soup/fragile behavior while sharing the level rule.
const regular = Object.create(Orders.prototype);
Object.assign(regular, { order: { dish: KEEP_LEVEL_DISH }, phys: { ...vehicle('pitch', .3), latG: 0, longG: 0 }, quality: 100, spillMeter: 0 });
regular._updateQuality(1); near(regular.quality, 85.8, 'main order retains baseline decay plus level loss'); near(regular.spillMeter, 30, 'main order shares physical spill rate');
regular.order.dish = { type: 'normal' }; regular.quality = 100; regular._updateQuality(1); near(regular.quality, 99.8, 'unrelated type keeps only its prior baseline');
regular.order.dish = { type: 'melts' }; regular.quality = 100; regular._updateQuality(1); near(regular.quality, 98.9, 'melting rate unchanged');

// Visual attitude follows the actual truck only for this dish, and resets at
// courier transition. Inject a mesh to avoid any network/GLB dependency here.
const scene = new THREE.Scene(), courier = new THREE.Group(); scene.add(courier);
let listener;
const visualDelivery = { active: false, state: 'freePlay', target: new THREE.Vector3(), order: { dish: KEEP_LEVEL_DISH },
  player: { isDriving: true, phys: { ...vehicle('pitch', .4), meshPosition: new THREE.Vector3() }, group: courier },
  subscribe: value => { listener = value; return () => {}; } };
const visuals = createValleyDeliveryVisuals({ scene, delivery: visualDelivery, compact: true });
const model = new THREE.Mesh(new THREE.BoxGeometry(1, .1, 1), new THREE.MeshBasicMaterial());
visuals.food.root.add(model); visuals.food.models = [model]; visuals.food.root.visible = true;
visualDelivery.active = true; visualDelivery.state = 'delivering'; visuals.update(1 / 60);
near(Math.abs(visuals.food.root.quaternion.dot(visualDelivery.player.phys.quaternion)), 1, 'truck tray visual follows full native quaternion');
visualDelivery.player.isDriving = false; visuals.update(1 / 60);
near(visuals.food.root.rotation.x, 0, 'courier food clears pitch'); near(visuals.food.root.rotation.z, 0, 'courier food clears roll');
visuals.dispose(); model.geometry.dispose(); model.material.dispose();
console.log('PASS regular-order parity and level-only truck tilt/courier visual reset');
