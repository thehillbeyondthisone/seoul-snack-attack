// Full-scene native River Market prop checks. Controls, impulses and opaque
// prop poses exercise the shipped solvers; no prop body state is edited here.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRuralValleyWorld, districtPoint, districtFrame } from '../../src/world/rural-valley.js';
import { routeIndex } from '../../src/world/geodata-study.js';
import { adaptValleyForCourier, refreshCourierCollision } from '../../src/world/valley-courier.js';
import { generateValleySceneryLayout, valleySceneryCollision, VALLEY_SCENERY_ASSETS } from '../../src/world/rural-valley-scenery.js';
import { createRiverMarketPhysicsFromDefinitions } from '../../src/game/river-market-physics.js';
import { ValleyDelivery, valleyInteraction } from '../../src/game/valley-delivery.js';
import { VehiclePhysics } from '../../src/vehicle/physics.js';
import { studyPochaParams, StudyDriveControls } from '../../src/vehicle/rural-profile.js';
import { getVehicle } from '../../src/game/data/vehicles.js';

globalThis.localStorage = {
  getItem() { throw new Error('River Market check read persistent storage'); },
  setItem() { throw new Error('River Market check changed persistent storage'); },
};
globalThis.document = { createElement: () => ({ style: {}, textContent: '' }),
  body: { appendChild() {}, classList: { contains: () => false } } };
const { PlayerCharacter } = await import('../../src/character/controller.js');
const json = file => JSON.parse(fs.readFileSync(file));
const hash = value => createHash('sha256').update(value).digest('hex');
const sourceFiles = ['public/data/yangpyeong-study.json', 'public/data/yangpyeong-valley.json'];
const sourceHashes = sourceFiles.map(file => hash(fs.readFileSync(file)));
const data = json(sourceFiles[1]), base = json(sourceFiles[0]);
assert.deepEqual(data.sources, base.sources, 'source provenance stays intact');
assert.deepEqual(data.origin, base.origin);
assert.deepEqual(data.routes, base.routes);
const dataHash = hash(JSON.stringify(data));
const metadata = Object.fromEntries([...new Set(data.valley.placements.map(p => p.id))]
  .map(id => [id, json(`public/assets/world/${id}.json`)]));
const world = adaptValleyForCourier(createRuralValleyWorld(data, { metadata, scenery: false }));
const sceneryLayout = generateValleySceneryLayout(data, { heightAt: world.benchHeight,
  groundAt: (x, z) => world.findGround(x, z), entrances: world.entrances });
const sceneryMetadata = Object.fromEntries(Object.values(VALLEY_SCENERY_ASSETS)
  .map(id => [id, json(`public/assets/world/${id}.json`)]));
const sceneryParts = valleySceneryCollision(sceneryLayout, sceneryMetadata);
world.addCollisionParts(sceneryParts); sceneryParts.forEach(part => part.dispose());
refreshCourierCollision(world);
assert.equal(sceneryParts.length, 83, 'same full scenery collision as the live valley');
const collision = world.collision, bvh = world.bvh;
const collisionHash = hash(Buffer.from(collision.attributes.position.array.buffer));
const district = world.districts.find(d => d.id === 'river-market');
const dt = 1 / 120, up = new THREE.Vector3(0, 1, 0);
const neutral = { throttle: 0, brake: 0, steer: 0, handbrake: false };
const def = getVehicle('pocha'), rig = json('public/assets/vehicles/pocha.json');
const centre = districtPoint(district, 52, 25);
const activeFoot = { isDriving: false, position: centre, activePosition: centre };

