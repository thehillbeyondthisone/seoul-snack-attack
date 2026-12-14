// Extend ONLY terrain coverage westward from the cached Copernicus tile.
// The existing OSM study and its provenance are preserved as the reference.
import fs from 'node:fs';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { buildValleyLayout, routeStats } from '../src/world/rural-valley-layout.js';
import { terrainSampler } from '../src/world/geodata-study.js';

const base = JSON.parse(fs.readFileSync('public/data/yangpyeong-study.json'));
const dem = fs.readFileSync('_work/geodata-study/N37E127-dem.tif');
if (createHash('sha256').update(dem).digest('hex') !== base.sources.dem.sha256) throw new Error('DEM source digest changed');
function tag(wanted) {
  if (dem.toString('ascii', 0, 2) !== 'II' || dem.readUInt16LE(2) !== 42) throw new Error('Expected classic little-endian TIFF');
  const ifd = dem.readUInt32LE(4), count = dem.readUInt16LE(ifd);
  for (let i = 0; i < count; i++) {
    const at = ifd + 2 + i * 12; if (dem.readUInt16LE(at) !== wanted) continue;
    const type = dem.readUInt16LE(at + 2), n = dem.readUInt32LE(at + 4), offset = dem.readUInt32LE(at + 8);
    if (![3, 12].includes(type)) throw new Error('Unsupported numeric TIFF tag');
    return Array.from({ length: n }, (_, j) => type === 12 ? dem.readDoubleLE(offset + j * 8) : dem.readUInt16LE((n <= 2 ? at + 8 : offset) + j * 2));
  }
  throw new Error(`Missing TIFF tag ${wanted}`);
}
const scale = tag(33550), tie = tag(33922), keys = tag(34735);
if (!Array.from({length: keys[3]}, (_, i) => keys.slice(4 + i * 4, 8 + i * 4)).some(k => k[0] === 1025 && k[3] === 2)) throw new Error('Expected sample-centre DEM');
const bbox = [127.310, 37.570, 127.395, 37.625], k = Math.PI / 180 * 6371008.8, kx = k * Math.cos(base.origin[1] * Math.PI / 180);
const left = Math.floor((bbox[0] - tie[3]) / scale[0]) - 1, top = Math.floor((tie[4] - bbox[3]) / scale[1]) - 1;
const width = Math.ceil((bbox[2] - tie[3]) / scale[0]) - left + 2, height = Math.ceil((tie[4] - bbox[1]) / scale[1]) - top + 2;
const {data: raw, info} = await sharp(dem).extract({left, top, width, height}).raw({depth:'float'}).toBuffer({resolveWithObject:true});
const floats = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
const heights = Array.from({length:width * height}, (_, i) => floats[i * info.channels]);
if (heights.length !== width * height || !heights.every(h => Number.isFinite(h) && h > -100 && h < 9000)) throw new Error('Invalid DSM samples');
const data = {...base, title:'Yangpyeong river + hill circuit', terrainBbox:bbox,
  extent: { minX:(bbox[0] - base.origin[0]) * kx, maxX:(bbox[2] - base.origin[0]) * kx, minZ:(base.origin[1] - bbox[3]) * k, maxZ:(base.origin[1] - bbox[1]) * k },
  terrain: {width, height, pixelReference:base.terrain.pixelReference, west:tie[3] + left * scale[0], north:tie[4] - top * scale[1], lonStep:scale[0], latStep:scale[1], heights, min:Math.min(...heights), max:Math.max(...heights)} };
