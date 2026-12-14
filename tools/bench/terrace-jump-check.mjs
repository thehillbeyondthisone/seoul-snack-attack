// Scoring contract checks with controlled native-shaped pose samples. These
// verify rules/gates, not the physical jump; full-scene truck trials own that.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TerraceJump } from '../../src/game/terrace-jump.js';

globalThis.localStorage = { getItem() { throw new Error('Jump read storage'); }, setItem() { throw new Error('Jump wrote storage'); } };
const layout = { forward: new THREE.Vector3(0, 0, 1), landward: new THREE.Vector3(1, 0, 0),
  frame: p => ({ station: p.z, cross: p.x }), runway: { start: 0, end: 128, width: 16 },
  ramp: { start: 60, end: 68, width: 4.8 }, landing: { start: 68, end: 88 }, braking: { start: 88, end: 123 } };
const live = { active: true, paused: false, deliveryActive: false, driving: true };
const dt = 1 / 120;
function fixture() {
  const game = new TerraceJump({ layout });
  const physics = { position: new THREE.Vector3(0, 1, 0), quaternion: new THREE.Quaternion(),
    velocity: new THREE.Vector3(0, 0, 40 / 3.6), groundedWheels: 4,
    params: { collisionHalf: new THREE.Vector3(1.05, .9, 2.7) } };
  function step(options = {}) {
    game.step(dt, physics, { ...live, ...options });
  }
  function travel(to, contacts = 4, speedKmh = 40) {
    physics.groundedWheels = contacts; physics.velocity.set(0, 0, speedKmh / 3.6);
    while (physics.position.z < to) {
      physics.position.z = Math.min(to, physics.position.z + physics.velocity.z * dt); step();
    }
  }
  function launch() {
    step(); travel(69.5); assert.equal(game.state, 'ramp');
    physics.groundedWheels = 0; physics.position.z += physics.velocity.z * dt; step();
    assert.equal(game.state, 'airborne');
  }
  function land() {
    for (let i = 0; i < 59; i++) { physics.position.z += physics.velocity.z * dt; step(); }
    physics.groundedWheels = 4; physics.position.z += physics.velocity.z * dt; step();
    assert.equal(game.state, 'landing');
  }
  function finish() {
    travel(96); physics.velocity.set(0, 0, 0);
    for (let i = 0; i < 100; i++) step();
    assert.equal(game.state, 'result');
  }
  return { game, physics, step, travel, launch, land, finish };
}

const clean = fixture(); clean.launch(); clean.land(); clean.finish();
const first = clean.game.snapshot();
assert.equal(first.completed, 1); assert.equal(first.result.ok, true);
assert.ok(first.result.airtime >= .49 && first.result.airtime <= .51);
assert.ok(first.result.landingDistance > 5 && first.result.landingDistance < 6);
assert.ok(first.result.stopDistance > 20 && first.result.stopDistance < 22);
assert.equal(first.result.metrics.targetSpeed, true);
assert.equal(first.result.breakdown.targetSpeed, 100);
assert.equal(first.best.score, first.result.score);
assert.ok(first.result.score > 300);
for (let i = 0; i < 200; i++) clean.step();
assert.equal(clean.game.completed, 1, 'stationary result cannot score repeatedly');
assert.equal(clean.game.consumeEvents().filter(e => e.type === 'result').length, 1);
assert.equal(clean.game.consumeEvents().length, 0, 'events drain without changing the result');
const best = first.best.score;
assert.equal(clean.game.resetReview(live).ok, true);
assert.equal(clean.game.best.score, best, 'retry keeps the session best');
assert.equal(clean.game.result, null); assert.equal(clean.game.previous, null);
console.log('PASS measured airtime/distance/control/stop, exactly-once result and session-only retry');

