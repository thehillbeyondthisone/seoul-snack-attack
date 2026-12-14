// The real Mokpo BVH, native capsule and native rigid props drive every bounce.
// Each independent scenario may set an initial pose; no active traversal warps.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { createMokpoWorld } from '../../src/world/mokpo-study.js';
import { districtPoint } from '../../src/world/rural-valley.js';
import { PropWorld } from '../../src/physics/prop-world.js';
import { createSpringTray, SPRING_TRAY_COURIER_SPEED, SPRING_TRAY_PROP_SPEED } from '../../src/game/spring-tray.js';
import { ValleyDelivery } from '../../src/game/valley-delivery.js';
import { FestivalUmbrella } from '../../src/game/festival-umbrella.js';

globalThis.localStorage = { getItem() { throw Error('gear read a save'); }, setItem() { throw Error('gear wrote a save'); } };
globalThis.document = { createElement: () => ({ style: {} }), body: { appendChild() {}, classList: { contains: () => false } } };
const { PlayerCharacter } = await import('../../src/character/controller.js');
const read = path => JSON.parse(fs.readFileSync(path)), data = read('public/data/mokpo-study.json');
const metadata = Object.fromEntries(data.placements.map(p => [p.id, read(`public/assets/world/${p.id}.json`)]));
const world = createMokpoWorld(data, { metadata });
const collisionHash = createHash('sha256').update(Buffer.from(world.collision.attributes.position.array.buffer)).digest('hex');
const district = world.districts.find(d => d.id === 'mokpo-pickup');
const forward = world.activityLayout.toss.direction.clone(), heading = Math.atan2(forward.x, forward.z);
const center = districtPoint(district, 10.2, 17); center.y = world.findGround(center.x, center.z).point.y;
const dt = 1 / 120, idle = { pressed: () => false, held: () => false, moveAxes: () => ({ x: 0, y: 0 }) };

function scenario({ at = center, testWorld = world, crate = false } = {}) {
  const scene = new THREE.Scene(), far = at.clone().add(new THREE.Vector3(100, .8, 100));
  const physics = { position: far.clone(), meshPosition: far.clone(), quaternion: new THREE.Quaternion(), velocity: new THREE.Vector3(),
    angularVelocity: new THREE.Vector3(), speedKmh: 0, params: { collisionHalf: { x: 1, y: .7, z: 2 }, mass: 1400 } };
  const player = new PlayerCharacter({ scene, city: testWorld, phys: physics, getVehicleDef: () => ({ collisionHalf: physics.params.collisionHalf }), propHandling: true });
  player.mode = 'onFoot'; player.state = 'idle'; player.grounded = true;
  player.position.copy(at).addScaledVector(forward, -1.65); player.position.y = testWorld.findGround(player.position.x, player.position.z).point.y;
  player.heading = heading; player.group.position.copy(player.position);
  const props = new PropWorld({ world: testWorld, autoReturn: false, staticPropContacts: true, fullGroundContacts: true });
  props.setActivityCentres([at, player.position]);
  const handles = [], size = new THREE.Vector3(...read('public/assets/world/harbor-bowling-kit.json').templates.bowling_crate.size);
  if (crate) { handles.push(props.add({ position: at.clone().addScaledVector(UP, 1.7), size, mass: 4 })); props.wake(handles[0]); }
  const notices = [], tray = createSpringTray({ scene, world: testWorld, player, physics, propWorld: props, handles, onNotice: message => notices.push(message) });
  function step(input = idle) {
    player.updateFixed(dt, input, forward); props.setActivityCentres([at, player.position]); props.step(dt); tray.stepFixed(dt);
  }
  return { scene, player, physics, props, handles, tray, notices, step, size };
}
const UP = new THREE.Vector3(0, 1, 0);

{
  const s = scenario();
  assert.ok(s.tray.deploy().ok, `clear side apron accepts the pad: ${s.tray.snapshot().lastReason}`);
  const bodyCount = s.props.bodies.size;
  assert.equal(bodyCount, 1); assert.ok(s.props.bodies.get(s.tray.snapshot().colliderHandle).static);
  let attempts = 0;
  while (!s.tray.snapshot().courierBounces && attempts++ < 240) s.step({ ...idle, moveAxes: () => ({ x: 0, y: 1 }) });
  assert.equal(s.tray.snapshot().courierBounces, 1, 'ordinary native walking steps onto the real spring surface');
  assert.ok(s.player.velocity.y > SPRING_TRAY_COURIER_SPEED - .1 && !s.player.grounded);
  assert.equal(s.tray.recall().reason, 'occupied', 'a courier touching the surface prevents recall');
  let apex = s.player.position.y;
  for (let i = 0; i < 22; i++) { s.step(); apex = Math.max(apex, s.player.position.y); }
  assert.equal(s.tray.snapshot().courierBounces, 1, 'one physical contact cannot jitter-retrigger');
  for (let i = 0; i < 125; i++) { s.step(); apex = Math.max(apex, s.player.position.y); }
  assert.ok(apex > center.y + 1.9, `native spring ballistic ascent: ${apex - center.y}`);
  assert.ok(s.player.position.y >= center.y - .06, 'capsule still lands on the native forecourt');
  const before = s.player.velocity.clone(), beforeCounts = s.tray.snapshot().courierBounces;
  s.tray.stepFixed(2, { paused: true }); assert.ok(s.player.velocity.distanceTo(before) < 1e-10);
  assert.equal(s.tray.snapshot().courierBounces, beforeCounts, 'pause does not generate a bounce');
  s.tray.paused = false;
  assert.equal(s.tray.snapshot().active, true); s.tray.reset(); assert.equal(s.tray.snapshot().active, true, 'recovery discards evidence, not deployed equipment');
  s.player.mode = 'entering'; s.tray.stepFixed(dt); assert.equal(s.tray.snapshot().courierBounces, beforeCounts, 'entry is not a spring contact');
  s.player.mode = 'driving'; s.tray.stepFixed(dt); assert.equal(s.tray.snapshot().courierBounces, beforeCounts, 'the pad never launches the truck');
  s.tray.dispose(); assert.equal(s.props.bodies.size, 0, 'disposal removes exactly its pad collider');
  console.log('PASS native courier step → bounded spring ascent → collision landing; contact hysteresis, pause and vehicle gates', { apexM: +(apex - center.y).toFixed(3), approachSteps: attempts });
}

