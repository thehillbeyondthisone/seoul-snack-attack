// Actual imported geometry + truck physics. No browser, mock terrain, or
// speed-limit tags masquerading as driving acceptance.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createGeodataStudyWorld } from '../../src/world/geodata-study.js';
import { VehiclePhysics } from '../../src/vehicle/physics.js';
import { studyPochaParams, StudyDriveControls } from '../../src/vehicle/rural-profile.js';
import { getVehicle } from '../../src/game/data/vehicles.js';
import { parseOsm, projection, importRoads, namedRoute } from '../geodata/osm.mjs';

// Crossing geometries without shared node ids must not become a junction.
const fixture = '<osm version="0.6"><node id="1" lat="0.5" lon="0"/><node id="2" lat="0.5" lon="1"/><node id="3" lat="0" lon="0.5"/><node id="4" lat="1" lon="0.5"/>' +
  '<way id="10"><nd ref="1"/><nd ref="2"/><tag k="highway" v="primary"/><tag k="name" v="test"/></way>' +
  '<way id="11"><nd ref="3"/><nd ref="4"/><tag k="highway" v="primary"/><tag k="name" v="test"/><tag k="bridge" v="yes"/></way></osm>';
const imported = importRoads(parseOsm(fixture), projection([.1, .1, .9, .9]));
assert.equal(imported.length, 2); assert.deepEqual(namedRoute(imported, 'test').osmIds, ['10']);
assert.ok(imported.every((r) => r.nodeIds.every((id) => id.startsWith('clip:'))));
console.log('PASS clipped ways, source node connectivity, bridge exclusion');

const data = JSON.parse(fs.readFileSync(new URL('../../public/data/yangpyeong-study.json', import.meta.url)));
assert.equal(data.terrain.heights.length, data.terrain.width * data.terrain.height);
assert.ok(data.terrain.heights.every(Number.isFinite)); assert.ok(data.terrain.max > 400 && data.terrain.min > 20);
assert.match(data.terrain.pixelReference, /RasterPixelIsPoint/);
assert.ok(Math.abs((data.terrain.west - 127) / data.terrain.lonStep - Math.round((data.terrain.west - 127) / data.terrain.lonStep)) < 1e-7, 'sample centres must align with source posts, without a half-pixel shift');
assert.match(data.sources.osm.sha256, /^[a-f0-9]{64}$/); assert.match(data.sources.dem.sha256, /^[a-f0-9]{64}$/);
assert.equal(data.routes.filter((r) => r.playable).length, 1);
const route = data.routes.find((r) => r.playable);
assert.ok(route.lengthM > 3600 && route.lengthM < 3750);
assert.ok(route.stats.minWindowedRadiusM > 100 && route.stats.maxGradePercent <= 6.01);
assert.ok(data.routes.find((r) => !r.playable).stats.minWindowedRadiusM < 40, 'tight hillside must stay reference-only');
for (const r of data.roads) for (const [x, z] of r.points) {
  assert.ok(Math.abs(x) <= data.extent.width / 2 + .002 && Math.abs(z) <= data.extent.depth / 2 + .002);
}
console.log('PASS real-data provenance, metre scale, finite elevations, selected route envelope');

const world = createGeodataStudyWorld(data), points = world.index.points;
for (let i = 5; i < points.length - 5; i++) {
  const p = points[i], hit = world.findGround(p.x, p.z);
  assert.ok(hit && Math.abs(hit.point.y - p.y) < .015, `terrain must not occlude asphalt at ${i}`);
  assert.ok(hit.face.normal.y > .95, `upward continuous road normal at ${i}`);
  for (const side of [-1, 1]) {
    const a = points[i - 1], b = points[i + 1], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    const edge = world.findGround(p.x - dz / len * side * 6.4, p.z + dx / len * side * 6.4);
    assert.ok(edge && Math.abs(edge.point.y - p.y) < .025, `usable road width at ${i}`);
  }
}
console.log('PASS full terrain/road shared BVH, road clearance and normals across both edges');

