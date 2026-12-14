// Offline site scouting. Reads source DSM/OSM and current native collision;
// writes a comparison report only. No road, terrain or physics data is edited.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { parseOsm, projection, importRoads } from './geodata/osm.mjs';
import { terrainSampler } from '../src/world/geodata-study.js';
import { createRuralValleyWorld, districtFrame } from '../src/world/rural-valley.js';
import { generateValleySceneryLayout, valleySceneryCollision, VALLEY_SCENERY_ASSETS } from '../src/world/rural-valley-scenery.js';

const root = path.resolve(import.meta.dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative));
const json = relative => JSON.parse(read(relative));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const sourceFiles = ['public/data/yangpyeong-study.json', 'public/data/yangpyeong-valley.json'];
const initialHashes = Object.fromEntries(sourceFiles.map(file => [file, digest(read(file))]));
const data = json(sourceFiles[1]), osmBytes = read('_work/geodata-study/yangpyeong.osm');
if (digest(osmBytes) !== data.sources.osm.sha256) throw new Error('Cached OSM differs from source provenance');
const osm = parseOsm(osmBytes.toString('utf8')), project = projection(data.bbox);
const sample = terrainSampler(data), market = data.valley.districts.find(d => d.id === 'river-market');
const metadata = Object.fromEntries([...new Set(data.valley.placements.map(p => p.id))]
  .map(id => [id, json(`public/assets/world/${id}.json`)]));
const world = createRuralValleyWorld(data, { metadata, scenery: false });
const scenery = generateValleySceneryLayout(data, { heightAt: world.benchHeight,
  groundAt: (x, z) => world.findGround(x, z), entrances: world.entrances });
const sceneryMetadata = Object.fromEntries(Object.values(VALLEY_SCENERY_ASSETS)
  .map(id => [id, json(`public/assets/world/${id}.json`)]));
const sceneryParts = valleySceneryCollision(scenery, sceneryMetadata);
world.addCollisionParts(sceneryParts); sceneryParts.forEach(part => part.dispose());
const staticHash = digest(Buffer.from(world.collision.attributes.position.array.buffer));
const sourceWayIds = new Set(data.routes.find(r => r.id === 'riverside').sourceWayIds);
const allRoads = importRoads(osm, project);
const branchRoads = allRoads.filter(r => !sourceWayIds.has(r.osmId));
const sourceRiverRoads = allRoads.filter(r => sourceWayIds.has(r.osmId));
const mappedBuildings = osm.ways.filter(w => w.tags.building && w.tags.building !== 'no').map(w => ({
  osmId: w.id, tags: w.tags, points: w.refs.map(id => osm.nodes.get(id)).filter(Boolean).map(project.project),
}));
const mappedWaterways = osm.ways.filter(w => w.tags.waterway || w.tags.natural === 'water').map(w => ({
  osmId: w.id, tags: w.tags, points: w.refs.map(id => osm.nodes.get(id)).filter(Boolean).map(project.project),
}));
const sourceExtent = { minX: -project.width / 2, maxX: project.width / 2,
  minZ: -project.depth / 2, maxZ: project.depth / 2 };
