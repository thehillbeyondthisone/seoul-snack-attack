import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PropWorld } from '../../src/physics/prop-world.js';
import { obbOverlap } from '../../src/physics/shapes.js';
import { SINGERS } from '../../src/midnight/night.js';
import { loadMarketMenu, marketLayout } from '../../src/midnight/market-menu.js';
import { marketFixture, DT } from './midnight-market-fixture.mjs';

// A rotated 12 kg box has I=5 around its local Z. Apply five units about
// world X after a quarter turn and ensure ordinary translation is unchanged.
const sim = new PropWorld({ world: { raycast: () => null }, gravity: 0 });
const Y = new THREE.Vector3(0, 1, 0);
const box = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion().setFromAxisAngle(Y, Math.PI / 2),
  size: new THREE.Vector3(1, 2, 3), mass: 12 };
const dynamic = sim.add(box), fixed = sim.add({ ...box, static: true });
const torque = new THREE.Vector3(5, 0, 0);
assert.equal(sim.applyAngularImpulse(fixed, torque), false);
assert.equal(sim.applyAngularImpulse(-1, torque), false);
assert.equal(sim.applyAngularImpulse(dynamic, { x: NaN, y: 1, z: 0 }), false);
assert.equal(sim.applyAngularImpulse(dynamic, torque), true);
assert.equal(sim.getPose(dynamic).speed, 0);
assert.ok(sim.getPose(dynamic).awake && Math.abs(sim.getPose(dynamic).spin - 1) < 1e-6);
sim.step(DT);
assert.ok(sim.getPose(dynamic).spin > .98);
assert.equal(sim.getPose(fixed).spin, 0);

const f = await marketFixture();
const { player, market, physics, world, events, manager, drive } = f;
const menu = await loadMarketMenu(manager, '/');
const { homes } = marketLayout(world, menu);
const jars = homes.filter(p => p.dish.jar);
const jar = jars[0].dish;
assert.equal(menu.length, 5);
assert.equal(jars.length, 9);
assert.ok(Math.abs(jar.size.y - 2.16) < .001 && jar.pivot > 1.6 && jar.pivot < 2.16);
assert.ok((jar.geometry.index.count + jar.lid.index.count) / 3 <= 10000);
assert.ok(market.snapshot().total === homes.length && homes.length >= 100);
assert.ok(market.locations.length >= 24);
assert.ok(market.group.children.filter(o => o.isInstancedMesh).length === 6);
const shadows=market.group.getObjectByName('Midnight market · shadows');
assert.ok(shadows?.visible && shadows.geometry.drawRange.count>0 && shadows.material.forceSinglePass);
assert.ok(market.group.children.filter(o => o.isInstancedMesh && o.visible)
  .reduce((sum, mesh) => sum + mesh.count, 0) < 40, 'distant batches culled');
let maxError = 0;
const placed = [];
for (const { home, orientation, dish } of homes) {
  const h = dish.size.clone().multiplyScalar(.5), c = home.clone().add(new THREE.Vector3(0, h.y, 0).applyQuaternion(orientation));
  for (const b of placed) assert.equal(obbOverlap(c, orientation, h, b.c, b.orientation, b.h), null, 'clear at rest');
  placed.push({ c, orientation, h });
  for (const e of world.entrances) assert.ok(c.distanceTo(new THREE.Vector3(...e.position)) > 5, 'clear handoffs');
  for (const x of [-h.x, h.x]) for (const z of [-h.z, h.z]) {
    const corner = new THREE.Vector3(x, 0, z).applyQuaternion(orientation).add(home);
    maxError = Math.max(maxError, Math.abs(world.findGround(corner.x, corner.z).point.y - corner.y));
  }
}
assert.ok(maxError < .15, 'all corners supported');
console.log('PASS Midnight dish bounds, no overlaps, all doorways clear', { bodies: homes.length, locations: market.locations.length, maxError });

