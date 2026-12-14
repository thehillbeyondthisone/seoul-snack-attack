import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Input } from '../../src/core/input.js';
import { ChaseCamera } from '../../src/vehicle/camera.js';
import { CockpitCamera } from '../../src/vehicle/cockpit-camera.js';
import { OnFootCamera } from '../../src/character/camera.js';
import { DEFAULT_PARAMS } from '../../src/vehicle/physics.js';

function makeInput(axes = [0, 0, .48, .25]) {
  const input = Object.create(Input.prototype);
  input.gamepad = { axes };
  input.mouseLook = { x: 0, y: 0 };
  input.touchLook = { x: 0, y: 0 };
  input.touch = { consumeLook() {
    const look = input.touchLook;
    input.touchLook = { x: 0, y: 0 };
    return look;
  } };
  return input;
}

const close = (actual, expected, label) => assert.ok(
  Math.abs(actual - expected) < 1e-10,
  `${label}: ${actual} vs ${expected}`,
);

function oneSecond(steps, pointer = false) {
  const input = makeInput();
  const camera = () => new THREE.PerspectiveCamera(60, 16 / 9, .1, 2000);
  const chase = new ChaseCamera(camera());
  const cockpit = new CockpitCamera(camera());
  const foot = new OnFootCamera(camera(), { raycast: () => null });
  const phys = {
    params: DEFAULT_PARAMS,
    position: new THREE.Vector3(0, 1, 0), meshPosition: new THREE.Vector3(0, 1, 0),
    quaternion: new THREE.Quaternion(), velocity: new THREE.Vector3(),
    latG: 0, longG: 0,
  };
  const character = { position: new THREE.Vector3(), state: 'idle' };
  const sum = { x: 0, y: 0 };
  for (const dt of steps) {
    if (pointer) {
      // The same physical mouse/touch travel sampled at each refresh rate.
      input.mouseLook = { x: 120 * dt, y: -48 * dt };
      input.touchLook = { x: 30 * dt, y: 12 * dt };
    }
    const look = input.consumeLookAxes(dt);
    sum.x += look.x; sum.y += look.y;
    chase.update(dt, phys, look);
    cockpit.update(dt, phys, look);
    foot.update(dt, character, look);
  }
  return [sum.x, sum.y, chase.orbitYaw, chase.orbitPitch,
    cockpit.yaw, cockpit.pitch, foot.yaw, foot.pitch];
}

for (const pointer of [false, true]) {
  const baseline = oneSecond(Array(60).fill(1 / 60), pointer);
  for (const fps of [30, 60, 120, 144]) {
    oneSecond(Array(fps).fill(1 / fps), pointer).forEach((value, i) =>
      close(value, baseline[i], `${fps} Hz ${pointer ? 'mixed' : 'stick'} result ${i}`));
  }
  // Alternating 30/120 Hz frames also cover a variable refresh rate.
  oneSecond(Array.from({ length: 24 }, () => [1 / 30, 1 / 120]).flat(), pointer)
    .forEach((value, i) => close(value, baseline[i], `variable refresh result ${i}`));
}

const fullStick = makeInput([0, 0, 1, -1]);
assert.deepEqual(fullStick.consumeLookAxes(1 / 60), { x: 18, y: -18 },
  'preserves the existing 60 Hz speed and axis directions');
assert.deepEqual(fullStick.consumeLookAxes(0), { x: 0, y: 0 },
  'a zero-duration frame adds no stick rotation');

for (const dt of [0, 1 / 30, 1 / 60, 1 / 120]) {
  const input = makeInput([0, 0, .1, -.16]);
  input.mouseLook = { x: 7, y: -4 };
  input.touchLook = { x: -2, y: 3 };
  assert.deepEqual(input.consumeLookAxes(dt), { x: 5, y: -1 },
    'mouse/touch deltas remain unscaled and stick deadzone remains quiet');
  assert.deepEqual(input.consumeLookAxes(dt), { x: 0, y: 0 },
    'pointer travel is consumed once');
  input.gamepad = null;
  assert.deepEqual(input.consumeLookAxes(dt), { x: 0, y: 0 },
    'a disconnected controller contributes no rotation');
}

console.log('PASS right-stick look at 30/60/120/144 Hz and variable refresh in chase/cockpit/on-foot cameras');
console.log('PASS existing 60 Hz feel, axis directions, deadzone, zero-duration frames and unchanged mouse/touch deltas');
