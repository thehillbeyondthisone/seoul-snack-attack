import assert from 'node:assert/strict';
import * as THREE from 'three';
import { marketFixture, DT } from './midnight-market-fixture.mjs';
import { StudyDriveControls, studyPochaParams } from '../../src/vehicle/rural-profile.js';
import { getVehicle } from '../../src/game/data/vehicles.js';

const {physics:p, drive, market} = await marketFixture();
market.dispose();
const tune = {...p.params};
// Isolate steering from camber and scenery on an infinite level road.
p.world = {raycast(origin, dir, length) {
  const distance = -origin.y / dir.y;
  if (distance >= 0 && distance <= length)
    return {distance, point: origin.clone().addScaledVector(dir, distance)};
}};
function run(old, wet, speed) {
  Object.assign(p.params, old ? {...studyPochaParams(getVehicle('pocha')), steerResponse:7.5} : tune);
  const input = old ? new StudyDriveControls() : drive;
  input.reset();
  p.wetness = +wet;
  p.place(new THREE.Vector3(0,3,0));
  function tick(steer) {
    p.controls = input.step(DT,{steer, throttle:0, brake:0, handbrake:false});
    p.step(DT);
  }
  for(let i=0;i<240;i++) tick(0);
  assert.equal(p.groundedWheels,4);
  p.velocity.set(0,0,speed/3.6);
  const heading = () => -new THREE.Euler().setFromQuaternion(p.quaternion,'YXZ').y * 180/Math.PI;
  for(let i=0;i<36;i++) tick(1);
  const release = heading();
  for(let i=0;i<120;i++) tick(0);
  return {release, extra:heading()-release};
}
for(const wet of [false,true]) for(const speed of [40,70]) {
  const before = run(true,wet,speed), after = run(false,wet,speed);
  console.log({wet,speed,before,after});
  assert.ok(after.release > before.release * .85);
  assert.ok(Math.abs(after.extra) < before.extra * .8);
}
