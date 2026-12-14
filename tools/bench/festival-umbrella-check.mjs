// Real courier jumps, flight and BVH collisions; equipment never sets a pose.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FestivalUmbrella, UMBRELLA_DESCENT_SPEED } from '../../src/game/festival-umbrella.js';

globalThis.document = { createElement: () => ({ style: {}, textContent: '' }),
  body: { appendChild() {}, classList: { contains: () => false } } };
const { PlayerCharacter } = await import('../../src/character/controller.js');
const floor = new THREE.BoxGeometry(200, .2, 200).translate(0, -.1, 0);
const wall = new THREE.BoxGeometry(5, 6, .2).translate(0, 3, 12);
const geometry = mergeGeometries([floor, wall]);
const bvh = new MeshBVH(geometry), identity = new THREE.Matrix4(), ray = new THREE.Ray();
const city = { bvh, killY: -10,
  grid: { count: 1, matrices: [identity], inverses: [identity],
    cellBounds: [new THREE.Box3(new THREE.Vector3(-100, -1, -100), new THREE.Vector3(100, 8, 100))] },
  raycast(origin, direction, far = 100) { ray.set(origin, direction); return bvh.raycastFirst(ray, THREE.DoubleSide, 0, far); },
  findGround(x, z) { return this.raycast(new THREE.Vector3(x, 50, z), new THREE.Vector3(0, -1, 0), 100); },
  getSafeReset() { return { position: new THREE.Vector3(0, 0, 0), heading: 0 }; },
};
const forward = new THREE.Vector3(0, 0, 1), dt = 1 / 120;
const neutral = { pressed: () => false, moveAxes: () => ({ x: 0, y: 0 }), held: () => false };
function courier({ nearbyTruck = false, stunt = false } = {}) {
  const phys = { meshPosition: new THREE.Vector3(nearbyTruck ? 0 : 80, .8, 0),
    position: new THREE.Vector3(nearbyTruck ? 0 : 80, .8, 0), velocity: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(), speedKmh: 0 };
  const player = new PlayerCharacter({ scene: new THREE.Scene(), city, phys,
    gameplayProfile: stunt ? 'stunt' : 'normal',
    getVehicleDef: () => ({ collisionHalf: { x: .8, y: .7, z: 1.2 } }) });
  player._setMode('onFoot'); player.position.set(0, 0, 0); player.grounded = true; player.state = 'idle';
  return player;
}
function jump(gliding) {
  const player = courier(), umbrella = gliding ? new FestivalUmbrella({ player }) : null;
  let jumpEdge = true, seconds = 0, peak = 0, maximumDescent = 0, leftGround = false;
  const input = { ...neutral, moveAxes: () => ({ x: 0, y: 1 }), pressed: action => {
    if (action !== 'jump' || !jumpEdge) return false; jumpEdge = false; return true;
  } };
  for (let i = 0; i < 1000; i++) {
    umbrella?.setHeld(true); umbrella?.stepFixed(dt);
    player.updateFixed(dt, input, forward); umbrella?.updateVisual(dt);
    peak = Math.max(peak, player.position.y); seconds += dt;
    if (!player.grounded) { leftGround = true; maximumDescent = Math.max(maximumDescent, -player.velocity.y); }
    if (leftGround && player.grounded) break;
  }
  assert.ok(leftGround && player.grounded, 'native jump lands on BVH');
  const result = { seconds, peak, distance: player.position.z, maximumDescent };
  if (umbrella) { assert.equal(umbrella.snapshot().open, false, 'landing folds umbrella immediately'); umbrella.dispose(); }
  return result;
}
const normal = jump(false), glide = jump(true);
assert.ok(glide.seconds > normal.seconds + .15, 'umbrella extends actual native descent');
assert.ok(glide.distance > normal.distance * 1.7, 'steerable glide travels farther than ordinary native jump');
assert.ok(Math.abs(glide.peak - normal.peak) < .035, 'canopy does not boost native jump ascent');
assert.ok(glide.maximumDescent <= UMBRELLA_DESCENT_SPEED + 1e-9, 'descent remains bounded');
console.log('PASS actual native jump/glide/land with unchanged ascent', { normal, glide });

