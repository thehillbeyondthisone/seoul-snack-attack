// Authored comparison ground for the actual truck: level acceleration and
// braking, rolling bumps, a loose shoulder and rough grass. No geodata claim.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { ribbonGeometry, routeIndex } from './geodata-study.js';
import { studySurface } from '../vehicle/rural-profile.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (v) => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };
export function handlingGroundHeight(x, z) {
  const envelope = smooth((z - 125) / 18) * (1 - smooth((z - 222) / 18));
  const bumps = .13 * Math.sin((z - 125) * Math.PI * 2 / 10) * envelope;
  const offroad = smooth((Math.abs(x) - 10) / 8);
  const rough = offroad * (.045 * Math.sin(z * 1.1) * Math.cos(x * .65) + .075 * Math.sin(z * .35 + x * .2));
  return bumps + rough;
}

export function createRuralHandlingCourse() {
  const group = new THREE.Group(), positions = [], colors = [], indices = [];
  const width = 100, length = 520, cols = width + 1, rows = length + 1;
  const palette = { asphalt: new THREE.Color('#394348'), gravel: new THREE.Color('#aa9874'), grass: new THREE.Color('#81956a') };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = i - width / 2, z = j - 20, surface = studySurface(Math.abs(x)), c = palette[surface.id];
    positions.push(x, handlingGroundHeight(x, z), z); colors.push(c.r, c.g, c.b);
    if (i && j) { const k = j * cols + i; indices.push(k - cols - 1, k - 1, k - cols, k - cols, k - 1, k); }
  }
  const ground = new THREE.BufferGeometry();
  ground.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  ground.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); ground.setIndex(indices); ground.computeVertexNormals();
  group.add(new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));
  const route = { id: 'suspension', label: 'Suspension and grip course', lengthM: 480, testWidthM: 14,
    points: Array.from({ length: 241 }, (_, i) => [0, handlingGroundHeight(0, i * 2), i * 2]) };
  const index = routeIndex(route);
  for (const x of [-6.6, 6.6]) group.add(new THREE.Mesh(ribbonGeometry(index.points, x - .08, x + .08, .025), new THREE.MeshStandardMaterial({ color: '#e4ddbd' })));
  // Low marker posts delimit the rolling-bump section without blocking exits.
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(.1, .1, 1.4, 6), new THREE.MeshStandardMaterial({ color: '#eab963' }), 4);
  const matrix = new THREE.Matrix4(); let k = 0;
  for (const x of [-10, 10]) for (const z of [125, 240]) posts.setMatrixAt(k++, matrix.makeTranslation(x, .7, z));
  group.add(posts);
  const collision = ground.clone(); collision.deleteAttribute('color'); collision.deleteAttribute('normal');
  const bvh = new MeshBVH(collision), ray = new THREE.Ray();
  return {
    group, route, index, collision, killY: -30,
    spawn: { position: new THREE.Vector3(0, 2.8, 10), heading: 0 },
    surfaceAt(point) { return studySurface(Math.abs(point.x)); },
    raycast(origin, direction, far = 100) { ray.origin.copy(origin); ray.direction.copy(direction); return bvh.raycastFirst(ray, THREE.DoubleSide, 0, far); },
    findGround(x, z) { return this.raycast(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0), 50); },
    getSafeReset(point) { const z = clamp(point.z, 10, 470); return { position: new THREE.Vector3(0, handlingGroundHeight(0, z) + 2.8, z), heading: 0 }; },
    dispose() { collision.dispose(); group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); },
  };
}
