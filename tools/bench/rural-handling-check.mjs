// Behavioral comparison of the actual truck solver. These are our handling
// targets, not measurements or constants taken from Far Cry 5.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { VehiclePhysics } from '../../src/vehicle/physics.js';
import { studyPochaParams, StudyDriveControls, studySurface } from '../../src/vehicle/rural-profile.js';
import { getVehicle } from '../../src/game/data/vehicles.js';
import { createRuralHandlingCourse } from '../../src/world/rural-handling-course.js';
import { flatPlane } from './worlds.js';
import { attitude, chassisSlipDeg } from './metrics.js';

const sidecar = JSON.parse(fs.readFileSync(new URL('../../public/assets/vehicles/pocha.json', import.meta.url)));
const def = getVehicle('pocha'), dt = 1 / 120, neutral = { throttle: 0, brake: 0, steer: 0, handbrake: false };
const rig = { wheelRadius: sidecar.wheelRadius, wheels: Object.fromEntries(Object.entries(sidecar.wheels).map(([key, w]) => [key, { localPos: new THREE.Vector3(...w.hub), radius: w.radius }])) };
const speed = (p) => Math.hypot(p.velocity.x, p.velocity.z) * 3.6;
function make(profile, world = flatPlane(), wetness = 0) {
  const p = new VehiclePhysics(world), input = new StudyDriveControls(profile);
  Object.assign(p.params, studyPochaParams(def, profile)); p.attach(rig); p.place(new THREE.Vector3(0, 3.5, 0)); p.wetness = wetness;
  const step = (raw) => { p.controls = input.step(dt, { ...neutral, ...raw }); p.step(dt); };
  for (let i = 0; i < 6 / dt; i++) step(neutral);
  assert.equal(p.groundedWheels, 4, `${profile}: settled contacts`);
  return { p, step, input };
}
function accelerate(profile) {
  const { p, step } = make(profile), marks = {};
  for (let i = 0; i < 45 / dt; i++) {
    step({ throttle: 1 });
    for (const v of [60, 80, 100]) if (marks[v] === undefined && speed(p) >= v) marks[v] = (i + 1) * dt;
  }
  return { secondsTo60: marks[60], secondsTo80: marks[80], secondsTo100: marks[100] ?? null, topKmh: speed(p) };
}
function braking(profile, surface = 'asphalt', wet = 0) {
  const world = flatPlane(); world.surfaceAt = () => studySurface(surface === 'grass' ? 20 : 0);
  const { p, step } = make(profile, world, wet);
  for (let i = 0; i < 30 / dt && speed(p) < 80; i++) step({ throttle: 1 });
  assert.ok(speed(p) >= 79.9, 'braking entry speed');
  const start = p.position.clone(); let seconds = 0, dive = 0;
  for (let i = 0; i < 12 / dt && speed(p) > 1; i++) {
    step({ brake: 1 }); seconds += dt; dive = Math.min(dive, attitude(p.quaternion).pitchDeg);
  }
  assert.ok(speed(p) < 1, 'truck must actually stop');
  return { metres: p.position.distanceTo(start), seconds, noseDiveDeg: -dive };
}
function abruptTurn(profile, kmh, direction, wet = 0) {
  const { p, step } = make(profile, flatPlane(), wet);
  for (let i = 0; i < 30 / dt && speed(p) < kmh; i++) step({ throttle: 1 });
  assert.ok(speed(p) >= kmh - .1, 'turn entry speed');
  let roll = 0, slip = 0;
  for (let i = 0; i < 5 / dt; i++) {
    step({ throttle: .45, steer: direction });
    roll = Math.max(roll, Math.abs(attitude(p.quaternion).rollDeg)); slip = Math.max(slip, Math.abs(chassisSlipDeg(p.quaternion, p.velocity)));
    assert.ok(Number.isFinite(p.position.y) && p.position.y > .3, 'finite supported chassis');
  }
  for (let i = 0; i < 3 / dt; i++) step({ throttle: .2 });
  return { peakRollDeg: roll, peakSlipDeg: slip, recoveryYawRate: Math.abs(p.angularVelocity.y) };
}
const course = createRuralHandlingCourse();
function bumps(profile, x = 0) {
  const { p, step } = make(profile, course);
  p.place(new THREE.Vector3(x, 3.5, 0)); for (let i = 0; i < 6 / dt; i++) step(neutral);
  let peakG = 0, peakPitch = 0, grounded = 0, samples = 0, minCompression = 1, maxCompression = 0, previousVy = p.velocity.y;
  for (let i = 0; i < 30 / dt && p.position.z < 280; i++) {
    const error = 60 / 3.6 - speed(p) / 3.6;
    step({ throttle: THREE.MathUtils.clamp(.1 + error * .7, 0, 1), brake: THREE.MathUtils.clamp(-error * .5, 0, 1) });
    if (p.position.z > 125 && p.position.z < 245) {
      peakG = Math.max(peakG, Math.abs(p.velocity.y - previousVy) / dt / 9.81);
      peakPitch = Math.max(peakPitch, Math.abs(attitude(p.quaternion).pitchDeg));
      if (p.groundedWheels >= 3) grounded++; samples++;
      for (const w of p.wheels) { minCompression = Math.min(minCompression, w.compression); maxCompression = Math.max(maxCompression, w.compression); }
    }
    previousVy = p.velocity.y;
  }
  assert.ok(p.position.z >= 280, 'complete bump course through real BVH');
  return { peakVerticalG: peakG, peakPitchDeg: peakPitch, threeWheelContactFraction: grounded / samples, compressionExcursion: maxCompression - minCompression };
}
const previous = { acceleration: accelerate('previous'), braking: braking('previous'), bumps: bumps('previous') };
const rural = { acceleration: accelerate('rural'), braking: braking('rural'), bumps: bumps('rural'), grassBraking: braking('rural', 'grass'), wetBraking: braking('rural', 'asphalt', 1), grassBumps: bumps('rural', 20) };
const rounded = JSON.parse(JSON.stringify({ previous, rural }, (_, v) => typeof v === 'number' ? +v.toFixed(3) : v));
console.log(JSON.stringify(rounded, null, 2));
assert.ok(rural.acceleration.secondsTo60 > previous.acceleration.secondsTo60 * 1.1 && rural.acceleration.secondsTo60 < 7, 'more deliberate acceleration without a sluggish truck');
assert.ok(rural.acceleration.secondsTo80 < 12 && rural.acceleration.topKmh > 105, 'usable rural cruising speed');
assert.ok(rural.braking.metres > previous.braking.metres * 1.15 && rural.braking.metres < 65, 'weighty but bounded 80 km/h braking');
assert.ok(rural.braking.noseDiveDeg > 2 && rural.braking.noseDiveDeg < 12 && rural.braking.noseDiveDeg < previous.braking.noseDiveDeg, 'visible controlled brake dive');
assert.ok(rural.bumps.peakVerticalG < previous.bumps.peakVerticalG && rural.bumps.peakVerticalG < 2.5, 'softer transmission of rolling bumps to the chassis');
assert.ok(rural.bumps.threeWheelContactFraction > .95 && rural.grassBumps.threeWheelContactFraction > .9, 'suspension keeps working over road and grass');
assert.ok(rural.grassBraking.metres > rural.braking.metres * 1.2, 'grass increases stopping distance');
assert.ok(rural.wetBraking.metres > rural.braking.metres + .25, 'rain increases stopping distance');
for (const wet of [0, 1]) for (const kmh of [60, 95]) {
  const right = abruptTurn('rural', kmh, 1, wet), left = abruptTurn('rural', kmh, -1, wet);
  console.log(JSON.stringify({ wet, kmh, right, left }));
  assert.ok(Math.max(right.peakRollDeg, left.peakRollDeg) < 28, 'no full-lock rollover');
  assert.ok(Math.abs(right.peakRollDeg - left.peakRollDeg) < 1, 'left/right mass balance');
  assert.ok(Math.max(right.recoveryYawRate, left.recoveryYawRate) < .15, 'steering release settles yaw');
}
assert.ok(abruptTurn('rural', 60, 1, 1).peakSlipDeg > abruptTurn('rural', 60, 1, 0).peakSlipDeg * 1.25, 'rain reduces cornering grip');
// Fixed-step ramps must survive render rates and a profile switch must fully
// restore mass/inertia and contact behavior, rather than retaining rural keys.
for (const hz of [60, 120, 240]) {
  const input = new StudyDriveControls('rural'); let out;
  for (let i = 0; i < hz; i++) out = input.step(1 / hz, { ...neutral, throttle: 1, steer: .3 });
  assert.ok(Math.abs(out.throttle - (1 - Math.exp(-5))) < 1e-8);
  assert.ok(out.steer > .15 && out.steer < .3);
}
const restored = studyPochaParams(def, 'previous');
assert.equal(restored.mass, def.params.mass); assert.equal(restored.surfaceResponseEnabled, false);
const reverse = make('rural');
for (let i = 0; i < 2 / dt; i++) reverse.step({ throttle: 1 });
for (let i = 0; i < 8 / dt; i++) reverse.step({ brake: 1 });
assert.equal(reverse.p.controls.throttle, 0, 'released pedal reaches exactly zero');
assert.ok(reverse.p.forwardSpeed < -1, 'brake pedal can reverse after stopping');
course.dispose();
console.log('PASS rural acceleration/braking, real bump response, surface grip, dry/wet steering recovery, timestep independence and comparison reset. Human feel remains player review.');
