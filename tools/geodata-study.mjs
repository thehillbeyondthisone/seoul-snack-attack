// Offline-first real-geography study; raw files stay in ignored _work.
// node tools/geodata-study.mjs [--fetch]
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import * as THREE from 'three';
import { parseOsm, projection, importRoads, namedRoute, roadLength } from './geodata/osm.mjs';

const root = path.resolve(import.meta.dirname, '..');
const scratch = path.join(root, '_work/geodata-study');
const bbox = [127.335, 37.575, 127.395, 37.620];
const osmUrl = `https://api.openstreetmap.org/api/0.6/map?bbox=${bbox.join(',')}`;
const demUrl = 'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N37_00_E127_00_DEM/Copernicus_DSM_COG_10_N37_00_E127_00_DEM.tif';
const files = [['yangpyeong.osm', osmUrl], ['N37E127-dem.tif', demUrl]];
fs.mkdirSync(scratch, { recursive: true });
for (const [name, url] of files) {
  const file = path.join(scratch, name);
  if (!fs.existsSync(file)) {
    if (!process.argv.includes('--fetch')) throw new Error(`Missing ${file}; rerun with --fetch to download the public source.`);
    const response = await fetch(url, { headers: { 'User-Agent': 'SeoulSnackAttack-geodata-study/1.0' }, signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}; no substitute data will be generated.`);
    const body = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(file + '.download', body); fs.renameSync(file + '.download', file);
  }
}
const osmBuffer = fs.readFileSync(path.join(scratch, files[0][0]));
const demBuffer = fs.readFileSync(path.join(scratch, files[1][0]));
const osm = parseOsm(osmBuffer.toString('utf8')), project = projection(bbox), roads = importRoads(osm, project);

// Read the georeference rather than assuming a TIFF tile's origin. COG is
// classic little-endian TIFF here. Unsupported inputs fail explicitly.
function tiffNumbers(buffer, wanted) {
  if (buffer.toString('ascii', 0, 2) !== 'II' || buffer.readUInt16LE(2) !== 42) throw new Error('Expected classic little-endian GeoTIFF');
  const ifd = buffer.readUInt32LE(4), count = buffer.readUInt16LE(ifd);
  for (let i = 0; i < count; i++) {
    const at = ifd + 2 + i * 12;
    if (buffer.readUInt16LE(at) !== wanted) continue;
    const type = buffer.readUInt16LE(at + 2);
    if (![3, 12].includes(type)) throw new Error(`Unsupported numeric GeoTIFF tag ${wanted}`);
    const n = buffer.readUInt32LE(at + 4), offset = buffer.readUInt32LE(at + 8);
    return Array.from({ length: n }, (_, j) => type === 12 ? buffer.readDoubleLE(offset + j * 8) : buffer.readUInt16LE((n <= 2 ? at + 8 : offset) + j * 2));
  }
  throw new Error(`Missing GeoTIFF tag ${wanted}`);
}
const scale = tiffNumbers(demBuffer, 33550), tie = tiffNumbers(demBuffer, 33922), geoKeys = tiffNumbers(demBuffer, 34735);
const rasterType = Array.from({ length: geoKeys[3] }, (_, i) => geoKeys.slice(4 + i * 4, 8 + i * 4)).find((k) => k[0] === 1025);
if (rasterType?.[3] !== 2) throw new Error('Expected RasterPixelIsPoint DEM; tiepoints must identify sample centres');
const meta = await sharp(demBuffer).metadata();
if (meta.depth !== 'float' || meta.channels !== 1 || meta.width !== 3600 || meta.height !== 3600) throw new Error('Unexpected GLO-30 raster');
// RasterPixelIsPoint: the TIFF tie point is a sample centre, not a cell
// corner. No half-pixel offset. Keep a guard for bilinear bbox sampling.
const rasterX = (lon) => (lon - tie[3]) / scale[0] + tie[0];
const rasterY = (lat) => (tie[4] - lat) / scale[1] + tie[1];
const left = Math.floor(rasterX(bbox[0])) - 1, top = Math.floor(rasterY(bbox[3])) - 1;
const width = Math.ceil(rasterX(bbox[2])) - left + 2, height = Math.ceil(rasterY(bbox[1])) - top + 2;
if (left < 0 || top < 0 || left + width > meta.width || top + height > meta.height) throw new Error('Study crosses source tile boundary');
const raw = await sharp(demBuffer).extract({ left, top, width, height }).raw({ depth: 'float' }).toBuffer({ resolveWithObject: true });
const floats = new Float32Array(raw.data.buffer, raw.data.byteOffset, raw.data.length / 4), raster = [];
for (let i = 0; i < width * height; i++) {
  const h = floats[i * raw.info.channels];
  if (!Number.isFinite(h) || h < -100 || h > 9000) throw new Error('NoData or invalid terrain sample');
  raster.push(h);
}
const sample = (x, z) => {
  const [lon, lat] = project.unproject(x, z), fx = rasterX(lon) - left, fy = rasterY(lat) - top;
  const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
  if (ix < 0 || iy < 0 || ix + 1 >= width || iy + 1 >= height) throw new Error('Terrain sample outside extract');
  const h = (xx, yy) => raster[yy * width + xx];
  return (h(ix, iy) * (1 - tx) + h(ix + 1, iy) * tx) * (1 - ty) + (h(ix, iy + 1) * (1 - tx) + h(ix + 1, iy + 1) * tx) * ty;
};
const round = (v) => Math.round(v * 1000) / 1000;
const routes = [
  ['북한강로', 'riverside', 'Bukhangang riverside'],
  ['황순원로', 'hillside', 'Hwangsunwon hillside'],
].map(([name, id, label]) => {
  const route = namedRoute(roads, name);
  if (route.length < 2000) throw new Error(`No continuous surface route for ${name}`);
  const curve = new THREE.CatmullRomCurve3(route.points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  curve.arcLengthDivisions = Math.max(2000, route.points.length * 30);
  const n = Math.ceil(curve.getLength() / 5), points = curve.getSpacedPoints(n).map((p) => [p.x, p.z]);
  const originalHeights = points.map(([x, z]) => sample(x, z));
  // The DSM contains trees/buildings. A 55 m moving average makes a first
  // road profile, never a surveyed road-height claim. No grade clamp.
  const heights = originalHeights.map((_, i, a) => {
    const window = a.slice(Math.max(0, i - 5), Math.min(a.length, i + 6)); return window.reduce((s, v) => s + v, 0) / window.length;
  });
  const sourceProfileMaxGrade = Math.max(...heights.slice(1).map((h, i) => Math.abs(h - heights[i]) / Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]))) * 100;
  // The playable riverside profile is adapted, not surveyed. Project toward
  // a 6% grade envelope and smooth vertical curvature. Keep the raw DSM and
  // report the largest edit; do not mistake tree/cliff pixels for road grade.
  if (id === 'riverside') for (let pass = 0; pass < 160; pass++) {
    const previous = heights.slice();
    for (let i = 1; i < n; i++) heights[i] = previous[i] * .5 + (previous[i - 1] + previous[i + 1]) * .25;
    for (let i = 1; i <= n; i++) {
      const limit = .06 * Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
      heights[i] = Math.max(heights[i - 1] - limit, Math.min(heights[i - 1] + limit, heights[i]));
    }
    for (let i = n - 1; i >= 0; i--) {
      const limit = .06 * Math.hypot(points[i][0] - points[i + 1][0], points[i][1] - points[i + 1][1]);
      heights[i] = Math.max(heights[i + 1] - limit, Math.min(heights[i + 1] + limit, heights[i]));
    }
  }
  let maxGrade = 0, maxProfileEdit = 0, minRadius = Infinity, longestOpen = 0, run = 0;
  const length = roadLength(points), step = length / n;
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    maxGrade = Math.max(maxGrade, Math.abs(heights[i] - heights[i - 1]) / d);
    maxProfileEdit = Math.max(maxProfileEdit, Math.abs(heights[i] - originalHeights[i]));
    // Windowed circumradius: avoids presenting tiny digitisation kinks as
    // literal street corners. This is a plan screen, not a handling proof.
    const a = points[Math.max(0, i - 5)], b = points[i], c = points[Math.min(n, i + 5)];
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1]), bc = Math.hypot(c[0] - b[0], c[1] - b[1]), ac = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const cross = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    const radius = cross > .001 ? ab * bc * ac / (2 * cross) : Infinity;
    if (i >= 5 && i <= n - 5) minRadius = Math.min(minRadius, radius);
    run = radius >= 150 ? run + step : 0; longestOpen = Math.max(longestOpen, run);
  }
  return { id, name, label, sourceWayIds: route.osmIds, sourceNodeCount: route.points.length,
    sourceLengthM: round(route.length), lengthM: round(length), testWidthM: 14,
    playable: id === 'riverside',
    profile: id === 'riverside' ? 'Adapted DSM profile: 55 m mean, vertical smoothing, 6% grade bound; not surveyed road heights' : 'Unadapted DSM comparison only; tight bends and uncertain road heights; not playable',
    stats: { maxGradePercent: round(maxGrade * 100), minWindowedRadiusM: round(minRadius), longestRadius150mRunM: round(longestOpen),
      sourceProfileMaxGradePercent: round(sourceProfileMaxGrade), maxProfileEditM: round(maxProfileEdit), minHeightM: round(Math.min(...heights)), maxHeightM: round(Math.max(...heights)) },
    points: points.map(([x, z], i) => [round(x), round(heights[i]), round(z)]) };
});
const data = {
  version: 1, title: 'Yangpyeong river + hills driving study', bbox, origin: project.origin,
  extent: { width: round(project.width), depth: round(project.depth) },
  sources: {
    osm: { url: osmUrl, sha256: createHash('sha256').update(osmBuffer).digest('hex'), license: 'ODbL-1.0', credit: '© OpenStreetMap contributors', licenseUrl: 'https://www.openstreetmap.org/copyright' },
    dem: { url: demUrl, sha256: createHash('sha256').update(demBuffer).digest('hex'), product: 'Copernicus GLO-30 (AWS 2021 release), DSM; EGM2008 heights',
      credit: 'produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved',
      licenseUrl: 'https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM' },
  },
  terrain: { width, height, pixelReference: 'RasterPixelIsPoint; tiepoints are sample centres', west: tie[3] + (left - tie[0]) * scale[0], north: tie[4] - (top - tie[1]) * scale[1],
    lonStep: scale[0], latStep: scale[1], heights: raster.map(round), min: round(Math.min(...raster)), max: round(Math.max(...raster)) },
  roads: roads.map((r) => ({ osmId: r.osmId, tags: r.tags, points: r.points.map((p) => p.map(round)) })), routes,
};
fs.mkdirSync(path.join(root, 'public/data'), { recursive: true });
fs.writeFileSync(path.join(root, 'public/data/yangpyeong-study.json'), JSON.stringify(data));

// Durable source-data plan preview, not a concept painting or driving proof.
const imageWidth = 1000, imageHeight = Math.round(imageWidth * project.depth / project.width), rgb = Buffer.alloc(imageWidth * imageHeight * 3);
for (let y = 0; y < imageHeight; y++) for (let x = 0; x < imageWidth; x++) {
  const xx = (x / (imageWidth - 1) - .5) * project.width, zz = (y / (imageHeight - 1) - .5) * project.depth;
  const h = sample(xx, zz), t = Math.min(1, (h - 25) / 350);
  const dx = (sample(Math.max(-project.width / 2, xx - 8), zz) - sample(Math.min(project.width / 2, xx + 8), zz)) / 16;
  const dz = (sample(xx, Math.max(-project.depth / 2, zz - 8)) - sample(xx, Math.min(project.depth / 2, zz + 8))) / 16;
  const shade = Math.max(.45, Math.min(1.2, .87 + dx * .3 + dz * .2));
  const color = Math.abs(h - 24.5) < .02 ? [72, 122, 139] : [166 - 102 * t, 183 - 78 * t, 148 - 74 * t];
  for (let c = 0; c < 3; c++) rgb[(y * imageWidth + x) * 3 + c] = Math.min(255, color[c] * shade);
}
const bg = await sharp(rgb, { raw: { width: imageWidth, height: imageHeight, channels: 3 } }).png().toBuffer();
const svgPath = (p) => p.map(([x, z], i) => `${i ? 'L' : 'M'}${((x / project.width + .5) * imageWidth).toFixed(1)},${((z / project.depth + .5) * imageHeight).toFixed(1)}`).join(' ');
const roadPaths = roads.map((r) => `<path d="${svgPath(r.points)}"/>`).join('');
const routePaths = routes.map((r, i) => `<path d="${svgPath(r.points.map(([x, , z]) => [x, z]))}" fill="none" stroke="${i ? '#bfedff' : '#ffc672'}" stroke-width="5" stroke-linejoin="round"/>`).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${imageHeight + 190}" viewBox="0 0 1000 ${imageHeight + 190}">
<rect width="100%" height="100%" fill="#111d25"/><image href="data:image/png;base64,${bg.toString('base64')}" width="1000" height="${imageHeight}"/>
<g fill="none" stroke="#243c35" stroke-width="1.2" opacity=".6">${roadPaths}</g>${routePaths}
<rect x="20" y="20" width="530" height="108" rx="8" fill="#111d25" fill-opacity=".92"/>
<g font-family="Segoe UI, sans-serif" fill="#f1f4ee"><text x="38" y="52" font-size="24">Real roads. Real river valley. Room to drive.</text>
<text x="38" y="81" font-size="17">Yangpyeong · ${(project.width / 1000).toFixed(1)} × ${(project.depth / 1000).toFixed(1)} km · north ↑</text>
<text x="38" y="109" font-size="15">OSM road geometry + Copernicus 30 m elevation</text>
<text x="25" y="${imageHeight + 34}" font-size="20" fill="#ffc672">Riverside test · ${(routes[0].lengthM / 1000).toFixed(2)} km</text>
<text x="510" y="${imageHeight + 34}" font-size="20" fill="#bfedff">Hillside reference · needs bend redesign</text>
<text x="25" y="${imageHeight + 64}" font-size="15">14 m test roads · no buildings yet · geometry study; player driving acceptance pending</text>
<text x="25" y="${imageHeight + 95}" font-size="13">© OpenStreetMap contributors · ODbL · openstreetmap.org/copyright</text>
<text x="25" y="${imageHeight + 120}" font-size="12">produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018</text>
<text x="25" y="${imageHeight + 140}" font-size="12">provided under COPERNICUS by the European Union and ESA; all rights reserved</text>
<path d="M810,${imageHeight - 36}h${1000 / project.width * 500}" stroke="#fff" stroke-width="3"/><text x="810" y="${imageHeight - 48}" font-size="14">500 m</text></g></svg>`;
const preview = path.join(root, 'tools/blender/previews/yangpyeong-study-plan.png');
await sharp(Buffer.from(svg)).png().toFile(preview);
console.log(JSON.stringify({ extent: data.extent, terrain: { width, height, min: data.terrain.min, max: data.terrain.max }, roads: roads.length,
  routes: routes.map(({ points, ...r }) => r), data: 'public/data/yangpyeong-study.json', preview }, null, 2));