const round = (value, digits = 3) => Number.isFinite(value) ? +value.toFixed(digits) : null;
const range = values => [Math.min(...values), Math.max(...values)].map(v => round(v));
const gridCell = 64;
function segmentIndex(roads) {
  const buckets = new Map();
  for (const road of roads) for (let i = 1; i < road.points.length; i++) {
    const a = road.points[i - 1], b = road.points[i], segment = { a, b, osmId: road.osmId, tags: road.tags };
    for (let x = Math.floor((Math.min(a[0], b[0]) - 40) / gridCell); x <= Math.floor((Math.max(a[0], b[0]) + 40) / gridCell); x++)
      for (let z = Math.floor((Math.min(a[1], b[1]) - 40) / gridCell); z <= Math.floor((Math.max(a[1], b[1]) + 40) / gridCell); z++) {
        const key = `${x},${z}`; if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(segment);
      }
  }
  return (x, z) => {
    let best = { distance: Infinity, osmId: null, tags: {} };
    for (const s of buckets.get(`${Math.floor(x / gridCell)},${Math.floor(z / gridCell)}`) ?? []) {
      const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], length2 = dx * dx + dz * dz;
      const t = length2 ? THREE.MathUtils.clamp(((x - s.a[0]) * dx + (z - s.a[1]) * dz) / length2, 0, 1) : 0;
      const distance = Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t);
      if (distance < best.distance) best = { distance, osmId: s.osmId, tags: s.tags };
    }
    return best;
  };
}
const nearestBranch = segmentIndex(branchRoads), nearestSourceRiver = segmentIndex(sourceRiverRoads);
function exactNearest(roads, x, z) {
  let best = { distance: Infinity, osmId: null, point: null, tags: {} };
  for (const road of roads) for (let i = 1; i < road.points.length; i++) {
    const a = road.points[i - 1], b = road.points[i], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
    const point = [a[0] + t * dx, a[1] + t * dz], distance = Math.hypot(x - point[0], z - point[1]);
    if (distance < best.distance) best = { distance, osmId: road.osmId, point, tags: road.tags };
  }
  return best;
}
function insidePolygon(x, z, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, az] = points[i], [bx, bz] = points[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}
const route = data.valley.route.points.slice(0, data.valley.route.hillStartIndex + 1);
const arc = [0];
for (let i = 1; i < route.length; i++) arc.push(arc.at(-1) + Math.hypot(route[i][0] - route[i - 1][0], route[i][2] - route[i - 1][2]));
const marketStation = arc[market.index];
function atStation(station) {
  const s = THREE.MathUtils.clamp(station, 0, arc.at(-1));
  let i = 0; while (i < arc.length - 2 && arc[i + 1] < s) i++;
  const t = (s - arc[i]) / (arc[i + 1] - arc[i]);
  return { point: new THREE.Vector3(...route[i]).lerp(new THREE.Vector3(...route[i + 1]), t), index: i };
}
function boxIntersectsCourt(x, z) {
  return world.districts.some(d => {
    const f = districtFrame(d, x, z), w = Math.max(0, 1 - (f.along / d.halfLength) ** 2) ** 2;
    return Math.abs(f.along) <= d.halfLength + 12 && f.offset >= -2 && f.offset <= 7 + 58 * w + 12;
  });
}
const candidates = [];
// Straight corridors follow the chord of the actual river road over their
// length. Landward is the same west-bank side as the existing River Market.
for (const length of [128, 112, 96]) for (let station = Math.max(length / 2, marketStation - 1000);
  station <= Math.min(arc.at(-1) - length / 2, marketStation + 1000); station += 12) {
  const a = atStation(station - length / 2), b = atStation(station + length / 2), reference = atStation(station);
  const heading = Math.atan2(b.point.x - a.point.x, b.point.z - a.point.z);
  const alongVector = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
  const landward = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
  for (const offset of [22, 26, 30, 36, 44, 56, 72, 92, 116, 144]) {
    const width = 16, center = reference.point.clone().addScaledVector(landward, offset);
    const nearbyScenery = scenery.records.filter(r => Math.hypot(center.x - r.x, center.z - r.z) < length / 2 + 200);
    const stats = { minFastRoadDistance: Infinity, minBranchDistance: Infinity, minDoorDistance: Infinity,
      minSolidSceneryDistance: Infinity, minVisualSceneryDistance: Infinity, branchOsmId: null,
      maxCurrentSourceDifference: 0, waterSamples: 0, courtSamples: 0, mappedBuildingSamples: 0, outsideSourceSamples: 0 };
    const samples = [], corners = [[-length / 2, -width / 2], [length / 2, -width / 2],
      [length / 2, width / 2], [-length / 2, width / 2]].map(([a, o]) => center.clone().addScaledVector(alongVector, a).addScaledVector(landward, o));
    const steps = length / 8;
    for (let j = 0; j <= steps; j++) for (const cross of [-8, -4, 0, 4, 8]) {
      const along = -length / 2 + j * 8, p = center.clone().addScaledVector(alongVector, along).addScaledVector(landward, cross);
      const raw = sample(p.x, p.z), current = world.benchHeight(p.x, p.z);
      samples.push({ along, cross, x: p.x, z: p.z, raw, current });
      stats.maxCurrentSourceDifference = Math.max(stats.maxCurrentSourceDifference, Math.abs(raw - current));
      stats.minFastRoadDistance = Math.min(stats.minFastRoadDistance, world.index.nearest(p.x, p.z).distance);
      const branch = nearestBranch(p.x, p.z);
      if (branch.distance < stats.minBranchDistance) { stats.minBranchDistance = branch.distance; stats.branchOsmId = branch.osmId; }
      stats.minDoorDistance = Math.min(stats.minDoorDistance, ...world.entrances.map(e => Math.hypot(p.x - e.position[0], p.z - e.position[2])));
      for (const r of nearbyScenery) {
        const gap = Math.hypot(p.x - r.x, p.z - r.z) - r.radius;
        if (r.category === 'forest' || r.category === 'bankReed') stats.minVisualSceneryDistance = Math.min(stats.minVisualSceneryDistance, gap);
        else stats.minSolidSceneryDistance = Math.min(stats.minSolidSceneryDistance, gap);
      }
      if (Math.abs(raw - 24.5) < .02) stats.waterSamples++;
      if (boxIntersectsCourt(p.x, p.z)) stats.courtSamples++;
      if (mappedBuildings.some(b => insidePolygon(p.x, p.z, b.points))) stats.mappedBuildingSamples++;
      if (p.x < sourceExtent.minX || p.x > sourceExtent.maxX || p.z < sourceExtent.minZ || p.z > sourceExtent.maxZ) stats.outsideSourceSamples++;
    }
    const n = samples.length, mean = samples.reduce((s, p) => s + p.raw, 0) / n;
    const rawAlongSlope = samples.reduce((s, p) => s + p.raw * p.along, 0) / samples.reduce((s, p) => s + p.along ** 2, 0);
    const rawCrossSlope = samples.reduce((s, p) => s + p.raw * p.cross, 0) / samples.reduce((s, p) => s + p.cross ** 2, 0);
    const currentMean = samples.reduce((s, p) => s + p.current, 0) / n;
    const currentAlongSlope = samples.reduce((s, p) => s + p.current * p.along, 0) / samples.reduce((s, p) => s + p.along ** 2, 0);
    const currentCrossSlope = samples.reduce((s, p) => s + p.current * p.cross, 0) / samples.reduce((s, p) => s + p.cross ** 2, 0);
    const sourceResidual = samples.map(p => p.raw - (mean + rawAlongSlope * p.along + rawCrossSlope * p.cross));
    const crossLevelEdit = samples.map(p => p.raw - (mean + rawAlongSlope * p.along));
    let maxRawLongGrade = 0, maxCurrentLongGrade = 0;
    for (let j = 1; j <= steps; j++) for (let c = 0; c < 5; c++) {
      maxRawLongGrade = Math.max(maxRawLongGrade, Math.abs(samples[j * 5 + c].raw - samples[(j - 1) * 5 + c].raw) / 8);
      maxCurrentLongGrade = Math.max(maxCurrentLongGrade, Math.abs(samples[j * 5 + c].current - samples[(j - 1) * 5 + c].current) / 8);
    }
    const reasons = [];
    if (stats.minFastRoadDistance < 12) reasons.push('fast-road/shoulder clearance');
    if (stats.minBranchDistance < 6) reasons.push('mapped OSM branch road');
    if (stats.minDoorDistance < 15 || stats.courtSamples) reasons.push('existing court/delivery/physics area');
    if (stats.minSolidSceneryDistance < 2) reasons.push('current static scenery collision');
    if (stats.mappedBuildingSamples) reasons.push('mapped OSM building');
    if (stats.waterSamples) reasons.push('source water proxy');
    if (stats.outsideSourceSamples) reasons.push('outside cached OSM coverage');
    const maxResidual = Math.max(...sourceResidual.map(Math.abs));
    const maxCrossLevelEdit = Math.max(...crossLevelEdit.map(Math.abs));
    if (Math.abs(rawAlongSlope) > .06 || maxRawLongGrade > .1) reasons.push('source longitudinal slope');
    if (Math.abs(rawCrossSlope) > .08) reasons.push('source cross slope');
    if (maxCrossLevelEdit > 2 || maxResidual > 1.5) reasons.push('source cut/fill > small adaptation');
    if (stats.maxCurrentSourceDifference > 3) reasons.push('current bench hides source relief');
    const clearReasons = reasons.filter(r => !r.startsWith('source longitudinal') && !r.startsWith('source cross') && !r.startsWith('source cut/') && !r.startsWith('current bench'));
    const score = maxCrossLevelEdit * 3 + maxResidual * 2 + Math.abs(rawCrossSlope) * 25
      + Math.abs(rawAlongSlope) * 10 + stats.maxCurrentSourceDifference * 1.5 + Math.abs(station - marketStation) / 500;
    candidates.push({ id: `L${length}-S${Math.round(station)}-O${offset}`, lengthM: length, widthM: width,
      stationM: round(station), stationFromMarketM: round(station - marketStation), riverRouteIndex: reference.index,
      offsetM: offset, heading, center: [center.x, sample(center.x, center.z), center.z],
      roadReference: reference.point.toArray(), corners: corners.map(p => [p.x, p.z]),
      sourceWayId: nearestSourceRiver(reference.point.x, reference.point.z).osmId,
      sourcePlane: { meanHeightM: round(mean), alongGradePercent: round(rawAlongSlope * 100), crossGradePercent: round(rawCrossSlope * 100),
        maxIntervalAlongGradePercent: round(maxRawLongGrade * 100), maxPlaneResidualM: round(maxResidual), maxCrossLevelEditM: round(maxCrossLevelEdit),
        residualRangeM: range(sourceResidual), residualSignConvention: 'raw minus best-fit sloping plane',
        crossLevelCutFillRangeM: range(crossLevelEdit.map(v => -v)) },
      currentPlane: { meanHeightM: round(currentMean), alongGradePercent: round(currentAlongSlope * 100), crossGradePercent: round(currentCrossSlope * 100), maxIntervalAlongGradePercent: round(maxCurrentLongGrade * 100) },
      stats: Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, typeof v === 'number' ? round(v) : v])),
      sourceHeightRangeM: range(samples.map(p => p.raw)), currentBenchHeightRangeM: range(samples.map(p => p.current)),
      reasons, clearancePass: clearReasons.length === 0, sourceAndClearancePass: reasons.length === 0, score: round(score), samples });
  }
}
const feasible = candidates.filter(c => c.sourceAndClearancePass).sort((a, b) => b.lengthM - a.lengthM || a.score - b.score);
const clear = candidates.filter(c => c.clearancePass).sort((a, b) => b.lengthM - a.lengthM || a.score - b.score);
const top = [...new Map([...feasible.slice(0, 12), ...clear.slice(0, 18)].map(c => [c.id, c])).values()];
for (const c of top) {
  const native = c.samples.map(p => world.findGround(p.x, p.z));
  c.nativeSurface = { missing: native.filter(p => !p).length, heightRangeM: range(native.filter(Boolean).map(p => p.point.y)),
    maxAboveBenchM: round(Math.max(...native.map((hit, i) => hit ? hit.point.y - c.samples[i].current : Infinity))),
    minUpNormal: round(Math.min(...native.filter(Boolean).map(p => Math.abs(p.face?.normal.y ?? 1)))) };
  c.geographicCorners = c.corners.map(([x, z]) => project.unproject(x, z));
  c.marketFrameCenter = districtFrame(market, c.center[0], c.center[2]);
  c.stats.minFastRoadDistance = round(Math.min(...c.samples.map(p => world.index.nearest(p.x, p.z, true).distance)));
  c.stats.minFastRoadEdgeClearanceM = round(c.stats.minFastRoadDistance - 7);
  const branches = c.samples.map(p => exactNearest(branchRoads, p.x, p.z));
  const nearestBranch = branches.reduce((best, p) => p.distance < best.distance ? p : best, { distance: Infinity });
  c.stats.minBranchDistance = round(nearestBranch.distance); c.stats.branchOsmId = nearestBranch.osmId;
  c.nearestBranch = { ...nearestBranch, distance: round(nearestBranch.distance), point: nearestBranch.point.map(v => round(v)) };
  const waters = c.samples.map(p => exactNearest(mappedWaterways, p.x, p.z));
  const water = waters.reduce((best, p) => p.distance < best.distance ? p : best, { distance: Infinity });
  c.nearestMappedWaterway = { osmId: water.osmId, tags: water.tags, distanceM: round(water.distance) };
  c.longitudinalProfile = [...new Set(c.samples.map(p => p.along))].map(along => {
    const row = c.samples.filter(p => p.along === along), center = row.find(p => p.cross === 0);
    return { stationM: round(along + c.lengthM / 2), x: round(center.x), z: round(center.z), rawCenterM: round(center.raw),
      rawAcrossWidthM: range(row.map(p => p.raw)), currentBenchCenterM: round(center.current),
      currentNativeCenterM: round(world.findGround(center.x, center.z).point.y),
      crossLevelTargetM: round(c.sourcePlane.meanHeightM + c.sourcePlane.alongGradePercent / 100 * along) };
  });
  c.samples = c.samples.map(p => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, round(v)])));
}
const rejectionCounts = {};
for (const c of candidates) for (const reason of c.reasons) rejectionCounts[reason] = (rejectionCounts[reason] ?? 0) + 1;
const selected = top.find(c => c.id === 'L128-S148-O92') ?? top.find(c => c.sourceAndClearancePass);
if (!selected) throw new Error('No candidate passed the declared source/clearance screen');
const selectedForward = new THREE.Vector3(Math.sin(selected.heading), 0, Math.cos(selected.heading));
const selectedLandward = new THREE.Vector3(Math.cos(selected.heading), 0, -Math.sin(selected.heading));
const sitePoint = (along, offset = 0) => new THREE.Vector3(...selected.center)
  .addScaledVector(selectedForward, along).addScaledVector(selectedLandward, offset);
