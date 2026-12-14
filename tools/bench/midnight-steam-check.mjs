// One setup on the ground per trial. After launch the native courier capsule
// owns every metre of travel, including clearing the ridge and touching down.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DT, marketFixture } from './midnight-market-fixture.mjs';
import { createMokpoActivities } from '../../src/game/mokpo-activities.js';
import { createCourierGear } from '../../src/game/courier-gear.js';
import { capsuleSpawnIsClear } from '../../src/world/capsule-collision.js';
import { Night, SINGERS } from '../../src/midnight/night.js';
import { stationPoints } from '../../src/midnight/neighborhood.js';
import { createSteam } from '../../src/midnight/steam.js';

const f = await marketFixture();
const { world, player, physics, market } = f;
const activities = await createMokpoActivities(f);
player.propFacade = activities.propFacade;
const gear = await createCourierGear({ ...f, activities });
player.onModeChange = () => gear.onModeChange();
const anchors = stationPoints(world);
const singers = SINGERS.map((s, index) => ({ ...s, point: anchors[index], index }));
const round = x => +x.toFixed(2);
const truck = physics.meshPosition.clone();
const forward = new THREE.Vector3(0, 0, 1);
const trace = process.argv.includes('--trace');
const down = new THREE.Vector3(0, -1, 0);
physics.place = physics.resetToRoad = physics.teleport = player.resetToRoad = () => { throw Error('warp during flight'); };

function prepare(index, offset = 0) {
  const from = singers[index], to = singers[index === 2 ? 4 : 2];
  const night = new Night(null);
  night.start();
  const notices = [], sounds = [], chimes = [];
  const steam = createSteam({ world, player, gear, night, street: { singers }, say() {},
    notice: text => notices.push(text), radio: { sound: name => sounds.push(name), chime: n => chimes.push(n) } });
  player._setMode('onFoot');
  player.state = 'idle';
  player.grounded = true;
  const roadIndex = Math.round(from.station * (world.index.points.length - 1));
  player.position.copy(world.index.points[roadIndex + offset]);
  player.position.y = world.findGround(player.position.x, player.position.z).point.y;
  player.velocity.set(0, 0, 0);
  player.heading = Math.atan2(to.point.x - from.point.x, to.point.z - from.point.z);
  player._lastSafe.copy(player.position);
  player.group.position.copy(player.position);
  gear.reset();
  gear.select('tray');
  assert.ok(capsuleSpawnIsClear(world, player.position));
  assert.ok(!steam.available() && !steam.launch(), 'wake the singer before flying');
  night.stamp(from.id);
  assert.equal(steam.available()?.id, from.id);
  player.heldProp = activities.placements[0].handle;
  assert.ok(!steam.launch(), 'held crate blocks takeoff');
  player.heldProp = null;
  const start = player.position.clone();
  assert.ok(steam.launch());
  const flight = steam.active;
  assert.ok(flight, 'launch from ' + from.id);
  assert.equal(flight.end.id, to.id);
  assert.ok(player.position.equals(start) && player.velocity.y > 0 && !player.grounded);
  assert.equal(gear.snapshot().selected, 'umbrella');
  assert.equal(flight.gates.length, 5);
  assert.ok(flight.gates.every(g => g.result == null && g.radius > 0));
  assert.ok(!steam.available() && !steam.launch() && steam.active === flight, 'airborne launch blocked');
  assert.ok(!night.has('steam') && !night.has('cloud'), 'no reward on launch');
  const axes = { x: 0, y: 0 };
  const input = { moveAxes: () => axes, held: () => false, pressed: () => false };
  function step(x = 0, y = 0) {
    // Match Input.moveAxes when W/S and A/D are held simultaneously.
    const scale = Math.max(1, Math.hypot(x, y));
    axes.x = x / scale;
    axes.y = y / scale;
    gear.setHeld(!!steam.active);
    gear.beforeCharacterFixed(DT);
    const previous = player.position.clone();
    steam.beforeFixed(DT, axes);
    assert.ok(previous.equals(player.position), 'no pre-step relocation');
    player.updateFixed(DT, input, steam.active?.dir || forward);
    gear.afterPhysicsFixed(DT);
    const resolved = player.position.clone();
    steam.afterFixed();
    assert.ok(resolved.equals(player.position), 'no post-step relocation');
    assert.ok(Number.isFinite(player.velocity.lengthSq()) && Number.isFinite(player.position.lengthSq()));
    return previous.distanceTo(player.position);
  }
  return { from, to, start, night, notices, sounds, chimes, steam, flight, step };
}

