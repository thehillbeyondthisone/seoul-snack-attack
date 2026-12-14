// Source-derived service access and a bounded authored jump on the real DSM.
// This module never edits the compiled OSM/DSM data or the main river road.
import * as THREE from 'three';
import { terrainSampler, routeIndex } from './geodata-study.js';

const clamp = THREE.MathUtils.clamp;
const smooth = value => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); };
const UP = new THREE.Vector3(0, 1, 0);
function nearest(path, x, z) {
  let best = { distance: Infinity };
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], dx = b.x - a.x, dz = b.z - a.z;
    const length2 = dx * dx + dz * dz;
    const t = length2 ? clamp(((x - a.x) * dx + (z - a.z) * dz) / length2, 0, 1) : 0;
    const px = a.x + dx * t, pz = a.z + dz * t, distance = Math.hypot(x - px, z - pz);
    if (distance < best.distance) {
      const length = Math.sqrt(length2), cross = length ? ((x - px) * -dz + (z - pz) * dx) / length : 0;
      best = { distance, cross, point: new THREE.Vector3(px, a.y + (b.y - a.y) * t, pz), index: i - 1, t };
    }
  }
  return best;
}
function resample(points, step = 2) {
  const result = [points[0].clone()];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], distance = Math.hypot(b.x - a.x, b.z - a.z);
    if (distance < .001) continue;
    const count = Math.ceil(distance / step);
    for (let j = 1; j <= count; j++) result.push(a.clone().lerp(b, j / count));
  }
  return result;
}
function soften(points, radius = 10) {
  const clean = points.filter((p, i) => !i || p.distanceTo(points[i - 1]) > 1);
  const result = [clean[0].clone()];
  for (let i = 1; i < clean.length - 1; i++) {
    const a = clean[i - 1], b = clean[i], c = clean[i + 1];
    const before = Math.hypot(b.x - a.x, b.z - a.z), after = Math.hypot(c.x - b.x, c.z - b.z);
    const trim = Math.min(radius, before * .35, after * .35);
    const start = b.clone().lerp(a, trim / before), end = b.clone().lerp(c, trim / after);
    result.push(start);
    const curve = new THREE.QuadraticBezierCurve3(start, b, end);
    result.push(...curve.getPoints(Math.max(3, Math.ceil(trim / 1.5))).slice(1));
  }
  result.push(clean.at(-1).clone()); return resample(result);
}
function fitProfile(path, sample, pins) {
  const raw = path.map(p => sample(p.x, p.z)), heights = raw.map((_, i) => {
    const values = raw.slice(Math.max(0, i - 5), i + 6); return values.reduce((s, y) => s + y, 0) / values.length;
  });
  const fixed = [...pins.map(pin => ({ index: path.reduce((best, p, i) => p.distanceToSquared(pin.point) < path[best].distanceToSquared(pin.point) ? i : best, 0), y: pin.y }))].sort((a, b) => a.index - b.index);
  for (let k = 1; k < fixed.length; k++) {
    const first = fixed[k - 1], last = fixed[k];
    for (let pass = 0; pass < 160; pass++) {
      const previous = heights.slice();
      for (let i = first.index + 1; i < last.index; i++) heights[i] = previous[i] * .5 + (previous[i - 1] + previous[i + 1]) * .25;
      heights[first.index] = first.y; heights[last.index] = last.y;
      for (let i = first.index + 1; i < last.index; i++) {
        const limit = .06 * Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
        heights[i] = clamp(heights[i], heights[i - 1] - limit, heights[i - 1] + limit);
      }
      for (let i = last.index - 1; i > first.index; i--) {
        const limit = .06 * Math.hypot(path[i + 1].x - path[i].x, path[i + 1].z - path[i].z);
        heights[i] = clamp(heights[i], heights[i + 1] - limit, heights[i + 1] + limit);
      }
    }
  }
  path.forEach((p, i) => { p.y = heights[i]; }); return path;
}
function pathPrefix(points, end) {
  const q = nearest(points, end.x, end.z);
  return [...points.slice(0, q.index + 1).map(p => p.clone()), q.point];
}

