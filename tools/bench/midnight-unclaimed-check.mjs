// Native toy scenarios at the two shops. Reposition between districts, then
// use the real grab, throw, jump and canopy logic at their authored sites.
import assert from 'node:assert/strict';
import { DT, marketFixture } from './midnight-market-fixture.mjs';
import { createMokpoActivities } from '../../src/game/mokpo-activities.js';
import { createCourierGear } from '../../src/game/courier-gear.js';
import { Night, KEY } from '../../src/midnight/night.js';
import { createUnclaimed } from '../../src/midnight/unclaimed.js';

const shared = await marketFixture();
const { world, physics, player, market } = shared;
const activities = await createMokpoActivities(shared);
player.propFacade = activities.propFacade;
const gear = await createCourierGear({ ...shared, activities });
const existingHook = player.onPlayAction;
const { toss, lookout } = activities.layout;
const lines = [], notices = [], awards = [];
let saved;
const store = {
  getItem(key) { assert.equal(key, KEY); return saved; },
  setItem(key, value) { assert.equal(key, KEY); saved = value; },
};
let night, lost;
function restore() {
  night = new Night(store, s => awards.push(s.id));
  lost = createUnclaimed({ night, player, activities, gear,
    say: (id,line) => lines.push([id,line]), notice: text => notices.push(text) });
  assert.equal(player.onPlayAction, existingHook);
}
function place(point) {
  player._setMode('onFoot');
  player.state = 'idle';
  player.grounded = true;
  player.velocity.set(0,0,0);
  player.position.copy(point);
  player.position.y = world.findGround(point.x,point.z).point.y;
  player.heading = Math.atan2(toss.direction.x, toss.direction.z);
}
function step(frames, action = null, use = false) {
  for (let i=0; i<frames; i++) {
    const input = { pressed: a => !i && a === action, moveAxes: () => ({x:0,y:0}), held: () => false };
    gear.setHeld(use);
    gear.beforeCharacterFixed(DT);
    player.updateFixed(DT, input, toss.direction);
    activities.updateFixed(DT);
    gear.afterPhysicsFixed(DT);
    activities.update(DT);
    gear.update(DT);
    lost.update();
  }
}

restore();
night.start();
night.run.job = 'level';
night.run.carried = true;
night.run.quality = 77;
night.stamp('fish'); // Already-met singers must answer the case twice.
assert.equal(lost.snapshot().stage, 0);
assert(!lost.ring('fish'));
physics.place(world.districtSpawn('mokpo-upper').position, 0);
place(toss.launch);
step(120);
step(180, 'grab');
assert.equal(lost.snapshot().stage, 1);
assert.equal(player.heldProp, activities.placements[0].handle);
restore();
assert.equal(lost.snapshot().stage, 1);
step(1, 'grab');
assert.equal(lost.snapshot().stage, 1, 'the throw itself is not a landing');
step(840);
assert.equal(activities.snapshot().landings, 1);
assert.equal(lost.snapshot().target, 'fish');
assert.equal(lost.snapshot().stage, 2);
activities.paused = true;
assert(!lost.ring('fish'));
activities.paused = false;
assert(!lost.ring('milk'));
assert(lost.ring('fish'));
assert(!lost.ring('fish'), 'a second ring cannot catch the sea breeze');
restore();
assert.equal(lost.snapshot().stage, 3);
gear.select('umbrella');
step(12, 'jump', true);
assert(gear.umbrella.open);
assert.equal(lost.snapshot().stage, 3, 'wrong harbor');
step(160);
physics.place(world.districtSpawn('mokpo-pickup').position, 0);
place(lookout.view);
step(24, null, true);
assert.equal(lost.snapshot().stage, 3, 'must leave the ground');
step(12, 'jump', true);
assert(gear.umbrella.open);
assert.equal(lost.snapshot().stage, 4);
restore();
assert.equal(lost.snapshot().stage, 4);
assert(!lost.ring('roll'));
assert(lost.ring('fish'));
assert(lost.snapshot().done);
assert(!lost.ring('fish'));
restore();
assert(lost.snapshot().done && !lost.snapshot().active);
assert.deepEqual(awards, ['fish', 'lost']);
assert.equal(lines.length, 5);
assert.equal(notices.length, 5);
assert.equal(night.run.job, 'level');
assert(night.run.carried && night.run.quality === 77);
night.newGame();
assert.equal(lost.snapshot().stage, 0);
assert(!lost.update(), 'a prior throw must not restart a closed case');
gear.dispose();
activities.dispose();
market.dispose();
console.log('PASS  Case 404 · native harbor throw, umbrella flight, four errands, reloads, pause, one stamp and order isolation');