function cross(index, steer, pace = 0, offset = 0) {
  const { from, to, start, steam, flight, step, night, notices, sounds, chimes } = prepare(index, offset);
  let x = 0, seconds = 0, peak = 0, longest = 0, clearance = Infinity, canopy = 0;
  const delta = new THREE.Vector3();
  for (let i = 0; i < 120 * 90 && steam.active; i++) {
    const next = flight.gates.find(g => g.result == null);
    // A keyboard pilot looks at the next hoop ten times a second, releasing
    // the key just before reaching its line to allow for lateral momentum.
    if (steer && i % 12 === 0) {
      const offset = delta.subVectors(next?.point || to.point, player.position).dot(flight.side);
      const error = offset - .18 * player.velocity.dot(flight.side);
      x = Math.abs(error) > .65 ? Math.sign(error) : 0;
    }
    longest = Math.max(longest, step(x, pace));
    seconds += DT;
    if (gear.umbrella.open) canopy += DT;
    peak = Math.max(peak, player.position.y - start.y);
    const fraction = delta.subVectors(player.position, start).dot(flight.dir) / flight.length;
    if (fraction > .15 && fraction < .85) {
      const floor = world.raycast(player.position, down, 250);
      assert.ok(floor && !player.grounded, 'no landing on the ridge');
      clearance = Math.min(clearance, floor.distance);
    }
    if (trace && i % 120 === 0) console.log(round(seconds), x, round(fraction), player.position.toArray().map(round),
      player.velocity.toArray().map(round), flight.gates.map(g => g.result?.[0] || '.').join(''));
    if (i === 420) {
      const frozen = player.position.clone();
      const elapsed = flight.elapsed;
      gear.update(0, {paused: true});
      assert.ok(!gear.umbrella.open);
      gear.update(0, {paused: false});
      assert.ok(frozen.equals(player.position) && flight.elapsed === elapsed);
    }
    if (!player.grounded) assert.ok(!night.has('steam') && !night.has('cloud'), 'rewards wait for landing');
  }
  for (let i = 0; i < 240 && !player.grounded; i++) step();
  const error = player.position.distanceTo(to.point);
  const gates = flight.gates.map(g => g.result);
  const hits = gates.filter(g => g === 'hit').length;
  console.log({ from: from.id, to: to.id, steer, pace, offset, seconds: round(seconds), peak: round(peak),
    closestRidge: round(clearance), maxStep: round(longest), canopy: round(canopy), error: round(error), hits, last: notices.at(-1) });
  assert.ok(!steam.active && player.grounded && !player.isStunting && player.mode === 'onFoot', 'safe landing');
  assert.ok(peak > 20 && clearance > 1 && longest < 1 && canopy > 1, 'real continuous umbrella flight');
  assert.ok(error < 8 && capsuleSpawnIsClear(world, player.position), 'arrive at ' + to.id);
  assert.ok(gates.every(r => r === 'hit' || r === 'miss'));
  assert.ok(night.has('steam'));
  assert.equal(chimes.length, hits * 2, 'one two-note chime per passed gate');
  assert.deepEqual(sounds, ['pop', 'sell']);
  assert.equal(night.has('cloud'), hits === 5);
  if (steer) assert.equal(hits, 5, 'all gates with keyboard steering');
  else assert.ok(hits < 5, 'autocruise alone does not earn the challenge');
  step();
  assert.ok(!gear.umbrella.open && !player.locomotionModifiers, 'air movement released');
  assert.ok(physics.meshPosition.equals(truck), 'parked truck remains at the harbor');
  if (!steer) {
    // Walk neither endpoint back into place. Ring at the far end and fly
    // home from the exact landing point after the cooldown.
    night.stamp(to.id);
    assert.ok(!steam.available());
    for(let i=0;i<200;i++) step();
    assert.equal(steam.available()?.id, to.id);
    assert.ok(steam.launch());
    for(let i=0;i<120*40 && steam.active;i++) step();
    assert.ok(!steam.active && player.grounded && player.position.distanceTo(start) < 2);
    assert.deepEqual(sounds, ['pop','sell','pop','sell']);
    assert.equal(night.run.stamps.filter(s => s === 'steam').length, 1);
  }
  return seconds;
}
for (const index of [2, 4]) {
  cross(index, false);
  const normal = cross(index, true);
  const fast = cross(index, true, 1, -5);
  const slow = cross(index, true, -1, 5);
  assert.ok(fast + 2 < normal && normal + 4 < slow, 'speed input changes the trip');
  // A held direction can miss every ring. The approach still funnels the
  // courier back to the road and grants only the crossing stamp.
  for (const x of [-1, 1]) {
    const { steam, step, flight, night } = prepare(index);
    for (let i = 0; i < 120 * 40 && steam.active; i++) step(x);
    assert.ok(!steam.active && player.grounded && player.position.distanceTo(flight.dest) < 1);
    assert.ok(!flight.hits && night.has('steam') && !night.has('cloud'));
  }
}
for (const reason of ['reset', 'unequip']) {
  const { steam, step, night } = prepare(2);
  for (let i = 0; i < 240; i++) step();
  assert.ok(steam.active && gear.umbrella.open && !player.grounded);
  const before = player.position.clone();
  if (reason === 'reset') steam.reset();
  else gear.select('tray');
  step(); step();
  assert.ok(!steam.active && !gear.umbrella.open && !player.locomotionModifiers);
  assert.ok(before.distanceTo(player.position)<1 && !night.has('steam') && !night.has('cloud'));
  for (let i = 0; i < 1200 && !player.grounded; i++) step();
  assert.ok(player.grounded && !night.has('steam'), 'abandoned flight falls normally');
}
gear.dispose();
activities.dispose();
market.dispose();
world.dispose();
console.log('PASS native flights, both five-ring keyboard routes, speed controls, round trips and interruptions');