const pause = fixture(); pause.launch();
const airBeforePause = pause.game.snapshot().metrics.airSeconds;
pause.game.step(9, pause.physics, { ...live, paused: true });
assert.equal(pause.game.snapshot().metrics.airSeconds, airBeforePause, 'pause does not add airtime');
pause.land(); pause.finish(); assert.equal(pause.game.completed, 1);
for (const [reason, context] of [['inactive', { ...live, active: false }], ['paused', { ...live, paused: true }], ['delivery', { ...live, deliveryActive: true }], ['onFoot', { ...live, driving: false }]]) {
  assert.deepEqual(pause.game.resetReview(context), { ok: false, reason });
}
const interrupted = fixture(); interrupted.launch();
interrupted.step({ deliveryActive: true });
assert.equal(interrupted.game.state, 'ready'); assert.equal(interrupted.game.completed, 0);
assert.match(interrupted.game.message, /cancelled/);
interrupted.travel(90, 4); for (let i = 0; i < 100; i++) interrupted.step();
assert.equal(interrupted.game.completed, 0, 'delivery interruption cannot stitch two flight segments');
console.log('PASS pause freeze and inactive/delivery/on-foot retry gates');

const crash = fixture(); crash.launch(); crash.game.notifyCrash(4); crash.step();
assert.equal(crash.game.snapshot().result.reason, 'crash'); assert.equal(crash.game.completed, 0);
const earlyCrash = fixture(); earlyCrash.step(); earlyCrash.travel(10); earlyCrash.game.notifyCrash(4); earlyCrash.step();
for (let i = 0; i < 10; i++) earlyCrash.step();
assert.equal(earlyCrash.game.state, 'busted', 'an early crash message survives until an actual new approach or retry');
assert.equal(earlyCrash.game.attempts, 1);
const miss = fixture(); miss.launch(); miss.physics.position.x = 8; miss.step();
assert.equal(miss.game.snapshot().result.reason, 'repositioned');
const edge = fixture(); edge.launch();
for (let i = 0; i < 100; i++) { edge.physics.position.x += .04; edge.physics.position.z += edge.physics.velocity.z * dt; edge.physics.velocity.x = 4.8; edge.step(); }
edge.physics.groundedWheels = 4; edge.step();
assert.equal(edge.game.completed, 0, 'sideways landing cannot earn a result');
assert.equal(edge.game.state, 'busted');
const runout = fixture(); runout.launch(); runout.land(); runout.travel(124);
assert.equal(runout.game.snapshot().result.reason, 'runout');
const warped = fixture(); warped.step(); warped.physics.position.z = 72; warped.physics.groundedWheels = 0; warped.step();
assert.equal(warped.game.snapshot().result.reason, 'repositioned');
const lipStart = fixture(); lipStart.physics.position.z = 69; lipStart.physics.groundedWheels = 0; lipStart.step();
lipStart.travel(95); for (let i = 0; i < 100; i++) lipStart.step();
assert.equal(lipStart.game.completed, 0, 'starting at the lip cannot count as an approach');
console.log('PASS crash, missed line, uncontrolled landing, runout and reset/teleport rejection');

// Normal return drives do not need a button: a complete fresh approach rearms.
clean.physics.position.set(16, 1, 10); clean.physics.velocity.set(0, 0, -4); clean.step();
clean.physics.position.set(0, 1, 0); clean.physics.velocity.set(0, 0, 40 / 3.6); clean.step();
clean.step(); assert.equal(clean.game.state, 'approach');
clean.travel(69.5); clean.physics.groundedWheels = 0; clean.physics.position.z += clean.physics.velocity.z * dt; clean.step();
assert.equal(clean.game.state, 'airborne'); clean.land(); clean.finish();
assert.equal(clean.game.completed, 2); assert.equal(clean.game.best.score, best);
assert.equal(clean.game.snapshot().result.personalBest, false, 'equal score is not a new personal best');
console.log('PASS fresh return approach rearms and equal scores preserve the prior best');
console.log('Terrace scoring contracts pass. Native flight, stopping and ordinary fun require separate truck/play trials.');