export function createRiverMarketTerraceLayout(data, { rampMetadata } = {}) {
  if (!rampMetadata || !Number.isFinite(rampMetadata.width) || rampMetadata.width <= 0
    || !Number.isFinite(rampMetadata.height) || rampMetadata.height <= 0
    || !Array.isArray(rampMetadata.profile) || rampMetadata.profile.length < 2
    || rampMetadata.profile.some(p => !Array.isArray(p) || p.length < 2 || !p.every(Number.isFinite))
    || !Array.isArray(rampMetadata.collisionMeshes) || !rampMetadata.collisionMeshes.length
    || rampMetadata.collisionMeshes.some(part => !Array.isArray(part.positions) || !part.positions.length
      || part.positions.some(p => !Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite))
      || !Array.isArray(part.indices) || part.indices.length % 3 !== 0
      || part.indices.some(i => !Number.isInteger(i) || i < 0 || i >= part.positions.length))) {
    throw new Error('River Market terrace requires the loaded harbor-loading-ramp metadata sidecar');
  }
  const source = terrainSampler(data), main = routeIndex(data.valley.route);
  const river = data.valley.route.points.slice(0, data.valley.route.hillStartIndex + 1).map(p => new THREE.Vector3(...p));
  const lengths = [0];
  for (let i = 1; i < river.length; i++) lengths.push(lengths.at(-1) + Math.hypot(river[i].x - river[i - 1].x, river[i].z - river[i - 1].z));
  const at = distance => {
    let i = 0; while (i < river.length - 2 && lengths[i + 1] < distance) i++;
    return river[i].clone().lerp(river[i + 1], (distance - lengths[i]) / (lengths[i + 1] - lengths[i]));
  };
  const reference = at(148), a = at(84), b = at(212);
  const heading = Math.atan2(b.x - a.x, b.z - a.z);
  const forward = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
  const landward = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
  const center = reference.clone().addScaledVector(landward, 92);
  const alongGrade = .04321, bank = .06, meanHeight = 42.633;
  // A cross-level six-metre travel lane keeps a straight, unsteered launch
  // readable. Outside it, integrate a smooth 0→6% crossfall over two metres;
  // the outer terrace follows the source bank without a sharp lane gutter.
  const bankOffset = cross => {
    const distance = Math.abs(cross), transition = clamp(distance - 3, 0, 2);
    const rise = distance <= 5 ? transition ** 3 / 4 - transition ** 4 / 16 : distance - 4;
    return Math.sign(cross) * bank * rise;
  };
  const baseSample = (station, cross = 0) => center.clone().addScaledVector(forward, station - 64)
    .addScaledVector(landward, cross).setY(meanHeight + alongGrade * (station - 64) + bankOffset(cross));
  const frame = position => {
    const p = position.isVector3 ? position : new THREE.Vector3(...position), delta = p.clone().sub(center);
    return { station: delta.dot(forward) + 64, cross: delta.dot(landward) };
  };
  const ramp = { start: 60, end: 68, width: rampMetadata.width, height: rampMetadata.height };
  const rampMatrix = new THREE.Matrix4().makeBasis(new THREE.Vector3(forward.x, alongGrade, forward.z), UP,
    landward).setPosition(baseSample(ramp.end));
  const profile = rampMetadata.profile;
  function rampHeight(station) {
    const x = station - ramp.end;
    for (let i = 1; i < profile.length; i++) {
      const a = profile[i - 1], b = profile[i];
      if (x <= b[0]) return THREE.MathUtils.lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]), 0, 1));
    }
    return ramp.height;
  }
  const sample = (station, cross = 0) => {
    const point = baseSample(station, cross);
    if (station >= ramp.start && station <= ramp.end && Math.abs(cross) <= ramp.width / 2) point.y += rampHeight(station);
    return point;
  };
  const sourceRoad = data.roads.find(r => r.osmId === '593436487');
  if (!sourceRoad) throw new Error('Terrace source branch593436487 missing');
  const sourceBranch = sourceRoad.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const start = baseSample(0), southReturn = baseSample(0, 16);
  const entryAnchor = nearest(sourceBranch, start.x, start.z).point;
  const exitAnchor = nearest(sourceBranch, southReturn.x, southReturn.z).point;
  let branch = resample(pathPrefix(sourceBranch, exitAnchor));
  const junction = main.nearest(branch[0].x, branch[0].z, true);
  const entryHeight = start.y - .055 * Math.hypot(entryAnchor.x - start.x, entryAnchor.z - start.z);
  branch = fitProfile(branch, source, [{ point: branch[0], y: junction.y }, { point: entryAnchor, y: entryHeight },
    { point: branch.at(-1), y: Math.max(source(exitAnchor.x, exitAnchor.z), entryHeight) }]);
  const branchEntry = nearest(branch, entryAnchor.x, entryAnchor.z);
  const branchExit = nearest(branch, exitAnchor.x, exitAnchor.z);
  const beforeEntry = branch[Math.max(0, branchEntry.index - 6)].clone();
  const entry = soften([beforeEntry, branchEntry.point, baseSample(-8), start]);
  fitProfile(entry, source, [{ point: entry[0], y: entry[0].y }, { point: entry.at(-1), y: start.y }]);
  const returnSample = (station, cross = 16) => {
    const p = baseSample(station, cross);
    if (station < 96) p.y += (.06 - alongGrade) * (station - 96);
    return p;
  };
  const returning = Array.from({ length: 55 }, (_, i) => returnSample(108 - i * 2));
  const bayTurn = Array.from({ length: 25 }, (_, i) => {
    const angle = i / 24 * Math.PI; return baseSample(108 + 8 * Math.sin(angle), 8 - 8 * Math.cos(angle));
  });
  const beforeExit = branch[Math.max(0, branchExit.index - 6)].clone();
  const exit = soften([returning.at(-1), returnSample(-8), branchExit.point, beforeExit]);
  fitProfile(exit, source, [{ point: exit[0], y: returning.at(-1).y }, { point: exit.at(-1), y: beforeExit.y }]);
  const branchAccess = pathPrefix(branch, entry[0]);
  const branchReturn = [...pathPrefix(branch, exit.at(-1))].reverse();
  const runway = Array.from({ length: 129 }, (_, i) => sample(i));
  const paths = { sourceBranchAccess: branchAccess, entry, runway, bayTurn, return: returning, exit, sourceBranchReturn: branchReturn };
  const bands = [
    { id: 'source-branch', path: branch, width: 8 },
    { id: 'entry', path: entry, width: 8 },
    { id: 'return', path: returning, width: 6 },
    { id: 'exit', path: exit, width: 8 },
  ];
  for (const band of bands) {
    const stations = [0];
    for (let i = 1; i < band.path.length; i++) stations.push(stations.at(-1) + Math.hypot(band.path[i].x - band.path[i - 1].x, band.path[i].z - band.path[i - 1].z));
    band.sampleHeight = (x, z, q = nearest(band.path, x, z)) => {
      if (band.id === 'source-branch') return q.point.y;
      const f = frame(new THREE.Vector3(x, 0, z)), centerFrame = frame(q.point);
      if (band.id === 'return') return returnSample(f.station, f.cross).y;
      const distance = THREE.MathUtils.lerp(stations[q.index], stations[q.index + 1], q.t);
      const amount = band.id === 'entry' ? smooth((distance - (stations.at(-1) - 12)) / 12) : 1 - smooth(distance / 12);
      const target = band.id === 'entry' ? baseSample : returnSample;
      return q.point.y + amount * (target(f.station, f.cross).y - target(centerFrame.station, centerFrame.cross).y);
    };
  }
  const bay = { station: [96, 120], cross: [-4, 20] };
  function surfaceAt(x, z, margin = 0) {
    const f = frame(new THREE.Vector3(x, 0, z));
    const hits = [];
    if (f.station >= -margin && f.station <= 128 + margin && Math.abs(f.cross) <= 8 + margin) {
      hits.push({ id: 'runway', y: baseSample(f.station, f.cross).y, edgeDistance: Math.max(Math.abs(f.cross) - 8, -f.station, f.station - 128) });
    }
    if (f.station >= bay.station[0] - margin && f.station <= bay.station[1] + margin && f.cross >= bay.cross[0] - margin && f.cross <= bay.cross[1] + margin) {
      hits.push({ id: 'stopped-bay', y: baseSample(f.station, f.cross).y,
        edgeDistance: Math.max(bay.station[0] - f.station, f.station - bay.station[1], bay.cross[0] - f.cross, f.cross - bay.cross[1]) });
    }
    for (const band of bands) {
      const q = nearest(band.path, x, z);
      if (q.distance <= band.width / 2 + margin) hits.push({ id: band.id, y: band.sampleHeight(x, z, q),
        edgeDistance: q.distance - band.width / 2 });
    }
    if (!hits.length) return null;
    // At the real shared-node junction, match the unchanged14m road/shoulder.
    const q = main.nearest(x, z);
    if (q.distance <= 10) {
      const roadY = q.y - (q.distance > 7 ? .035 : 0);
      for (const hit of hits) hit.y = roadY;
    }
    // Expanded construction margins must never hide an actual bay/road hit.
    // Coplanar roundoff otherwise selects the distant runway extrapolation
    // and raises blended terrain through an overlapping return lane.
    const actual = hits.filter(hit => hit.edgeDistance <= .001);
    if (actual.length) {
      const best = actual.sort((a, b) => b.y - a.y)[0];
      return { ...best, edgeDistance: Math.min(...actual.map(hit => hit.edgeDistance)) };
    }
    return hits.sort((a, b) => a.edgeDistance - b.edgeDistance)[0];
  }
  const allPoints = [...bands.flatMap(b => b.path), baseSample(0, -8), baseSample(128, 20), baseSample(96, -4)];
  const bounds = { minX: Math.min(...allPoints.map(p => p.x)) - 16, maxX: Math.max(...allPoints.map(p => p.x)) + 16,
    minZ: Math.min(...allPoints.map(p => p.z)) - 16, maxZ: Math.max(...allPoints.map(p => p.z)) + 16 };
  const contains = (x, z, margin = 0) => !!surfaceAt(x, z, margin);
  const getSafeReset = () => ({ position: baseSample(0).addScaledVector(UP, 2.5), heading });
  const audit = (name, points) => {
    const edits = points.map(p => p.y - source(p.x, p.z));
    return { name, samples: points.length, cutM: Math.max(0, -Math.min(...edits)), fillM: Math.max(0, Math.max(...edits)),
      maxAbsSourceEditM: Math.max(...edits.map(Math.abs)), heightRangeM: [Math.min(...points.map(p => p.y)), Math.max(...points.map(p => p.y))] };
  };
  const runwayAudit = [], bayAudit = [];
  for (let s = 0; s <= 128; s++) for (let c = -8; c <= 8; c++) runwayAudit.push(baseSample(s, c));
  for (let s = 96; s <= 120; s++) for (let c = -4; c <= 20; c++) bayAudit.push(baseSample(s, c));
  const bandAudits = bands.map(band => {
    const points = [];
    for (let i = 0; i < band.path.length; i++) {
      const p = band.path[i], a = band.path[Math.max(0, i - 1)], b = band.path[Math.min(band.path.length - 1, i + 1)];
      const direction = b.clone().sub(a).setY(0).normalize();
      for (let cross = -band.width / 2; cross <= band.width / 2; cross += 1) {
        const at = p.clone().add(new THREE.Vector3(-direction.z * cross, 0, direction.x * cross));
        if (main.nearest(at.x, at.z).distance < 10) continue;
        at.y = surfaceAt(at.x, at.z, .02)?.y ?? band.sampleHeight(at.x, at.z); points.push(at);
      }
    }
    return audit(band.id, points);
  });
  const sourceAdaptation = { signConvention: 'target minus raw DSM; positive fill, negative cut',
    sourceSampling: 'Bilinear Copernicus GLO-30 DSM; metre-spaced audits do not add survey detail.',
    runway: audit('runway4.321%along; central±3m cross-level; transition3–5m to6%outer crossfall', runwayAudit), bay: audit('stopped bay same continuous crossfall target', bayAudit), bands: bandAudits };
  return { id: 'river-market-terrace', sourceWayId: sourceRoad.osmId, sources: data.sources,
    sourceNotice: 'OSM branch alignment and Copernicus DSM; service grading, jump, bay and return are authored adaptations.',
    center, forward, landward, heading, alongGrade, bank, bankOffset, frame, sample, baseSample, returnSample, ramp, rampMatrix, rampMetadata,
    runway: { start: 0, end: 128, width: 16 }, landing: { start: 68, end: 88 }, braking: { start: 88, end: 123 },
    bay, paths, bands, bounds, surfaceAt, contains, getSafeReset,
    mainRoadDistance(x, z) { return main.nearest(x, z).distance; },
    mapPaths: Object.entries(paths).map(([id, points]) => ({ id, points: points.map(p => p.toArray()) })),
    excludesScenery(record) { return ['forest', 'bankReed'].includes(record.category) && contains(record.x, record.z, record.radius + 2); },
    stats: { rawSourceUnchanged: true, rampSource: 'harbor-loading-ramp', mainRoadWidthM: 14, sourceAdaptation,
      layoutDerivedFrom: 'L128-S148-O92; along148m of retained source river road,92m landward',
      maxRunwaySourceEditM: sourceAdaptation.runway.maxAbsSourceEditM, maxAccessSourceEditM: Math.max(...bandAudits.map(a => a.maxAbsSourceEditM)) },
  };
}