{
  const s = scenario({ crate: true });
  assert.ok(s.tray.deploy().ok);
  const handle = s.handles[0]; let steps = 0, apex = 0;
  while (s.tray.snapshot().propBounces < 1 && steps++ < 240) s.step();
  assert.equal(s.tray.snapshot().propBounces, 1, 'an actual native falling crate contacts the pad and springs up');
  assert.ok(s.props.bodies.get(handle).velocity.y >= SPRING_TRAY_PROP_SPEED - .2);
  const first = s.tray.snapshot().propBounces;
  for (let i = 0; i < 20; i++) { s.step(); apex = Math.max(apex, s.props.getPose(handle).position.y - center.y); }
  assert.equal(s.tray.snapshot().propBounces, first, 'one prop impact gets one impulse');
  for (let i = 0; i < 230; i++) { s.step(); apex = Math.max(apex, s.props.getPose(handle).position.y - center.y); }
  assert.ok(apex > 2.5, 'native crate integration reaches a real spring apex');
  assert.ok(s.tray.snapshot().propBounces >= 2, 'a clear flight rearms the next real landing');
  assert.ok(Number.isFinite(s.props.getPose(handle).position.y));
  s.tray.dispose(); assert.equal(s.props.bodies.size, 1); assert.ok(s.props.getPose(handle), 'packing a pad preserves the loose toy');
  console.log('PASS native crate drop → spring impulse → repeated real landing, with isolated ownership', { apexM: +apex.toFixed(3), firstImpactSteps: steps });
}

{
  const held = scenario({ crate: true }); assert.ok(held.tray.deploy().ok);
  held.player.propFacade = held.props;
  assert.ok(held.props.grab(held.handles[0])); held.player.heldProp = held.handles[0];
  for (let i = 0; i < 180; i++) held.step();
  assert.equal(held.tray.snapshot().propBounces, 0, 'carrying a crate over the spring cannot launch it');
  held.player._dropHeld();
  for (let i = 0; i < 180 && !held.tray.snapshot().propBounces; i++) held.step();
  assert.ok(held.tray.snapshot().propBounces > 0, 'a genuinely dropped crate can hit the spring'); held.tray.dispose();
  const heavy = scenario();
  heavy.handles.push(heavy.props.add({ position: center.clone().addScaledVector(UP, 1.7), size: heavy.size, mass: 24 })); heavy.props.wake(heavy.handles[0]);
  assert.ok(heavy.tray.deploy().ok);
  for (let i = 0; i < 240; i++) heavy.step();
  assert.equal(heavy.tray.snapshot().propBounces, 0, 'the light-toy spring does not launch heavy cargo'); heavy.tray.dispose();
  console.log('PASS carried-object and heavy-body exclusions, followed by a real release/landing');
}

{
  const run = gliding => {
    const s = scenario(), umbrella = gliding ? new FestivalUmbrella({ player: s.player }) : null;
    assert.ok(s.tray.deploy().ok);
    let launched = false, flight = 0, apex = 0, maximumDescent = 0, launch = null;
    for (let i = 0; i < 1600; i++) {
      umbrella?.setHeld(true); umbrella?.stepFixed(dt);
      s.step({ ...idle, moveAxes: () => ({ x: 0, y: 1 }) }); umbrella?.updateVisual(dt);
      if (!launched && s.tray.snapshot().courierBounces) { launched = true; launch = s.player.position.clone(); }
      if (launched) {
        flight += dt; apex = Math.max(apex, s.player.position.y - center.y); maximumDescent = Math.max(maximumDescent, -s.player.velocity.y);
        if (s.player.grounded) break;
      }
    }
    assert.ok(launched && s.player.grounded, 'spring/umbrella flight lands through actual Mokpo collision');
    const travel = s.player.position.clone().sub(launch).setY(0).length();
    umbrella?.dispose(); s.tray.dispose();
    return { travel, flight, apex, maximumDescent };
  };
  const ordinary = run(false), gliding = run(true);
  assert.ok(gliding.travel > ordinary.travel + 2, 'umbrella gives a useful native continuation of the tray launch');
  assert.ok(Math.abs(gliding.apex - ordinary.apex) < .03, 'umbrella does not add a second launch impulse');
  assert.ok(gliding.maximumDescent <= 2.61, 'combined flight keeps bounded umbrella descent');
  console.log('PASS actual spring launch + umbrella steering/descent combination', { ordinary, gliding });
}

