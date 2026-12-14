// Full Mokpo integration: the real kit meshes, native courier/vehicle and the
// existing crate solver share the coordinator's exact fixed-step ordering.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createMokpoWorld } from '../../src/world/mokpo-study.js';
import { districtPoint } from '../../src/world/rural-valley.js';
import { createMokpoActivitiesFromDefinition } from '../../src/game/mokpo-activities.js';
import { createCourierGearFromModels } from '../../src/game/courier-gear.js';
import { ValleyDelivery } from '../../src/game/valley-delivery.js';
import { KEEP_LEVEL_DISH_ID } from '../../src/game/data/restaurants.js';
import { useMokpoInteraction } from '../../src/game/mokpo-interactions.js';
import { VehiclePhysics } from '../../src/vehicle/physics.js';
import { studyPochaParams, StudyDriveControls } from '../../src/vehicle/rural-profile.js';
import { getVehicle } from '../../src/game/data/vehicles.js';
import { capsuleSpawnIsClear } from '../../src/world/capsule-collision.js';

globalThis.localStorage = { getItem() { throw Error('Gear read a save'); }, setItem() { throw Error('Gear wrote a save'); } };
globalThis.document = { createElement: () => ({ style: {}, textContent: '' }), body: { appendChild() {}, classList: { contains: () => false } } };
const { PlayerCharacter } = await import('../../src/character/controller.js');
const read = path => JSON.parse(fs.readFileSync(path)), dt = 1 / 120, UP = new THREE.Vector3(0, 1, 0);
const data = read('public/data/mokpo-study.json');
const metadata = Object.fromEntries(data.placements.map(p => [p.id, read(`public/assets/world/${p.id}.json`)]));
const world = createMokpoWorld(data, { metadata }), district = world.districts.find(d => d.id === 'mokpo-pickup');
const collisionHash = () => createHash('sha256').update(Buffer.from(world.collision.attributes.position.array.buffer)).digest('hex');
const sourceHash = createHash('sha256').update(JSON.stringify(data)).digest('hex'), beforeCollision = collisionHash();
const forward = world.activityLayout.toss.direction.clone(), heading = Math.atan2(forward.x, forward.z);
const point = (a, o) => { const p = districtPoint(district, a, o); p.y = world.findGround(p.x, p.z).point.y; return p; };
const entry = point(7.8, 19.8), pad = entry.clone().addScaledVector(forward, 1.65);
const def = getVehicle('pocha'), rig = read('public/assets/vehicles/pocha.json');
const exported = await new NodeIO().read('public/assets/world/courier-gear-kit.glb');
const gearMeta = read('public/assets/world/courier-gear-kit.json'), gearModels = {}, assetStats = {};
const sourceGeometries = [], sourceMaterials = [];
function modelFor(root, name) {
  const group = new THREE.Group(); group.name = name;
  const nodes = [], visit = n => { nodes.push(n); n.listChildren().forEach(visit); }; visit(root);
  let triangles = 0; const materials = new Set();
  for (const node of nodes) for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
    const attribute = primitive.getAttribute('POSITION'), vertices = [], matrix = new THREE.Matrix4().fromArray(node.getWorldMatrix());
    for (let i = 0; i < attribute.getCount(); i++) {
      const position = new THREE.Vector3(...attribute.getElement(i, [])).applyMatrix4(matrix);
      assert.ok(position.toArray().every(Number.isFinite), `${name} contains only finite transformed vertices`); vertices.push(...position.toArray());
    }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    if (primitive.getIndices()) geometry.setIndex(Array.from(primitive.getIndices().getArray()));
    geometry.computeVertexNormals(); triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
    materials.add(primitive.getMaterial());
    const material = new THREE.MeshStandardMaterial(); group.add(new THREE.Mesh(geometry, material));
    sourceGeometries.push(geometry); sourceMaterials.push(material);
  }
  group.updateMatrixWorld(true); return { group, triangles, materials: materials.size };
}
let triangles = 0;
for (const id of ['tray', 'umbrella', 'tow']) {
  const spec = gearMeta.templates[id], root = exported.getRoot().listNodes().find(n => n.getName() === spec.node);
  assert.ok(root, `real GLB contains ${spec.node}`);
  assert.ok(root.getTranslation().every(v => Math.abs(v) < 1e-5), `${id} template root stays at origin`);
  const result = modelFor(root, id), bounds = new THREE.Box3().setFromObject(result.group), size = bounds.getSize(new THREE.Vector3());
  // The rounded umbrella handle reaches 4.4 cm below its shaft-joint origin.
  assert.ok(bounds.min.y >= -.06 && bounds.min.y < .04, `${id} ground/shaft origin is Y-up: ${bounds.min.y}`);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(size.getComponent(i) - spec.size[i]) < .004, `${id} runtime dimensions match sidecar`);
  assert.ok(result.materials <= 12, `${id} supports a small material-batched loader`);
  gearModels[id] = result.group; triangles += result.triangles;
  assetStats[id] = { size: size.toArray().map(v => +v.toFixed(3)), triangles: result.triangles, materials: result.materials };
}
assert.ok(triangles < 25000 && fs.statSync('public/assets/world/courier-gear-kit.glb').size < 1024 * 1024, 'gear kit stays inside triangle/download budgets');
for (const id of ['courier-gear-kit', ...Object.values(gearMeta.templates).map(t => t.preview)]) {
  const image = fs.readFileSync(`tools/blender/previews/${id}.png`);
  assert.deepEqual(Array.from(image.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10], `${id} has its required PNG preview`);
  assert.ok(image.length > 10000, `${id} preview is not an empty placeholder`);
}
console.log('PASS actual GLB metre-scale Y-up/origin/bounds/material budgets and four PNG previews', assetStats);

