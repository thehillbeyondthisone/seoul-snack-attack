// Optional session activities. They never read orders, progression or storage.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PropWorld } from '../physics/prop-world.js';
import { obbOverlap } from '../physics/shapes.js';
import { loadHarborBowlingDefs } from '../world/harbor-bowling-kit.js';
import { normalizeRiverMarketGeometry } from './river-market-physics.js';
import { CourtyardDiscovery } from './courtyard-discovery.js';

const UP = new THREE.Vector3(0, 1, 0), IDENTITY = new THREE.Quaternion();
const REACH = 1.85, POUR_SECONDS = 1.15;

export async function createMokpoActivities({ manager, baseUrl = '', ...options }) {
  const definitions = new Map();
  const withBase = path => `${baseUrl}${baseUrl && !baseUrl.endsWith('/') ? '/' : ''}${path}`;
  await loadHarborBowlingDefs(new GLTFLoader(manager), definitions, withBase);
  const source = definitions.get('harbor-bowling:crate');
  try { return createMokpoActivitiesFromDefinition({ ...options, crateDefinition: source }); }
  finally {
    for (const def of definitions.values()) {
      def.geometry.dispose();
      for (const material of [].concat(def.material)) material.dispose();
    }
  }
}

/** Definition injection keeps the bench on the same native gameplay path. */
export function createMokpoActivitiesFromDefinition({ world, scene, player, physics, crateDefinition, onNotice = () => {} }) {
  const layout = world.activityLayout;
  if (!layout || !crateDefinition) throw new Error('Mokpo activities require placement bindings and the existing crate asset');
  const group = new THREE.Group(); group.name = 'Mokpo · optional session activities'; scene.add(group);
  const propWorld = new PropWorld({ world, autoReturn: false, staticPropContacts: true, fullGroundContacts: true });
  const size = crateDefinition.size.clone(), geometry = normalizeRiverMarketGeometry(crateDefinition.geometry, size);
  const materials = [].concat(crateDefinition.material).map(m => m.clone());
  const mesh = new THREE.Mesh(geometry, Array.isArray(crateDefinition.material) ? materials : materials[0]);
  mesh.name = 'Mokpo toss · reused wooden crate'; mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; group.add(mesh);
  const handle = propWorld.add({ position: layout.toss.home, size, mass: 4, shape: 'box', userData: layout.toss.id });
  propWorld.wake(handle);
  // Reuse the existing stone boundary as native prop back/side stops. These
  // proxies add no visible objects or extra static-world raycast geometry.
  const boundaryHandles = layout.toss.boundary.map(b => propWorld.add({
    position: b.point, size: new THREE.Vector3(...b.size), static: true,
    quaternion: new THREE.Quaternion().setFromAxisAngle(UP, b.angle), userData: 'mokpo/existing-court-edge',
  }));
  const resources = [], add = (g, m, point, name) => {
    const o = new THREE.Mesh(g, m); o.position.copy(point); o.name = name; group.add(o); resources.push(o); return o;
  };
  const paint = color => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: .68, depthWrite: false });
  const groundRing = (point, inner, outer, color, name) => add(new THREE.RingGeometry(inner, outer, 40).rotateX(-Math.PI / 2), paint(color), point.clone().addScaledVector(UP, .035), name);
  const target = groundRing(layout.toss.target, layout.toss.radius - .1, layout.toss.radius, '#e2b974', 'Forgiving toss target · paint');
  groundRing(layout.toss.target, .13, .23, '#e2b974', 'Toss target centre · paint');
  groundRing(layout.toss.resetPoint, .33, .42, '#e2b974', 'Return crate here · paint');
  const forward = layout.toss.direction;
  for (const offset of [1.3, 2.5]) {
    const cue = layout.toss.launch.clone().addScaledVector(forward, offset);
    groundRing(cue, .1, .17, '#e2b974', 'Toss direction · paint');
  }
  // A quiet ribbon reuses the continuous upper apron; no new terrain cut or
  // implied public right of way through detected building footprints.
  for (let j = 1; j < layout.lookout.route.length; j++) {
    const a = layout.lookout.route[j - 1], b = layout.lookout.route[j], count = Math.ceil(a.distanceTo(b) / 1.35);
    for (let i = 0; i < count; i++) groundRing(a.clone().lerp(b, i / count), .08, .14, '#e7d8aa', 'Harbor-view walking ribbon · paint');
  }
  groundRing(layout.lookout.view, .7, .77, '#e7d8aa', 'Harbor-view pause spot · paint');
  const pots = layout.planters.map(p => {
    const soil = add(new THREE.CircleGeometry(.35, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4e392c', roughness: .95 }), p.point.clone().addScaledVector(UP, .506), 'Existing planter · wet soil overlay');
    soil.visible = false;
    const growth = add(new THREE.IcosahedronGeometry(.34, 0).scale(1, .7, 1), new THREE.MeshStandardMaterial({ color: '#a5c974', roughness: .9 }), p.point.clone().addScaledVector(UP, .96), 'Existing planter · fresh leaf response');
    growth.visible = false;
    return { ...p, watered: false, soil, growth };
  });
  const particles = new THREE.BufferGeometry(), particlePositions = new Float32Array(36);
  particles.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  const droplets = new THREE.Points(particles, new THREE.PointsMaterial({ color: '#a9e3ef', size: .075, transparent: true, opacity: .88, depthWrite: false }));
  droplets.name = 'Brief watering droplets'; droplets.visible = false; group.add(droplets);
  let paused = false, disposed = false, pour = null, shot = null, targetFlash = 0, displacedFor = 0, vehicleSignature = '';
  const stats = { landings: 0, recovered: 0, resets: 0 };
  const discovery = new CourtyardDiscovery(layout.lookout, () => onNotice('You found the harbor view. Stay as long as you like.', 'view'));
  const previousAction = player.onPlayAction;
  function onPlayAction(type, data = {}) {
    previousAction?.(type, data);
    if (type === 'throw' && data.handle === handle && !paused) {
      const pose = propWorld.getPose(handle);
      shot = { start: pose.position.clone(), age: 0, airborne: 0, settled: 0 };
    } else if (type === 'grab' && data.handle === handle) shot = null;
  }
  player.onPlayAction = onPlayAction;

  function eligible(point) {
    if (paused || disposed || player.mode !== 'onFoot' || player.isStunting) return null;
    const distance = player.position.distanceTo(point);
    if (distance > REACH) return null;
    const toward = point.clone().sub(player.position).setY(0), horizontal = toward.length();
    if (horizontal > .15 && toward.divideScalar(horizontal).dot(new THREE.Vector3(Math.sin(player.heading), 0, Math.cos(player.heading))) < .15) return null;
    const from = player.position.clone().addScaledVector(UP, 1.1), direction = point.clone().addScaledVector(UP, 1.1).sub(from), length = direction.length();
    if (length > .08 && world.raycast(from, direction.divideScalar(length), length - .06)) return null;
    return distance;
  }
  function candidate() {
    const candidates = pots.filter(p => !p.watered && player.heldProp == null).map(p => ({ id: p.id, point: p.point, distance: eligible(p.point), action: pour?.id === p.id ? 'Watering… move to stop' : 'Water the plant' }));
    candidates.push({ id: 'mokpo/return-crate', point: layout.toss.resetPoint, distance: eligible(layout.toss.resetPoint), action: 'Return the crate' });
    return candidates.filter(c => c.distance !== null).sort((a, b) => a.distance - b.distance)[0] ?? null;
  }
  function occupied(base, quaternion, fullSize, ignoreHandle = handle) {
    const half = fullSize.clone().multiplyScalar(.5), center = base.clone().add(new THREE.Vector3(0, half.y, 0).applyQuaternion(quaternion));
    const padded = half.clone().addScalar(.45), truckHalf = physics.params.collisionHalf;
    if (obbOverlap(center, quaternion, padded, physics.position, physics.quaternion, new THREE.Vector3(truckHalf.x, truckHalf.y, truckHalf.z))) return true;
    if (!player.isDriving && obbOverlap(center, quaternion, padded, player.position.clone().addScaledVector(UP, .86), IDENTITY, new THREE.Vector3(.35, .86, .35))) return true;
    for (const b of propWorld.bodies.values()) {
      if (b.handle === ignoreHandle || b.static) continue;
      if (obbOverlap(center, quaternion, padded, b.position, b.quaternion, b.half)) return true;
    }
    return false;
  }
  function clearForReset() {
    const pose = propWorld.getPose(handle);
    return player.heldProp !== handle && propWorld.heldHandle !== handle
      && !occupied(layout.toss.home, IDENTITY, size) && !occupied(pose.position, pose.quaternion, size);
  }
  function returnCrate(automatic = false) {
    if (paused || disposed || (!automatic && eligible(layout.toss.resetPoint) === null)) return { ok: false, reason: 'unavailable' };
    if (!clearForReset()) return { ok: false, reason: 'occupied' };
    propWorld.resetHandles([handle]); propWorld.wake(handle); shot = null; displacedFor = 0;
    if (automatic) stats.recovered++; else stats.resets++;
    sync(); return { ok: true, reason: 'reset' };
  }
  function interact(id = candidate()?.id) {
    const nearest = candidate();
    if (!nearest || nearest.id !== id) return false;
    if (id === 'mokpo/return-crate') {
      const result = returnCrate();
      onNotice(result.ok ? 'Crate returned. Another throw whenever you like.' : 'Give the crate and its resting place a little room.', result.ok ? 'reset' : 'occupied');
      return true;
    }
    if (pour) return true;
    const pot = pots.find(p => p.id === id);
    if (!pot || player.heldProp != null) return false;
    pour = { id, pot, seconds: 0, start: player.position.clone() };
    droplets.visible = true;
    return true;
  }
  function supported(pose) {
    const ground = world.findGround(pose.position.x, pose.position.z);
    if (!ground) return false;
    const half = size.clone().multiplyScalar(.5), center = pose.position.clone().add(new THREE.Vector3(0, half.y, 0).applyQuaternion(pose.quaternion));
    const extent = [new THREE.Vector3(half.x, 0, 0), new THREE.Vector3(0, half.y, 0), new THREE.Vector3(0, 0, half.z)].reduce((sum, p) => sum + Math.abs(p.applyQuaternion(pose.quaternion).y), 0);
    return Math.abs(center.y - extent - ground.point.y) < .16;
  }
  function sync() { propWorld.getRenderMatrix(handle, mesh.matrix); mesh.matrixWorldNeedsUpdate = true; }
  function updateFixed(dt, { paused: pauseOverride = paused } = {}) {
    if (disposed || pauseOverride || !Number.isFinite(dt) || dt <= 0) return;
    const h = physics.params.collisionHalf, signature = `${h.x}/${h.y}/${h.z}/${physics.params.mass}`;
    if (signature !== vehicleSignature) { propWorld.setVehicle({ half: new THREE.Vector3(h.x, h.y, h.z), mass: physics.params.mass }); vehicleSignature = signature; }
    propWorld.setVehiclePose(physics.position, physics.quaternion, physics.velocity, physics.angularVelocity);
    propWorld.setActivityCentres(player.isDriving ? [physics.position] : [physics.position, player.position]);
    if (player.mode === 'onFoot') propWorld.contactCharacter(player.position, player.velocity, .42, dt);
    propWorld.step(dt); propWorld.applyVanReaction(physics);
    const pose = propWorld.getPose(handle);
    if (pour) {
      const interrupted = player.mode !== 'onFoot' || player.isStunting || player.heldProp != null
        || Math.hypot(player.velocity.x, player.velocity.z) > .3 || player.position.distanceTo(pour.start) > .14 || eligible(pour.pot.point) === null;
      if (interrupted) { pour = null; droplets.visible = false; }
      else {
        pour.seconds += dt;
        if (pour.seconds >= POUR_SECONDS) {
          pour.pot.watered = true; pour.pot.soil.visible = pour.pot.growth.visible = true;
          onNotice('A little water. The shop plants perk up.', 'water'); pour = null; droplets.visible = false;
        }
      }
    }
    discovery.update(player.position, { onFoot: player.mode === 'onFoot' && !player.isStunting });
    if (shot) {
      shot.age += dt;
      const resting = supported(pose);
      if (!resting) shot.airborne += dt;
      shot.settled = resting && pose.speed < .7 && pose.spin < 1 ? shot.settled + dt : 0;
      if (shot.airborne > .1 && shot.settled > .25 && pose.position.distanceTo(shot.start) > .9
        && Math.hypot(pose.position.x - layout.toss.target.x, pose.position.z - layout.toss.target.z) <= layout.toss.radius) {
        stats.landings++; targetFlash = 1.6; onNotice('Right on the mark! Pick it up for another go.', 'toss'); shot = null;
      } else if (shot.age > 8 || player.heldProp === handle) shot = null;
    }
    const displaced = pose.position.distanceTo(layout.toss.home) > .7;
    displacedFor = displaced ? displacedFor + dt : 0;
    const lost = pose.position.y < (world.killY ?? -30);
    const intrusion = world.index.nearest(pose.position.x, pose.position.z, true).distance < 6.5
      || world.entrances.some(e => Math.hypot(pose.position.x - e.position[0], pose.position.z - e.position[2]) < 3)
      || pose.position.distanceTo(layout.toss.target) > 18;
    if (displacedFor > 5 && (lost || (intrusion && supported(pose) && pose.speed < .6 && pose.spin < 1))) returnCrate(true);
    targetFlash = Math.max(0, targetFlash - dt);
  }
  function update(dt, { paused: nextPaused = paused } = {}) {
    paused = nextPaused;
    if (disposed) return;
    sync(); target.material.color.set(targetFlash > 0 ? '#a9e3bd' : '#e2b974');
    target.material.opacity = targetFlash > 0 ? .75 + Math.sin(targetFlash * 13) * .2 : .68;
    if (pour && !paused) {
      const center = pour.pot.point;
      for (let i = 0; i < 12; i++) {
        const t = (pour.seconds * 1.6 + i / 12) % 1;
        particlePositions[i * 3] = center.x + Math.sin(i * 2.4) * .22 * t;
        particlePositions[i * 3 + 1] = center.y + 1.3 - .78 * t;
        particlePositions[i * 3 + 2] = center.z + Math.cos(i * 2.4) * .22 * t;
      }
      particles.attributes.position.needsUpdate = true;
    }
    droplets.visible = !!pour;
  }
  const propFacade = {
    world: propWorld,
    findGrabCandidate: (...args) => paused ? null : propWorld.findGrabCandidate(...args),
    grab: h => !paused && h === handle && propWorld.grab(h),
    holdAt: (...args) => !paused && propWorld.holdAt(...args),
    releaseHeld: (...args) => propWorld.releaseHeld(...args),
    shove: (...args) => paused ? 0 : propWorld.shove(...args),
    contactCharacter: (...args) => paused ? 0 : propWorld.contactCharacter(...args),
  };
  const api = { group, layout, propFacade, world: propWorld,
    placements: [{ id: layout.toss.id, handle, home: layout.toss.home.clone(), size: size.clone() }],
    candidate, interact, updateFixed, update, resetCrates: () => returnCrate(),
    get paused() { return paused; }, set paused(value) { paused = !!value; },
    snapshot: () => ({ watered: pots.filter(p => p.watered).map(p => p.id), pouring: pour?.id ?? null,
      pourSeconds: pour?.seconds ?? 0, discovered: discovery.discovered, traversals: discovery.traversals,
      ...stats, shotActive: !!shot, targetFlash,
      nearToss: !player.isDriving && player.position.distanceTo(layout.toss.target) < 10,
      resetAvailable: !paused && clearForReset(), paused }),
    dispose() {
      if (disposed) return; disposed = true;
      if (player.onPlayAction === onPlayAction) player.onPlayAction = previousAction;
      if (player.heldProp === handle) player._dropHeld();
      propWorld.releaseHeld(); [handle, ...boundaryHandles].forEach(h => propWorld.remove(h));
      group.removeFromParent(); geometry.dispose(); materials.forEach(m => m.dispose());
      resources.forEach(o => { o.geometry.dispose(); o.material.dispose(); }); particles.dispose(); droplets.material.dispose();
    },
  };
  sync(); return api;
}
