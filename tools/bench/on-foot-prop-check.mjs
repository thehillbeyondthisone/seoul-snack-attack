import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { PlayerCharacter } from '../../src/character/controller.js';
import { PropWorld } from '../../src/physics/prop-world.js';
import { Input } from '../../src/core/input.js';

globalThis.document = {
  createElement: () => ({ style: {}, textContent: '' }),
  body: { appendChild() {}, classList: { contains: () => false } },
};
const geometry = new THREE.BoxGeometry(40, .2, 40).translate(0, -.1, 0);
const bvh = new MeshBVH(geometry), ray = new THREE.Ray(), matrix = new THREE.Matrix4();
const world = {
  bvh, grid: { count: 1, matrices: [matrix], inverses: [matrix],
    cellBounds: [new THREE.Box3(new THREE.Vector3(-20, -1, -20), new THREE.Vector3(20, 4, 20))] },
  raycast(origin, direction, far = 100) { return bvh.raycastFirst(ray.set(origin, direction), THREE.DoubleSide, 0, far); },
  findGround(x, z) { return this.raycast(new THREE.Vector3(x, 4, z), new THREE.Vector3(0, -1, 0), 8); },
};
const physics = { meshPosition: new THREE.Vector3(-10, .8, 0), quaternion: new THREE.Quaternion(),
  velocity: new THREE.Vector3(), speedKmh: 0 };
const props = new PropWorld({ world, autoReturn: false });
const handle = props.add({ position: new THREE.Vector3(0, 0, 1), size: new THREE.Vector3(.6, .6, .6), mass: 4 });
const player = new PlayerCharacter({ scene: new THREE.Scene(), city: world, phys: physics,
  getVehicleDef: () => ({ collisionHalf: { x: .8, y: .7, z: 1.2 } }), propHandling: true });
player.propFacade = props;
player._setMode('onFoot');player.state = 'idle';player.grounded = true;
const actions = [];
player.onPlayAction = (name, detail) => actions.push({ name, ...detail });
const input = Object.assign(Object.create(Input.prototype), {
  edge: new Set(), gamepadEdge: new Set(), consumedActions: new Set(),
  touch: { pressed: () => false }, moveAxes: () => ({ x: 0, y: 0 }), held: () => false,
});
const direction = new THREE.Vector3(0, 0, 1);
function edge(key) { input.edge.clear();input.gamepadEdge.clear();input.consumedActions.clear();input.edge.add(key); }
function tick() { player.updateFixed(1 / 120, input, direction); }
assert.equal(player.stunt, false);
assert.equal(player.propHandling, true);
edge('KeyH');
for (let i = 0; i < 8; i++) tick();
assert.equal(player.heldProp, handle);
assert.equal(props.heldHandle, handle);
assert.equal(actions.filter(a => a.name === 'grab').length, 1, 'held key grabs once across subframes');
assert.equal(actions.filter(a => a.name === 'throw').length, 0);
player.updateVisual(1 / 60);
assert.match(player.prompt.textContent, /THROW/);
edge('KeyH'); tick();
assert.equal(player.heldProp, null);
assert.equal(props.heldHandle, null);
assert.ok(props.getPose(handle).speed > 5, 'throw delivers a real native-body impulse');
assert.equal(actions.filter(a => a.name === 'throw').length, 1);
edge('KeyQ');tick();
assert.equal(player.isStunting, false);
assert.notEqual(player.state, 'dive', 'prop handling does not enable dive');
physics.speedKmh = 40;player.mode = 'driving';
assert.equal(player.bailVehicle(), false, 'prop handling does not enable moving bailout');
assert.equal(player.exitVehicle(), false, 'ordinary slow-exit limit still applies');
console.log('PASS prop-only capability enables native grab/throw without enabling stunt dive/bailout');

physics.speedKmh = 0;physics.meshPosition.set(-2, .8, 0);
player.mode = 'onFoot';player.position.set(0, 0, 0);player.velocity.set(0, 0, 0);player.heading = 0;
// Restore the same native body only for the next independent transition case.
const body = props.bodies.get(handle);body.position.set(0, .3, 1);body.velocity.set(0, 0, 0);
edge('KeyH');tick();
assert.equal(player.heldProp, handle);
assert.ok(player.beginEnterVehicle(), 'nearby parked truck accepts native entry');
assert.equal(player.mode, 'entering');
assert.equal(player.heldProp, null, 'entering immediately drops the courier handle');
assert.equal(props.heldHandle, null, 'entering releases native body ownership');
assert.ok(body.velocity.length() < 2, 'entry drops rather than throws the crate');
input.edge.clear();input.consumedActions.clear();
for (let i = 0; i < 200 && !player.isDriving; i++) tick();
assert.equal(player.isDriving, true);
assert.equal(props.getPose(handle) != null, true, 'entry keeps toy body in the scene');
console.log('PASS carrying → native vehicle entry releases held prop safely and completes entry');

const normal = new PlayerCharacter({ scene: new THREE.Scene(), city: world, phys: physics,
  getVehicleDef: () => ({ collisionHalf: { x: .8, y: .7, z: 1.2 } }) });
normal.propFacade = props;normal._setMode('onFoot');normal.position.set(0, 0, 0);normal.grounded = true;
edge('KeyH');normal.updateFixed(1 / 120, input, direction);
assert.equal(normal.propHandling, false);
assert.equal(normal.heldProp, null, 'normal profile remains unable to grab');
geometry.dispose();
console.log('PASS default normal controller behavior remains isolated');