function gridGeometry(pointAt, rows, columns) {
  const positions = [], indices = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) {
    positions.push(...pointAt(i / columns, j / rows).toArray());
    if (i && j) { const c = j * (columns + 1) + i; indices.push(c - columns - 2, c - 1, c - columns - 1, c - columns - 1, c - 1, c); }
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals(); return geometry;
}
function outsideMainRoad(geometry, layout) {
  const vertices = geometry.attributes.position, source = geometry.index?.array;
  const output = [], indices = source ?? Array.from({ length: vertices.count }, (_, i) => i);
  const distance = p => layout.mainRoadDistance(p.x, p.z) - 7.15;
  for (let i = 0; i < indices.length; i += 3) {
    const polygon = [0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(vertices, indices[i + j]));
    const kept = [];
    for (let j = 0; j < polygon.length; j++) {
      const a = polygon[j], b = polygon[(j + 1) % polygon.length], da = distance(a), db = distance(b);
      if (da >= 0) kept.push(a);
      if ((da >= 0) !== (db >= 0)) {
        let lo = 0, hi = 1;
        for (let pass = 0; pass < 18; pass++) { const mid = (lo + hi) / 2; if ((distance(a.clone().lerp(b, mid)) >= 0) === (da >= 0)) lo = mid; else hi = mid; }
        kept.push(a.clone().lerp(b, (lo + hi) / 2));
      }
    }
    for (let j = 1; j < kept.length - 1; j++) output.push(...kept[0].toArray(), ...kept[j].toArray(), ...kept[j + 1].toArray());
  }
  const result = new THREE.BufferGeometry(); result.setAttribute('position', new THREE.Float32BufferAttribute(output, 3)); result.computeVertexNormals();
  geometry.dispose(); return result;
}
export function createRiverMarketTerraceGeometry(layout) {
  const group = new THREE.Group(); group.name = 'River Market terrace · source-based service course';
  const collisionParts = [], rampFallbackGroup = new THREE.Group(); group.add(rampFallbackGroup);
  function add(name, geometry, color, solid = true, parent = group) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: .94, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -.25 }));
    mesh.name = name; parent.add(mesh); if (solid) collisionParts.push(geometry); return mesh;
  }
  add('128m terrace runway · central cross-level travel lane', gridGeometry((u, v) => layout.baseSample(v * 128, -8 + u * 16), 128, 64), '#495554');
  add('Stopped terrace maneuver bay', gridGeometry((u, v) => layout.baseSample(96 + v * 24, -4 + u * 24), 24, 96), '#59635e');
  for (const band of layout.bands) {
    const path = band.path;
    const geometry = gridGeometry((u, v) => {
      const at = v * (path.length - 1), i = Math.min(path.length - 2, Math.floor(at)), t = at - i;
      const p = path[i].clone().lerp(path[i + 1], t), a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 2)];
      const direction = b.clone().sub(a).setY(0).normalize(), offset = (u - .5) * band.width;
      p.x += -direction.z * offset; p.z += direction.x * offset; p.y = band.sampleHeight(p.x, p.z);
      const shared = layout.surfaceAt(p.x, p.z, .02); if (shared) p.y = shared.y;
      return p;
    }, path.length - 1, Math.ceil(band.width * 4));
    add(`Terrace ${band.id} · source-derived graded surface`, outsideMainRoad(geometry, layout), band.id === 'source-branch' ? '#4a5351' : '#65685b');
  }
  for (const part of layout.rampMetadata.collisionMeshes) {
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(part.positions.flat(), 3));
    geometry.setIndex(part.indices); geometry.applyMatrix4(layout.rampMatrix); geometry.computeVertexNormals();
    add(`Terrace reused ramp shell/${part.name}`, geometry, '#777b70', true, rampFallbackGroup);
  }
  // Functional paint is only a visual cue; native road collision stays exact.
  for (const station of [0, 60, 68, 88, 123]) {
    const geometry = gridGeometry((u, v) => layout.baseSample(station - .055 + v * .11, -7.7 + u * 15.4).addScaledVector(UP, .015), 1, 1);
    add(`Terrace distance cue/${station}m`, geometry, station === 123 ? '#dd8e55' : '#e6c46e', false);
  }
  return { group, collisionParts, rampFallbackGroup };
}