// Read the real compressed GLB and apply its node transforms, just as the live
// loader does. The factory then normalizes these same meshes to catalog metres.
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const gltf = await io.read('public/assets/props/street.glb');
const pack = json('public/assets/props/catalog.json').packs.find(p => p.id === 'street');
const definitions = new Map();
for (const index of [0, 2]) {
  const item = pack.props.find(p => p.index === index);
  const node = gltf.getRoot().listNodes().find(n => n.getName() === item.node);
  assert.ok(node?.getMesh(), `${item.node} exists in the reused source GLB`);
  const matrix = new THREE.Matrix4().fromArray(node.getWorldMatrix());
  const pieces = node.getMesh().listPrimitives().map(primitive => {
    const attribute = primitive.getAttribute('POSITION'), positions = [];
    for (let i = 0; i < attribute.getCount(); i++) {
      positions.push(...new THREE.Vector3(...attribute.getElement(i, [])).applyMatrix4(matrix).toArray());
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    if (primitive.getIndices()) geometry.setIndex(Array.from(primitive.getIndices().getArray()));
    geometry.computeVertexNormals(); return geometry;
  });
  const geometry = mergeGeometries(pieces); pieces.forEach(piece => piece.dispose());
  definitions.set(`street:${index}`, { key: `street:${index}`, geometry,
    material: new THREE.MeshStandardMaterial(), size: new THREE.Vector3(...item.size) });
}

function assertStatic() {
  assert.equal(world.collision, collision, 'movable props never join static collision');
  assert.equal(world.bvh, bvh, 'movable props never replace the shared BVH');
  assert.equal(hash(Buffer.from(collision.attributes.position.array.buffer)), collisionHash);
  assert.equal(hash(JSON.stringify(data)), dataHash, 'runtime props do not modify source-derived data');
}
function makeToy() {
  const toy = createRiverMarketPhysicsFromDefinitions({ world, data, definitions });
  assert.equal(toy.placements.length, 12, 'bounded twelve-body single-layer arrangement');
  const poses = toy.placements.map(p => toy.world.getPose(p.handle));
  assert.equal(new Set(toy.placements.map(p => p.handle)).size, 12);
  for (const p of toy.placements) {
    const home = p.home, frame = districtFrame(district, home.x, home.z);
    assert.ok(frame.along >= 40 && frame.along <= 64 && frame.offset >= 20 && frame.offset <= 30);
    assert.ok(home.distanceTo(toy.world.getPose(p.handle).position) < .02, 'model base matches the native body origin');
    assert.ok(p.size.distanceTo(definitions.get(p.key).size) < 1e-6, 'native collider uses the real catalog dimensions');
    const ground = world.findGround(home.x, home.z);
    assert.ok(Math.abs(ground.point.y - home.y) < .08, 'single-layer home has real full-scene support');
  }
  assert.ok(poses.every(p => p.mass > 0 && p.mass <= 18), 'all twelve props use light native dynamic bodies');
  const rendered = new Set();
  toy.group.traverse(mesh => {
    if (!mesh.isInstancedMesh) return;
    mesh.geometry.computeBoundingBox();
    const size = mesh.geometry.boundingBox.getSize(new THREE.Vector3());
    const match = [...definitions].find(([, d]) => size.distanceTo(d.size) < 1e-5);
    assert.ok(match, 'actual normalized source mesh bounds match one collider exactly');
    assert.ok(Math.abs(mesh.geometry.boundingBox.min.y) < 1e-5, 'reused visual has its origin at the base');
    rendered.add(match[0]);
  });
  assert.equal(rendered.size, 2, 'both reused cone/bin meshes are rendered');
  assertStatic(); return toy;
}
function makeTruckAt(position, heading, wet = 0) {
  const p = position.clone();
  p.y = world.findGround(p.x, p.z).point.y;
  const physics = new VehiclePhysics(world);
  Object.assign(physics.params, studyPochaParams(def));
  physics.attach({ wheelRadius: rig.wheelRadius,
    wheels: Object.fromEntries(Object.entries(rig.wheels).map(([id, wheel]) => [id,
      { localPos: new THREE.Vector3(...wheel.hub), radius: wheel.radius }])) });
  physics.place(p.add(new THREE.Vector3(0, 2.5, 0)), heading); physics.wetness = wet;
  physics.controls = { ...neutral, handbrake: true };
  for (let i = 0; i < 4 * 120; i++) physics.step(dt);
  assert.ok(physics.groundedWheels >= 3 && physics.speedKmh < 2, 'native truck settles before the test');
  return { physics, input: new StudyDriveControls() };
}
function makeTruck(along = -15, offset = 25, wet = 0, heading = district.heading) {
  return makeTruckAt(districtPoint(district, along, offset), heading, wet);
}
function framePoint(along, offset) {
  const p = districtPoint(district, along, offset);
  p.y = world.findGround(p.x, p.z).point.y; return p;
}
function command(physics, input, path, nearest, targetKmh) {
  const speed = Math.hypot(physics.velocity.x, physics.velocity.z), look = 8 + speed * .45;
  let aim = nearest, distance = 0;
  while (aim < path.length - 1 && distance < look) { distance += path[aim].distanceTo(path[aim + 1]); aim++; }
  const local = path[aim].clone().sub(physics.position).applyQuaternion(physics.quaternion.clone().invert());
  const steering = Math.atan2(2 * rig.wheelbase * Math.sin(Math.atan2(local.x, local.z)), look);
  const lock = THREE.MathUtils.lerp(physics.params.steerLockLow, physics.params.steerLockHigh,
    Math.min(1, speed / physics.params.steerSpeedRef));
  const steer = THREE.MathUtils.clamp(-steering / lock, -1, 1), error = targetKmh / 3.6 - speed;
  physics.controls = input.step(dt, { ...neutral, steer: Math.sign(steer) * Math.abs(steer) ** (1 / 1.25),
    throttle: THREE.MathUtils.clamp(.1 + error * .7, 0, 1), brake: THREE.MathUtils.clamp(-error * .5, 0, 1) });
  physics.step(dt);
}
function finite(toy) {
  for (const p of toy.placements) {
    const pose = toy.world.getPose(p.handle);
    assert.ok([...pose.position.toArray(), ...pose.quaternion.toArray(), pose.speed, pose.spin].every(Number.isFinite), 'finite native body state');
    assert.ok(pose.speed < 65 && pose.spin < 150, 'light props retain bounded linear/angular reactions');
    assert.ok(pose.position.y > world.killY + 10, 'no prop falls through the full terrain');
  }
}
function stepToy(toy, seconds, physics = null, player = activeFoot, flags = {}) {
  physics ??= parkedTruck;
  for (let i = 0; i < seconds / dt; i++) toy.step(dt, physics, player, flags);
  finite(toy);
}

const parkedTruck = makeTruck(-15, 0).physics;
const impactReports = [];
for (const wet of [0, 1]) for (const targetKmh of [20, 40, 60]) {
  const toy = makeToy();
  const offset = toy.placements[0].offset;
  const start = targetKmh === 60 ? -45 : -15;
  const { physics, input } = makeTruck(start, offset, wet);
  const path = Array.from({ length: Math.round((84 - start) / 2) + 1 }, (_, i) => framePoint(start + i * 2, offset));
  const pathIndex = routeIndex({ points: path.map(p => p.toArray()) });
  const impacts = [], homes = new Map(toy.placements.map(p => [p.handle, p.home.clone()]));
  toy.world.onImpact = (handle, impulse) => impacts.push({ handle, impulse, kmh: physics.speedKmh });
  let maxReaction = 0, maxMoved = 0, peakPropSpeed = 0, maxTilt = 0, driven = 0;
  let previous = physics.meshPosition.clone();
  for (let i = 0; i < 18 * 120; i++) {
    const q = pathIndex.nearest(physics.position.x, physics.position.z, true);
    command(physics, input, path, q.index, targetKmh);
    const before = physics.velocity.clone(); toy.step(dt, physics, activeFoot);
    maxReaction = Math.max(maxReaction, physics.velocity.distanceTo(before));
    driven += physics.meshPosition.distanceTo(previous); previous.copy(physics.meshPosition);
    maxTilt = Math.max(maxTilt, Math.acos(THREE.MathUtils.clamp(up.clone().applyQuaternion(physics.quaternion).y, -1, 1)) * 180 / Math.PI);
    for (const p of toy.placements) {
      const pose = toy.world.getPose(p.handle);
      maxMoved = Math.max(maxMoved, pose.position.distanceTo(homes.get(p.handle)));
      peakPropSpeed = Math.max(peakPropSpeed, pose.speed);
    }
    finite(toy);
    assert.ok(physics.position.y > 0 && maxTilt < 28, 'truck retains ordinary native support through the pocket');
    if (districtFrame(district, physics.meshPosition.x, physics.meshPosition.z).along > 72) break;
  }
  assert.ok(impacts.length > 0, `${targetKmh} km/h ${wet ? 'wet' : 'dry'} native truck actually hits the shipped rack`);
  assert.ok(Math.max(...impacts.map(p => p.kmh)) >= targetKmh - 3, 'strike reaches the requested speed using native acceleration');
  assert.ok(maxMoved > .4, 'a truck strike moves the actual bodies');
  assert.ok(maxReaction <= 1.600001, 'each native vehicle reaction respects the existing solver cap');
  stepToy(toy, 12, null);
  toy.update();
  for (const p of toy.placements) {
    const mesh = toy.group.children.find(m => m.isInstancedMesh && m.name === `river-market/${p.key}`);
    const matrix = new THREE.Matrix4(); mesh.getMatrixAt(p.instanceIndex, matrix);
    assert.ok(new THREE.Vector3().setFromMatrixPosition(matrix).distanceTo(toy.world.getPose(p.handle).position) < .001, 'rendered source meshes follow the native body bases after a strike');
  }
  impactReports.push({ wet, targetKmh, contactKmh: +impacts[0].kmh.toFixed(1), impacts: impacts.length,
    maxDisplacementM: +maxMoved.toFixed(2), peakPropSpeedMs: +peakPropSpeed.toFixed(2),
    maxReactionMs: +maxReaction.toFixed(3), maxTiltDeg: +maxTilt.toFixed(2), drivenM: +driven.toFixed(1) });
  assertStatic(); toy.dispose();
}
console.log(JSON.stringify({ nativeTruckStrikes: impactReports }));

// Public reset/step guards use real bodies and native occupied poses.
{
  const toy = makeToy(); stepToy(toy, 2);
  const p = toy.placements[0]; toy.world.applyImpulse(p.handle, new THREE.Vector3(10, 2, 0));
  const before = toy.placements.map(p => toy.world.getPose(p.handle).position.toArray());
  stepToy(toy, 2, null, activeFoot, { paused: true });
  assert.deepEqual(toy.placements.map(p => toy.world.getPose(p.handle).position.toArray()), before, 'pause freezes all prop integration');
  assert.equal(toy.reset({ physics: parkedTruck, paused: true }).reason, 'paused');
  assert.equal(toy.reset({ physics: parkedTruck, deliveryActive: true }).reason, 'delivery');
  const occupied = { isDriving: false, position: p.home.clone(), activePosition: p.home.clone() };
  assert.equal(toy.reset({ physics: parkedTruck, player: occupied }).reason, 'occupied', 'reset cannot respawn a body inside the courier');
  const truck = makeTruck(p.along, p.offset).physics;
  assert.equal(toy.reset({ physics: truck }).reason, 'occupied', 'reset cannot respawn a body inside the actual truck hull');
  toy.setActive(false); assert.equal(toy.reset({}).reason, 'inactive');
  stepToy(toy, 1); assert.deepEqual(toy.placements.map(p => toy.world.getPose(p.handle).position.toArray()), before, 'inactive world freezes props');
  toy.setActive(true); assert.ok(toy.reset({ physics: parkedTruck }).ok, 'one action safely restores the complete twelve-prop rack');
  for (const pl of toy.placements) assert.ok(toy.world.getPose(pl.handle).position.distanceTo(pl.home) < 1e-5);
  stepToy(toy, 3); assert.ok(toy.placements.every(pl => toy.world.getPose(pl.handle).speed < .5), 'reset arrangement settles without stacked bodies');
  toy.dispose();
}

// Native carry/release supplies settled debris in each protected area without
// teleporting a body. Occupied homes must block even automatic recovery.
const recoveryReports = [];
for (const target of ['delivery-access', 'road-shoulder', 'door-connector']) {
  const toy = makeToy(); stepToy(toy, 2);
  const p = toy.placements[0], home = p.home.clone();
  const road = world.index.nearest(home.x, home.z, true);
  const goal = target === 'delivery-access' ? framePoint(18, 25)
    : target === 'door-connector' ? framePoint(-.27, 42)
      : new THREE.Vector3(road.x, road.y, road.z);
  const start = toy.world.getPose(p.handle).position.clone();
  assert.ok(toy.grab(p.handle), 'native carry selects a real light prop');
  const height = 1.2 + p.size.y / 2;
  const carryStep = point => {
    assert.ok(toy.holdAt(p.handle, point.clone().addScaledVector(up, height), dt), `native held body follows ${target} carry path: ${JSON.stringify({ target: point.toArray(), pose: toy.world.getPose(p.handle)?.position.toArray() })}`);
    // Activity follows the carrying courier, including the connector farther
    // than the solver's 45 m simulation radius from the original pocket.
    toy.step(dt, parkedTruck, { isDriving: false, position: point, activePosition: point });
  };
  for (let i = 0; i < 120; i++) carryStep(start);
  const steps = Math.ceil(start.distanceTo(goal) / 2 * 120);
  for (let i = 0; i <= steps; i++) carryStep(start.clone().lerp(goal, i / steps));
  for (let i = 0; i < 120; i++) carryStep(goal);
  assert.ok(toy.releaseHeld(), 'native release drops the carried prop');
  const homeOccupant = { isDriving: false, position: home, activePosition: home };
  const beforeRecovered = toy.snapshot().recoveredCount;
  stepToy(toy, 10, parkedTruck, homeOccupant, { deliveryActive: true });
  const blocked = toy.world.getPose(p.handle);
  assert.ok(blocked.position.distanceTo(home) > 5, 'automatic recovery never respawns inside an occupied home');
  assert.ok(blocked.speed < .6 && blocked.spin < 1, 'fixture is physically settled before recovery');
  assert.equal(toy.snapshot().recoveredCount, beforeRecovered);
  const f = districtFrame(district, blocked.position.x, blocked.position.z);
  if (target === 'delivery-access') assert.ok(f.along >= -28 && f.along <= 28 && f.offset >= 20 && f.offset <= 41, 'real dropped debris reached the delivery reserve');
  else if (target === 'road-shoulder') assert.ok(world.index.nearest(blocked.position.x, blocked.position.z, true).distance < 10, 'real dropped debris reached the road/shoulder');
  else {
    const door = world.entrances.find(e => e.id === 'river-market/patchwork-pocha');
    assert.ok(Math.hypot(blocked.position.x - door.position[0], blocked.position.z - door.position[2]) < 3, 'real dropped debris reached the authored door connector beyond C');
    assert.ok(f.offset > 41 + p.size.length() / 2, 'door connector fixture lies beyond the original rectangular C exclusion');
  }
  const currentOccupant = { isDriving: false, position: blocked.position.clone(), activePosition: blocked.position.clone() };
  stepToy(toy, 2, parkedTruck, currentOccupant, { deliveryActive: true });
  assert.ok(toy.world.getPose(p.handle).position.distanceTo(home) > 5, 'automatic cleanup never removes a body from an occupied current volume');
  assert.equal(toy.snapshot().recoveredCount, beforeRecovered);
  let seconds = 0;
  while (toy.world.getPose(p.handle).position.distanceTo(home) > .2 && seconds < 15) {
    toy.step(dt, parkedTruck, activeFoot, { deliveryActive: true }); seconds += dt;
  }
  assert.ok(seconds < 15, `settled ${target} debris clears during an active delivery after its home becomes clear: ${JSON.stringify({ blocked: { position: blocked.position.toArray(), speed: blocked.speed, spin: blocked.spin }, pose: toy.world.getPose(p.handle), ground: world.findGround(blocked.position.x, blocked.position.z)?.point.toArray(), snapshot: toy.snapshot() })}`);
  assert.equal(toy.snapshot().recoveredCount, beforeRecovered + 1, 'only the one intruder returns home');
  finite(toy); assertStatic();
  recoveryReports.push({ target, occupiedHomeDelaySeconds: 10, settledSpeedMs: +blocked.speed.toFixed(3),
    currentVolumeOccupiedDelaySeconds: 2, clearanceAfterActorsFreeSeconds: +seconds.toFixed(3), returned: true });
  toy.dispose();
}
console.log(JSON.stringify({ protectedSpaceRecovery: recoveryReports }));

// The ordinary fast road and tapered court route run with the twelve bodies
// active. These routes should never collide with the optional strike layout.
const routeReports = [];
for (const wet of [0, 1]) for (const routeType of ['fast-road', 'court-access']) {
  const toy = makeToy(), points = world.index.points;
  const path = [];
  const extent = routeType === 'fast-road' ? 110 : 30;
  for (let j = -extent; j <= extent; j++) {
    const point = points[district.index + j].clone();
    if (routeType === 'court-access') {
      const a = points[district.index + j - 1], b = points[district.index + j + 1];
      const heading = Math.atan2(b.x - a.x, b.z - a.z);
      const offset = Math.abs(j) <= 22 ? 23 * Math.cos(j / 22 * Math.PI / 2) ** 2 : 0;
      point.add(new THREE.Vector3(-Math.cos(heading) * offset * district.side, 0,
        Math.sin(heading) * offset * district.side));
    }
    point.y = world.findGround(point.x, point.z).point.y; path.push(point);
  }
  const idx = routeIndex({ points: path.map(p => p.toArray()) });
  const { physics, input } = makeTruckAt(path[0], Math.atan2(path[1].x - path[0].x, path[1].z - path[0].z), wet);
  let impactCount = 0, maxError = 0, peakKmh = 0, complete = false, maxTilt = 0, minBodyMargin = Infinity;
  toy.world.onImpact = () => impactCount++;
  const targetKmh = routeType === 'fast-road' ? 80 : 35;
  for (let i = 0; i < 120 * 120; i++) {
    const q = idx.nearest(physics.position.x, physics.position.z, true);
    maxError = Math.max(maxError, q.distance);
    if (q.index >= path.length - 3) { complete = true; break; }
    command(physics, input, path, q.index, targetKmh); toy.step(dt, physics, { isDriving: true });
    peakKmh = Math.max(peakKmh, physics.speedKmh);
    if (routeType === 'fast-road') {
      const near = world.index.nearest(physics.position.x, physics.position.z, true);
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(physics.quaternion);
      const delta = Math.atan2(forward.x, forward.z) - near.heading;
      const support = def.collisionHalf.x * Math.abs(Math.cos(delta)) + def.collisionHalf.z * Math.abs(Math.sin(delta));
      minBodyMargin = Math.min(minBodyMargin, 7 - near.distance - support);
    }
    maxTilt = Math.max(maxTilt, Math.acos(THREE.MathUtils.clamp(up.clone().applyQuaternion(physics.quaternion).y, -1, 1)) * 180 / Math.PI);
    assert.ok(q.distance < 5 && physics.position.y > 0, 'ordinary native route stays supported');
  }
  assert.ok(complete && peakKmh > targetKmh - 2 && maxTilt < 15, 'ordinary route completes at its native target');
  if (routeType === 'fast-road') assert.ok(minBodyMargin > .3, 'the complete native truck body retains asphalt clearance');
  assert.equal(impactCount, 0, 'optional target pocket leaves the normal driving route clear');
  routeReports.push({ wet, route: routeType, peakKmh: +peakKmh.toFixed(1), maxTrackingErrorM: +maxError.toFixed(2), maxTiltDeg: +maxTilt.toFixed(2),
    ...(routeType === 'fast-road' ? { minBodyMarginM: +minBodyMargin.toFixed(2) } : {}), propImpacts: impactCount });
  finite(toy); assertStatic(); toy.dispose();
}
console.log(JSON.stringify({ ordinaryRoutes: routeReports }));

let nativePickupReport;
// Existing native courier/door contract in this same full scene, with the new
// pocket active and its facade attached. No courier or prop teleport is used.
{
  const toy = makeToy();
  const point = framePoint(0, 32);
  const { physics, input: pedals } = makeTruckAt(point, district.heading + Math.PI);
  const player = new PlayerCharacter({ scene: new THREE.Scene(), city: world, phys: physics,
    getVehicleDef: () => def, hud: { toast() {} } });
  player.propFacade = toy;
  const delivery = new ValleyDelivery({ world, player });
  let elapsed = 0, walkedM = 0, prior = null;
  const step = (walking = false, forward = up, accept = false) => {
    physics.controls = pedals.step(dt, { ...neutral, handbrake: true }); physics.step(dt);
    const input = { moveAxes: () => ({ x: 0, y: walking ? 1 : 0 }), held: () => false,
      pressed: action => action === 'accept' && accept };
    player.updateFixed(dt, input, forward); delivery.update(dt, input);
    toy.step(dt, physics, player, { deliveryActive: true });
    if (!player.isDriving && prior) walkedM += player.position.distanceTo(prior);
    prior = player.isDriving ? null : player.position.clone(); elapsed += dt;
  };
  const walkUntil = (target, done, label) => {
    const began = elapsed;
    while (!done() && elapsed - began < 20) step(true, target.clone().sub(player.position).setY(0).normalize());
    assert.ok(done(), `${label} remains reachable with native courier collision`);
  };
  for (let i = 0; i < 120; i++) step();
  assert.ok(player.exitVehicle(), 'native courier exits the actual pickup truck');
  const origin = physics.meshPosition.clone();
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(physics.quaternion).setY(0).normalize();
  const side = new THREE.Vector3(1, 0, 0).applyQuaternion(physics.quaternion).setY(0).normalize();
  const fromSide = Math.sign(player.position.clone().sub(origin).dot(side));
  const targetSide = Math.sign(delivery.pickup.point.clone().sub(origin).dot(side));
  if (fromSide !== targetSide) for (const sign of [fromSide, targetSide]) {
    const waypoint = origin.clone().addScaledVector(forward, def.collisionHalf.z + 1.4)
      .addScaledVector(side, sign * (def.collisionHalf.x + 1.1));
    waypoint.y = world.findGround(waypoint.x, waypoint.z).point.y;
    walkUntil(waypoint, () => Math.hypot(player.position.x - waypoint.x, player.position.z - waypoint.z) < .3, 'truck bumper walk-around');
  }
  walkUntil(delivery.pickup.point, () => valleyInteraction(world, player, delivery.pickup.point).allowed, 'authored Patchwork Pocha door');
  step(false, up, true); assert.equal(delivery.state, 'delivering', 'E collects at the real authored entrance');
  walkUntil(physics.meshPosition.clone(), () => player.position.distanceTo(physics.meshPosition) < 4.5, 'same parked truck');
  assert.ok(player.beginEnterVehicle());
  for (let i = 0; i < 300 && !player.isDriving; i++) step();
  assert.ok(player.isDriving, 'native re-entry completes with the pocket active');
  assert.ok(delivery.order.timer > 450 && walkedM > 10, 'pickup preserves normal session-only timing and actual walking');
  finite(toy); assertStatic();
  nativePickupReport = { exitWalkCollectEnter: true, walkedM: +walkedM.toFixed(2),
    elapsedSeconds: +elapsed.toFixed(2), remainingSeconds: +delivery.order.timer.toFixed(2) };
  console.log(JSON.stringify({ nativePickup: nativePickupReport }));
  toy.dispose();
}

assertStatic();
assert.deepEqual(sourceFiles.map(file => hash(fs.readFileSync(file))), sourceHashes, 'source and compiled geography files stay byte-identical');
const report = {
  automated: true, result: 'pass', humanDrivingOrControllerAcceptance: false,
  sourceFiles: Object.fromEntries(sourceFiles.map((file, i) => [file, { sha256: sourceHashes[i], unchanged: true }])),
  fullSceneryCollisionParts: sceneryParts.length, staticCollisionUnchanged: true,
  nativeBodies: 12, reusedSource: 'public/assets/props/street.glb',
  visualAndColliderSizesM: Object.fromEntries([...definitions].map(([key, d]) => [key, d.size.toArray()])),
  nativeTruckStrikes: impactReports, protectedSpaceRecovery: recoveryReports,
  ordinaryRoutes: routeReports, nativePickup: nativePickupReport,
  guards: { pauseFreezesBodies: true, inactiveFreezesBodies: true,
    resetRejectsPausedDeliveryOccupiedTruckOrCourier: true, autoRecoveryProtectsCurrentAndHomeActors: true },
  limits: ['Fast-road test covers the 1.10km River Market approach, not a new full 7.23km circuit lap.',
    'Moving debris can enter protected areas; automatic recovery waits for settling, delay and clear current/home volumes.',
    'Scripted native physics is not ordinary player driving, physical-controller acceptance or sustained hardware performance.'],
};
fs.mkdirSync('_work/river-market-physics', { recursive: true });
fs.writeFileSync('_work/river-market-physics/report.json', `${JSON.stringify(report, null, 2)}\n`);
for (const d of definitions.values()) { d.geometry.dispose(); d.material.dispose(); }
world.dispose();
console.log('PASS full-scene River Market real source meshes, twelve native props, dry/wet strikes, guarded debris recovery, normal road/court access, native pickup and source/BVH isolation. Player/controller feel remains human review.');
