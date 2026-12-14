import assert from 'node:assert/strict';
import * as THREE from 'three';
import { OverdubDriftWake } from '../../src/world/overdub-drift-wake.js';

const root = new THREE.Group();
const wake = new OverdubDriftWake(root);
const vehicle = {
  position: new THREE.Vector3(), quaternion: new THREE.Quaternion(),
  velocity: new THREE.Vector3(4, 0, 12), forwardSpeed: 12, groundedWheels: 4,
  wheels: [-1, 1].map((x) => ({ steerable: false, grounded: true,
    contact: new THREE.Vector3(x, 0, -1), normal: new THREE.Vector3(0, 1, 0) })),
};
const state = { active: true, mode: 'full', driving: true, vehicle };
function advance(frames = 60, extra = {}) {
  for (let i = 0; i < frames; i++) {
    if (!extra.paused) {
      vehicle.position.addScaledVector(vehicle.velocity, 1 / 60);
      for (const w of vehicle.wheels) w.contact.addScaledVector(vehicle.velocity, 1 / 60);
    }
    wake.update(1 / 60, { ...state, ...extra });
  }
}
advance();
assert.ok(wake.group.visible && wake.trails.every((t) => t.mesh.geometry.drawRange.count > 0));
assert.ok(wake.flecks.count > 0);
assert.deepEqual(vehicle.velocity.toArray(), [4, 0, 12], 'visuals never alter physics');
const before = wake.trails[0].mesh.geometry.attributes.position.array.slice();
const frozenTime = wake.time;
advance(180, { paused: true });
assert.equal(wake.time, frozenTime);
assert.deepEqual(wake.trails[0].mesh.geometry.attributes.position.array, before);
advance(120, { driving: false });
assert.equal(wake.group.visible, false, 'tail expires after exit');
advance(20);
advance(1, { mode: 'gentle', paused: true });
assert.equal(wake.group.visible, false, 'mode change clears even when paused');
assert.ok(wake.trails.every((t) => t.count === 0));
vehicle.velocity.set(0, 0, 12);
advance(60);
assert.equal(wake.group.visible, false, 'straight driving does not paint');
vehicle.velocity.x = 4;
vehicle.groundedWheels = 0;
advance(60);
assert.equal(wake.group.visible, false, 'no airborne emission');
vehicle.groundedWheels = 4;
advance(20);
vehicle.position.x += 100;
for (const w of vehicle.wheels) w.contact.x += 100;
advance(1);
assert.ok(wake.trails.every((t) => t.count === 1), 'teleport discards old path');
advance(600);
assert.ok(wake.trails.every((t) => t.count <= 144));
for (const t of wake.trails) {
  assert.ok([...t.mesh.geometry.attributes.position.array].every(Number.isFinite));
  assert.ok(t.mesh.geometry.drawRange.count <= (144 - 1) * 6);
}
advance(1, { active: false });
assert.equal(wake.group.visible, false, 'expiry/reset clears immediately');
vehicle.velocity.x = -4;
advance(60);
assert.ok(wake.group.visible, 'opposite drift direction also emits');
vehicle.forwardSpeed = -12;
advance(120);
assert.equal(wake.group.visible, false, 'reversing does not paint');
wake.dispose();
assert.equal(root.children.length, 0);
console.log('PASS drift wake: real slip, bounded trail/sparks, pause, exit decay, modes, straight/airborne suppression, teleport, expiry and disposal');
