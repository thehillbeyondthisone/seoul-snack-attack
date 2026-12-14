import assert from 'node:assert/strict';
import * as THREE from 'three';
import { marketFixture, DT } from './midnight-market-fixture.mjs';
import { createBowling, upperBowlingLayout } from '../../src/midnight/bowling.js';
import { createMokpoActivities } from '../../src/game/mokpo-activities.js';
import { createCourierGear } from '../../src/game/courier-gear.js';

const fixture = await marketFixture();
const { world, physics, player, market, events } = fixture;
const results = [];
const activities = await createMokpoActivities(fixture);
player.propFacade = activities.propFacade;
const gear = await createCourierGear({ ...fixture, activities });
const bowl = await createBowling({ ...fixture, best: 2, onResult: value => results.push(value) });
const lane = upperBowlingLayout(world), { global, layout } = lane;
const entrance = world.entrances.find(e => e.districtId === 'mokpo-upper');
const door = new THREE.Vector3(...entrance.position);
const d = world.districtSpawn('mokpo-upper');
physics.place(d.position, d.heading);
physics.controls = { throttle: 0, brake: 0, steer: 0, handbrake: true };
for (let i = 0; i < 240; i++) physics.step(DT);
const truck = physics.position.clone();
let samples = 0, clearance = Infinity;
for (let x = -6.6; x <= 6.61; x += .24) for (let z = -2.65; z <= 2.66; z += .24) {
  const p = global(x, z);
  const hit = world.findGround(p.x, p.z);
  assert.ok(hit && Math.abs(hit.point.y - p.y) < .01, 'unobstructed level apron');
  clearance = Math.min(clearance, p.distanceTo(door));
  assert.ok(p.distanceTo(truck) > 5 && world.index.nearest(p.x, p.z).distance > 14, 'parking and roads clear');
  assert.ok(world.activityLayout.lookout.route.every(q => p.distanceTo(q) > 4), 'lookout clear');
  samples++;
}
assert.ok(clearance > 6);
for (const item of [...layout.crates, ...layout.pins]) {
  const p = global(...item.point), support = world.findGround(p.x, p.z);
  assert.ok(Math.abs(support.point.y - p.y) < .01);
}
console.log('PASS Naru court, full static support, traffic lane, lookout and shop access', { samples, clearance });

const pace = { moveAxes: () => ({ x: 0, y: 1 }), held: () => false, pressed: () => false };
const idle = { ...pace, moveAxes: () => ({ x: 0, y: 0 }) };
const aim = new THREE.Vector3();
function step(pressed = false, to = null) {
  gear.beforeCharacterFixed(DT);
  if (to) aim.subVectors(to, player.position).setY(0).normalize();
  player.updateFixed(DT, to ? pace : idle, aim);
  activities.updateFixed(DT);
  gear.afterPhysicsFixed(DT);
  const owned = bowl.fixed(DT, pressed);
  market.fixed(DT, !owned && pressed);
  bowl.update(DT, false, .5);
  return owned;
}
step(true); step();
assert.equal(events.filter(e => e.id === 'bell').length, 1, 'driving retains bell');
assert.equal(bowl.snapshot().throws, 0);
assert.ok(player.exitVehicle());
const walk = target => {
  for (let i = 0; i < 1100 && player.position.distanceTo(target) > .28; i++) step(false, target);
  assert.ok(player.position.distanceTo(target) <= .3, JSON.stringify({ position: player.position, target }));
  for (let i = 0; i < 40; i++) step();
};
walk(bowl.start);
assert.ok(bowl.snapshot().ready, 'native walk to scoring box');
assert.equal(bowl.snapshot().best, 2);
assert.ok(step(true));
bowl.cancel();
step();
assert.equal(bowl.snapshot().throws, 0, 'a pause cannot release a crate');
const activeCrate = activities.placements[0].handle;
const savedCrate = activities.world.getPose(activeCrate).position;
const pins = bowl.group.getObjectByName('Naru · pin');
const matrices = () => Array.from(pins.instanceMatrix.array);
const atRest = matrices();
function roll(ticks, expected) {
  for (let i = 0; i < ticks; i++) assert.equal(step(true), true);
  const before = bowl.snapshot();
  assert.equal(before.aiming, true);
  if (expected) assert.equal(before.aim, 0);
  assert.ok(step(false));
  const launched = bowl.snapshot();
  assert.equal(launched.state, 'rolling');
  assert.equal(launched.score, before.score, 'no free points on throw');
  bowl.update(4, true);
  assert.deepEqual(bowl.snapshot(), launched, 'renderer cannot advance the score');
  assert.ok(bowl.rerack());
  assert.equal(bowl.snapshot().state, 'rolling', 'no mid-flight reset');
  let i = 0;
  while (bowl.snapshot().state === 'rolling' && i++ < 900) step();
  assert.ok(i < 900);
  return bowl.snapshot();
}
const one = roll(40, true);
assert.equal(one.state, 'ready');
assert.ok(one.score > 0 && one.score < 6);
assert.notDeepEqual(matrices(), atRest);
const two = roll(40, true);
assert.equal(two.state, 'result');
assert.equal(two.score, 6);
assert.equal(two.best, 6);
assert.equal(results.length, 1);
assert.equal(two.result, 'CLEAN SPARE!');
for (let i = 0; i < 100; i++) step();
assert.equal(results.length, 1);
assert.ok(bowl.rerack());
assert.deepEqual(matrices(), atRest);
assert.equal(bowl.snapshot().best, 6);
roll(1); const rapid = roll(1);
assert.equal(rapid.state, 'result');
assert.ok(rapid.score < two.score);
assert.equal(results.length, 2);
assert.equal(rapid.best, 6);
assert.equal(events.filter(e => e.id === 'bell').length, 1, 'the two rounds consumed no market bell presses');
assert.ok(truck.distanceTo(physics.position) < 1e-6 && !gear.tow.snapshot().attached);
assert.ok(activities.world.getPose(activeCrate).position.distanceTo(savedCrate) < .001, 'activity crate untouched');
console.log('PASS native exit, foot approach, pause, two throws, physical spare, rerack and replay', {
  first: one.score, spare: two.score, quick: rapid.score, results,
});
walk(global(-7.2, 0));
assert.equal(bowl.rerack(), false);
physics.place(global(0, 0, 2.5), bowl.heading);
step();
assert.ok(bowl.snapshot().blocked && !pins.visible, 'truck closes lane');
physics.place(d.position, d.heading);
step();
assert.ok(!bowl.snapshot().blocked && pins.visible);
assert.equal(bowl.snapshot().score, 0);
assert.equal(bowl.snapshot().best, 6);
bowl.dispose(); bowl.dispose();
assert.equal(bowl.group.parent, null);
gear.dispose(); market.dispose(); activities.dispose(); world.dispose();
console.log('PASS truck exclusion, no scoring after exit, independent gear and disposal');