const noInput = { pressed: () => false, held: () => false, moveAxes: () => ({ x: 0, y: 0 }) };
const walkInput = { ...noInput, held: a => a === 'sprint', moveAxes: () => ({ x: 0, y: 1 }) };
const forward = new THREE.Vector3(Math.sin(world.spawn.heading), 0, Math.cos(world.spawn.heading));
function step(n, { bell = false, feast = false, throttle = 0, walk = false, reduced = false,style='house' } = {}) {
  for (let i = 0; i < n; i++) {
    physics.controls = drive.step(DT, { throttle, steer: 0, brake: 0, handbrake: throttle === 0 });
    if (player.isDriving) physics.step(DT);
    player.updateFixed(DT, walk ? walkInput : noInput, forward);
    market.fixed(DT, bell, feast, style);
    if (i % 2 === 0) market.update(DT * 2, reduced);
    assert.ok(Number.isFinite(physics.speedKmh) && physics.position.y > world.killY);
  }
  for (const mesh of market.group.children) if (mesh.isInstancedMesh) {
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite), mesh.name);
  }
}
function fresh() {
  player._setMode('driving'); player.state = 'driving';
  physics.place(world.spawn.position, world.spawn.heading);
  drive.reset(); market.reset(); events.length = 0;
  step(180);
  assert.equal(events.length, 0);
  assert.ok(market.snapshot().nearby >= 6);
}
const hits = id => events.filter(e => e.id === id);
fresh();
step(240, { throttle: 1 });
assert.ok(hits('smash').some(hit => hit.source === 'truck') && hits('chain').length >= 3);
assert.ok(market.snapshot().combo >= 6 && physics.speedKmh > 20);
fresh();
assert.ok(player.exitVehicle());
step(220, { walk: true });
assert.ok(hits('smash').some(hit => hit.source === 'foot'), 'courier kicked a dish with native movement');
fresh();
assert.ok(player.exitVehicle()); step(1, { bell: true }); step(1);
assert.ok(hits('bell')[0].count >= 3 && !hits('bell')[0].charged);
console.log('PASS truck and on-foot strikes, chain reaction, on-foot bell');

function flight(feast) {
  fresh();
  // Inspect the real charge transition during the same wind-up. Adding a
  // separate throw here would shift the carousel phase for later volleys.
  step(59, { feast, bell: true });
  assert.ok(market.snapshot().gathered>=3 && !market.snapshot().charged);
  step(1, { feast, bell: true });
  assert.ok(market.snapshot().charged);
  step(80, { feast, bell: true });
  const held = market.snapshot();
  assert.ok(held.held && held.charge === 1 && held.gathered >= 6);
  market.update(0, true);
  assert.deepEqual(market.snapshot(), held, 'render cannot tick physics or score');
  const milk = market.group.getObjectByName('야식 · 바나나우유');
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), q0 = new THREE.Quaternion();
  milk.getMatrixAt(0, m); q0.setFromRotationMatrix(m);
  step(12, { feast });
  milk.getMatrixAt(0, m); q.setFromRotationMatrix(m);
  assert.ok(q.angleTo(q0) > .3, 'native launch spins around the body');
  step(72, { feast });
  milk.getMatrixAt(0, m);
  // The first batch contains all three harbor bottles. A low one can collide
  // with the truck during a spin, so sample the top of the whole volley.
  let height = 0;
  for (let i = 0; i < 3; i++) {
    milk.getMatrixAt(i, m);
    height = Math.max(height, new THREE.Vector3(0, menu[0].size.y / 2, 0).applyMatrix4(m).y - physics.position.y);
  }
  assert.ok(height > 5, 'launch clears truck roof');
  assert.equal(hits('bell').length, 1);
  assert.ok(hits('bell')[0].charged && hits('bell')[0].count >= 6);
  return { count: hits('bell')[0].count, height };
}
const ordinary = flight(false), feast = flight(true);
assert.ok(feast.count > ordinary.count && feast.height > ordinary.height + 1);
step(440);
assert.equal(market.snapshot().combo, 0);
assert.ok(market.snapshot().best >= feast.count);
fresh(); step(130, { bell: true }); market.cancel(); step(40);
assert.ok(!market.snapshot().held && hits('bell').length === 0, 'suspension cancels pending release');
console.log('PASS native gather, rotation, optional Feast, release cancellation and combo expiration', { ordinary, feast });

