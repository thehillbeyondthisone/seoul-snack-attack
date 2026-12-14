// Isolated OSM/DSM study geometry. Rendered surfaces and one global collision
// BVH share vertices. This does not register or replace a game world.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { studySurface } from '../vehicle/rural-profile.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export function terrainSampler(data) {
  const t = data.terrain, k = Math.PI / 180 * 6371008.8, kx = k * Math.cos(data.origin[1] * Math.PI / 180);
  return (x, z) => {
    const fx = clamp((data.origin[0] + x / kx - t.west) / t.lonStep, 0, t.width - 1.000001);
    const fy = clamp((t.north - data.origin[1] + z / k) / t.latStep, 0, t.height - 1.000001);
    const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const h = (xx, yy) => t.heights[yy * t.width + xx];
    return (h(ix, iy) * (1 - tx) + h(ix + 1, iy) * tx) * (1 - ty) + (h(ix, iy + 1) * (1 - tx) + h(ix + 1, iy + 1) * tx) * ty;
  };
}
export function routeIndex(route) {
  const points = route.points.map((p) => new THREE.Vector3(...p)), buckets = new Map(), cell = 64;
  const key = (x, z) => `${x},${z}`;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    for (let x = Math.floor((Math.min(a.x, b.x) - 48) / cell); x <= Math.floor((Math.max(a.x, b.x) + 48) / cell); x++) {
      for (let z = Math.floor((Math.min(a.z, b.z) - 48) / cell); z <= Math.floor((Math.max(a.z, b.z) + 48) / cell); z++) {
        const k = key(x, z); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(i);
      }
    }
  }
  function nearest(x, z, full = false) {
    const candidates = full ? points.slice(1).map((_, i) => i) : buckets.get(key(Math.floor(x / cell), Math.floor(z / cell))) ?? [];
    let best = { distance: Infinity };
    for (const i of candidates) {
      const a = points[i], b = points[i + 1], dx = b.x - a.x, dz = b.z - a.z;
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
      const px = a.x + dx * t, pz = a.z + dz * t, distance = Math.hypot(x - px, z - pz);
      if (distance < best.distance) best = { distance, x: px, z: pz, y: a.y + (b.y - a.y) * t, heading: Math.atan2(dx, dz), index: i, t };
    }
    return best;
  }
  return { points, nearest };
}
export function ribbonGeometry(points, left, right, lift = 0) {
  const positions = [], indices = [], uvs = []; let distance = 0;
  const closed = points[0].distanceToSquared(points.at(-1)) < 1e-10;
  for (let i = 0; i < points.length; i++) {
    const a = points[i === 0 && closed ? points.length - 2 : Math.max(0, i - 1)], b = points[i === points.length - 1 && closed ? 1 : Math.min(points.length - 1, i + 1)], p = points[i];
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz), nx = -dz / len, nz = dx / len;
    if (i) distance += p.distanceTo(points[i - 1]);
    for (const offset of [left, right]) { positions.push(p.x + nx * offset, p.y + (typeof lift === 'function' ? lift(offset) : lift), p.z + nz * offset); uvs.push(offset, distance); }
    if (i) { const j = i * 2; indices.push(j - 2, j - 1, j, j - 1, j + 1, j); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(indices); g.computeVertexNormals();
  return g;
}
export function createGeodataStudyWorld(data, { terrainCell = 12, roadOnly = false } = {}) {
  const route = data.routes.find((r) => r.playable);
  if (!route || route.testWidthM < 12) throw new Error('No reviewed study road');
  const index = routeIndex(route), sample = terrainSampler(data), group = new THREE.Group(), geometries = [];
  const half = route.testWidthM / 2, road = ribbonGeometry(index.points, -half, half);
  const shoulder = ribbonGeometry(index.points, -half - 3, half + 3, -.08);
  function mesh(g, options) {
    const material = new THREE.MeshStandardMaterial({ roughness: .96, side: THREE.DoubleSide, ...options });
    const m = new THREE.Mesh(g, material); group.add(m); return m;
  }
  if (!roadOnly) {
    const cols = Math.ceil(data.extent.width / terrainCell) + 1, rows = Math.ceil(data.extent.depth / terrainCell) + 1;
    const positions = new Float32Array(cols * rows * 3), colors = new Float32Array(cols * rows * 3), triangles = [];
    const low = new THREE.Color('#a5b78f'), high = new THREE.Color('#405c45'), water = new THREE.Color('#467d91'), color = new THREE.Color();
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = (i / (cols - 1) - .5) * data.extent.width, z = (j / (rows - 1) - .5) * data.extent.depth;
      const original = sample(x, z), near = index.nearest(x, z), inner = half + terrainCell * 1.5;
      const blend = 1 - clamp((near.distance - inner) / 20, 0, 1), smooth = blend * blend * (3 - 2 * blend);
      // A broad road bench removes canopy and cliff artefacts. Outside this
      // corridor the actual DSM remains unchanged, at 1:1 horizontal scale.
      const y = smooth > 0 ? original + (near.y - .45 - original) * smooth : original;
      const at = (j * cols + i) * 3; positions.set([x, y, z], at);
      color.copy(Math.abs(original - 24.5) < .02 ? water : low).lerp(high, clamp((original - 30) / 450, 0, .85));
      colors.set([color.r, color.g, color.b], at);
      if (i && j) { const c = j * cols + i; triangles.push(c - cols - 1, c - 1, c - cols, c - cols, c - 1, c); }
    }
    const ground = new THREE.BufferGeometry(); ground.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    ground.setAttribute('color', new THREE.BufferAttribute(colors, 3)); ground.setIndex(triangles); ground.computeVertexNormals();
    mesh(ground, { vertexColors: true }); geometries.push(ground);
    mesh(shoulder, { color: '#aaa184' });
    // Blend the shoulder into the lowered terrain bench instead of leaving
    // a 37 cm ledge just where the player tries the grass.
    for (const side of [-1, 1]) {
      const ends = [side * (half + 3), side * (half + 18)].sort((a, b) => a - b);
      const verge = ribbonGeometry(index.points, ...ends, (offset) => -.08 - .37 * (Math.abs(offset) - half - 3) / 15);
      mesh(verge, { color: '#91a17b' }); geometries.push(verge);
    }
  }
  mesh(road, { color: '#394348' }); geometries.push(road, shoulder);
  if (!roadOnly) {
    mesh(ribbonGeometry(index.points, -.10, .10, .012), { color: '#eac568' });
    for (const side of [-1, 1]) mesh(ribbonGeometry(index.points, side * (half - .35) - .06, side * (half - .35) + .06, .014), { color: '#e2dfc8' });
    // End markers identify a clipped test strip, not a completed road loop.
    for (const p of [index.points[0], index.points.at(-1)]) {
      const marker = new THREE.Mesh(new THREE.ConeGeometry(1.2, 4, 6), new THREE.MeshStandardMaterial({ color: '#edb257' }));
      marker.position.copy(p).add(new THREE.Vector3(half + 2, 2, 0)); group.add(marker);
    }
  }
  const collisionParts = geometries.map((g) => {
    const flat = g.toNonIndexed(); for (const name of Object.keys(flat.attributes)) if (name !== 'position') flat.deleteAttribute(name); return flat;
  });
  const collision = mergeGeometries(collisionParts), bvh = new MeshBVH(collision), ray = new THREE.Ray();
  for (const g of collisionParts) g.dispose();
  const world = {
    group, route, index, road, collision, killY: -100,
    surfaceAt(point) { return studySurface(index.nearest(point.x, point.z).distance); },
    raycast(origin, dir, far = 100) { ray.origin.copy(origin); ray.direction.copy(dir); return bvh.raycastFirst(ray, THREE.DoubleSide, 0, far); },
    findGround(x, z) { return this.raycast(new THREE.Vector3(x, data.terrain.max + 100, z), new THREE.Vector3(0, -1, 0), data.terrain.max + 300); },
    getSafeReset(position) {
      const q = index.nearest(position.x, position.z, true);
      // Keep resets away from the clipped ends.
      const i = clamp(q.index, 8, index.points.length - 10), p = index.points[i], b = index.points[i + 1];
      return { position: new THREE.Vector3(p.x, p.y + 2.5, p.z), heading: Math.atan2(b.x - p.x, b.z - p.z) };
    },
    dispose() { collision.dispose(); group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); },
  };
  const p = index.points[8], b = index.points[9]; world.spawn = { position: p.clone().add(new THREE.Vector3(0, 2.5, 0)), heading: Math.atan2(b.x - p.x, b.z - p.z) };
  return world;
}
