// Authored west-bank return on the real DSM. The east-bank OSM hillside is
// deliberately not activated: it is across the river and has tight corners.
import * as THREE from 'three';
import { terrainSampler } from './geodata-study.js';

export function routeStats(points, closed = false) {
  let lengthM = 0, maxGradePercent = 0, minRadiusM = Infinity, longestOpenM = 0, run = 0;
  const n = points.length - 1, at = (i) => points[closed ? (i + n) % n : Math.max(0, Math.min(n, i))];
  for (let i = 1; i <= n; i++) {
    const p = points[i], a = points[i - 1], d = Math.hypot(p[0] - a[0], p[2] - a[2]);
    lengthM += d; maxGradePercent = Math.max(maxGradePercent, Math.abs(p[1] - a[1]) / d * 100);
    const b = at(i - 5), c = at(i + 5);
    const ab = Math.hypot(p[0] - b[0], p[2] - b[2]), bc = Math.hypot(c[0] - p[0], c[2] - p[2]), ac = Math.hypot(c[0] - b[0], c[2] - b[2]);
    const cross = Math.abs((p[0] - b[0]) * (c[2] - b[2]) - (p[2] - b[2]) * (c[0] - b[0]));
    const radius = cross > .001 ? ab * bc * ac / (2 * cross) : Infinity;
    if (closed || (i >= 5 && i <= n - 5)) minRadiusM = Math.min(minRadiusM, radius);
    run = radius >= 180 ? run + d : 0; longestOpenM = Math.max(longestOpenM, run);
  }
  return { lengthM, maxGradePercent, minRadiusM, longestOpenM, minHeightM: Math.min(...points.map(p => p[1])), maxHeightM: Math.max(...points.map(p => p[1])) };
}

export function buildValleyLayout(data) {
  const sample = terrainSampler(data), river = data.routes.find(r => r.id === 'riverside').points;
  const first = 120, last = 600, north = new THREE.Vector3(...river[last]), south = new THREE.Vector3(...river[first]);
  const anchors = [north,
    new THREE.Vector3(-1950, 0, -2230), new THREE.Vector3(-2380, 0, -2410),
    new THREE.Vector3(-2710, 0, -2080), new THREE.Vector3(-2650, 0, -1490),
    new THREE.Vector3(-2920, 0, -920), new THREE.Vector3(-3140, 0, -300),
    new THREE.Vector3(-2860, 0, 430), new THREE.Vector3(-2460, 0, 560), south];
  // Same tangent on both sides of every join, including the real river road.
  const tangents = anchors.map((p, i) => {
    const t = i === 0 ? north.clone().sub(new THREE.Vector3(...river[last - 12]))
      : i === anchors.length - 1 ? new THREE.Vector3(...river[first + 12]).sub(south)
        : anchors[i + 1].clone().sub(anchors[i - 1]);
    t.y = 0; return t.normalize();
  });
  const handles = anchors.map((p, i) => Math.min(i ? p.distanceTo(anchors[i - 1]) : 700, i + 1 < anchors.length ? p.distanceTo(anchors[i + 1]) : 700) * .42);
  const hill = [];
  for (let i = 0; i < anchors.length - 1; i++) {
    const curve = new THREE.CubicBezierCurve3(anchors[i], anchors[i].clone().addScaledVector(tangents[i], handles[i]), anchors[i + 1].clone().addScaledVector(tangents[i + 1], -handles[i + 1]), anchors[i + 1]);
    curve.arcLengthDivisions = 1000;
    const points = curve.getSpacedPoints(Math.ceil(curve.getLength() / 5));
    hill.push(...points.slice(i ? 1 : 0).map(p => [p.x, sample(p.x, p.z), p.z]));
  }
  const raw = hill.map(p => p[1]), heights = raw.map((_, i) => {
    const a = raw.slice(Math.max(0, i - 15), i + 16); return a.reduce((s, h) => s + h, 0) / a.length;
  });
  // Preserve river heights AND endpoint grades, then smooth the DSM profile
  // with a 6% design envelope. Local terrain cut/fill is explicit in metadata.
  const pinned = 20, n = hill.length - 1;
  const distances = hill.map((p, i) => i ? Math.hypot(p[0] - hill[i - 1][0], p[2] - hill[i - 1][2]) : 0);
  const arc = [0]; for (let i = 1; i <= n; i++) arc[i] = arc[i - 1] + distances[i];
  const northGrade = (river[last][1] - river[last - 1][1]) / 5, southGrade = (river[first + 1][1] - river[first][1]) / 5;
  for (let pass = 0; pass < 1000; pass++) {
    const prev = heights.slice();
    for (let i = 1; i < n; i++) heights[i] = prev[i] * .5 + (prev[i - 1] + prev[i + 1]) * .25;
    for (let i = 0; i <= pinned; i++) { heights[i] = north.y + northGrade * arc[i]; heights[n - i] = south.y - southGrade * (arc[n] - arc[n - i]); }
    for (let i = pinned + 1; i < n - pinned; i++) heights[i] = THREE.MathUtils.clamp(heights[i], heights[i - 1] - .06 * distances[i], heights[i - 1] + .06 * distances[i]);
    for (let i = n - pinned - 1; i > pinned; i--) heights[i] = THREE.MathUtils.clamp(heights[i], heights[i + 1] - .06 * distances[i + 1], heights[i + 1] + .06 * distances[i + 1]);
  }
  hill.forEach((p, i) => { p[1] = heights[i]; });
  const points = [...river.slice(first, last), ...hill];
  points[points.length - 1] = [...points[0]];
  const stats = routeStats(points, true);
  const route = { id: 'valley-loop', label: 'River + hill circuit', closed: true, testWidthM: 14, points,
    riverPointCount: last - first, hillStartIndex: last - first, lengthM: stats.lengthM, stats,
    source: 'OSM riverside subset + authored west-bank return on Copernicus DSM; not a real surveyed loop',
    maxHillProfileEditM: Math.max(...heights.map((h, i) => Math.abs(h - raw[i]))) };
  // Stable sites own every building, court, entrance and review spawn.
  const districts = [
    { id: 'river-market', name: 'River Market', index: 170, side: -1, assets: ['service-workshop', 'patchwork-pocha', 'ochre-walkup'] },
    { id: 'hill-village', name: 'Hill Village', index: points.reduce((best,p,i) => p[1] > points[best][1] ? i : best, 0), side: -1, assets: ['ochre-walkup', 'moon-hotteok', 'service-workshop'] },
    { id: 'orchard-court', name: 'Orchard Court', index: Math.floor(points.length * .77), side: 1, assets: ['service-workshop', 'cloud-dumpling', 'moon-hotteok'] },
  ].map(d => {
    const p = points[d.index], a = points[d.index - 1], b = points[d.index + 1];
    const heading = Math.atan2(b[0] - a[0], b[2] - a[2]);
    return { ...d, center: p, heading, halfLength: 110, depth: 32, buildingSetback: 48 };
  });
  const placements = districts.flatMap(d => d.assets.map((id, i) => {
    const along = (i - 1) * 18, offset = d.side * d.buildingSetback, f = [Math.sin(d.heading), Math.cos(d.heading)], normal = [-f[1], f[0]];
    return { id, key: `${d.id}/${id}`, districtId: d.id,
      x: d.center[0] + f[0] * along + normal[0] * offset, y: d.center[1], z: d.center[2] + f[1] * along + normal[1] * offset,
      angle: Math.atan2(-normal[0] * d.side, -normal[1] * d.side) };
  }));
  return { route, districts, placements };
}
