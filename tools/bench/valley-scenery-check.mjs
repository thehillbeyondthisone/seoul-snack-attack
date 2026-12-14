// Placement, source-bank evidence and physical clearance for the live valley.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRuralValleyWorld } from '../../src/world/rural-valley.js';
import { terrainSampler } from '../../src/world/geodata-study.js';
import { generateValleySceneryLayout, valleySceneryCollision, VALLEY_SCENERY_ASSETS, VALLEY_SCENERY_LIMITS } from '../../src/world/rural-valley-scenery.js';

const data = JSON.parse(fs.readFileSync('public/data/yangpyeong-valley.json'));
const buildingMetadata = Object.fromEntries([...new Set(data.valley.placements.map(p => p.id))].map(id => [id, JSON.parse(fs.readFileSync(`public/assets/world/${id}.json`))]));
const world = createRuralValleyWorld(data, { metadata: buildingMetadata, scenery: false });
const options = { heightAt: world.benchHeight, groundAt: (x, z) => world.findGround(x, z), entrances: world.entrances };
const layout = generateValleySceneryLayout(data, options), again = generateValleySceneryLayout(data, options), sample = terrainSampler(data);
assert.deepEqual(layout, again, 'repeatable scene; no runtime random scatter');
assert.ok(layout.counts.forest >= 300 && layout.counts.forest <= VALLEY_SCENERY_LIMITS.pines, 'bounded natural pine clusters');
assert.ok(layout.counts.bankRock >= 8 && layout.counts.bankRock <= VALLEY_SCENERY_LIMITS.bankRocks, 'rocks derive from source banks');
assert.ok(layout.counts.bankReed >= 20 && layout.counts.bankReed <= VALLEY_SCENERY_LIMITS.reeds, 'bounded reed tufts');
assert.equal(layout.counts.roadsideStop, 1); assert.equal(layout.counts.shopProps, 3);
assert.deepEqual([...new Set(layout.records.filter(p => p.asset !== 'bank-reeds').map(p => p.asset))].sort(), Object.values(VALLEY_SCENERY_ASSETS).sort(), 'every authored asset participates in exported-envelope clearance checks');
assert.deepEqual(layout.records.filter(p => p.category === 'shopProps').map(p => p.districtId).sort(), world.districts.map(d => d.id).sort());
let minRoadMargin = Infinity, minDoorMargin = Infinity, maxGroundError = 0;
for (const p of layout.records) {
  const q = world.index.nearest(p.x, p.z, true), margin = q.distance - p.radius - 7;
  minRoadMargin = Math.min(minRoadMargin, margin); assert.ok(margin > 10, `${p.id} leaves the through road and its shoulders open`);
  if (p.category === 'forest') assert.ok(q.distance - p.radius > 60, 'canopy and trunks stay well away from the driving line');
  for (const e of world.entrances) { const doorMargin = Math.hypot(p.x - e.position[0], p.z - e.position[2]) - p.radius; minDoorMargin = Math.min(minDoorMargin, doorMargin); assert.ok(doorMargin > 8, `${p.id} preserves entrance approach`); }
  const h = world.findGround(p.x, p.z); assert.ok(h && h.face.normal.y > .64, `${p.id} has actual rendered ground support`);
  const groundError = h.point.y - p.y; maxGroundError = Math.max(maxGroundError, groundError);
  assert.ok(groundError > -.02 && groundError < 1.8, `${p.id} has no floating ground origin or roof placement`);
  if (p.sourceBank) {
    const b = p.sourceBank; assert.ok(Math.abs(sample(...b.water) - layout.sourceWaterHeightM) < .021, 'source plateau water evidence');
    assert.ok(sample(...b.land) > 25.4, 'source dry-bank evidence');
    assert.ok(Math.abs(world.benchHeight(p.x, p.z) - sample(p.x, p.z)) < 1.81, 'bank art does not invent a shoreline across a road terrain edit');
  }
}

