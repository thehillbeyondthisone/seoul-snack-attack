// Timing policies share the established door rules; the native valley check
// separately exercises physical walking, collection and vehicle transitions.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { routeIndex } from '../../src/world/geodata-study.js';
import { ValleyDelivery, VALLEY_JOB } from '../../src/game/valley-delivery.js';

globalThis.localStorage = {
  getItem() { throw Error('Delivery timing read persistent storage'); },
  setItem() { throw Error('Delivery timing wrote persistent storage'); },
};
const world = {
  index: routeIndex({ points: [[0, 0, 0], [100, 0, 0], [100, 0, 100], [0, 0, 100], [0, 0, 0]] }),
  entrances: [
    { id: VALLEY_JOB.pickupEntranceId, asset: 'patchwork-pocha', position: [0, 0, 0], front: [0, 0, 1] },
    { id: VALLEY_JOB.dropoffEntranceId, asset: 'moon-hotteok', position: [100, 0, 100], front: [0, 0, 1] },
  ],
  raycast: () => null,
};
const player = { mode: 'onFoot', position: new THREE.Vector3(0, 0, 1), isStunting: false };
const events = [];
const start = timing => new ValleyDelivery({ world, player, timing,
  onEvent: event => events.push(event.type), duration: 240 });
function stand(site) { player.position.copy(site.point).addScaledVector(site.front, 1); }
function untimed(snapshot) {
  assert.equal(snapshot.timing, 'relaxed');
  assert.equal(snapshot.timedResultEligible, false);
  assert.equal(snapshot.seconds, null);
  assert.equal(snapshot.totalSeconds, null);
  assert.equal(snapshot.elapsed, null);
}

const relaxed = start('relaxed');
untimed(relaxed.snapshot());
relaxed.update(999);
assert.equal(relaxed.elapsed, 0, 'no hidden clock before collection');
assert.ok(relaxed.interact());
const food = relaxed.order.dish;
relaxed.update(99999);
assert.equal(relaxed.elapsed, 0, 'relaxed delivery does not accumulate elapsed time');
assert.equal(relaxed.order.timer, null);
untimed(relaxed.snapshot());
stand(relaxed.dropoff);
relaxed.paused = true;
assert.equal(relaxed.interact(), false, 'pause still blocks delivery');
relaxed.paused = false;
assert.ok(relaxed.interact());
assert.equal(relaxed.result.elapsed, null);
assert.equal(relaxed.result.lateBy, null);
assert.equal(relaxed.result.timeTip, 0);
assert.equal(relaxed.result.total, relaxed.order.payout);
assert.equal(relaxed.order.dish, food);
assert.equal(relaxed.interact(), false, 'delivery still completes once');
assert.equal(relaxed.continueRelaxed(), false, 'completed results cannot change policy');
console.log('PASS relaxed pickup/delivery, no elapsed clock or late penalty, pause and exactly-once completion');

stand(relaxed.pickup);
relaxed.restart({ timing: 'timed' });
assert.equal(relaxed.state, 'toPickup');
assert.equal(relaxed.order.timer, 240);
assert.equal(relaxed.snapshot().timedResultEligible, true);
assert.ok(relaxed.interact());
relaxed.update(75);
assert.equal(relaxed.order.timer, 165);
const priorOrder = relaxed.order, priorTarget = relaxed.target;
assert.ok(relaxed.continueRelaxed());
assert.equal(relaxed.order, priorOrder);
assert.equal(relaxed.target, priorTarget);
assert.equal(relaxed.state, 'delivering');
assert.equal(relaxed.order.dish, food);
assert.equal(relaxed.elapsed, 75, 'existing timed evidence retained internally');
untimed(relaxed.snapshot());
relaxed.update(900);
assert.equal(relaxed.elapsed, 75, 'relaxed transition freezes internal timing evidence');
assert.equal(relaxed.continueRelaxed(), false, 'transition is idempotent');
stand(relaxed.dropoff);
assert.ok(relaxed.interact());
assert.equal(relaxed.result.elapsed, null);
assert.equal(relaxed.result.timeTip, 0);
assert.equal(relaxed.result.timedResultEligible, false);
assert.equal(events.filter(type => type === 'timingChanged').length, 1);
console.log('PASS continue relaxed preserves carried food/destination and permanently drops timed result eligibility');

relaxed.restart();
assert.equal(relaxed.timing, 'relaxed', 'ordinary restart retains chosen policy');
assert.equal(relaxed.state, 'toPickup');
relaxed.restart({ timing: 'timed' });
assert.equal(relaxed.state, 'toPickup', 'regaining timing requires another collection');
assert.equal(relaxed.interact(), false, 'restart cannot carry the previous food to timed dropoff');
stand(relaxed.pickup);
assert.ok(relaxed.interact());
relaxed.update(250);
stand(relaxed.dropoff);
assert.ok(relaxed.interact());
assert.equal(relaxed.result.lateBy, 10, 'timed late result remains available');
assert.equal(relaxed.result.elapsed, 250);
assert.equal(relaxed.result.timeTip, 0);
assert.equal(relaxed.result.timedResultEligible, true);
const originalPosition = player.position.clone();
relaxed.restart({ timing: 'relaxed' });
assert.ok(player.position.equals(originalPosition), 'starting delivery does not reposition the courier');
relaxed.freePlay();
assert.equal(relaxed.continueRelaxed(), false);
assert.equal(relaxed.snapshot().timedResultEligible, false);
assert.equal(relaxed.target, null);
console.log('PASS new collection gate, timed late results, policy restart and position preservation');

stand(relaxed.pickup);
const defaults = new ValleyDelivery({ world, player });
assert.equal(defaults.timing, 'timed');
assert.equal(defaults.order.timer, 480);
assert.ok(defaults.interact());
defaults.update(20);
stand(defaults.dropoff);
assert.ok(defaults.interact());
assert.equal(defaults.result.elapsed, 20);
assert.ok(defaults.result.timeTip > 0);
for (const timing of ['unknown', Infinity, null]) assert.throws(() => start(timing), /timing/);
for (const duration of [0, -1, Infinity, NaN]) {
  assert.throws(() => new ValleyDelivery({ world, player, duration, timing: 'relaxed' }), /positive/);
}
const previousTiming = defaults.timing;
assert.throws(() => defaults.restart({ timing: 'invalid' }), /timing/);
assert.equal(defaults.timing, previousTiming, 'invalid restart leaves policy intact');
console.log('PASS unchanged timed defaults, positive finite duration validation and rejected invalid policies');