const crateDoc = await new NodeIO().read('public/assets/world/harbor-bowling-kit.glb');
const crateRoot = crateDoc.getRoot().listNodes().find(n => n.getName() === 'bowling_crate');
const crateModel = modelFor(crateRoot, 'crate'), crateParts = crateModel.group.children.map(mesh => mesh.geometry);
const crateDefinition = { geometry: mergeGeometries(crateParts), material: new THREE.MeshStandardMaterial(),
  size: new THREE.Vector3(...read('public/assets/world/harbor-bowling-kit.json').templates.bowling_crate.size) };
const idle = { pressed: () => false, held: () => false, moveAxes: () => ({ x: 0, y: 0 }) };
const park = { throttle: 0, brake: 0, steer: 0, handbrake: true };
function scenario({ start = entry, target = pad, truckPoint = point(10.2, 12.5), truckHeading = heading + Math.PI } = {}) {
  const scene = new THREE.Scene(), physics = new VehiclePhysics(world); Object.assign(physics.params, studyPochaParams(def));
  physics.attach({ wheelRadius: rig.wheelRadius, wheels: Object.fromEntries(Object.entries(rig.wheels).map(([id, w]) => [id, { localPos: new THREE.Vector3(...w.hub), radius: w.radius }])) });
  physics.place(truckPoint.clone().addScaledVector(UP, 2), truckHeading); physics.controls = park;
  for (let i = 0; i < 600; i++) physics.step(dt);
  const player = new PlayerCharacter({ scene, city: world, phys: physics, getVehicleDef: () => def, propHandling: true });
  player._setMode('onFoot'); player.position.copy(start); player.position.y = world.findGround(start.x, start.z).point.y;
  player.heading = Math.atan2(target.x - start.x, target.z - start.z); player.grounded = true; player.state = 'idle'; player.group.position.copy(player.position);
  assert.ok(capsuleSpawnIsClear(world, player.position), 'courier fits initial native setup');
  const activities = createMokpoActivitiesFromDefinition({ world, scene, player, physics, crateDefinition }); player.propFacade = activities.propFacade;
  const oldResetHandles = activities.world.resetHandles, oldResetAll = activities.world.resetAll, oldAction = player.onPlayAction;
  const gear = createCourierGearFromModels({ world, scene, player, physics, activities,
    models: Object.fromEntries(Object.entries(gearModels).map(([id, model]) => [id, model.clone(true)])) });
  player.onModeChange = () => gear.onModeChange();
  const job = new ValleyDelivery({ world, player, timing: 'relaxed', dishId: KEEP_LEVEL_DISH_ID,
    job: { pickupEntranceId: 'mokpo-pickup/patchwork-pocha', dropoffEntranceId: 'mokpo-upper/moon-hotteok' } });
  let paused = false, parked = false; const controls = new StudyDriveControls();
  function pause(value) { paused = value; job.paused = value; activities.update(0, { paused: value }); gear.update(0, { paused: value }); }
  function tick(input = idle, cameraForward = forward, raw = park) {
    if (!paused) {
      physics.controls = controls.step(dt, raw);
      if (!player.isDriving && physics.groundedWheels >= 2 && physics.speedKmh < 2) parked = true;
      if (player.isDriving) parked = false;
      if (parked) { physics.velocity.set(0, 0, 0); physics.angularVelocity.set(0, 0, 0); } else physics.step(dt);
      gear.beforeCharacterFixed(dt); player.updateFixed(dt, input, cameraForward); activities.updateFixed(dt); gear.afterPhysicsFixed(dt); job.stepFood(dt); job.update(dt);
    } else { gear.beforeCharacterFixed(dt); gear.afterPhysicsFixed(dt); }
    activities.update(dt, { paused }); gear.update(dt, { paused });
  }
  function walk(to, label = 'native walk') {
    let i = 0;
    while (player.position.clone().sub(to).setY(0).length() > .08 && i++ < 2400) {
      tick({ ...idle, moveAxes: () => ({ x: 0, y: 1 }) }, to.clone().sub(player.position).setY(0).normalize());
    }
    assert.ok(player.position.clone().sub(to).setY(0).length() <= .08, `${label}: ${JSON.stringify({actual:player.position.toArray(),target:to.toArray()})}`);
    for (let j = 0; j < 90; j++) tick();
  }
  function dispose() {
    gear.dispose();
    assert.equal(activities.world.resetHandles, oldResetHandles, 'coordinator restores native rerack ownership');
    assert.equal(activities.world.resetAll, oldResetAll); assert.equal(player.onPlayAction, oldAction, 'reverse disposal restores chained character hooks');
    activities.dispose();
  }
  return { scene, physics, player, activities, gear, job, tick, walk, pause, dispose };
}