const xz = p => [round(p.x), round(p.z)];
function pathAudit(id, points, widthM, explanation) {
  const trace = [], source = [], native = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(length / 2));
    for (let j = i === 1 ? 0 : 1; j <= steps; j++) {
      const t = j / steps, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      const distance = trace.length ? trace.at(-1).stationM + Math.hypot(x - trace.at(-1).x, z - trace.at(-1).z) : 0;
      const raw = sample(x, z), current = world.findGround(x, z)?.point.y;
      const normal = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
      const crossHeights = [-widthM / 2, 0, widthM / 2].map(offset => sample(x + normal[0] * offset, z + normal[1] * offset));
      const statics = scenery.records.filter(r => r.category !== 'forest' && r.category !== 'bankReed');
      const minStatic = Math.min(...statics.map(r => Math.hypot(x - r.x, z - r.z) - r.radius - widthM / 2));
      source.push(raw); native.push(current);
      trace.push({ stationM: distance, x, z, rawCenterM: raw, currentNativeCenterM: current,
        rawWidthRangeM: range(crossHeights), minSolidSceneryEdgeClearanceM: minStatic });
    }
  }
  let maxRawGrade = 0, maxNativeGrade = 0;
  for (let i = 1; i < trace.length; i++) {
    const ds = trace[i].stationM - trace[i - 1].stationM;
    maxRawGrade = Math.max(maxRawGrade, Math.abs(trace[i].rawCenterM - trace[i - 1].rawCenterM) / ds);
    maxNativeGrade = Math.max(maxNativeGrade, Math.abs(trace[i].currentNativeCenterM - trace[i - 1].currentNativeCenterM) / ds);
  }
  const lengthM = trace.at(-1).stationM, meanS = trace.reduce((s, p) => s + p.stationM, 0) / trace.length;
  const meanY = source.reduce((s, y) => s + y, 0) / source.length;
  const fittedSlope = trace.reduce((s, p) => s + (p.stationM - meanS) * (p.rawCenterM - meanY), 0)
    / trace.reduce((s, p) => s + (p.stationM - meanS) ** 2, 0);
  const targetSlope = THREE.MathUtils.clamp(fittedSlope, -.06, .06);
  const grading = trace.map(p => {
    const target = meanY + targetSlope * (p.stationM - meanS);
    p.independentSixPercentFitM = target;
    return { max: Math.max(...p.rawWidthRangeM.map(y => Math.abs(target - y))), native: Math.abs(target - p.currentNativeCenterM) };
  });
  const nearbyVisualIds = scenery.records.filter(r => ['forest', 'bankReed'].includes(r.category)
    && trace.some(p => Math.hypot(p.x - r.x, p.z - r.z) < widthM / 2 + r.radius + 2)).map(r => r.id);
  return { id, status: 'proposed service surface; not built or native-drive validated', explanation,
    widthM, points: points.map(p => p.map(v => round(v))), lengthM: round(lengthM),
    maxRaw2mSampleGradePercent: round(maxRawGrade * 100), maxCurrentNative2mSampleGradePercent: round(maxNativeGrade * 100),
    rawHeightRangeM: range(source), currentNativeHeightRangeM: range(native),
    minSolidSceneryEdgeClearanceM: round(Math.min(...trace.map(p => p.minSolidSceneryEdgeClearanceM))),
    visualSceneryIdsRequiringReview: nearbyVisualIds,
    independentGradingScreen: { maxTargetGradePercent: round(Math.abs(targetSlope) * 100),
      maxSourceCutFillAcrossWidthM: round(Math.max(...grading.map(g => g.max))),
      maxCurrentNativeCutFillCenterM: round(Math.max(...grading.map(g => g.native))),
      caution: 'Independent least-squares fit only; adjacent route-piece endpoints are not welded. This is a cut/fill screening bound, not an approved connected construction profile.' },
    profile: trace.map(p => Object.fromEntries(Object.entries(p).map(([key, value]) => [key, typeof value === 'number' ? round(value) : value]))),
  };
}
const branch = branchRoads.find(r => r.osmId === selected.nearestBranch.osmId);
const featureStart = xz(sitePoint(-selected.lengthM / 2)), featureEnd = xz(sitePoint(selected.lengthM / 2));
const returnNorth = xz(sitePoint(selected.lengthM / 2, 16)), returnSouth = xz(sitePoint(-selected.lengthM / 2, 16));
const entryAnchor = exactNearest([branch], ...featureStart).point;
const exitAnchor = exactNearest([branch], ...returnSouth).point;
function branchPrefix(anchor) {
  const result = [branch.points[0]];
  let bestSegment = 1, best = Infinity;
  for (let i = 1; i < branch.points.length; i++) {
    const segment = exactNearest([{ ...branch, points: [branch.points[i - 1], branch.points[i]] }], ...anchor);
    if (segment.distance < best) { best = segment.distance; bestSegment = i; }
  }
  for (let i = 1; i < bestSegment; i++) result.push(branch.points[i]);
  result.push(anchor); return result;
}
const northernArc = Array.from({ length: 17 }, (_, i) => {
  const angle = i / 16 * Math.PI;
  return xz(sitePoint(selected.lengthM / 2 + 8 * Math.sin(angle), 8 - 8 * Math.cos(angle)));
});
const returnPoints = Array.from({ length: 17 }, (_, i) => xz(sitePoint(selected.lengthM / 2 - i * 8, 16)));
const exitRoad = atStation(selected.stationM + selected.lengthM / 2).point;
selected.status = 'preferred terrain-screen candidate; access/return grading and native jump validation remain conditions';
selected.phases = [
  { id: 'runup', startM: 0, endM: 60, target: '35–45km/h planning range; uphill site has not been driven' },
  { id: 'ramp-reservation', startM: 60, endM: 68, target: '8m spatial reservation; no ramp geometry selected' },
  { id: 'landing-settle', startM: 68, endM: 88, target: '20m reservation beyond ramp; no site flight acceptance' },
  { id: 'braking-runout', startM: 88, endM: 123, target: '35m low-speed stopping reservation' },
  { id: 'spare', startM: 123, endM: 128, target: '5m before low-speed service return' },
];
selected.access = {
  status: 'conditional; requires new explicit source-aligned branch surface plus authored entry/turn/return; not an existing playable road loop',
  sourceBranch: { osmId: branch.osmId, tags: branch.tags, sharedRiverNode: branch.nodeIds[0],
    note: 'Mapped residential road geometry is real, but only the main river road currently has a playable asphalt mesh.' },
  sourceBranchAccess: pathAudit('source-branch-access', branchPrefix(entryAnchor), 8, 'Follow OSM593436487 from its real river-road junction; no new crossing is invented.'),
  entryConnector: pathAudit('entry-connector', [entryAnchor, featureStart], 8, 'Approximately37m source-respecting connector south of the runway; requires a low-speed turning apron.'),
  northernTurn: pathAudit('northern-turn', northernArc, 8, 'Illustrative8m-radius low-speed U-turn; current grades are excessive and need a connected localized construction profile.'),
  parallelReturn: pathAudit('parallel-return', returnPoints, 6, 'Authored low-speed return16m landward of jump centreline, back to the same source road; not an OSM road claim.'),
  exitConnector: pathAudit('exit-connector', [returnSouth, exitAnchor], 8, 'Return south to OSM593436487 rather than descend the steep bank directly to the fast road.'),
  sourceBranchReturn: pathAudit('source-branch-return', [...branchPrefix(exitAnchor)].reverse(), 8, 'Rejoin the same real river-road junction at low speed.'),
  rejectedDirectExit: pathAudit('rejected-direct-exit', [featureEnd, xz(exitRoad)], 8, 'Reject: steep raw slope and current road-bench cut bank, plus mapped CU frontage nearby.'),
};
// Refine the selected footprint at1m interpolation spacing. This improves
// bounds inside the same30m source samples; it is not a finer terrain survey.
const dense = [];
for (let along = -64; along <= 64; along++) for (let cross = -8; cross <= 8; cross++) {
  const p = sitePoint(along, cross), raw = sample(p.x, p.z), native = world.findGround(p.x, p.z).point.y;
  const target = selected.sourcePlane.meanHeightM + selected.sourcePlane.alongGradePercent / 100 * along;
  dense.push({ along, cross, raw, native, target });
}
let maxLocalRawLong = 0, maxLocalRawCross = 0;
for (const p of dense) {
  if (p.along < 64) maxLocalRawLong = Math.max(maxLocalRawLong, Math.abs(dense.find(q => q.along === p.along + 1 && q.cross === p.cross).raw - p.raw));
  if (p.cross < 8) maxLocalRawCross = Math.max(maxLocalRawCross, Math.abs(dense.find(q => q.along === p.along && q.cross === p.cross + 1).raw - p.raw));
}
selected.denseAudit = { sampleCount: dense.length, sampleStepM: 1,
  caution: 'Bilinear interpolation of the same Copernicus GLO-30 DSM, not a1m survey.',
  maxRawLocalAlongGradePercent: round(maxLocalRawLong * 100), maxRawLocalCrossGradePercent: round(maxLocalRawCross * 100),
  rawHeightRangeM: range(dense.map(p => p.raw)), currentNativeHeightRangeM: range(dense.map(p => p.native)),
  maxSourceCrossLevelEditM: round(Math.max(...dense.map(p => Math.abs(p.target - p.raw)))),
  sourceCrossLevelCutFillRangeM: range(dense.map(p => p.target - p.raw)),
  maxCurrentNativeCrossLevelEditM: round(Math.max(...dense.map(p => Math.abs(p.target - p.native)))) };
