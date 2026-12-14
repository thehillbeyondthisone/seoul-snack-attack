// Deterministic roadside art on the existing valley. Placement owns clearance;
// scenery never changes road topology, water physics or the source DSM.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { terrainSampler, routeIndex } from './geodata-study.js';

export const VALLEY_SCENERY_ASSETS = Object.freeze({
  pine: 'valley-pine', rocks: 'valley-rocks', stop: 'valley-roadside-stop', props: 'valley-shop-props',
});
export const VALLEY_SCENERY_LIMITS = Object.freeze({ pines: 600, bankRocks: 80, inlandRocks: 48, reeds: 160, tileM: 240, visibilityM: 850 });
function random(seed) { let value = seed >>> 0; return () => { value += 0x6D2B79F5; let t = value; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function frame(d, x, z) {
  const dx = x - d.center[0], dz = z - d.center[2];
  return { along: dx * Math.sin(d.heading) + dz * Math.cos(d.heading), offset: (-dx * Math.cos(d.heading) + dz * Math.sin(d.heading)) * d.side };
}
function site(d, along, offset) { return { x: d.center[0] + Math.sin(d.heading) * along - Math.cos(d.heading) * offset * d.side, z: d.center[2] + Math.cos(d.heading) * along + Math.sin(d.heading) * offset * d.side }; }
function courtEnvelope(d, along) { return 7 + 58 * Math.max(0, 1 - (along / d.halfLength) ** 2) ** 2; }
function yawToRoad(heading, side) { return Math.atan2(Math.cos(heading) * side, -Math.sin(heading) * side); }

export function generateValleySceneryLayout(data, { heightAt = terrainSampler(data), groundAt = null, entrances = [], exclude = null } = {}) {
  const { route, districts } = data.valley, index = routeIndex(route), source = terrainSampler(data), rng = random(0x51A7E117), records = [];
  const n = index.points.length - 1, counts = {}, bounds = data.extent;
  function road(x, z) { return index.nearest(x, z, true); }
  function districtClear(x, z, radius = 0, margin = 12) {
    return districts.every(d => { const f = frame(d, x, z); return Math.abs(f.along) > d.halfLength + radius + margin || f.offset < -radius - margin || f.offset > courtEnvelope(d, f.along) + radius + margin; });
  }
  function entryClear(x, z, radius = 0) {
    return entrances.every(e => Math.hypot(x - e.position[0], z - e.position[2]) > radius + 8);
  }
  function support(x, z, radius, maxVariation, maxSlope = .8) {
    if (x < bounds.minX + radius || x > bounds.maxX - radius || z < bounds.minZ + radius || z > bounds.maxZ - radius) return null;
    const points = [[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius]], heights = [];
    for (const [dx, dz] of points) {
      const expected = heightAt(x + dx, z + dz), hit = groundAt?.(x + dx, z + dz);
      if (groundAt && (!hit || Math.abs(hit.point.y - expected) > 5 || hit.face?.normal?.y < maxSlope)) return null;
      heights.push(hit?.point.y ?? expected);
    }
    const min = Math.min(...heights), max = Math.max(...heights);
    return max - min <= maxVariation ? { center: heights[0], min, max } : null;
  }
  function add(asset, category, p, radius, options = {}) {
    const record = { id: `${category}-${counts[category] ?? 0}`, asset, category, x: p.x, y: p.y, z: p.z, angle: options.angle ?? rng() * Math.PI * 2, scale: options.scale ?? 1, radius, ...options };
    records.push(record); counts[category] = (counts[category] ?? 0) + 1; return record;
  }
  // Irregular clusters leave long views between them. No uniformly spaced
  // avenue, no canopy over the 14 m carriageway, no plants in stopping courts.
  for (let i = 8; i < n; i += 27) for (const side of [-1, 1]) {
    const p = index.points[i], a = index.points[(i + n - 1) % n], b = index.points[(i + 1) % n], heading = Math.atan2(b.x - a.x, b.z - a.z);
    const offset = 84 + rng() * 115, center = { x: p.x - Math.cos(heading) * offset * side, z: p.z + Math.sin(heading) * offset * side };
    const size = 4 + Math.floor(rng() * 5);
    for (let j = 0; j < size && (counts.forest ?? 0) < VALLEY_SCENERY_LIMITS.pines; j++) {
      const theta = rng() * Math.PI * 2, spread = 8 + rng() * 26, x = center.x + Math.cos(theta) * spread, z = center.z + Math.sin(theta) * spread;
      const scale = .68 + rng() * .52, radius = 4 * scale;
      if (source(x, z) < 36 || road(x, z).distance < 60 + radius || !districtClear(x, z, radius) || !entryClear(x, z, radius)) continue;
      if (records.some(r => r.category === 'forest' && Math.hypot(r.x - x, r.z - z) < 6)) continue;
      const h = support(x, z, 1, 1.8, .69); if (!h) continue;
      add(VALLEY_SCENERY_ASSETS.pine, 'forest', { x, y: h.center - .13, z }, radius, { scale });
    }
    if ((counts.hillsideRock ?? 0) >= VALLEY_SCENERY_LIMITS.inlandRocks || rng() > .5) continue;
    const x = center.x + 20, z = center.z - 13, scale = .7 + rng() * .3, radius = 3.5 * scale;
    if (source(x, z) < 36 || road(x, z).distance < 40 + radius || !districtClear(x, z, radius)) continue;
    const h = support(x, z, radius, 1.1, .82); if (h) add(VALLEY_SCENERY_ASSETS.rocks, 'hillsideRock', { x, y: h.min - .12, z }, radius, { scale });
  }
  // Bank candidates come only from a dry/water adjacency in the *source* DSM.
  // 24.5 m is the original flat-water proxy already used by the terrain tint.
  // This is decorative bank evidence, never a surveyed shoreline or water body.
  const t = data.terrain, k = Math.PI / 180 * 6371008.8, kx = k * Math.cos(data.origin[1] * Math.PI / 180), bankCandidates = [];
  for (let j = 1; j < t.height - 1; j += 2) for (let i = 1; i < t.width - 1; i++) {
    if (Math.abs(t.heights[j * t.width + i] - 24.5) > .02) continue;
    for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const land = t.heights[(j + dj) * t.width + i + di]; if (land < 25.4 || land > 70) continue;
      const wx = (t.west + i * t.lonStep - data.origin[0]) * kx, wz = (data.origin[1] - (t.north - j * t.latStep)) * k;
      const lx = wx + di * t.lonStep * kx, lz = wz + dj * t.latStep * k;
      let lo = 0, hi = 1; for (let step = 0; step < 12; step++) { const q = (lo + hi) / 2; if (source(wx + (lx - wx) * q, wz + (lz - wz) * q) < 24.85) lo = q; else hi = q; }
      const norm = Math.hypot(lx - wx, lz - wz), nx = (lx - wx) / norm, nz = (lz - wz) / norm, x = wx + (lx - wx) * hi + nx * 3, z = wz + (lz - wz) * hi + nz * 3;
      const q = road(x, z); if (q.distance < 38 || q.distance > 320 || !districtClear(x, z, 5) || Math.abs(heightAt(x, z) - source(x, z)) > 1.4) continue;
      if (bankCandidates.some(p => Math.hypot(p.x - x, p.z - z) < 28)) continue;
      bankCandidates.push({ x, z, nx, nz, water: [wx, wz], land: [lx, lz] });
    }
  }
  for (const bank of bankCandidates) {
    if ((counts.bankRock ?? 0) < VALLEY_SCENERY_LIMITS.bankRocks) {
      const scale = .55 + rng() * .35, radius = 3.5 * scale, h = support(bank.x, bank.z, radius, 1.5, .72);
      if (h && road(bank.x, bank.z).distance > radius + 28) add(VALLEY_SCENERY_ASSETS.rocks, 'bankRock', { x: bank.x, y: h.min - .18, z: bank.z }, radius, { scale, sourceBank: bank });
    }
    for (let j = 0; j < 3 && (counts.bankReed ?? 0) < VALLEY_SCENERY_LIMITS.reeds; j++) {
      const along = (j - 1) * 3.5 + (rng() - .5) * 2, x = bank.x - bank.nz * along + bank.nx * 2.5, z = bank.z + bank.nx * along + bank.nz * 2.5;
      const h = support(x, z, .7, 1, .65); if (!h || Math.abs(heightAt(x, z) - source(x, z)) > 1.8 || road(x, z).distance < 30) continue;
      add('bank-reeds', 'bankReed', { x, y: h.min - .08, z }, .8, { scale: .8 + rng() * .5, sourceBank: bank });
    }
  }
  // A single open-front shelter stands beyond the grass verge. Seek an actual
  // flat supported site rather than flattening another terrace into the DSM.
  const start = route.hillStartIndex + 50;
  stopSearch: for (let i = start; i < n - 55; i += 13) for (const side of [1, -1]) {
    const p = index.points[i], b = index.points[i + 1], heading = Math.atan2(b.x - p.x, b.z - p.z), x = p.x - Math.cos(heading) * 23.5 * side, z = p.z + Math.sin(heading) * 23.5 * side;
    if (!districtClear(x, z, 6, 25) || !entryClear(x, z, 6)) continue;
    const h = support(x, z, 4.5, .65, .94); if (!h) continue;
    add(VALLEY_SCENERY_ASSETS.stop, 'roadsideStop', { x, y: h.min - .05, z }, 5.8, { angle: yawToRoad(heading, side), roadIndex: i }); break stopSearch;
  }
  // One small arrangement per court sits beside the buildings, beyond the
  // parking lane and outside every authored entrance's approach corridor.
  for (const d of districts) {
    for (const along of [-43, 43, -48, 48]) {
      const p = site(d, along, 39.5), h = support(p.x, p.z, 3.8, .25, .97);
      if (!h || !entryClear(p.x, p.z, 4.5) || road(p.x, p.z).distance < 31) continue;
      add(VALLEY_SCENERY_ASSETS.props, 'shopProps', { x: p.x, y: h.min + .01, z: p.z }, 4.5, { angle: yawToRoad(d.heading, d.side), districtId: d.id, along, offset: 39.5 }); break;
    }
  }
  // Clear an explicit new driving footprint only after deterministic placement,
  // so removing a tree cannot reroll distant scenery or manufacture new art.
  const kept = exclude ? records.filter(record => !exclude(record)) : records;
  const keptCounts = exclude ? kept.reduce((result,record) => {result[record.category]=(result[record.category]??0)+1;return result;},{}) : counts;
  return { records:kept, counts:keptCounts, excludedIds:exclude?records.filter(record=>!kept.includes(record)).map(record=>record.id):[], sourceWaterHeightM: 24.5, sourceBankCount: bankCandidates.length, seed: '51a7e117', limits: VALLEY_SCENERY_LIMITS };
}

function reedGeometry() {
  const parts = [];
  for (let i = 0; i < 9; i++) {
    const angle = i * 2.399963, radius = .13 + i * .055, x = Math.cos(angle) * radius, z = Math.sin(angle) * radius, height = 1 + (i % 4) * .2;
    parts.push(new THREE.CylinderGeometry(.017, .027, height, 4).translate(x, height / 2, z));
    const blade = new THREE.BufferGeometry(); blade.setAttribute('position', new THREE.Float32BufferAttribute([x, height * .25, z, x + Math.cos(angle) * .55, height * .7, z + Math.sin(angle) * .55, x + .055, height * .65, z + .055], 3)); blade.computeVertexNormals(); parts.push(blade);
  }
  const flats = parts.map(g => { const p = g.index ? g.toNonIndexed() : g.clone(); for (const key of Object.keys(p.attributes)) if (key !== 'position' && key !== 'normal') p.deleteAttribute(key); return p; });
  const result = mergeGeometries(flats); parts.forEach(g => g.dispose()); flats.forEach(g => g.dispose()); return result;
}

// Blender may keep individual branches as separate objects. Bake their local
// transforms once and merge objects that use the same untextured material,
// before instancing, so authoring object count cannot multiply draw batches.
function batchAsset(scene) {
  const byMaterial = new Map(), group = new THREE.Group(); scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh) return;
    if (Array.isArray(o.material)) { const mesh = new THREE.Mesh(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material); group.add(mesh); return; }
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    if (!o.material.map && !o.material.normalMap && !o.material.roughnessMap && !o.material.metalnessMap) for (const name of ['uv', 'uv1', 'tangent']) g.deleteAttribute(name);
    byMaterial.get(o.material).push(g);
  });
  for (const [material, geometries] of byMaterial) {
    const first = geometries[0], compatible = geometries.every(g => !!g.index === !!first.index && Object.keys(g.attributes).sort().join() === Object.keys(first.attributes).sort().join());
    if (compatible) { const merged = mergeGeometries(geometries); if (merged) { group.add(new THREE.Mesh(merged, material)); geometries.forEach(g => g.dispose()); continue; } }
    for (const g of geometries) group.add(new THREE.Mesh(g, material));
  }
  group.updateMatrixWorld(true); return group;
}

