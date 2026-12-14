// Twelve existing, metre-sized props on the accepted River Market court.
// Movables live only in PropWorld: never merge these meshes into the static BVH.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { PropWorld } from '../physics/prop-world.js';
import { obbOverlap } from '../physics/shapes.js';
import { districtFrame, districtPoint } from '../world/rural-valley.js';
import { PROPS } from '../world/data/props.js';

export const RIVER_MARKET_PHYSICS_LAYOUT = Object.freeze({
  districtId: 'river-market',
  pocket: { along: [40, 64], offset: [20, 30] },
  access: { along: [-28, 28], offset: [20, 41] },
  recoveryDelay: 5,
  targets: Object.freeze([
    ...[45, 49, 53, 57, 61].flatMap(along => [23, 27].map(offset => ({ key: 'street:0', along, offset }))),
    ...[45, 57].map(along => ({ key: 'street:2', along, offset: 25 })),
  ]),
});

const UP = new THREE.Vector3(0, 1, 0);
const UNIT = new THREE.Vector3(1, 1, 1);
const IDENTITY = new THREE.Quaternion();
const BUFFER = .5;
const vectorSize = size => size?.isVector3 ? size.clone() : new THREE.Vector3(...size);

/** Clone and bake source geometry to catalog metres, centred on its base.
 * Pack node scale/translation are deliberately not discarded or reused as an
 * instance transform. The measured visual bounds equal the body's extents. */
export function normalizeRiverMarketGeometry(source, size) {
  const target = vectorSize(size), geometry = source.clone();
  if (![target.x, target.y, target.z].every(v => Number.isFinite(v) && v > 0)) throw new Error('Invalid River Market prop size');
  geometry.computeBoundingBox();
  const measured = geometry.boundingBox.getSize(new THREE.Vector3());
  if (![measured.x, measured.y, measured.z].every(v => Number.isFinite(v) && v > .00001)) throw new Error('Empty River Market prop geometry');
  geometry.scale(target.x / measured.x, target.y / measured.y, target.z / measured.z);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  geometry.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return geometry;
}

export async function createRiverMarketPhysics({ world, data, manager, baseUrl = '' }) {
  const url = relative => `${baseUrl}${baseUrl && !baseUrl.endsWith('/') ? '/' : ''}${relative}`;
  const response = await fetch(url('assets/props/catalog.json'));
  if (!response.ok) throw new Error(`River Market prop catalog: HTTP ${response.status}`);
  const catalog = await response.json(), pack = catalog.packs.find(p => p.id === 'street');
  if (!pack) throw new Error('River Market street prop pack is missing');
  const loader = new GLTFLoader(manager); loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url(pack.url)); gltf.scene.updateMatrixWorld(true);
  const byName = new Map(); gltf.scene.traverse(o => { if (o.isMesh) byName.set(o.name, o); });
  const definitions = new Map(), baked = [];
  let area;
  try {
    for (const index of [0, 2]) {
      const entry = pack.props.find(p => p.index === index), mesh = byName.get(entry?.node);
      if (!mesh) throw new Error(`River Market prop mesh is missing: street:${index}`);
      const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld); baked.push(geometry);
      definitions.set(`street:${index}`, { geometry, material: mesh.material, size: new THREE.Vector3(...entry.size) });
    }
    area = createRiverMarketPhysicsFromDefinitions({ world, data, definitions });
  } finally {
    baked.forEach(g => g.dispose());
    // Cloned materials in the area keep these texture references until dispose.
    const geometries = new Set(), materials = new Set();
    gltf.scene.traverse(o => { if (o.isMesh) { geometries.add(o.geometry); for (const m of [].concat(o.material)) materials.add(m); } });
    geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
    if (!area) {
      const textures = new Set(); for (const m of materials) for (const value of Object.values(m)) if (value?.isTexture) textures.add(value);
      textures.forEach(t => t.dispose());
    }
  }
  const dispose = area.dispose;
  area.dispose = () => {
    const textures = new Set(); area.group.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) for (const value of Object.values(m)) if (value?.isTexture) textures.add(value); });
    dispose(); textures.forEach(t => t.dispose());
  };
  return area;
}

/** Shared live/bench path. Definitions retain ownership of their input meshes;
 * this module clones, normalizes and disposes its own geometry/materials. */