const junctionPoint = branch.points[0], junctionNear = world.index.nearest(...junctionPoint, true);
const junctionGround = world.findGround(...junctionPoint);
selected.access.junction = { sourceNodeId: branch.nodeIds[0], xz: junctionPoint.map(v => round(v)),
  sharedSourceRiverWayIds: sourceRiverRoads.filter(r => r.nodeIds.includes(branch.nodeIds[0])).map(r => r.osmId),
  rawDsmHeightM: round(sample(...junctionPoint)), currentNativeHeightM: round(junctionGround.point.y),
  currentRoadProfileHeightM: round(junctionNear.y), horizontalDistanceToCurrentRoadM: round(junctionNear.distance),
  nativeRoadHeightDifferenceM: round(junctionGround.point.y - junctionNear.y),
  construction: 'A new explicit service-road mesh must weld at this real shared-node junction. Source branch is currently terrain only, not playable asphalt.' };
selected.access.rejectedNorthernTurn = selected.access.northernTurn;
selected.access.rejectedNorthernTurn.status = 'rejected as an ungraded drive-through turn; retained for comparison';
delete selected.access.northernTurn;
const bay = { along: [32, 56], cross: [-4, 20] }, baySamples = [];
const bayTarget = (along, cross) => selected.sourcePlane.meanHeightM
  + selected.sourcePlane.alongGradePercent / 100 * along + .06 * cross;