export function valleySceneryCollision(layout, metadata) {
  const parts = [];
  for (const p of layout.records) {
    // Vegetation stays visual; the few close-up countable props and rocks use
    // authored simplified boxes in the same world BVH as the road and courier.
    if (p.category === 'forest' || p.category === 'bankReed') continue;
    const meta = metadata[p.asset]; if (!meta) throw new Error(`Missing scenery metadata: ${p.asset}`);
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.angle), new THREE.Vector3(p.scale, p.scale, p.scale));
    for (const box of meta.collision ?? []) parts.push(new THREE.BoxGeometry(...box.size).translate(...box.center).applyMatrix4(matrix));
  }
  return parts;
}

export async function loadValleyScenery(manager, data, world, { baseUrl = '', entrances = world.entrances } = {}) {
  const layout = generateValleySceneryLayout(data, { heightAt: world.benchHeight, groundAt: (x, z) => world.findGround(x, z), entrances, exclude:world.terrace?.excludesScenery });
  const ids = [...new Set(layout.records.map(p => p.asset).filter(id => id !== 'bank-reeds'))], assets = {}, metadata = {}, group = new THREE.Group(), tiles = new Map();
  group.name = 'Valley pine clusters, source river banks and roadside places';
  await Promise.all(ids.map(async id => {
    const [gltf, response] = await Promise.all([new GLTFLoader(manager).loadAsync(`${baseUrl}assets/world/${id}.glb`), fetch(`${baseUrl}assets/world/${id}.json`)]);
    if (!response.ok) throw new Error(`Valley scenery ${id}: HTTP ${response.status}`);
    metadata[id] = await response.json(); assets[id] = batchAsset(gltf.scene);
  }));
  const reeds = new THREE.Group(); reeds.add(new THREE.Mesh(reedGeometry(), new THREE.MeshStandardMaterial({ color: '#9b9662', roughness: 1, side: THREE.DoubleSide })));
  reeds.updateMatrixWorld(true); assets['bank-reeds'] = reeds;
  for (const p of layout.records) {
    const x = Math.floor(p.x / VALLEY_SCENERY_LIMITS.tileM), z = Math.floor(p.z / VALLEY_SCENERY_LIMITS.tileM), key = `${x},${z}`;
    if (!tiles.has(key)) { const tile = new THREE.Group(); tile.name = `Scenery tile ${key}`; tile.userData.center = new THREE.Vector3((x + .5) * VALLEY_SCENERY_LIMITS.tileM, 0, (z + .5) * VALLEY_SCENERY_LIMITS.tileM); tile.userData.records = []; tiles.set(key, tile); group.add(tile); }
    tiles.get(key).userData.records.push(p);
  }
  const matrix = new THREE.Matrix4(), yaw = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const tile of tiles.values()) for (const id of [...new Set(tile.userData.records.map(p => p.asset))]) {
    const placements = tile.userData.records.filter(p => p.asset === id);
    assets[id].traverse(o => {
      if (!o.isMesh) return;
      const mesh = new THREE.InstancedMesh(o.geometry, o.material, placements.length); mesh.name = `${id}/${o.name}`; mesh.castShadow = false; mesh.receiveShadow = true;
      placements.forEach((p, i) => { matrix.compose(new THREE.Vector3(p.x, p.y, p.z), yaw.setFromAxisAngle(up, p.angle), new THREE.Vector3(p.scale, p.scale, p.scale)).multiply(o.matrixWorld); mesh.setMatrixAt(i, matrix); });
      mesh.computeBoundingBox(); mesh.computeBoundingSphere(); tile.add(mesh);
    });
  }
  const parts = valleySceneryCollision(layout, metadata);
  let instanceBatches = 0, triangles = 0;
  group.traverse(o => { if (!o.isInstancedMesh) return; instanceBatches++; triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * o.count; });
  group.userData.sceneryStats = { placements: layout.records.length, tiles: tiles.size, instanceBatches, triangles };
  return {
    group, parts, layout, metadata,
    update(position, overview = false) { for (const tile of tiles.values()) tile.visible = overview || Math.hypot(position.x - tile.userData.center.x, position.z - tile.userData.center.z) < VALLEY_SCENERY_LIMITS.visibilityM; },
    dispose() { const geometries = new Set(), materials = new Set(); group.traverse(o => { if (!o.isMesh) return; geometries.add(o.geometry); for (const m of [].concat(o.material)) materials.add(m); }); geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); parts.forEach(g => g.dispose()); },
  };
}
