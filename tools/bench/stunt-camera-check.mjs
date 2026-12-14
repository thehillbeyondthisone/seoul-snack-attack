import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ChaseCamera } from '../../src/vehicle/camera.js';
import { DEFAULT_PARAMS } from '../../src/vehicle/physics.js';
import { getVehicle } from '../../src/game/data/vehicles.js';
import { STUNT_POCHA_PARAMS } from '../../src/vehicle/stunt-profile.js';

const pocha = getVehicle('pocha');
const phys = {
  params: { ...DEFAULT_PARAMS, ...pocha.params, ...STUNT_POCHA_PARAMS },
  position: new THREE.Vector3(0, 1.06, 0),
  quaternion: new THREE.Quaternion(), velocity: new THREE.Vector3(), latG: 0,
};
const camera = new THREE.PerspectiveCamera(60, 16 / 9, .1, 2000);
const chase = new ChaseCamera(camera);
chase.angleIndex = 1;
const project = point => new THREE.Vector3(...point).project(camera);
for (const velocity of [[0, 0, 0], [0, 0, 12], [5, 0, 10], [0, 0, 28]]) {
  phys.velocity.set(...velocity);
  chase.snapTo(phys);
  for (let frame = 0; frame < 180; frame++) chase.update(1 / 60, phys);
  camera.updateMatrixWorld(true);
  for (const point of [[-1.05, .05, -1.5], [1.05, .05, -1.5], [0, 4.6, 0], [0, .08, -4]]) {
    const ndc = project(point);
    assert.ok(Math.abs(ndc.x) < .9 && ndc.y > -.9 && ndc.y < .9,
      `rear contacts, roof and nearby wake fit at velocity ${velocity}: ${ndc.toArray()}`);
  }
}

// A wall still pulls the camera in; the framing override cannot bypass it.
const wallChase = new ChaseCamera(camera, { raycast: () => ({ distance: 3 }) });
wallChase.snapTo(phys);
assert.ok(Math.abs(wallChase.pos.distanceTo(wallChase._anchor) - 2.78) < 1e-6);

// Garage reset clears every camera override, including velocity look-ahead.
Object.assign(phys.params, DEFAULT_PARAMS, getVehicle('van').params);
assert.deepEqual(
  ['cameraDist', 'cameraHeight', 'cameraLookUp', 'cameraLookAhead'].map(key => phys.params[key]),
  [5, 2, 1, .32],
);
Object.assign(phys.params, pocha.params);
assert.deepEqual(
  ['cameraDist', 'cameraHeight', 'cameraLookUp', 'cameraLookAhead'].map(key => phys.params[key]),
  [7.5, 3.6, 1.8, .32],
);
console.log('PASS stunt chase contact/wake/roof framing at rest, speed and slip; wall pull-in; normal rig defaults');
