// The winch supplies forces, while native capsule/vehicle/prop solvers own the
// resulting journey. Initial placements are the only permitted scenario warps.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { PropWorld } from '../../src/physics/prop-world.js';
import { VehiclePhysics } from '../../src/vehicle/physics.js';
import { studyPochaParams, StudyDriveControls } from '../../src/vehicle/rural-profile.js';
import { createMokpoWorld } from '../../src/world/mokpo-study.js';
import { getVehicle } from '../../src/game/data/vehicles.js';
import { createHarborTowReel } from '../../src/game/harbor-tow-reel.js';

globalThis.localStorage = { getItem() { throw Error('Tow reel read a save'); }, setItem() { throw Error('Tow reel wrote a save'); } };
globalThis.document = { createElement: () => ({ style: {} }), body: { appendChild() {}, classList: { contains: () => false } } };
const { PlayerCharacter } = await import('../../src/character/controller.js');
const dt = 1 / 120, UP = new THREE.Vector3(0, 1, 0), def = getVehicle('pocha');
const read = path => JSON.parse(fs.readFileSync(path)), rig = read('public/assets/vehicles/pocha.json');
const neutral = { pressed: () => false, moveAxes: () => ({ x: 0, y: 0 }), held: () => false };
const parked = { throttle: 0, brake: 0, steer: 0, handbrake: true };
function attachTruck(world) {
  const physics = new VehiclePhysics(world); Object.assign(physics.params, studyPochaParams(def));
  physics.attach({ wheelRadius: rig.wheelRadius, wheels: Object.fromEntries(Object.entries(rig.wheels).map(([id, w]) => [id, { localPos: new THREE.Vector3(...w.hub), radius: w.radius }])) });
  return physics;
}
function flatWorld({ wall = false } = {}) {
  const geometries = [new THREE.BoxGeometry(100, .2, 100).translate(0, -.1, 0)];
  if (wall) geometries.push(new THREE.BoxGeometry(10, 3, .2).translate(0, 1.5, 3));
  // BVH accepts a non-indexed concatenation of the two native triangle soups.
  const values = geometries.flatMap(g => Array.from(g.toNonIndexed().attributes.position.array));
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(values, 3));
  const bvh = new MeshBVH(geometry), identity = new THREE.Matrix4();
  const world = { killY: -20, bvh, grid: { count: 1, matrices: [identity], inverses: [identity], cellBounds: [new THREE.Box3(new THREE.Vector3(-50, -1, -50), new THREE.Vector3(50, 5, 50))] },
    raycast(origin, direction, far = 100) { return bvh.raycastFirst(new THREE.Ray(origin, direction), THREE.DoubleSide, 0, far); },
    findGround(x, z) { return this.raycast(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0), 40); },
    getSafeReset() { return { position: new THREE.Vector3(), heading: 0 }; },
    dispose() { geometries.forEach(g => g.dispose()); geometry.dispose(); } };
  return world;
}
function foot(player, point, target) {
  player._setMode('onFoot'); player.position.copy(point); player.position.y = player.city.findGround(point.x, point.z).point.y;
  player.velocity.set(0, 0, 0); player.grounded = true; player.state = 'idle';
  player.heading = Math.atan2(target.x - point.x, target.z - point.z); player.group.position.copy(player.position);
}
function handScenario() {
  const world = flatWorld(), physics = attachTruck(world); physics.place(new THREE.Vector3(15, 2, 15));
  const props = new PropWorld({ world, autoReturn: false, fullGroundContacts: true });
  const handle = props.add({ position: new THREE.Vector3(0, 0, 6), size: new THREE.Vector3(.6, .36, .42), mass: 4 }); props.wake(handle);
  const decoy = props.add({ position: new THREE.Vector3(1, 0, 2), size: new THREE.Vector3(.3, .3, .3), mass: 4 });
  const player = new PlayerCharacter({ scene: new THREE.Scene(), city: world, phys: physics, getVehicleDef: () => def, propHandling: true });
  player.propFacade = { findGrabCandidate: (...args) => props.findGrabCandidate(...args), grab: h => props.grab(h), holdAt: (...args) => props.holdAt(...args), releaseHeld: (...args) => props.releaseHeld(...args) };
  foot(player, new THREE.Vector3(), new THREE.Vector3(0, 0, 6));
  const notices = [], reel = createHarborTowReel({ world, player, physics, propWorld: props, handles: [handle], onNotice: text => notices.push(text) });
  let maxTowDv = 0;
  const tick = (input = neutral, forward = new THREE.Vector3(0, 0, 1)) => {
    player.updateFixed(dt, input, forward);
    const before = props.bodies.get(handle).velocity.clone(); reel.stepFixed(dt);
    maxTowDv = Math.max(maxTowDv, props.bodies.get(handle).velocity.distanceTo(before));
    props.setActivityCentres([player.position]); props.step(dt); reel.updateVisual();
  };
  return { world, physics, props, handle, decoy, player, reel, tick, notices, maxDv: () => maxTowDv };
}

