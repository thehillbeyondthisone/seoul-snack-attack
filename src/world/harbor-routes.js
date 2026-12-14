// Bounded route-choice prototype inside the existing authored harbor footprint.
// Coordinates are game design, not a reconstruction of a real Korean town.
import * as THREE from 'three';
import { harborPath, harborHeightAt } from './harbor-layout.js';

const coast = harborPath();
const height = z => (z + 80) * 3 / 80;
function lane(id, name, width, targetKmh, start, end, controls) {
  const curve = new THREE.CatmullRomCurve3(
    controls.map(([x, z]) => new THREE.Vector3(x, height(z), z)), false, 'centripetal',
  );
  return { id, name, width, targetKmh, start, end,
    points: curve.getSpacedPoints(Math.ceil(curve.getLength() / 1.5)).map(p => [p.x, p.z, harborHeightAt(p.x,p.z)]) };
}

export const HARBOR_LANES = [
  lane('terrace-climb', 'Terrace climb', 8, 40, 0, 176,
    [[-40,-80],[-45,-62],[-57,-33],[-60,0],[-57,33],[-45,62],[-40,80]]),
  lane('market-cut', 'Market cut', 6.5, 30, 40, 136,
    [[40,-80],[53,-53],[38,-25],[35,0],[38,25],[53,53],[40,80]]),
];
export const HARBOR_JUNCTIONS = [...new Set(HARBOR_LANES.flatMap(l => [l.start, l.end]))]
  .map(i => ({ index: i, point: coast[i], radius: 10 }));

/** An open strip. The pilot ribbon deliberately closes its path, so it cannot
 * be used here: that would create an invisible road across each lane's ends. */
export function harborLaneGeometry(points, width, lift = .055, offset = 0) {
  const positions = [], uvs = [], indices = [];
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    for (const side of [-1, 1]) {
      const edge = offset + width / 2 * side;
      const x = p[0] - dz / length * edge;
      const z = p[1] + dx / length * edge;
      positions.push(x, p[2] + lift, z); uvs.push(x / 3, z / 3);
    }
    if (i < points.length - 1) {
      const j = i * 2; indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices); g.computeVertexNormals(); return g;
}

export function harborJunctionAt(x, z) {
  return HARBOR_JUNCTIONS.find(j => Math.hypot(x - j.point[0], z - j.point[1]) < j.radius);
}

export function harborJunctionGeometry(j) {
  const g = new THREE.CircleGeometry(j.radius,32).rotateX(-Math.PI/2).translate(j.point[0],0,j.point[1]);
  const v = g.attributes.position;
  for (let i=0;i<v.count;i++) v.setY(i,harborHeightAt(v.getX(i),v.getZ(i))+.052);
  g.computeVertexNormals(); return g;
}

/** Remove pavement/kerb triangles across a junction, including its margin.
 * Lowering only the top edge leaves a capsule/vehicle barrier underneath. */
export function openHarborJunctions(g, path) {
  const kept = [], index = g.index.array;
  for (let i = 0; i < path.length; i++) {
    const next = (i + 1) % path.length;
    if (harborJunctionAt(path[i][0], path[i][1]) || harborJunctionAt(path[next][0], path[next][1])) continue;
    kept.push(...index.slice(i * 6, i * 6 + 6));
  }
  g.setIndex(kept); g.computeVertexNormals(); return g;
}

export function harborRoutesHeightAt(x, z, terrainClearance = 0) {
  let y = harborHeightAt(x, z), nearest = null;
  for (const lane of HARBOR_LANES) for (let i = 1; i < lane.points.length; i++) {
    const a = lane.points[i - 1], b = lane.points[i], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
    const d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
    if (!nearest || d < nearest.d) nearest = { d, half: lane.width / 2, y: a[2] + (b[2] - a[2]) * t };
  }
  const w = THREE.MathUtils.clamp((nearest.half + 5 - nearest.d) / 4, 0, 1);
  // The coarse terrain grid must stay below the fine curved road mesh.
  // Otherwise interpolation across a change in grade draws terrain slivers.
  const bench = terrainClearance * THREE.MathUtils.clamp((nearest.half + 2 - nearest.d) / 1.25,0,1);
  return THREE.MathUtils.lerp(y, nearest.y, w) - bench;
}

export function harborRoutesGraph() {
  const nodes = coast.map(([x,z,y], i) => ({ id: `harbor-${i}`, position: [x,y+.05,z], district: 0 }));
  const edges = nodes.map((n,i) => ({ id: `coast-${i}`, a: n.id, b: nodes[(i+1)%nodes.length].id,
    width: 12, kind: 'street', district: 0, route: 'coast' }));
  for (const lane of HARBOR_LANES) {
    const ids = lane.points.map(([x,z,y],i) => {
      if (i === 0) return `harbor-${lane.start}`;
      if (i === lane.points.length - 1) return `harbor-${lane.end}`;
      const id = `${lane.id}-${i}`; nodes.push({ id, position: [x,y+.055,z], district: 0 }); return id;
    });
    for (let i = 1; i < ids.length; i++) edges.push({ id: `${lane.id}-edge-${i}`, a: ids[i-1], b: ids[i],
      width: lane.width, kind: 'street', district: 0, route: lane.id });
  }
  return { nodes, edges };
}
