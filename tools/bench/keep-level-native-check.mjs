// Native body telemetry in the full Mokpo collision world. Each scenario has
// one controlled initial pose; no later warps, fake quality or launch impulses.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createMokpoWorld } from '../../src/world/mokpo-study.js';
import { VehiclePhysics } from '../../src/vehicle/physics.js';
import { studyPochaParams, StudyDriveControls } from '../../src/vehicle/rural-profile.js';
import { getVehicle } from '../../src/game/data/vehicles.js';
import { ValleyDelivery } from '../../src/game/valley-delivery.js';
import { KEEP_LEVEL_DISH_ID } from '../../src/game/data/restaurants.js';
import { keepLevelVehicleSample } from '../../src/game/keep-level-food.js';

globalThis.localStorage = { getItem() { throw Error('Native food check read a save'); }, setItem() { throw Error('Native food check wrote a save'); } };
const read = path => JSON.parse(fs.readFileSync(path));
const data = read('public/data/mokpo-study.json');
const metadata = Object.fromEntries(data.placements.map(p => [p.id, read(`public/assets/world/${p.id}.json`)]));
const world = createMokpoWorld(data, { metadata }), def = getVehicle('pocha'), rig = read('public/assets/vehicles/pocha.json');
const dt = 1 / 120, up = new THREE.Vector3(0, 1, 0), neutral = { throttle: 0, brake: 0, steer: 0, handbrake: false };

function scenario({ lift = 2, roll = 0, settle = 0, roadIndex = 30, initialControls = neutral } = {}) {
  const road = world.index.points[roadIndex], next = world.index.points[roadIndex + 1];
  const heading = Math.atan2(next.x - road.x, next.z - road.z);
  const physics = new VehiclePhysics(world);
  Object.assign(physics.params, studyPochaParams(def));
  physics.attach({ wheelRadius: rig.wheelRadius, wheels: Object.fromEntries(Object.entries(rig.wheels).map(([id, w]) => [id, { localPos: new THREE.Vector3(...w.hub), radius: w.radius }])) });
  physics.place(road.clone().addScaledVector(up, lift), heading);
  if (roll) {
    // Controlled initial attitude uses the same model-origin/CoM contract as
    // place(); integration thereafter is the actual native vehicle solver.
    const origin = physics.meshPosition.clone();
    physics.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
    physics.position.copy(origin).add(physics.comOffset.clone().applyQuaternion(physics.quaternion));
  }
  physics.place = physics.teleport = physics.resetToRoad = () => { throw Error('Native food scenario attempted a later warp'); };
  physics.controls = initialControls;
  for (let i = 0; i < settle / dt; i++) physics.step(dt);
  const player = { phys: physics, mode: 'onFoot', isDriving: false, isStunting: false,
    position: new THREE.Vector3(...world.entrances.find(e => e.id === 'mokpo-pickup/patchwork-pocha').position) };
  const job = new ValleyDelivery({ world, player, timing: 'relaxed', dishId: KEEP_LEVEL_DISH_ID,
    job: { pickupEntranceId: 'mokpo-pickup/patchwork-pocha', dropoffEntranceId: 'mokpo-upper/moon-hotteok' } });
  assert.ok(job.interact(), 'initial setup collects the actual authored pickup');
  player.mode = 'driving'; player.isDriving = true;
  const controls = new StudyDriveControls(), metrics = { peakTilt: 0, peakBodyTilt: 0, peakGroundSlope: 0, supportedSamples: 0, peakAir: 0, tilted: 0, airborne: 0, peakSpeed: 0 };
  function step(seconds, raw = neutral) {
    for (let i = 0; i < seconds / dt; i++) {
      physics.controls = controls.step(dt, raw); physics.step(dt);
      const damage = job.stepFood(dt), sample = keepLevelVehicleSample(physics, { compensateGroundGrade: true });
      metrics.peakTilt = Math.max(metrics.peakTilt, sample.tiltRadians * 180 / Math.PI);
      metrics.peakBodyTilt = Math.max(metrics.peakBodyTilt, sample.bodyTiltRadians * 180 / Math.PI);
      metrics.peakGroundSlope = Math.max(metrics.peakGroundSlope, sample.groundSlopeRadians * 180 / Math.PI);
      if (sample.gradeCompensated) metrics.supportedSamples++;
      metrics.peakAir = Math.max(metrics.peakAir, sample.airSeconds);
      metrics.peakSpeed = Math.max(metrics.peakSpeed, physics.speedKmh);
      if (damage?.tilted) metrics.tilted += dt;
      if (damage?.airborne) metrics.airborne += dt;
      job.update(dt);
    }
  }
  return { physics, player, job, step, metrics };
}