// Replace only a snapped construction patch of coarse terrain. Its outer edge
// exactly interpolates the old triangles; source relief remains outside the
// narrow graded bands. Fine explicit surfaces own vehicle support above it.
export function createRiverMarketTerraceTerrain(layout, { extent, cols, rows, baseHeight }) {
  const dx = extent.width / (cols - 1), dz = extent.depth / (rows - 1);
  const left = clamp(Math.floor((layout.bounds.minX - extent.minX) / dx) - 1, 0, cols - 2);
  const right = clamp(Math.ceil((layout.bounds.maxX - extent.minX) / dx) + 1, 1, cols - 1);
  const top = clamp(Math.floor((layout.bounds.minZ - extent.minZ) / dz) - 1, 0, rows - 2);
  const bottom = clamp(Math.ceil((layout.bounds.maxZ - extent.minZ) / dz) + 1, 1, rows - 1);
  const bounds = { minX: extent.minX + left * dx, maxX: extent.minX + right * dx,
    minZ: extent.minZ + top * dz, maxZ: extent.minZ + bottom * dz };
  function coarseHeight(x, z) {
    const fx = clamp((x - extent.minX) / dx, 0, cols - 1.00001), fz = clamp((z - extent.minZ) / dz, 0, rows - 1.00001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const ax = extent.minX + i * dx, az = extent.minZ + j * dz;
    const nw = baseHeight(ax, az), ne = baseHeight(ax + dx, az), sw = baseHeight(ax, az + dz), se = baseHeight(ax + dx, az + dz);
    return u + v <= 1 ? nw + u * (ne - nw) + v * (sw - nw) : se + (1 - u) * (sw - se) + (1 - v) * (ne - se);
  }
  const across = Math.ceil((bounds.maxX - bounds.minX) / 2), down = Math.ceil((bounds.maxZ - bounds.minZ) / 2);
  const geometry = gridGeometry((u, v) => {
    const x = THREE.MathUtils.lerp(bounds.minX, bounds.maxX, u), z = THREE.MathUtils.lerp(bounds.minZ, bounds.maxZ, v);
    const old = coarseHeight(x, z), near = layout.surfaceAt(x, z, 10);
    let y = baseHeight(x, z);
    if (near) y = THREE.MathUtils.lerp(Math.min(y, near.y - .35), y, smooth((near.edgeDistance - 4) / 6));
    const boundary = Math.min(x - bounds.minX, bounds.maxX - x, z - bounds.minZ, bounds.maxZ - z);
    y = THREE.MathUtils.lerp(old, y, smooth(boundary / 12));
    return new THREE.Vector3(x, y, z);
  }, down, across);
  return { geometry, bounds, replacesQuad(i, j) { return i > left && i <= right && j > top && j <= bottom; } };
}

export function riverMarketTerraceFacade(layout, geometry) {
  return { layout, group: geometry.group, rampFallbackGroup: geometry.rampFallbackGroup, rampMetadata: layout.rampMetadata,
    frame: layout.frame, sample: layout.sample, baseSample: layout.baseSample, returnSample: layout.returnSample, contains: layout.contains,
    getSafeReset: layout.getSafeReset, reviewSpawn: layout.getSafeReset, excludesScenery: layout.excludesScenery };
}