data.extent.width = data.extent.maxX - data.extent.minX; data.extent.depth = data.extent.maxZ - data.extent.minZ;
data.valley = buildValleyLayout(data);
data.valley.route.hillStats = routeStats(data.valley.route.points.slice(data.valley.route.hillStartIndex));
// Georeference steps are smaller than .001 degrees: never round metadata.
fs.writeFileSync('public/data/yangpyeong-valley.json', JSON.stringify(data));
// Source-height plan with the actual road and building footprints, not art.
const sample = terrainSampler(data), w = 1000, h = 1550, view = {minX:-3650,maxX:-1300,minZ:-2790,maxZ:850};
const rgb = Buffer.alloc(w*h*3), map = (x,z) => [(x-view.minX)/(view.maxX-view.minX)*w,(z-view.minZ)/(view.maxZ-view.minZ)*h];
for(let j=0;j<h;j++) for(let i=0;i<w;i++) { const x=view.minX+i/w*(view.maxX-view.minX),z=view.minZ+j/h*(view.maxZ-view.minZ),y=sample(x,z),s=clamp((sample(x-8,z)-sample(x+8,z))*.015+(sample(x,z-8)-sample(x,z+8))*.015+.83,.4,1.2),t=Math.min(1,y/400),c=y<26?[62,119,135]:[158-85*t,179-80*t,123-52*t];for(let k=0;k<3;k++)rgb[(j*w+i)*3+k]=Math.round(Math.min(255,c[k]*s)); }
function clamp(v,a,b) {return Math.max(a,Math.min(b,v));}
const background=await sharp(rgb,{raw:{width:w,height:h,channels:3}}).png().toBuffer(),r=data.valley.route;
const path=pts=>pts.map(([x,,z],i)=>`${i?'L':'M'}${map(x,z).map(v=>v.toFixed(1)).join(',')}`).join(' ');
const labels=data.valley.districts.map(d=>{const [x,y]=map(d.center[0],d.center[2]);return `<circle cx="${x}" cy="${y}" r="8" fill="#ffe7a5"/><rect x="${x+15}" y="${y-24}" width="240" height="49" rx="5" fill="#132c2be8"/><text x="${x+25}" y="${y-4}" font-size="18">${d.name}</text><text x="${x+25}" y="${y+15}" font-size="12">3 buildings · wide stopping court</text>`;}).join('');
const lots=data.valley.placements.map(p=>{const corners=[[-7,-6],[7,-6],[7,6],[-7,6]].map(([x,z])=>map(p.x+Math.cos(p.angle)*x+Math.sin(p.angle)*z,p.z-Math.sin(p.angle)*x+Math.cos(p.angle)*z).join(','));return `<polygon points="${corners.join(' ')}" fill="#f4c382" stroke="#493b30"/>`;}).join('');
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h+170}"><rect width="100%" height="100%" fill="#14272b"/><image width="${w}" height="${h}" href="data:image/png;base64,${background.toString('base64')}"/><path d="${path(r.points.slice(0,r.hillStartIndex+1))}" fill="none" stroke="#f4c66f" stroke-width="8"/><path d="${path(r.points.slice(r.hillStartIndex))}" fill="none" stroke="#bfe4a4" stroke-width="8"/>${lots}<g font-family="Segoe UI,sans-serif" fill="#edf0de">${labels}<rect x="25" y="25" width="535" height="127" rx="8" fill="#14272bee"/><text x="45" y="61" font-size="27">River road + hill return · 7.23 km</text><text x="45" y="92" font-size="17">14 m open through road · 3 optional shop courts</text><text x="45" y="123" font-size="16">Real DSM · OSM river road · authored hill alignment</text><text x="920" y="55" font-size="21">N ↑</text><text x="25" y="${h+35}" font-size="19">Hill return: 4.83 km · minimum bend radius 147 m · grades ≤6%</text><text x="25" y="${h+65}" font-size="15">Road heights 30–165 m · shop centres 48 m back · unchanged original strip remains available</text><text x="25" y="${h+95}" font-size="13">© OpenStreetMap contributors · ODbL. Copernicus WorldDEM-30 © DLR e.V. / Airbus</text><text x="25" y="${h+120}" font-size="13">provided under COPERNICUS by the European Union and ESA; all rights reserved.</text><text x="25" y="${h+146}" font-size="13">Hill profile and local terrain benches are adapted for driving; not a surveyed real-world road.</text></g></svg>`;
await sharp(Buffer.from(svg)).png().toFile('tools/blender/previews/yangpyeong-valley-plan.png');
console.log(JSON.stringify({extent:data.extent, stats:data.valley.route.stats, maxHillProfileEditM:data.valley.route.maxHillProfileEditM, districts:data.valley.districts.map(d => ({id:d.id,center:d.center})), buildings:data.valley.placements.length},null,2));