const steady = scenario({ settle: 5 }); steady.step(8);
assert.ok(steady.physics.groundedWheels >= 3 && steady.metrics.peakAir === 0, 'native settled truck remains supported');
assert.equal(steady.job.snapshot().condition, 1, 'ordinary waiting in a supported truck does not decay the tray');
console.log('PASS native supported truck keeps 100% without time decay', steady.metrics);

const smooth = scenario({ settle: 5 }); smooth.step(3, { ...neutral, throttle: .15 });
assert.ok(smooth.metrics.peakSpeed > 5, 'gentle pedal moves the actual truck');
assert.equal(smooth.job.snapshot().condition, 1, 'gentle native driving preserves the tray');
console.log('PASS gentle native driving keeps food intact', smooth.metrics);

const slope = scenario({ roadIndex: 662, settle: 7, initialControls: { ...neutral, handbrake: true } });
slope.step(2, { ...neutral, handbrake: true });
assert.ok(slope.metrics.peakBodyTilt > 9.2 && slope.metrics.peakGroundSlope > 5, `real authored road grade supports a visibly inclined truck: ${JSON.stringify(slope.metrics)}`);
assert.ok(slope.metrics.supportedSamples === 240 && slope.metrics.peakTilt < 9.2, 'native wheel support removes road grade from relative lean');
assert.equal(slope.job.snapshot().condition, 1, 'holding on a supported slope does not unfairly disturb the tray');
console.log('PASS actual native supported slope remains safe', slope.metrics);

const drop = scenario({ lift: 8 }); drop.step(5);
assert.ok(drop.metrics.peakAir > .25 && drop.metrics.airborne > 0, 'native gravity fall supplies real sustained-airtime samples');
assert.ok(drop.job.snapshot().condition < 1, 'actual airborne time damages the collected tray');
assert.equal(drop.job.snapshot().seconds, null, 'physics challenge remains untimed');
console.log('PASS native free fall damages food through actual airtime', { ...drop.metrics, condition: drop.job.snapshot().condition });

const tilted = scenario({ lift: 2, roll: .35 }); tilted.step(2);
assert.ok(tilted.metrics.peakTilt > 9.2 && tilted.metrics.tilted > 0, 'native initial attitude crosses real tilt threshold');
assert.ok(tilted.job.snapshot().condition < 1, 'tilted native body damages the tray');
console.log('PASS native tilted-body integration supplies genuine tilt damage', { ...tilted.metrics, condition: tilted.job.snapshot().condition });

// A high controlled initial drop keeps this inverted body above the terrain
// for the complete exposure window, without invoking the native kill/reset.
const inverted = scenario({ lift: 500, roll: Math.PI }); inverted.step(8);
assert.ok(inverted.metrics.peakTilt > 170, 'inverted native body is not folded into a false level pose');
assert.equal(inverted.job.snapshot().condition, 0, 'sustained native inversion/airtime can empty condition without failing the order');
assert.equal(inverted.job.state, 'delivering');
const retained = inverted.job.snapshot().condition;
inverted.job.paused = true; inverted.step(1); assert.equal(inverted.job.snapshot().condition, retained, 'pause retains damaged condition');
console.log('PASS native inversion reaches zero while delivery remains finishable', inverted.metrics);

const hardTurn = scenario({ settle: 5 });
hardTurn.step(3, { ...neutral, throttle: 1 });
hardTurn.step(6, { ...neutral, throttle: 1, steer: 1 });
assert.ok(hardTurn.metrics.tilted > 0 && hardTurn.job.snapshot().condition < 1, 'ordinary throttle/hard steering can trigger native damage without a test impulse');
console.log('PASS ordinary native throttle + hard steering can damage the tray', { ...hardTurn.metrics, condition: hardTurn.job.snapshot().condition });

world.dispose();