function volley(style) {
  fresh();
  step(140,{bell:true,style});step(1,{style});
  assert.equal(hits('bell')[0].style,style);
  // Play another track after launch. An airborne dish retains its recipe.
  step(153);
  const milk=market.group.getObjectByName('야식 · 바나나우유');
  const m=new THREE.Matrix4(), p=new THREE.Vector3();
  let high=-Infinity, far=-Infinity;
  for(let i=0;i<3;i++){
    milk.getMatrixAt(i,m);
    p.setFromMatrixPosition(m).sub(physics.position);
    high=Math.max(high,p.y);far=Math.max(far,p.dot(forward));
  }
  return {high,far};
}
const batch=Object.fromEntries(['house','tide','rush','spin'].map(id=>[id,volley(id)]));
console.log('Cassette trajectories after 1.28 seconds',batch);
assert.ok(batch.tide.high>batch.house.high+1 && batch.tide.far<batch.house.far);
assert.ok(batch.rush.far>batch.house.far+5 && batch.rush.high<batch.house.high);
assert.ok(batch.spin.far<batch.house.far*.5);

const station = Math.round(SINGERS.find(s => s.id === 'kimchi').station * (world.index.points.length - 1));
const target = world.index.points[station], next = world.index.points[station + 1];
const facing = Math.atan2(next.x - target.x, next.z - target.z);
const bypass = target.clone().add(new THREE.Vector3(2 * Math.cos(facing), 2, -2 * Math.sin(facing)));
fresh();
physics.place(bypass, facing);
step(180);
assert.equal(events.length, 0, 'clear lane beside the onggi');
step(2, { bell: true }); step(16);
assert.equal(hits('ferment').length, 1);
assert.equal(hits('pop').length, 0, 'pressure builds before first relay');
const jarMesh = market.group.getObjectByName('야식 · 김치');
const lidMesh = market.group.getObjectByName('야식 · 김칫독 뚜껑');
const bodyTransform = new THREE.Matrix4(), lidTransform = new THREE.Matrix4();
jarMesh.getMatrixAt(4, bodyTransform); lidMesh.getMatrixAt(4, lidTransform);
assert.ok(jarMesh.visible && !bodyTransform.equals(lidTransform), 'the lid lifts independently');
step(240, { reduced: true });
assert.equal(hits('pop').length, jars.length - 1);
assert.equal(market.snapshot().combo, 9);
assert.deepEqual(hits('pop').map(p => p.index), [1, 2, 3, 4, 5, 6, 7, 8]);
physics.place(world.spawn.position, world.spawn.heading);
step(600);
assert.ok(market.snapshot().recovered >= 9, 'abandoned airborne and settled food returned');
console.log('PASS native onggi bypass, lid animation, nine-piece fermentation and abandoned dish recovery');

fresh();
step(60,{bell:true});
assert.ok(market.snapshot().charged);
step(1);
assert.ok(hits('bell')[0].charged);
console.log('PASS bell cue and charged throw agree at exactly half a second');

fresh();
step(1, { bell: true }); step(120);
const milk = market.group.getObjectByName('야식 · 바나나우유');
const original = homes[0].home.clone();
physics.place(original.clone().addScaledVector(Y, 2), world.spawn.heading);
market.reset();
milk.getMatrixAt(0, bodyTransform);
assert.ok(new THREE.Vector3().setFromMatrixPosition(bodyTransform).distanceTo(original) > 2, 'occupied home stays clear');
physics.place(world.spawn.position, world.spawn.heading); market.reset();
milk.getMatrixAt(0, bodyTransform);
assert.ok(new THREE.Vector3().setFromMatrixPosition(bodyTransform).distanceTo(original) < .001, 'unoccupied home resets');
let disposed = 0;
let shadowDisposals=0;
for(const item of [shadows.geometry,shadows.material])item.addEventListener('dispose',()=>shadowDisposals++);
for (const mesh of market.group.children.filter(m => m.isInstancedMesh)) mesh.geometry.addEventListener('dispose', () => disposed++);
market.dispose(); market.dispose();
assert.equal(disposed, 6);
assert.equal(shadowDisposals,2);
assert.equal(market.group.parent, null);
menu.forEach(d => { d.geometry.dispose(); d.lid?.dispose(); });
world.dispose();
console.log('PASS occupied-home safety and idempotent disposal');
