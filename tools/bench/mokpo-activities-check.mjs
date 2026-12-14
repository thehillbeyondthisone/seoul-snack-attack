// Full Mokpo collision + native courier and crate physics. Each scenario gets
// one initial setup; walking and throws then use the real controller/solver.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import * as T from 'three';
import { NodeIO } from '@gltf-transform/core';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createMokpoWorld } from '../../src/world/mokpo-study.js';
import { createMokpoActivitiesFromDefinition } from '../../src/game/mokpo-activities.js';
import { ValleyDelivery, valleyInteraction } from '../../src/game/valley-delivery.js';
import { VehiclePhysics } from '../../src/vehicle/physics.js';
import { studyPochaParams } from '../../src/vehicle/rural-profile.js';
import { getVehicle } from '../../src/game/data/vehicles.js';
import { capsuleSpawnIsClear } from '../../src/world/capsule-collision.js';
import { PropWorld } from '../../src/physics/prop-world.js';
import { districtPoint } from '../../src/world/rural-valley.js';
import { walkHarborCourtyard } from './harbor-courtyard-driver.mjs';

globalThis.localStorage = { getItem() { throw Error('Activity read a save'); }, setItem() { throw Error('Activity wrote a save'); } };
globalThis.document = { createElement: () => ({ style: {} }), body: { appendChild() {}, classList: { contains: () => false } } };
const { PlayerCharacter } = await import('../../src/character/controller.js');
const read = p => JSON.parse(fs.readFileSync(p)), data = read('public/data/mokpo-study.json');
const metadata = Object.fromEntries(data.placements.map(p => [p.id, read(`public/assets/world/${p.id}.json`)]));
const world = createMokpoWorld(data, { metadata }), scene = new T.Scene();
const hash = value => createHash('sha256').update(value).digest('hex');
const collisionHash = hash(Buffer.from(world.collision.attributes.position.array.buffer));
const sourceHash = hash(JSON.stringify(data));
const def = getVehicle('pocha'), rig = read('public/assets/vehicles/pocha.json');
const physics = new VehiclePhysics(world); Object.assign(physics.params, studyPochaParams(def));
physics.attach({ wheelRadius: rig.wheelRadius, wheels: Object.fromEntries(Object.entries(rig.wheels).map(([id, w]) => [id, { localPos: new T.Vector3(...w.hub), radius: w.radius }])) });
physics.place(world.spawn.position, world.spawn.heading);
const player = new PlayerCharacter({ scene, city: world, phys: physics, getVehicleDef: () => def, propHandling: true });
const asset = await new NodeIO().read('public/assets/world/harbor-bowling-kit.glb');
const root = asset.getRoot().listNodes().find(n => n.getName() === 'bowling_crate'), pieces = [];
for (const node of [root, ...root.listChildren()]) {
  if (!node.getMesh()) continue;
  const matrix = new T.Matrix4().fromArray(node.getWorldMatrix());
  for (const primitive of node.getMesh().listPrimitives()) {
    const attribute = primitive.getAttribute('POSITION'), positions = [];
    for (let i = 0; i < attribute.getCount(); i++) positions.push(...new T.Vector3(...attribute.getElement(i, [])).applyMatrix4(matrix).toArray());
    const geometry = new T.BufferGeometry(); geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    if (primitive.getIndices()) geometry.setIndex(Array.from(primitive.getIndices().getArray()));
    geometry.computeVertexNormals(); pieces.push(geometry);
  }
}
assert.ok(pieces.length, 'real reused crate GLB has mesh primitives');
const crateDefinition = { geometry: mergeGeometries(pieces), material: new T.MeshStandardMaterial(), size: new T.Vector3(...read('public/assets/world/harbor-bowling-kit.json').templates.bowling_crate.size) };
pieces.forEach(g => g.dispose());
const notices = [], activities = createMokpoActivitiesFromDefinition({ world, scene, player, physics, crateDefinition, onNotice: (...args) => notices.push(args) });
player.propFacade = activities.propFacade;
const l = activities.layout, dt = 1 / 120, neutral = { pressed: () => false, moveAxes: () => ({ x: 0, y: 0 }), held: () => false };
const step = (seconds, input = neutral, forward = new T.Vector3(0, 0, 1)) => {
  for (let i = 0; i < seconds / dt; i++) { player.updateFixed(dt, input, forward); activities.updateFixed(dt); activities.update(dt); }
};
function foot(point, target = point) {
  player._setMode('onFoot'); player.state = 'idle'; player.grounded = true; player.velocity.set(0, 0, 0);
  player.position.copy(point); player.position.y = world.findGround(point.x, point.z).point.y;
  player.heading = Math.atan2(target.x - point.x, target.z - point.z); player.group.position.copy(player.position);
  assert.ok(capsuleSpawnIsClear(world, player.position), 'native capsule fits activity approach');
}
const job = new ValleyDelivery({ world, player, timing: 'relaxed', duration: 240, job: { pickupEntranceId: 'mokpo-pickup/patchwork-pocha', dropoffEntranceId: 'mokpo-upper/moon-hotteok' } });
job.freePlay();
assert.ok(l.lookout.length >= 20 && l.lookout.length <= 35);
for (const point of [...l.planters.map(p => p.approach), l.toss.home, l.toss.target, l.toss.resetPoint, ...l.lookout.route]) {
  const ground = world.findGround(point.x, point.z); assert.ok(Math.abs(point.y - ground.point.y) < .08, 'existing forecourt supports the full activity layout');
}
for (const site of world.entrances) {
  foot(new T.Vector3(...site.position).addScaledVector(new T.Vector3(...site.front), 1.2));
  assert.ok(valleyInteraction(world, player, new T.Vector3(...site.position)).allowed, 'existing food-door LOS intact');
}