for (let along = bay.along[0]; along <= bay.along[1]; along++) for (let cross = bay.cross[0]; cross <= bay.cross[1]; cross++) {
  const p = sitePoint(along, cross), raw = sample(p.x, p.z), native = world.findGround(p.x, p.z).point.y;
  baySamples.push({ along, cross, x: p.x, z: p.z, raw, native, target: bayTarget(along, cross) });
}
const stoppedArc = Array.from({ length: 17 }, (_, i) => {
  const angle = i / 16 * Math.PI; return xz(sitePoint(44 + 8 * Math.sin(angle), 8 - 8 * Math.cos(angle)));
});
selected.access.optionalStoppedTurnBay = {
  status: 'conditional construction footprint for a stopped/backing maneuver only; no native maneuver acceptance',
  frameRelativeToSelectedCenter: bay, corners: [[32, -4], [56, -4], [56, 20], [32, 20]].map(([a, o]) => xz(sitePoint(a, o))),
  widthM: 24, lengthM: 24, stationRangeM: [96, 120], illustrativeTurnStartStationM: 108,
  maneuverCenterline: stoppedArc,
  brakingRule: 'Keep all128m of straight runout open. Stop on the straight first, then back/reposition into this bay as needed; station108 is not the end of the35m braking reserve.',
  gradingTarget: { alongGradePercent: selected.sourcePlane.alongGradePercent, crossGradePercent: 6,
    steepestCombinedGradePercent: round(Math.hypot(selected.sourcePlane.alongGradePercent, 6)),
    description: 'Small banked plane sharing runway centreline heights; intended for low-speed maneuver after stopping. The transition from the cross-level runway requires design.' },
  denseAudit: { samples: baySamples.length, sampleStepM: 1,
    rawHeightRangeM: range(baySamples.map(p => p.raw)), currentNativeHeightRangeM: range(baySamples.map(p => p.native)),
    maxSourceCutFillM: round(Math.max(...baySamples.map(p => Math.abs(p.raw - p.target)))),
    maxCurrentNativeCutFillM: round(Math.max(...baySamples.map(p => Math.abs(p.native - p.target)))),
    sourceCutFillRangeM: range(baySamples.map(p => p.target - p.raw)),
    minFastRoadCenterDistanceM: round(Math.min(...baySamples.map(p => world.index.nearest(p.x, p.z, true).distance))),
    minSourceBranchDistanceM: round(Math.min(...baySamples.map(p => exactNearest(branchRoads, p.x, p.z).distance))),
    minSolidSceneryEdgeClearanceM: round(Math.min(...baySamples.flatMap(p => scenery.records.filter(r => !['forest', 'bankReed'].includes(r.category)).map(r => Math.hypot(p.x - r.x, p.z - r.z) - r.radius)))),
    waterSamples: baySamples.filter(p => Math.abs(p.raw - 24.5) < .02).length,
    mappedBuildingSamples: baySamples.filter(p => mappedBuildings.some(b => insidePolygon(p.x, p.z, b.points))).length },
};
const revisedReturn = Array.from({ length: 28 }, (_, i) => xz(sitePoint(44 - i * 4, 16)));
selected.access.parallelReturn = pathAudit('parallel-return', revisedReturn, 6,
  'Conditional authored service lane after a full stop/reposition in the bay; follows terrain back south to the same real branch. No OSM loop claim.');
