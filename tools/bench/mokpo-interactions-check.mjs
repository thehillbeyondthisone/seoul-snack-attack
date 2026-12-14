import assert from 'node:assert/strict';
import * as THREE from 'three';
import { routeIndex } from '../../src/world/geodata-study.js';
import { ValleyDelivery, VALLEY_JOB } from '../../src/game/valley-delivery.js';
import { mokpoInteraction, useMokpoInteraction } from '../../src/game/mokpo-interactions.js';
import { Input } from '../../src/core/input.js';

let blocked = false;
const world = {
  index: routeIndex({ points: [[0, 0, 0], [100, 0, 0], [100, 0, 100], [0, 0, 100], [0, 0, 0]] }),
  entrances: [
    { id: VALLEY_JOB.pickupEntranceId, asset: 'patchwork-pocha', position: [0, 0, 1], front: [0, 0, -1] },
    { id: VALLEY_JOB.dropoffEntranceId, asset: 'moon-hotteok', position: [100, 0, 100], front: [0, 0, 1] },
  ],
  raycast: () => blocked ? {} : null,
};
const player = { mode: 'onFoot', position: new THREE.Vector3(), heading: 0, isStunting: false };
const delivery = new ValleyDelivery({ world, player, timing: 'relaxed' });
let candidate = null;
const used = [];
const activities = {
  candidate: () => candidate,
  interact(id) { used.push(id); return true; },
};
const context = { player, delivery, activities };
function toy(distance = .7, id = 'planter') {
  return { distance, id, action: 'Water plant', point: new THREE.Vector3(0, 0, distance) };
}

candidate = toy();
assert.equal(mokpoInteraction(context).owner, 'activity', 'nearest eligible activity owns E');
assert.equal(useMokpoInteraction(context), true);
assert.deepEqual(used, ['planter']);
assert.equal(delivery.state, 'toPickup', 'one interaction does not also collect food');
candidate = toy(1.5);
assert.equal(mokpoInteraction(context).owner, 'delivery', 'nearer delivery door owns E');
assert.equal(useMokpoInteraction(context), true);
assert.equal(delivery.state, 'delivering');
assert.deepEqual(used, ['planter'], 'food collection does not also water the pot');
delivery.restart();
candidate = toy(1, 'z-planter');
assert.equal(mokpoInteraction(context).id, 'delivery', 'equal distance has stable id ordering');
candidate = toy(1, 'a-planter');
assert.equal(mokpoInteraction(context).id, 'a-planter');
console.log('PASS nearest eligible interaction and deterministic ties dispatch to exactly one owner');

candidate = null;
player.heading = Math.PI;
assert.equal(mokpoInteraction(context), null, 'door behind player is not offered');
assert.equal(useMokpoInteraction(context), false);
player.heading = Math.PI / 2;
assert.equal(mokpoInteraction(context), null, 'sideways facing is outside door interaction cone');
player.heading = 0;
blocked = true;
assert.equal(mokpoInteraction(context), null, 'wall blocks door interaction');
blocked = false;
player.position.z = -1.05;
assert.equal(mokpoInteraction(context), null, 'door reach remains 2 m');
player.position.z = 0;
assert.equal(mokpoInteraction(context).owner, 'delivery');
for (const mode of ['driving', 'entering']) {
  player.mode = mode;
  candidate = toy();
  assert.equal(mokpoInteraction(context), null, `${mode} blocks every E interaction`);
  assert.equal(useMokpoInteraction(context), false);
}
player.mode = 'onFoot';
player.isStunting = true;
assert.equal(mokpoInteraction(context), null, 'recovering player cannot interact');
player.isStunting = false;
console.log('PASS door facing, LOS, distance and shared driving/entering/recovery gates');

// Exercise the real unified edge consumer without constructing the browser-only
// touch overlay. Multiple fixed subframes cannot consume one E/X twice.
const input = Object.assign(Object.create(Input.prototype), {
  edge: new Set(), gamepadEdge: new Set(), consumedActions: new Set(),
  touch: { pressed: () => false },
});
for (const source of ['keyboard', 'gamepad']) {
  candidate = toy();
  const before = used.length;
  input.consumedActions.clear();
  input.edge.clear(); input.gamepadEdge.clear();
  if (source === 'keyboard') input.edge.add('KeyE');
  else input.gamepadEdge.add(2);
  for (let frame = 0; frame < 8; frame++) {
    if (input.pressed('accept')) useMokpoInteraction(context);
  }
  assert.equal(used.length, before + 1, `${source} edge invokes only one interaction`);
  assert.equal(delivery.state, 'toPickup');
}
console.log('PASS keyboard E and gamepad X edges remain single-use across fixed subframes');