{
  const player = courier(), art = new THREE.Group(), umbrella = new FestivalUmbrella({ player, visual: art });
  umbrella.setHeld(true); umbrella.stepFixed(dt); umbrella.updateVisual(dt);
  assert.equal(umbrella.open, false, 'holding on the ground cannot fly');
  assert.equal(player.locomotionModifiers, null, 'walking/watering has normal movement');
  // One initial airborne scenario is enough to test actual fall/steering/wall contact.
  player.position.set(0, 4, 8); player.grounded = false; player.velocity.set(0, -.3, 0);
  const walk = { ...neutral, moveAxes: () => ({ x: 0, y: 1 }) };
  let maximumZ = 0;
  for (let i = 0; i < 180; i++) {
    umbrella.setHeld(true); umbrella.stepFixed(dt); player.updateFixed(dt, walk, forward); umbrella.updateVisual(dt);
    maximumZ = Math.max(maximumZ, player.position.z);
  }
  assert.ok(maximumZ <= 11.581, 'gliding uses actual native wall capsule collision');
  assert.ok(umbrella.open && umbrella.mount.visible, 'supplied root art mounts while airborne');
  const beforePause = player.position.clone(), beforeVelocity = player.velocity.clone();
  umbrella.updateVisual(1, { paused: true });
  assert.equal(umbrella.snapshot().paused, true, 'render-only pause path publishes paused state');
  umbrella.stepFixed(1, { paused: true });
  assert.equal(umbrella.open, false); assert.equal(umbrella.mount.visible, false);
  assert.ok(player.position.equals(beforePause) && player.velocity.equals(beforeVelocity), 'pause equipment path never steps/moves courier');
  assert.equal(player.locomotionModifiers, null, 'pause removes aero immediately');
  umbrella.setHeld(true); umbrella.stepFixed(dt); assert.ok(umbrella.open);
  umbrella.setHeld(false); umbrella.stepFixed(dt); assert.equal(umbrella.open, false);
  const fallBefore = player.velocity.y; player.updateFixed(.1, neutral, forward);
  assert.ok(player.velocity.y < fallBefore - 1.9, 'release restores full native gravity');
  umbrella.setHeld(true); umbrella.stepFixed(dt); umbrella.setEquipped(false);
  assert.equal(player.locomotionModifiers, null, 'unequip restores default airborne movement');
  umbrella.setEquipped(true); umbrella.setHeld(true); umbrella.stepFixed(dt); player.resetToRoad();
  assert.equal(umbrella.open, false, 'native recovery/reset folds equipment');
  assert.equal(player.locomotionModifiers, null); umbrella.dispose();
}
console.log('PASS BVH wall clearance, release, pause, unequip and native reset');

{
  const player = courier({ nearbyTruck: true }), umbrella = new FestivalUmbrella({ player });
  player.position.set(2, .2, 0); player.grounded = false; umbrella.setHeld(true); umbrella.stepFixed(dt); umbrella.updateVisual(dt);
  assert.ok(umbrella.open); assert.ok(player.beginEnterVehicle(), 'actual native vehicle entry starts');
  umbrella.updateVisual(dt); assert.equal(umbrella.open, false, 'entry folds before the next native step');
  for (let i = 0; i < 180 && !player.isDriving; i++) {
    umbrella.stepFixed(dt); player.updateFixed(dt, neutral, forward);
  }
  assert.ok(player.isDriving, 'equipment does not obstruct native entry');
  umbrella.setHeld(true); umbrella.stepFixed(dt); assert.equal(umbrella.open, false, 'driver cannot deploy umbrella');
  assert.equal(player.locomotionModifiers, null); umbrella.dispose();
}
{
  const player = courier({ stunt: true }), umbrella = new FestivalUmbrella({ player });
  player.position.y = 2; player.grounded = false; player.state = 'dive';
  umbrella.setHeld(true); umbrella.stepFixed(dt); assert.equal(umbrella.open, false, 'existing stunt recovery states keep their rules');
  umbrella.dispose();
}
console.log('PASS native vehicle transitions and existing stunt isolation');
floor.dispose(); wall.dispose(); geometry.dispose();