foot(l.planters[0].approach, l.planters[0].point);
assert.equal(activities.candidate()?.id, l.planters[0].id); assert.ok(activities.interact());
step(.35); assert.ok(activities.snapshot().pourSeconds > .3);
activities.paused = true; const seconds = activities.snapshot().pourSeconds; activities.updateFixed(2); assert.equal(activities.snapshot().pourSeconds, seconds, 'pause freezes a pour'); activities.paused = false;
step(.2, { ...neutral, moveAxes: () => ({ x: 0, y: 1 }) }, l.planters[0].front);
assert.equal(activities.snapshot().pouring, null, 'ordinary movement interrupts immediately'); assert.equal(activities.snapshot().watered.length, 0);
foot(l.planters[0].approach, l.planters[0].point); assert.ok(activities.interact()); step(1.3);
assert.deepEqual(activities.snapshot().watered, [l.planters[0].id], 'first pot persists independently');
assert.equal(activities.candidate(), null, 'completed pot no longer requests work');
// Food may remain carried while a separate activity is started/completed.
foot(job.pickup.point.clone().addScaledVector(job.pickup.front, 1.2), job.pickup.point); job.restart({ timing: 'relaxed' }); assert.ok(job.interact());
foot(l.planters[1].approach, l.planters[1].point); assert.ok(activities.interact()); step(1.3);
assert.equal(activities.snapshot().watered.length, 2); assert.equal(job.state, 'delivering', 'watering preserves carried food');
console.log('PASS native pot access, interruption, pause, visible completion and activity switching with food');

const walks = [];
for (const point of l.lookout.checkpoints) { foot(new T.Vector3(...point)); activities.updateFixed(dt); }
assert.equal(activities.snapshot().discovered, false, 'teleports do not discover the walk');
player._setMode('driving');
for (const point of l.lookout.route) { player.position.copy(point); activities.updateFixed(dt); }
assert.equal(activities.snapshot().discovered, false, 'vehicle proximity does not discover the walk');
for (const reverse of [false, true]) for (const sprint of [false, true]) {
  const result = walkHarborCourtyard({ player, city: world, T, layout: l.lookout, reverse, sprint, onStep: () => activities.updateFixed(dt) });
  walks.push(result); assert.ok(result.complete && result.grounded && result.maxStep < .12, `continuous walk ${JSON.stringify(result)}`);
}
assert.equal(activities.snapshot().traversals, 4); assert.equal(notices.filter(n => n[1] === 'view').length, 1, 'first-discovery acknowledgement is session-only');
assert.equal(job.state, 'delivering', 'the harbor walk does not cancel delivery');
console.log('PASS four native harbor-view walks/sprints, both directions, one discovery', JSON.stringify(walks));