// A real door collection precedes the gear journey; no subsequent pose reset.
const pickup = world.entrances.find(e => e.id === 'mokpo-pickup/patchwork-pocha');
const pickupPoint = new THREE.Vector3(...pickup.position), pickupFront = new THREE.Vector3(...pickup.front);
{
  const s = scenario({ start: pickupPoint.clone().addScaledVector(pickupFront, 1.2), target: pickupPoint });
  let accept = true, acceptReads = 0;
  const input = { ...idle, pressed: action => { if (action !== 'accept') return false; acceptReads++; const edge = accept; accept = false; return edge; } };
  s.tick(input); assert.equal(accept, true, 'equipment and native locomotion do not consume E/X');
  if (input.pressed('accept')) assert.ok(useMokpoInteraction({ player: s.player, delivery: s.job, activities: s.activities }));
  assert.equal(acceptReads, 1); assert.equal(s.job.state, 'delivering');
  assert.equal(s.gear.snapshot().tray.active, false, 'door E never deploys gear'); assert.equal(s.gear.snapshot().tow.attached, false);
  const order = s.job.order;
  s.walk(point(0, 12.5), 'door to clear apron'); s.walk(point(7.8, 12.5), 'around parked truck');
  s.walk(point(7.8, 16.5), 'past parked truck rear'); s.walk(point(10.2, 16.5), 'around existing bench');
  s.walk(point(10.2, 19.8), 'along side apron'); s.walk(entry, 'native walk to gear start');
  s.player.heading = heading;
  assert.ok(s.gear.tray.placement().ok, `real playground entry permits default deployment: ${s.gear.tray.placement().reason}`);
  assert.ok(s.gear.use()); const placed = s.gear.tray.snapshot().position.clone();
  assert.ok(placed.distanceTo(pad) < .3, 'default first tray follows entry facing/reach after the native walking stop');
  assert.ok(s.gear.select('umbrella')); assert.ok(s.gear.snapshot().tray.active, 'switching retains the spring surface');
  s.gear.setHeld(true);
  let launched = false, pauseChecked = false, peak = 0, launchedAt = null, landed = false;
  for (let i = 0; i < 900; i++) {
    s.gear.setHeld(true); s.tick({ ...idle, moveAxes: () => ({ x: 0, y: 1 }) });
    if (s.gear.tray.snapshot().courierBounces && !launched) { launched = true; launchedAt = s.player.position.clone(); }
    if (launched) peak = Math.max(peak, s.player.position.y - placed.y);
    if (s.gear.umbrella.snapshot().open && !pauseChecked) {
      pauseChecked = true; const playerPose = s.player.position.clone(), velocity = s.player.velocity.clone(), cratePose = s.activities.world.getPose(s.activities.placements[0].handle), condition = s.job.snapshot().condition;
      s.pause(true); for (let j = 0; j < 120; j++) s.tick();
      assert.equal(s.gear.umbrella.snapshot().open, false); assert.ok(s.player.position.equals(playerPose) && s.player.velocity.equals(velocity), 'pause freezes native courier');
      assert.ok(s.activities.world.getPose(s.activities.placements[0].handle).position.equals(cratePose.position), 'pause freezes crate');
      assert.equal(s.job.snapshot().condition, condition); s.pause(false);
    }
    if (launched && s.player.grounded) { landed = true; break; }
  }
  assert.ok(launched && pauseChecked && landed, 'native spring → umbrella → pause/resume → BVH landing');
  assert.ok(peak > 1.8 && s.gear.umbrella.snapshot().glideSeconds > .5, 'spring provides real height for actual glide');
  assert.ok(s.player.position.clone().sub(launchedAt).setY(0).length() > 3, 'umbrella redirects real spring momentum across the apron');
  assert.equal(s.job.order, order); assert.equal(s.job.state, 'delivering'); assert.equal(s.job.snapshot().condition, 1, 'on-foot equipment does not damage carried food');
  assert.equal(s.player.stunt, false); assert.equal(s.player.locomotionModifiers, null, 'landing restores ordinary courier movement');
  s.gear.reset(); assert.ok(s.gear.tray.snapshot().active, 'recovery retains pad deployment and clears its contact evidence');
  assert.equal(s.job.order, order); assert.equal(s.job.state, 'delivering');
  console.log('PASS native door E → apron walk → default tray placement → umbrella glide/landing, pause and carried-order isolation', { peakM: +peak.toFixed(3), glideSeconds: +s.gear.umbrella.snapshot().glideSeconds.toFixed(3), distanceM: +s.player.position.clone().sub(launchedAt).setY(0).length().toFixed(3) });
  s.dispose();
}