const sidecar = JSON.parse(fs.readFileSync(new URL('../../public/assets/vehicles/pocha.json', import.meta.url))), def = getVehicle('pocha');
const dt = 1 / 120, neutral = { throttle: 0, brake: 0, steer: 0, handbrake: false };
for (const profile of ['previous', 'rural']) for (const wet of [0, 1]) for (const direction of [1, -1]) {
  const p = new VehiclePhysics(world), input = new StudyDriveControls(profile); Object.assign(p.params, studyPochaParams(def, profile));
  p.attach({ wheelRadius: sidecar.wheelRadius, wheels: Object.fromEntries(Object.entries(sidecar.wheels).map(([key, w]) => [key, { localPos: new THREE.Vector3(...w.hub), radius: w.radius }])) });
  const start = direction > 0 ? 12 : points.length - 13, target = direction > 0 ? points.length - 15 : 14;
  const a = points[start], b = points[start + direction];
  p.place(a.clone().add(new THREE.Vector3(0, 2.5, 0)), Math.atan2(b.x - a.x, b.z - a.z)); p.wetness = wet;
  for (let i = 0; i < 480; i++) { p.controls = { ...neutral }; p.step(dt); }
  let minMargin = Infinity, maxTilt = 0, peakSpeed = 0, seconds = 0, complete = false;
  for (let step = 0; step < 240 * 120; step++) {
    const q = world.index.nearest(p.position.x, p.position.z), nearest = q.index;
    assert.ok(Number.isFinite(q.distance), 'truck must remain near the imported strip');
    if (direction > 0 ? nearest >= target : nearest <= target) { complete = true; break; }
    const speed = Math.hypot(p.velocity.x, p.velocity.z), look = 10 + speed * .5;
    let j = nearest, walk = 0;
    while (walk < look && j + direction >= 0 && j + direction < points.length) {
      walk += points[j].distanceTo(points[j + direction]); j += direction;
    }
    const local = points[j].clone().sub(p.position).applyQuaternion(p.quaternion.clone().invert());
    const angle = Math.atan2(local.x, local.z), steering = Math.atan2(2 * sidecar.wheelbase * Math.sin(angle), look);
    const lock = THREE.MathUtils.lerp(p.params.steerLockLow, p.params.steerLockHigh, Math.min(1, speed / p.params.steerSpeedRef)), error = 80 / 3.6 - speed;
    const wheelCommand = THREE.MathUtils.clamp(-steering / lock, -1, 1);
    // Invert the analog-stick curve to request the same road-wheel angle.
    const steer = profile === 'rural' ? Math.sign(wheelCommand) * Math.abs(wheelCommand) ** (1 / 1.25) : wheelCommand;
    p.controls = input.step(dt, { ...neutral, steer, throttle: THREE.MathUtils.clamp(.1 + error * .7, 0, 1), brake: THREE.MathUtils.clamp(-error * .5, 0, 1) });
    p.step(dt); seconds += dt;
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(p.quaternion);
    const delta = Math.atan2(forward.x, forward.z) - q.heading;
    const support = def.collisionHalf.x * Math.abs(Math.cos(delta)) + def.collisionHalf.z * Math.abs(Math.sin(delta));
    minMargin = Math.min(minMargin, route.testWidthM / 2 - q.distance - support);
    maxTilt = Math.max(maxTilt, Math.acos(THREE.MathUtils.clamp(new THREE.Vector3(0, 1, 0).applyQuaternion(p.quaternion).y, -1, 1)) * 180 / Math.PI);
    peakSpeed = Math.max(peakSpeed, speed * 3.6);
    if (p.position.y < 0 || minMargin < -2) break;
  }
  console.log(JSON.stringify({ profile, wet, direction, complete, seconds: +seconds.toFixed(1), peakKmh: +peakSpeed.toFixed(1), minClearanceM: +minMargin.toFixed(2), maxTiltDeg: +maxTilt.toFixed(2) }));
  assert.ok(complete && peakSpeed > 78 && minMargin > .5 && maxTilt < 25, '80 km/h road envelope, dry/wet and both directions');
}
world.dispose();
console.log('PASS actual truck full-strip dry/wet both directions. Player feel and physical gamepad remain unverified.');