const metadata = {};
for (const id of Object.values(VALLEY_SCENERY_ASSETS)) {
  const path = `public/assets/world/${id}`, bytes = fs.readFileSync(`${path}.glb`);
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF', `${id} valid GLB header`); assert.equal(bytes.readUInt32LE(4), 2);
  const model = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)).trim());
  assert.ok(model.meshes?.length > 0 && model.materials?.length > 0, `${id} authored geometry and materials`);
  assert.ok(bytes.length < 2_000_000, `${id} is a bounded scenery asset`);
  assert.equal(model.scenes?.length, 1, `${id} exports its selected model, not the full Blender session`);
  metadata[id] = JSON.parse(fs.readFileSync(`${path}.json`)); assert.equal(metadata[id].id, id);
  assert.ok(metadata[id].bounds?.length === 2, `${id} exports Y-up bounds`);
  const actualBounds = new THREE.Box3(); let triangles = 0;
  function inspectNode(i, parent = new THREE.Matrix4()) {
    const node = model.nodes[i], matrix = node.matrix ? new THREE.Matrix4().fromArray(node.matrix) : new THREE.Matrix4().compose(new THREE.Vector3(...(node.translation ?? [0, 0, 0])), new THREE.Quaternion(...(node.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(node.scale ?? [1, 1, 1]))), transform = parent.clone().multiply(matrix);
    if (node.mesh !== undefined) for (const primitive of model.meshes[node.mesh].primitives) {
      const positions = model.accessors[primitive.attributes.POSITION]; actualBounds.union(new THREE.Box3(new THREE.Vector3(...positions.min), new THREE.Vector3(...positions.max)).applyMatrix4(transform));
      triangles += model.accessors[primitive.indices ?? primitive.attributes.POSITION].count / 3;
    }
    for (const child of node.children ?? []) inspectNode(child, transform);
  }
  for (const node of model.scenes[model.scene ?? 0].nodes ?? []) inspectNode(node);
  assert.ok(actualBounds.min.distanceTo(new THREE.Vector3(...metadata[id].bounds[0])) < .035 && actualBounds.max.distanceTo(new THREE.Vector3(...metadata[id].bounds[1])) < .035, `${id} GLB and Y-up metadata describe the same selected model`);
  assert.ok(triangles < 12000, `${id} source mesh has bounded triangle cost`);
  const preview = fs.readFileSync(`tools/blender/previews/${id}.png`); assert.equal(preview.toString('hex', 0, 8), '89504e470d0a1a0a', `${id} required PNG preview`);
}
// Radius envelopes conservatively contain all authored asset corners, including
// rotations. This keeps the clearance contract tied to exported geometry.
for (const p of layout.records.filter(p => p.asset !== 'bank-reeds')) {
  const bounds = metadata[p.asset].bounds, radius = Math.max(...bounds.flatMap(b => [Math.hypot(b[0], bounds[0][2]), Math.hypot(b[0], bounds[1][2])])) * p.scale;
  assert.ok(radius <= p.radius + .05, `${p.asset} fits its placement clearance envelope: ${radius}/${p.radius}`);
}
const parts = valleySceneryCollision(layout, metadata); assert.ok(parts.length > 10, 'countable scenery obstacles use authored simplified collision');
const flattened = [world.collision, ...parts].map(g => { const p = g.index ? g.toNonIndexed() : g.clone(); for (const key of Object.keys(p.attributes)) if (key !== 'position') p.deleteAttribute(key); return p; });
const collision = mergeGeometries(flattened), bvh = new MeshBVH(collision), ray = new THREE.Ray();
function ground(x, z) { ray.origin.set(x, data.terrain.max + 100, z); ray.direction.set(0, -1, 0); return bvh.raycastFirst(ray, THREE.DoubleSide, 0, data.terrain.max + 300); }
function unchanged(x, z, reason) { const before = world.findGround(x, z), after = ground(x, z); assert.ok(before && after && Math.abs(before.point.y - after.point.y) < .005, reason); }
const points = world.index.points, n = points.length - 1;
for (let i = 0; i < n; i++) {
  const p = points[i], a = points[(i + n - 1) % n], b = points[(i + 1) % n], heading = Math.atan2(b.x - a.x, b.z - a.z);
  for (const offset of [-6.4, 0, 6.4]) unchanged(p.x - Math.cos(heading) * offset, p.z + Math.sin(heading) * offset, 'complete 14m road remains clear in the combined BVH');
}
for (const d of world.districts) for (let j = -30; j <= 30; j++) {
  const p = points[d.index + j], a = points[d.index + j - 1], b = points[d.index + j + 1], heading = Math.atan2(b.x - a.x, b.z - a.z), centerOffset = Math.abs(j) <= 22 ? 23 * Math.cos(j / 22 * Math.PI / 2) ** 2 : 0;
  for (const bodyOffset of [-2.5, 0, 2.5]) { const offset = centerOffset * d.side + bodyOffset; unchanged(p.x - Math.cos(heading) * offset, p.z + Math.sin(heading) * offset, `${d.id} court vehicle approach and exit stay clear`); }
}
for (const e of world.entrances) for (const distance of [.8, 2, 4, 6, 8]) for (const lateral of [-.6, 0, .6]) {
  const x = e.position[0] + e.front[0] * distance - e.front[2] * lateral, z = e.position[2] + e.front[2] * distance + e.front[0] * lateral;
  unchanged(x, z, `${e.id} preserves its 1.2m on-foot approach corridor`);
}
console.log(JSON.stringify({ counts: layout.counts, sourceBanks: layout.sourceBankCount, collisionParts: parts.length, minRoadMarginM: +minRoadMargin.toFixed(2), minDoorMarginM: +minDoorMargin.toFixed(2), maxOriginEmbedM: +maxGroundError.toFixed(2) }, null, 2));
console.log('PASS deterministic bounded scenery, exported asset envelopes/previews, real source-bank placement, continuous road, court approaches and every on-foot shop entrance.');
flattened.forEach(g => g.dispose()); parts.forEach(g => g.dispose()); collision.dispose(); world.dispose();