{
  const s = scenario(), h = s.activities.placements[0].handle, home = s.activities.placements[0].home;
  assert.ok(s.gear.tray.placement().point.distanceTo(pad) < .01, 'exact playground spawn targets the clear first-deployment footprint');
  assert.ok(s.gear.use(), 'same real playground deploys a fresh spring');
  assert.ok(s.gear.select('tow')); s.player.heading = Math.atan2(home.x - s.player.position.x, home.z - s.player.position.z);
  assert.equal(s.gear.tow.snapshot().candidate?.handle, h); assert.ok(s.gear.use());
  const originalLength = s.gear.tow.snapshot().length;
  s.gear.setHeld(true); for (let i = 0; i < 70; i++) s.tick();
  assert.ok(s.gear.tow.snapshot().length < originalLength, 'coordinator held ability reels actual crate');
  const handLine = s.gear.tow.snapshot(); assert.equal(handLine.source, 'courier');
  s.gear.select('umbrella'); assert.ok(s.gear.tow.snapshot().attached && s.gear.tray.snapshot().active, 'selecting movement gear retains both deployed tool states');
  s.pause(true); const ropeLength = s.gear.tow.snapshot().length, pose = s.activities.world.getPose(h).position;
  for (let i = 0; i < 120; i++) s.tick();
  assert.equal(s.gear.tow.snapshot().length, ropeLength); assert.ok(s.activities.world.getPose(h).position.equals(pose), 'pause freezes tether and prop pose'); s.pause(false);
  s.gear.select('tow'); s.gear.reset(); assert.equal(s.gear.tow.snapshot().attached, false); assert.ok(s.gear.tray.snapshot().active);
  assert.ok(s.gear.use(), 'released crate can attach again');
  s.player._setMode('entering'); s.gear.beforeCharacterFixed(dt);
  assert.equal(s.gear.tow.snapshot().attached, false, 'unclipped hand line releases across native mode dispatch');
  s.dispose();
  console.log('PASS shared held input, hand reel, switching, pause, recovery and safe unclipped entry');
}