export function createRiverMarketPhysicsFromDefinitions({ world, data, definitions }) {
  const district = (world.districts ?? data?.valley?.districts)?.find(d => d.id === RIVER_MARKET_PHYSICS_LAYOUT.districtId);
  if (!district || !world.findGround || !world.index?.nearest) throw new Error('River Market needs the native valley district and collision world');
  const entrances = (world.entrances ?? []).filter(e => e.districtId === district.id);
  const group = new THREE.Group(); group.name = 'River Market · knockable pocket';
  const propWorld = new PropWorld({ world, autoReturn: false });
  const defs = new Map(), instances = new Map(), byHandle = new Map();
  const placements = [], stats = { placed: 0, types: 2, bodies: 0, recovered: 0, resets: 0, active: true };
  const matrix = new THREE.Matrix4(), center = new THREE.Vector3(), half = new THREE.Vector3();
  let active = true, disposed = false, vehicleSignature = '', heldHandle = null;

  for (const key of ['street:0', 'street:2']) {
    const source = definitions.get(key); if (!source) throw new Error(`Missing River Market definition ${key}`);
    const size = vectorSize(source.size), geometry = normalizeRiverMarketGeometry(source.geometry, size);
    const materials = [].concat(source.material).map(m => m.clone());
    defs.set(key, { size, geometry, material: Array.isArray(source.material) ? materials : materials[0] });
  }
  for (const [i, target] of RIVER_MARKET_PHYSICS_LAYOUT.targets.entries()) {
    const def = defs.get(target.key), meta = PROPS[target.key];
    const home = districtPoint(district, target.along, target.offset), hit = world.findGround(home.x, home.z);
    if (!hit || Math.abs(hit.point.y - district.center[1]) > .6 || Math.abs(hit.face?.normal?.y ?? 1) < .94) throw new Error(`Unsupported River Market home ${i}`);
    home.y = hit.point.y;
    // Check the complete upright footprint against the final scenery BVH.
    for (const x of [-def.size.x / 2, def.size.x / 2]) for (const z of [-def.size.z / 2, def.size.z / 2]) {
      const support = world.findGround(home.x + x, home.z + z);
      if (!support || Math.abs(support.point.y - home.y) > .08) throw new Error(`River Market footprint is obstructed: ${i}`);
    }
    const handle = propWorld.add({ position: home, quaternion: IDENTITY, size: def.size, mass: meta.mass, shape: meta.shape, userData: `river-market/${i}` });
    const placement = { ...target, id: `river-market/${i}`, handle, home, size: def.size.clone(), quaternion: new THREE.Quaternion(), instanceIndex: 0, displacedSeconds: 0 };
    placements.push(placement); byHandle.set(handle, placement); propWorld.wake(handle);
  }
  for (const key of defs.keys()) {
    const def = defs.get(key), list = placements.filter(p => p.key === key);
    const mesh = new THREE.InstancedMesh(def.geometry, def.material, list.length);
    mesh.name = `river-market/${key}`; mesh.frustumCulled = false;
    list.forEach((p, i) => { p.instanceIndex = i; matrix.compose(p.home, p.quaternion, UNIT); mesh.setMatrixAt(i, matrix); });
    mesh.instanceMatrix.needsUpdate = true; group.add(mesh); instances.set(key, mesh);
  }
  // Flat paint identifies the optional pocket without adding collision or
  // obstacles to either court access or the through road.
  const paintPoints = [[40,20],[64,20],[64,30],[40,30]].map(([a,o])=>districtPoint(district,a,o));
  const paintVertices = [], paintWidth = .12;
  for (let i=0;i<paintPoints.length;i++) {
    const a=paintPoints[i],b=paintPoints[(i+1)%paintPoints.length],dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
    const nx=-dz/length*paintWidth/2,nz=dx/length*paintWidth/2;
    const corners=[[a.x+nx,a.z+nz],[b.x+nx,b.z+nz],[b.x-nx,b.z-nz],[a.x-nx,a.z-nz]];
    const positions=corners.map(([x,z])=>[x,(world.findGround(x,z)?.point.y??district.center[1])+.035,z]);
    for(const k of [0,1,2,0,2,3])paintVertices.push(...positions[k]);
  }
  const paintGeometry=new THREE.BufferGeometry();paintGeometry.setAttribute('position',new THREE.Float32BufferAttribute(paintVertices,3));
  const paintMaterial=new THREE.MeshBasicMaterial({color:'#f3c36f',side:THREE.DoubleSide,depthWrite:false});
  const paint=new THREE.Mesh(paintGeometry,paintMaterial);paint.name='River Market pocket paint · no collision';group.add(paint);
  stats.placed = stats.bodies = placements.length;

  function update() {
    if (disposed) return;
    const dirty = new Set();
    propWorld.forEachMoved(handle => {
      const p = byHandle.get(handle); if (!p) return;
      const mesh = instances.get(p.key); propWorld.getRenderMatrix(handle, matrix); mesh.setMatrixAt(p.instanceIndex, matrix); dirty.add(mesh);
    });
    for (const mesh of dirty) mesh.instanceMatrix.needsUpdate = true;
  }
  function vehicleHalf(physics) {
    const h = physics?.params?.collisionHalf;
    return h && [h.x, h.y, h.z].every(v => Number.isFinite(v) && v > 0) ? new THREE.Vector3(h.x, h.y, h.z) : null;
  }
  function volumeOccupied(position, quaternion, size, physics, player) {
    // PropWorld poses use base origin even when tilted; reconstruct its CoM.
    half.copy(size).multiplyScalar(.5); center.copy(position).add(new THREE.Vector3(0, half.y, 0).applyQuaternion(quaternion));
    const truckHalf = vehicleHalf(physics);
    if (truckHalf && physics.position && physics.quaternion && obbOverlap(center, quaternion, half.clone().addScalar(BUFFER), physics.position, physics.quaternion, truckHalf)) return true;
    if (player && player.isDriving !== true && player.mode !== 'driving' && player.position) {
      // A conservative courier capsule box also protects entry/exit animation.
      const courierCenter = player.position.clone().addScaledVector(UP, .85);
      if (obbOverlap(center, quaternion, half.clone().addScalar(BUFFER), courierCenter, IDENTITY, new THREE.Vector3(.42, .85, .42))) return true;
    }
    return false;
  }
  function clearForReset(p, physics, player) {
    const pose = propWorld.getPose(p.handle);
    return pose && heldHandle !== p.handle && player?.heldProp !== p.handle
      && !volumeOccupied(p.home, p.quaternion, p.size, physics, player)
      && !volumeOccupied(pose.position, pose.quaternion, p.size, physics, player);
  }
  function resetAvailability({ physics, player, paused = false, deliveryActive = false } = {}) {
    if (!active || disposed) return { ok: false, reason: 'inactive' };
    if (paused) return { ok: false, reason: 'paused' };
    if (deliveryActive) return { ok: false, reason: 'delivery' };
    if (!vehicleHalf(physics)) return { ok: false, reason: 'unavailable' };
    if (placements.some(p => !clearForReset(p, physics, player))) return { ok: false, reason: 'occupied' };
    return { ok: true, reason: 'ready' };
  }
  function reset(context) {
    const result = resetAvailability(context); if (!result.ok) return result;
    propWorld.resetHandles(placements.map(p => p.handle));
    placements.forEach(p => { p.displacedSeconds = 0; }); heldHandle = null;
    stats.resets++; update(); return { ok: true, reason: 'reset', count: placements.length };
  }
  function intrudes(pose, p) {
    // A bounding sphere includes the whole tumbling prop in access exclusions.
    const radius = p.size.length() / 2, f = districtFrame(district, pose.position.x, pose.position.z);
    const access = RIVER_MARKET_PHYSICS_LAYOUT.access;
    // The index's 48m bucket guard covers this 10m road exclusion. Distant
    // debris need not scan the entire 7km circuit every fixed step.
    return world.index.nearest(pose.position.x, pose.position.z).distance < 10 + radius
      || (f.along >= access.along[0] - radius && f.along <= access.along[1] + radius && f.offset >= access.offset[0] - radius && f.offset <= access.offset[1] + radius)
      || entrances.some(e => Math.hypot(pose.position.x - e.position[0], pose.position.z - e.position[2]) < 3 + radius);
  }
  function settled(pose, p) {
    if (![...pose.position.toArray(), ...pose.quaternion.toArray(), pose.speed, pose.spin].every(Number.isFinite) || pose.speed >= .6 || pose.spin >= 1) return false;
    const ground = world.findGround(pose.position.x, pose.position.z); if (!ground) return false;
    const h = p.size.clone().multiplyScalar(.5), q = pose.quaternion;
    const centerY = pose.position.y + new THREE.Vector3(0, h.y, 0).applyQuaternion(q).y;
    const extentY = Math.abs(new THREE.Vector3(h.x, 0, 0).applyQuaternion(q).y)
      + Math.abs(new THREE.Vector3(0, h.y, 0).applyQuaternion(q).y)
      + Math.abs(new THREE.Vector3(0, 0, h.z).applyQuaternion(q).y);
    const bottom = centerY - extentY;
    // Native corner contacts can leave an inverted, sleeping cone partly
    // below the floor. Accept that resting pose only when supported ground
    // still intersects its own rotated body envelope. Frozen airborne bodies
    // above the ground retain the ordinary bottom-contact requirement.
    return Math.abs(bottom - ground.point.y) < .25
      || (pose.awake === false && ground.point.y >= bottom - .1 && ground.point.y <= centerY + extentY + .1);
  }
  function step(dt, physics, player, { paused = false } = {}) {
    if (!active || disposed || paused || !Number.isFinite(dt) || dt <= 0) return { recovered: 0 };
    const truckHalf = vehicleHalf(physics); if (!truckHalf) throw new Error('River Market needs vehicle collision extents');
    const signature = `${truckHalf.toArray()}/${physics.params.mass}`;
    if (signature !== vehicleSignature) { propWorld.setVehicle({ half: truckHalf, mass: physics.params.mass }); vehicleSignature = signature; }
    propWorld.setVehiclePose(physics.position, physics.quaternion, physics.velocity, physics.angularVelocity);
    propWorld.setActivityCentres(player?.position && !player.isDriving ? [physics.position, player.position] : [physics.position]);
    // Normal valley walking keeps the existing courier movement profile. Its
    // stunt-only contact path is inactive here, so provide the same native bump.
    if (player?.mode === 'onFoot' && !player.isStunting && player.velocity) propWorld.contactCharacter(player.position, player.velocity, .42, dt);
    propWorld.step(dt); propWorld.applyVanReaction(physics);
    let recovered = 0;
    for (const p of placements) {
      const pose = propWorld.getPose(p.handle);
      if (pose.position.distanceToSquared(p.home) > .25) p.displacedSeconds += dt; else p.displacedSeconds = 0;
      // Preserve the strike/flight. Only a settled protected-space intruder or
      // lost body is returned, individually, once its old and home volumes clear.
      const lost = pose.position.y < (world.killY ?? -100);
      if (p.displacedSeconds >= RIVER_MARKET_PHYSICS_LAYOUT.recoveryDelay && (lost || (intrudes(pose, p) && settled(pose, p))) && clearForReset(p, physics, player)) {
        propWorld.resetHandles([p.handle]); p.displacedSeconds = 0; stats.recovered++; recovered++;
      }
    }
    return { recovered };
  }
  function setActive(value) { active = !!value && !disposed; stats.active = active; group.visible = active; }
  function reviewSpawn() {
    const position = districtPoint(district, 90, 12), toward = districtPoint(district, 70, 20);
    const ground = world.findGround(position.x, position.z); if (!ground) throw new Error('River Market review spawn is unsupported');
    position.y = ground.point.y + 2.5;
    return { position, heading: Math.atan2(toward.x - position.x, toward.z - position.z) };
  }
  function dispose() {
    if (disposed) return;
    setActive(false); disposed = true; propWorld.releaseHeld();
    for (const p of placements) propWorld.remove(p.handle);
    group.removeFromParent();
    paintGeometry.dispose();paintMaterial.dispose();
    for (const def of defs.values()) { def.geometry.dispose(); for (const m of [].concat(def.material)) m.dispose(); }
  }
  const available = fn => (...args) => active && !disposed ? fn(...args) : false;
  return {
    group, world: propWorld, placements, stats, step, update, reset, resetAvailability, setActive, reviewSpawn, dispose,
    snapshot: () => ({ count: placements.length, resetCount: stats.resets, recoveredCount: stats.recovered, awake: propWorld.awakeCount, active,
      displacedCount:placements.filter(p=>propWorld.getPose(p.handle)?.position.distanceToSquared(p.home)>.25).length }),
    shove: available((...args) => propWorld.shove(...args)),
    contactCharacter: available((...args) => propWorld.contactCharacter(...args)),
    findGrabCandidate: available((...args) => propWorld.findGrabCandidate(...args)),
    grab: available(handle => { const result = propWorld.grab(handle); if (result) heldHandle = handle; return result; }),
    holdAt: available((...args) => propWorld.holdAt(...args)),
    releaseHeld: (...args) => { heldHandle = null; return propWorld.releaseHeld(...args); },
  };
}
