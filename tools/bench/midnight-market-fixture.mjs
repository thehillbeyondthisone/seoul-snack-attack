// Real assets via the Three loader without a web server. Keep URL remapping
// inside the bench process so the runtime uses its normal loading manager.
import fs from 'node:fs';
import * as THREE from 'three';
import { createMokpoWorld } from '../../src/world/mokpo-study.js';
import { getVehicle } from '../../src/game/data/vehicles.js';
import { VehiclePhysics } from '../../src/vehicle/physics.js';
import { midnightParams, MidnightControls } from '../../src/midnight/handling.js';
import { PlayerCharacter } from '../../src/character/controller.js';
import { createMarket } from '../../src/midnight/market.js';
import { bathColliders } from '../../src/midnight/sauna-site.js';
import { galchiSite,galchiColliders } from '../../src/midnight/galchi-site.js';

globalThis.ProgressEvent ??= class {};
globalThis.document = { createElement: () => ({ style: {} }), body: { appendChild() {}, classList: { contains: () => false } } };
globalThis.localStorage = { getItem() { throw Error('save read'); }, setItem() { throw Error('save write'); } };
const manager = THREE.DefaultLoadingManager;
const bytes = url => fs.readFileSync('public/' + url.replace(/^\//, ''));
manager.setURLModifier(url => 'data:model/gltf-binary;base64,' + bytes(url).toString('base64'));
const originalFetch = globalThis.fetch;
globalThis.fetch = (url, ...args) => typeof url === 'string' && url.endsWith('.json')
  ? Promise.resolve(new Response(bytes(url))) : originalFetch(url, ...args);
const read = url => JSON.parse(bytes(url));
export const DT = 1 / 120;

export async function marketFixture({ apronBlend = 10, makeTiger, spa = false } = {}) {
  const data = read('data/mokpo-study.json');
  const metadata = Object.fromEntries(data.placements.map(p => [p.id, read('assets/world/' + p.id + '.json')]));
  const world = createMokpoWorld(data, { metadata, apronBlend,
    extraCollision:[...galchiColliders(galchiSite(data.route.points)),...(spa?bathColliders():[])] });
  const scene = new THREE.Scene(), def = getVehicle('pocha'), rig = read('assets/vehicles/pocha.json');
  const physics = new VehiclePhysics(world), drive = new MidnightControls();
  Object.assign(physics.params, midnightParams(def));
  physics.attach({ wheelRadius: rig.wheelRadius, wheels: Object.fromEntries(Object.entries(rig.wheels).map(
    ([id, w]) => [id, { localPos: new THREE.Vector3(...w.hub), radius: w.radius }])) });
  const player = new PlayerCharacter({ scene, city: world, phys: physics, getVehicleDef: () => def, gameplayProfile: 'stunt' });
  physics.place(world.spawn.position, world.spawn.heading);
  const shared = { world, physics, scene, player, manager, baseUrl: '/' };
  const events = [];
  const tiger=makeTiger?.(shared);
  const market = await createMarket({ ...shared,tiger, onEvent: (id, d) => events.push({ id, ...d }) });
  return { ...shared, drive, market,tiger, rig, events };
}