{
  const s = scenario(), h = s.activities.placements[0].handle, order = s.job.order;
  assert.ok(s.gear.use()); assert.ok(s.gear.select('tow'));
  const home = s.activities.world.getPose(h).position;
  s.player.heading = Math.atan2(home.x - s.player.position.x, home.z - s.player.position.z);
  assert.ok(s.gear.use(), 'actual playground crate accepts a hand line');
  s.walk(point(11.7, 19.8), 'carry line around the bench');
  const hitch = s.gear.tow.snapshot().hitch;
  const backward = new THREE.Vector3(0, 0, -1).applyQuaternion(s.physics.quaternion).setY(0).normalize();
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(s.physics.quaternion).setY(0).normalize();
  const approach = hitch.clone().addScaledVector(backward, .7).addScaledVector(right, .9);
  approach.y = world.findGround(approach.x, approach.z).point.y;
  s.walk(point(11.7, 16.5), 'walk to rear hitch'); s.walk(approach, 'approach hitch from clear rear corner');
  assert.ok(s.gear.tow.snapshot().attached && s.gear.tow.snapshot().nearHitch, `native walk carries the line to the real rear hitch: ${JSON.stringify(s.gear.tow.snapshot())}`);
  assert.ok(s.gear.use()); assert.equal(s.gear.tow.snapshot().source, 'truck');
  s.gear.select('umbrella');
  assert.ok(s.gear.snapshot().tray.active && s.gear.tow.snapshot().source === 'truck', 'movement selection retains both pad and truck line');
  assert.ok(s.player.beginEnterVehicle());
  for (let i = 0; i < 300 && !s.player.isDriving; i++) s.tick();
  assert.ok(s.player.isDriving && s.gear.tow.snapshot().attached, 'native entry preserves a correctly clipped truck line');
  assert.equal(s.gear.umbrella.snapshot().open, false, 'vehicle transition folds the equipped umbrella');
  const fromTruck = s.physics.position.clone(), fromCrate = s.activities.world.getPose(h).position;
  s.physics.place = s.physics.resetToRoad = s.physics.teleport = () => { throw Error('Tow integration attempted a later warp'); };
  for (let i = 0; i < 240; i++) s.tick(idle, forward, { throttle: .28, brake: 0, steer: 0, handbrake: false });
  assert.ok(s.gear.tow.snapshot().attached, 'native courtyard drive retains a clear bounded truck line');
  const truckM = s.physics.position.distanceTo(fromTruck), crateM = s.activities.world.getPose(h).position.distanceTo(fromCrate);
  assert.ok(truckM > 1 && crateM > .5, `native truck moves the real crate: ${JSON.stringify({truckM,crateM})}`);
  s.pause(true); const frozenTruck = s.physics.position.clone(), frozenCrate = s.activities.world.getPose(h).position, length = s.gear.tow.snapshot().length;
  for (let i = 0; i < 120; i++) s.tick();
  assert.ok(s.physics.position.equals(frozenTruck) && s.activities.world.getPose(h).position.equals(frozenCrate));
  assert.equal(s.gear.tow.snapshot().length, length); s.pause(false);
  s.gear.reset();
  assert.equal(s.gear.tow.snapshot().attached, false); assert.ok(s.gear.tray.snapshot().active);
  assert.equal(s.job.order, order); assert.equal(s.job.state, 'toPickup', 'equipment recovery preserves delivery choice/state');
  s.dispose();
  console.log('PASS native hand line → rear hitch → equipment switch → vehicle entry/tow, pause and local recovery', { truckM: +truckM.toFixed(3), crateM: +crateM.toFixed(3) });
}

assert.equal(collisionHash(), beforeCollision, 'deployed gear never alters global static BVH');
assert.equal(createHash('sha256').update(JSON.stringify(data)).digest('hex'), sourceHash, 'source geography/provenance stays untouched');
sourceGeometries.forEach(g => g.dispose()); sourceMaterials.forEach(m => m.dispose()); crateDefinition.geometry.dispose(); crateDefinition.material.dispose(); world.dispose();
console.log('PASS kit/gear ownership, native defaults and source/save isolation');