{
  const s = scenario(), originalPosition = s.player.position.clone(), originalTruck = s.physics.position.clone();
  const other = s.props.add({ position: center, size: new THREE.Vector3(.4, .4, .4), mass: 2 });
  assert.equal(s.tray.deploy().reason, 'occupied', 'even an unowned object protects placement'); s.props.remove(other);
  s.physics.position.copy(center).addScaledVector(UP, 1); assert.equal(s.tray.deploy().reason, 'occupied', 'truck footprint protects placement'); s.physics.position.copy(originalTruck);
  assert.ok(s.tray.deploy().ok);
  const crate = s.props.add({ position: center.clone().addScaledVector(UP, .18), size: new THREE.Vector3(.4, .4, .4), mass: 2 });
  assert.equal(s.tray.recall().reason, 'occupied'); s.props.remove(crate);
  const job = new ValleyDelivery({ world, player: s.player, timing: 'relaxed', job: { pickupEntranceId: 'mokpo-pickup/patchwork-pocha', dropoffEntranceId: 'mokpo-upper/moon-hotteok' } });
  job.state = 'delivering'; const order = job.order;
  assert.ok(s.tray.recall().ok); assert.equal(job.order, order); assert.equal(job.state, 'delivering');
  assert.ok(s.player.position.distanceTo(originalPosition) < 1e-10 && s.physics.position.distanceTo(originalTruck) < 1e-10);
  assert.equal(s.tray.snapshot().active, false);
  assert.ok(s.tray.deploy().ok);
  // A recovery/warp landing inside the footprint cannot impersonate a walk-on.
  s.player.position.copy(center); s.player.velocity.set(0, 0, 0); s.player.grounded = true; s.tray.reset();
  for (let i = 0; i < 20; i++) s.tray.stepFixed(dt);
  assert.equal(s.tray.snapshot().courierBounces, 0);
  s.tray.dispose();
  console.log('PASS occupied placement/recall, recovery evidence, independent order/player/truck state');
}

{
  const s = scenario();
  const road = districtPoint(district, 10.2, 4); road.y = world.findGround(road.x, road.z).point.y;
  s.player.position.copy(road).addScaledVector(forward, -1.65); s.player.position.y = world.findGround(s.player.position.x, s.player.position.z).point.y;
  assert.equal(s.tray.deploy({ position: road, heading }).reason, 'road');
  const entrance = world.entrances.find(e => e.asset === 'patchwork-pocha'), front = new THREE.Vector3(...entrance.front), door = new THREE.Vector3(...entrance.position);
  const doorPad = door.clone().addScaledVector(front, 1.2); doorPad.y = world.findGround(doorPad.x, doorPad.z).point.y;
  s.player.position.copy(door).addScaledVector(front, 2.7); s.player.position.y = world.findGround(s.player.position.x, s.player.position.z).point.y;
  assert.equal(s.tray.deploy({ position: doorPad, heading }).reason, 'door');
  s.tray.dispose();
  const slopeWorld = { ...world, findGround: (x, z) => { const hit = world.findGround(x, z); return { ...hit, face: { normal: new THREE.Vector3(0, .9, .43589) } }; } };
  const slope = scenario({ testWorld: slopeWorld }); assert.equal(slope.tray.deploy().reason, 'slope'); slope.tray.dispose();
  const ceilingWorld = { ...world, raycast: (origin, direction, far) => direction.y > .99 ? { distance: 1, point: origin.clone().addScaledVector(UP, 1) } : world.raycast(origin, direction, far) };
  const ceiling = scenario({ testWorld: ceilingWorld }); assert.equal(ceiling.tray.deploy().reason, 'ceiling'); ceiling.tray.dispose();
  const edgeWorld = { ...world, findGround: (x, z) => Math.hypot(x - center.x, z - center.z) > .72 ? null : world.findGround(x, z) };
  // Keep the courier approach supported; only the pad's far corner is absent.
  const edge = scenario(); edge.tray.dispose();
  const edgeTray = createSpringTray({ world: edgeWorld, player: edge.player, physics: edge.physics, propWorld: edge.props });
  assert.equal(edgeTray.deploy({ position: center, heading }).reason, 'edge'); edgeTray.dispose();
  console.log('PASS mapped road, authored doors, slope, ceiling and full-footprint edge exclusions');
}

assert.equal(createHash('sha256').update(Buffer.from(world.collision.attributes.position.array.buffer)).digest('hex'), collisionHash, 'spring gear never changes the static BVH/source geometry');
world.dispose();
console.log('PASS spring tray keeps the world collision and saves isolated');