const returnTargetNorth = bayTarget(44, 16);
selected.access.parallelReturn.connectedTarget = { targetNorthM: round(returnTargetNorth), alongDirectionGradePercent: -6,
  targetSouthM: round(returnTargetNorth - .06 * 108),
  maxSourceAcrossWidthEditM: round(Math.max(...selected.access.parallelReturn.profile.flatMap(p => p.rawWidthRangeM.map(y => Math.abs(returnTargetNorth - .06 * p.stationM - y))))),
  maxNativeCenterEditM: round(Math.max(...selected.access.parallelReturn.profile.map(p => Math.abs(returnTargetNorth - .06 * p.stationM - p.currentNativeCenterM)))),
  note: 'Connects to the illustrative stopped bay at its north end. Southern exit connector and branch still require a welded final profile.' };
selected.access.parallelReturn.profile.forEach(p => { p.connectedTargetM = round(returnTargetNorth - .06 * p.stationM); });
selected.readyForBuild = false;
selected.reasonNotBuildReady = 'Source footprint is promising, but source-aligned branch construction, welded access profiles, bank transitions and stopped maneuver/native flight remain unapproved and untested.';
selected.constructionLimitations = [
  'The runway can retain its broad source grade with a small cross-level fit; it is not naturally level.',
  'The northern-edge turn is rejected. The optional stopped bay/return grading screen is conditional and never shortens the full straight braking runout.',
  'Any connected surface must weld to the existing main road and preserve the full14m through carriageway and shoulders.',
  'No service route is authorized as implemented geometry by this scouting report.',
];
const report = {
  version: 1, status: 'offline scouting only; no jump built or flight validated', sources: data.sources,
  coordinateSystem: { originLonLat: data.origin, units: 'metres', x: 'east', z: 'south', heightDatum: 'EGM2008' },
  cutFillSignConvention: 'target minus source DSM; positive means fill, negative means cut. Residual fields state their separate convention.',
  footprintAssumption: { longOptionM: 128, shortComparisonsM: [112, 96], widthM: 16,
    targetSequenceM: { runup: 60, ramp: 8, landing: 20, brakingRunout: 35 },
    note: '123m arithmetic reserve only. No flight, speed or stopping acceptance is claimed.' },
  sampling: { alongStepM: 8, crossStepM: 4, stationStepM: 12, searchDistanceAlongRiverFromMarketM: [-1000, 1000],
    caution: 'All sub-30m samples bilinearly interpolate the Copernicus DSM; no added survey detail. Source is DSM, including vegetation/buildings.' },
  acceptanceScreen: { minFastRoadCenterlineDistanceM: 12, minMappedBranchCenterlineDistanceM: 6,
    minDoorDistanceM: 15, sourceMeanLongGradePercent: 6, sourceMax8mIntervalLongGradePercent: 10,
    sourceCrossGradePercent: 8, sourceMaxCrossLevelCutFillM: 2, sourceMaxPlaneResidualM: 1.5,
    maxCurrentBenchVsSourceDifferenceM: 3, preserveAllExistingCourtPockets: true },
  summary: { scanned: candidates.length, clearancePass: clear.length, sourceAndClearancePass: feasible.length,
    feasible128m: feasible.filter(c => c.lengthM === 128).length, rejectionCounts },
  selected,
  candidates: top,
  bestRejectedNearMarket: candidates.filter(c => Math.abs(c.stationFromMarketM) < 250).sort((a, b) => a.score - b.score).slice(0, 5).map(({ samples, ...c }) => c),
  limitations: ['No ramp or runtime/compiled-data edits.', 'No surveyed shoreline or road-deck elevations.',
    'Static scenery collision is screened separately from removable visual trees/reeds.',
    'The current terrain mesh has 24m spacing; a future accepted corridor would need explicit fine surfaces and native truck testing.',
    'OSM widths/plots are incomplete; a clearance pass does not establish land ownership or a real-world vacant yard.'],
};
if (digest(Buffer.from(world.collision.attributes.position.array.buffer)) !== staticHash) throw new Error('Scout changed native static collision');
for (const file of sourceFiles) if (digest(read(file)) !== initialHashes[file]) throw new Error('Scout changed compiled source data');
report.sourceFilesUnchanged = initialHashes;
const output = path.join(root, 'docs/plans/river-market-jump/scout.json');
fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ output, ...report.summary, selected: { id: selected.id, lengthM: selected.lengthM,
  widthM: selected.widthM, sourceDenseMaxEditM: selected.denseAudit.maxSourceCrossLevelEditM,
  optionalBayMaxSourceEditM: selected.access.optionalStoppedTurnBay.denseAudit.maxSourceCutFillM,
  returnMaxSourceEditM: selected.access.parallelReturn.connectedTarget.maxSourceAcrossWidthEditM,
  readyForBuild: false } }, null, 2));
world.dispose();