{
  const s = handScenario();
  assert.equal(s.reel.candidate().handle, s.handle, 'ownership excludes closer unowned prop');
  assert.ok(s.reel.action()); assert.equal(s.reel.snapshot().source, 'courier');
  const initial = s.props.getPose(s.handle).position.distanceTo(s.player.position);
  s.reel.setReeling(true); for (let i = 0; i < 300; i++) s.tick();
  const final = s.props.getPose(s.handle).position.distanceTo(s.player.position);
  assert.ok(final < initial - 2, `native reeling moves crate: ${initial} → ${final}`);
  assert.ok(s.maxDv() <= .201, `bounded per-step native winch impulse: ${s.maxDv()}`);
  assert.ok(s.props.getPose(s.decoy).position.clone().setY(0).distanceTo(new THREE.Vector3(1, 0, 2)) < .1, 'owned winch never pulls another body');
  s.reel.paused = true; const pause = { length: s.reel.snapshot().length, velocity: s.props.bodies.get(s.handle).velocity.clone() };
  s.reel.stepFixed(1); assert.equal(s.reel.snapshot().length, pause.length); assert.ok(s.props.bodies.get(s.handle).velocity.equals(pause.velocity));
  s.reel.paused = false; s.reel.setReeling(false); s.reel.setEquipped(false);
  assert.ok(s.reel.snapshot().attached, 'switching equipment preserves deployed line');
  const start = s.player.position.clone();
  for (let i = 0; i < 240; i++) s.tick({ ...neutral, moveAxes: () => ({ x: 0, y: 1 }) }, new THREE.Vector3(0, 0, -1));
  assert.ok(s.player.position.distanceTo(start) > 3, 'native courier walks while the connected crate follows');
  assert.ok(s.reel.snapshot().attached, 'walking keeps bounded line');
  s.props.resetHandles([s.handle]); assert.equal(s.reel.snapshot().attached, false, 'owned rerack releases line even with tiny displacement');
  s.reel.dispose(); s.world.dispose();
  console.log('PASS native hand attach/reel/walk, ownership, switching, pause, reset and impulse bounds');
}
{
  const s = handScenario(); s.reel.action();
  s.props.grab(s.handle); s.player.heldProp = s.handle; s.reel.stepFixed(dt);
  assert.equal(s.reel.snapshot().attached, false, 'ordinary grab owns crate after releasing tether');
  assert.equal(s.props.heldHandle, s.handle); s.player._dropHeld();
  s.reel.action(); s.player._setMode('entering'); s.reel.stepFixed(dt);
  assert.equal(s.reel.snapshot().attached, false, 'unclipped hand line safely releases on entry');
  s.reel.dispose(); s.world.dispose();
  console.log('PASS native ordinary grab/held release and safe unclipped vehicle entry');
}
{
  const s = handScenario(); assert.ok(s.reel.action());
  s.props.applyImpulse(s.handle, new THREE.Vector3(0, 32, 0));
  let top = 0;
  for (let i = 0; i < 180; i++) { s.tick(); top = Math.max(top, s.props.getPose(s.handle).position.y); }
  assert.ok(top > 2, `a spring-like native upward impulse remains free to launch the tethered crate: ${top}`);
  assert.ok(s.reel.snapshot().attached, 'bounded spring flight and tether combine');
  s.reel.dispose(); s.world.dispose();
  console.log('PASS native spring impulse combines with tether without zeroing lift');
}
{
  const s = handScenario(); s.reel.action();
  // An actual static BVH wall replaces the obstacle-free world after attachment;
  // the existing line must refuse forces immediately and release after grace.
  const blocked = flatWorld({ wall: true }), clearRaycast = s.world.raycast;
  s.world.raycast = blocked.raycast.bind(blocked);
  const velocity = s.props.bodies.get(s.handle).velocity.clone();
  s.reel.setReeling(true); s.reel.stepFixed(dt);
  assert.ok(s.props.bodies.get(s.handle).velocity.equals(velocity), 'no pulling impulse through obstruction');
  for (let i = 0; i < 30; i++) s.reel.stepFixed(dt);
  assert.equal(s.reel.snapshot().attached, false); assert.equal(s.reel.snapshot().reason, 'blocked');
  assert.equal(s.reel.action(), false, 'cannot attach through native static wall');
  s.world.raycast = clearRaycast; s.reel.dispose(); s.world.dispose(); blocked.dispose();
  console.log('PASS native BVH line occlusion refuses attach/pull and safely releases');
}
{
  const s = handScenario(); assert.ok(s.reel.action());
  const blocked = flatWorld({ wall: true }); s.world.raycast = blocked.raycast.bind(blocked);
  s.props.applyImpulse(s.handle, new THREE.Vector3(0, 16, -40));
  let lowestZ = 6, peakY = 0;
  for (let i = 0; i < 120; i++) { s.tick(); const p = s.props.getPose(s.handle).position; lowestZ = Math.min(lowestZ, p.z); peakY = Math.max(peakY, p.y); }
  assert.ok(lowestZ > 3.3, `existing horizontal tow momentum stops before native wall: ${lowestZ}`);
  assert.ok(peakY > .5, 'wall contact preserves vertical motion');
  assert.equal(s.reel.snapshot().attached, false);
  s.reel.dispose(); s.world.dispose(); blocked.dispose();
  console.log('PASS native wall contact stops tow momentum and preserves vertical spring motion');
}

