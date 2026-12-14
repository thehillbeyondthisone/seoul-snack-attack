// Gimbap rally, starting on the road at singer six in each direction.
// Roll the truck through the real sausage, jars, corners and hills. The only
// inputs during each race are accelerator, brake and left/right key taps.
import * as THREE from 'three';
import assert from 'node:assert/strict';
import { marketFixture, DT } from './midnight-market-fixture.mjs';
import { paceDriver } from './midnight-drive-input.mjs';
import { createRally } from '../../src/midnight/rally.js';
import { Night, SINGERS } from '../../src/midnight/night.js';
import { stationPoints } from '../../src/midnight/neighborhood.js';

const f = await marketFixture();
const { world, physics: p, drive, market, player } = f;
const { points, nearest } = world.index;
const anchors = stationPoints(world);
const singers = SINGERS.map((s, index) => ({ ...s, point: anchors[index], index }));
const home = Math.round(SINGERS[5].station * (points.length - 1));
const start = p.place.bind(p);
p.place = p.resetToRoad = p.teleport = player.resetToRoad = () => { throw Error('reset during race'); };
const park = { throttle: 0, brake: 0, steer: 0, handbrake: true };
const round = x => +x.toFixed(2);

function trial(way, wet) {
  const calls = [], sounds = [], notes = [], rival = { frames: 0, hidden: false };
  const night = new Night(null); night.start();
  const heading = points[home + way].clone().sub(points[home - way]);
  start(anchors[5].clone().add(new THREE.Vector3(0, 2, 0)), Math.atan2(heading.x, heading.z));
  drive.reset();
  market.reset();
  p.wetness = +wet;
  p.controls = park;
  for (let j = 0; j < 140; j++) p.step(DT);
  p.onCrash = severity => assert.fail('unexpected road collision at ' + severity);
  const racer = {
    update(dt, pose) {
      assert.ok(dt >= 0 && Number.isFinite(pose.position.y + pose.speed + pose.heading));
      rival.frames++;
      rival.hidden = false;
    },
    hide() { rival.hidden = true; },
  };
  const rally = createRally({ world, player, night, street: { singers }, racer,
    say() {}, notice: msg => calls.push(msg),
    radio: { sound: s => sounds.push(s), chime: n => notes.push(n) } });
  assert.ok(rally.available() && rally.start(), 'challenge offered near singer six');
  assert.ok(!rally.available() && !rally.start(), 'no restart during a race');
  assert.equal(rally.current.dir, way);
  assert.equal(rally.target.id, way > 0 ? 'milk' : 'cake');
  assert.equal(rally.current.finish.id, way > 0 ? 'fish' : 'kimchi');
  const tick = (raw, update = true) => {
    p.controls = drive.step(DT, raw);
    p.step(DT);
    market.fixed(DT, false);
    if (update) rally.update(DT, 0);
  };
  return { night, calls, sounds, notes, rally, rival, tick };
}

function race(way, wet, limit) {
  const { night, calls, sounds, notes, rally, rival, tick } = trial(way, wet);
  const course = rally.current, axes = paceDriver(f, { way, wet, limit });
  const before = market.snapshot().smashes;
  let error = 0;
  for (let i = 0; rally.current && i < 90 * 120; i++) {
    const point = nearest(p.position.x, p.position.z);
    tick(axes(i, point));
    error = Math.max(error, point.distance);
    if (rally.current && course.split) assert.equal(rally.target.id, course.finish.id);
  }
  const lead = night.run.stats.lead;
  console.log({ way, wet, limit, distance: round(course.length), seconds: round(course.seconds),
    margin: round(course.distance - course.runner), error: round(error),
    dishes: market.snapshot().smashes - before, result: calls.at(-1) });
  assert.equal(rally.current, null);
  assert.equal(rally.target, null);
  assert.ok(course.split && rival.frames > 2000 && rival.hidden, 'two gates and visible competitor');
  assert.deepEqual(notes, [6, 7]);
  assert.ok(error < 3.5, 'truck stays on asphalt');
  if (limit >= 52) {
    assert.ok(lead > 0 && night.has('race'), 'race stamp and winning margin');
    assert.deepEqual(sounds, ['bell', 'sell']);
    assert.ok(Math.abs(lead - (course.length - course.runner)) < 1e-7);
    night.record('lead', lead / 2);
    assert.equal(night.run.stats.lead, lead, 'only the best margin is retained');
  } else if (limit <= 32) {
    assert.ok(!night.has('race') && !lead && calls.at(-1).startsWith('Gimbap wins'), 'a cautious driver loses');
  }
}
const speed = Number(process.argv.find(a => a.startsWith('--speed='))?.slice(8) ?? 52);
for (const way of [1, -1]) for (const wet of [false, true]) race(way, wet, speed);
if (speed === 52) race(1, false, 32);

// Drive into each failure condition without changing the truck's position.
for (const cause of ['reverse', 'offroad', 'interrupted', 'cancel', 'exit']) {
  const { night, rally, tick, calls, rival } = trial(1, false);
  if (cause === 'reverse') {
    for (let i = 0; i < 8 * 120 && rally.current; i++) tick({ ...park, handbrake: false, brake: 1 });
    assert.match(calls.at(-1), /Wrong way/);
  } else if (cause === 'offroad') {
    for (let i = 0; i < 8 * 120 && rally.current; i++) {
      tick({ handbrake: false, brake: 0, throttle: 1, steer: i < 180 ? 1 : 0 });
    }
    assert.match(calls.at(-1), /Off the course/);
  } else if (cause === 'interrupted') {
    for (let i = 0; i < 200; i++) tick({ ...park, handbrake: false, throttle: 1 }, false);
    rally.update(DT, 0);
    assert.match(calls.at(-1), /interrupted/);
  } else if (cause === 'cancel') {
    rally.reset();
    assert.ok(!rally.available());
    for (let i = 0; i < 125; i++) tick(park);
    assert.ok(rally.available() && rally.start(), 'same truck can retry');
    rally.reset();
  } else {
    assert.ok(player.exitVehicle());
    rally.update(DT, 0);
    assert.match(calls.at(-1), /walkover/);
    assert.ok(!rally.available());
  }
  assert.ok(!night.has('race') && !night.run.stats.lead && !rally.current && rival.hidden, cause);
}
market.dispose();
world.dispose();
console.log('PASS native rally, both directions, rain, interruption, loss and retry');