// Move the truck away once for the toy scenario; then use native H grab/throw.
physics.place(world.districtSpawn('mokpo-upper').position, 0);
foot(l.toss.launch, l.toss.target); step(1);
const h = activities.placements[0].handle;
function pressGrab() {
  let edge = true; player.updateFixed(dt, { ...neutral, pressed: a => a === 'grab' && edge && !(edge = false) }, l.toss.direction); activities.updateFixed(dt);
}
pressGrab(); assert.equal(player.heldProp, h, 'normal courier can grab crate without stunt/bail mode'); step(1.5);
assert.equal(activities.snapshot().landings, 0, 'carried crate does not earn a landing');
const held = activities.world.getPose(h).position.clone();
pressGrab(); assert.equal(player.heldProp, null); assert.ok(activities.snapshot().shotActive);
activities.paused = true; const poseBefore = activities.world.getPose(h).position; activities.updateFixed(1); assert.ok(activities.world.getPose(h).position.distanceTo(poseBefore) < 1e-9, 'pause freezes crate flight'); activities.paused = false;
step(7); const landed = activities.world.getPose(h);
console.log('Native toss', { held: held.toArray(), landing: landed.position.toArray(), target: l.toss.target.toArray(), speed: landed.speed, spin:landed.spin, q:landed.quaternion.toArray(), state: activities.snapshot() });
assert.equal(activities.snapshot().landings, 1, 'native held/throw/settle hits forgiving target'); step(1); assert.equal(activities.snapshot().landings, 1, 'one acknowledgement for one landing');
assert.equal(job.state, 'delivering');
// Rerack protects both the old crate and its home, and changes only the toy.
const protectedBody = activities.world.add({ position: l.toss.home, size: new T.Vector3(.5, .5, .5), mass: 2 });
foot(l.toss.resetPoint, l.toss.home); assert.equal(activities.resetCrates().ok, false, 'another object at home blocks reset'); activities.world.remove(protectedBody);
const courierSaved = player.position.clone(), truckSaved = physics.position.clone();
assert.ok(activities.resetCrates().ok); assert.ok(player.position.distanceTo(courierSaved) < 1e-9 && physics.position.distanceTo(truckSaved) < 1e-9, 'reset never moves courier/truck');
assert.equal(job.state, 'delivering'); assert.equal(activities.snapshot().watered.length, 2); assert.ok(activities.snapshot().discovered);
// The toy remains available after success and an explicit reset.
foot(l.toss.launch, l.toss.target); step(.8); pressGrab(); assert.equal(player.heldProp, h); step(1.5); pressGrab(); step(7);
assert.equal(activities.snapshot().landings, 2, 'repeat throws remain playable after success');
foot(l.toss.resetPoint, l.toss.home); assert.ok(activities.resetCrates().ok);
// Carry a crate to the road, drop it and leave: guarded cleanup returns it.
foot(l.toss.launch, l.toss.target); step(.8); pressGrab(); assert.equal(player.heldProp, h);
const harbor = world.districts.find(d => d.id === 'mokpo-pickup'), roadEdge = districtPoint(harbor, 10.2, 6);
for (let i = 0; i < 12 * 120 && player.position.clone().sub(roadEdge).setY(0).length() > .3; i++) {
  const forward = roadEdge.clone().sub(player.position).setY(0).normalize();
  player.updateFixed(dt, { ...neutral, moveAxes: () => ({ x: 0, y: 1 }) }, forward); activities.updateFixed(dt);
}
assert.ok(player.position.clone().sub(roadEdge).setY(0).length() < .3, 'native walking carries crate out of the pocket');
player._dropHeld(); step(1);
assert.equal(activities.snapshot().recovered, 0, 'cleanup refuses to remove an occupied resting crate');
const leave = districtPoint(harbor, 3, 8);
for (let i = 0; i < 8 * 120 && player.position.clone().sub(leave).setY(0).length() > .3; i++) {
  const forward = leave.clone().sub(player.position).setY(0).normalize();
  player.updateFixed(dt, { ...neutral, moveAxes: () => ({ x: 0, y: 1 }) }, forward); activities.updateFixed(dt);
}
step(7); assert.equal(activities.snapshot().recovered, 1, 'settled road debris returns only after old/home volumes clear');
foot(l.toss.launch, l.toss.target); step(.8); pressGrab(); assert.equal(player.heldProp, h);
player._setMode('entering'); assert.equal(player.heldProp, null); assert.equal(activities.world.heldHandle, null, 'vehicle transition safely releases toy');
assert.equal(player.stunt, false, 'carrying capability never enables moving bailout or dive');
assert.equal(hash(Buffer.from(world.collision.attributes.position.array.buffer)), collisionHash, 'movable toy never touches the static BVH');
assert.equal(hash(JSON.stringify(data)), sourceHash, 'source geometry/provenance unchanged');
// Native backstop option only changes explicitly enabled small toys.
for (const enabled of [false, true]) {
  const native = new PropWorld({ world: { raycast: () => null }, gravity: 0, staticPropContacts: enabled });
  const projectile = native.add({ position: new T.Vector3(0, .2, 0), size: new T.Vector3(.6, .36, .42), mass: 4 });
  native.add({ position: new T.Vector3(0, 0, 2), size: new T.Vector3(5, 1, .35), static: true });
  native.setActivityCentres([new T.Vector3()]); native.applyImpulse(projectile, new T.Vector3(0, 0, 24));
  for (let i = 0; i < 120; i++) native.step(dt);
  const z = native.getPose(projectile).position.z;
  assert.ok(enabled ? z < 1.7 : z > 3, `static backstop opt-in ${enabled}: ${z}`);
}
activities.dispose(); world.dispose(); crateDefinition.geometry.dispose(); crateDefinition.material.dispose();
console.log('PASS real native toss, pause, occupied safe reset, food/state isolation and held-prop vehicle transition');