// Full source-backed Mokpo scene and real native truck: clip at the rear and
// drive a short supported road segment with the actual lightweight crate.
{
  const data = read('public/data/mokpo-study.json'), metadata = Object.fromEntries(data.placements.map(p => [p.id, read(`public/assets/world/${p.id}.json`)]));
  const world = createMokpoWorld(data, { metadata }), physics = attachTruck(world);
  const road = world.index.points[30], next = world.index.points[31], heading = Math.atan2(next.x - road.x, next.z - road.z);
  physics.place(road.clone().addScaledVector(UP, 2), heading); physics.controls = parked;
  for (let i = 0; i < 600; i++) physics.step(dt);
  const props = new PropWorld({ world, autoReturn: false, fullGroundContacts: true });
  const player = new PlayerCharacter({ scene: new THREE.Scene(), city: world, phys: physics, getVehicleDef: () => def, propHandling: true });
  const reel = createHarborTowReel({ world, player, physics, propWorld: props, handles: [] });
  const hitch = reel.snapshot().hitch, backward = new THREE.Vector3(0, 0, -1).applyQuaternion(physics.quaternion).setY(0).normalize();
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(physics.quaternion).setY(0).normalize();
  const home = hitch.clone().addScaledVector(backward, 3); home.y = world.findGround(home.x, home.z).point.y;
  const handle = props.add({ position: home, size: new THREE.Vector3(.6, .36, .42), mass: 4 }); props.wake(handle);
  reel.dispose();
  const native = createHarborTowReel({ world, player, physics, propWorld: props, handles: [handle] });
  const approach = hitch.clone().addScaledVector(backward, .7).addScaledVector(right, .9);
  foot(player, approach, home);
  props.setActivityCentres([player.position]); for (let i = 0; i < 120; i++) props.step(dt);
  assert.ok(native.action(), `native scene attaches rear crate: ${JSON.stringify({hitch:hitch.toArray(),home:home.toArray(),player:player.position.toArray()})}`);
  assert.ok(native.snapshot().nearHitch); assert.ok(native.action(), JSON.stringify({snapshot:native.snapshot(),body:props.bodies.get(handle).position.toArray(),hitchGround:world.findGround(hitch.x,hitch.z)?.point.toArray(),truck:physics.position.toArray(),half:physics.params.collisionHalf})); assert.equal(native.snapshot().source, 'truck');
  player._setMode('driving'); assert.ok(native.snapshot().attached);
  props.setVehicle({ half: new THREE.Vector3(physics.params.collisionHalf.x, physics.params.collisionHalf.y, physics.params.collisionHalf.z), mass: physics.params.mass });
  const initialCrate = props.getPose(handle).position.clone(), initialTruck = physics.position.clone(), controls = new StudyDriveControls();
  physics.place = physics.teleport = physics.resetToRoad = () => { throw Error('Tow journey attempted a later warp'); };
  let maxSpeed = 0, maxStretch = 0;
  for (let i = 0; i < 360; i++) {
    physics.controls = controls.step(dt, { throttle: .4, brake: 0, steer: 0, handbrake: false }); physics.step(dt);
    native.stepFixed(dt); props.setVehiclePose(physics.position, physics.quaternion, physics.velocity, physics.angularVelocity); props.setActivityCentres([physics.position]); props.step(dt); props.applyVanReaction(physics); native.updateVisual();
    maxSpeed = Math.max(maxSpeed, props.getPose(handle).speed); maxStretch = Math.max(maxStretch, native.snapshot().distance ?? 0);
    assert.ok([...physics.velocity.toArray(), ...props.getPose(handle).position.toArray()].every(Number.isFinite));
  }
  assert.ok(native.snapshot().attached, `truck keeps tow line: ${JSON.stringify(native.snapshot())}`);
  const moved = props.getPose(handle).position.distanceTo(initialCrate), truckM = physics.position.distanceTo(initialTruck);
  assert.ok(moved > 1 && truckM > 2, `real truck tows real crate: ${JSON.stringify({moved,truckM,maxSpeed,maxStretch})}`);
  assert.ok(maxStretch < 16 && maxSpeed < 18, 'native towing stays bounded');
  const velocityBefore = props.bodies.get(handle).velocity.clone(); native.release(); native.stepFixed(dt);
  assert.ok(props.bodies.get(handle).velocity.equals(velocityBefore), 'release adds no hidden launch impulse');
  console.log('PASS full Mokpo native truck hitch/entry-mode/tow/release journey', { moved, truckM, maxSpeed, maxStretch });
  native.dispose(); world.dispose();
}
