// Source-backed planning only. No runtime geography, assets or saves change.
// node tools/mokpo-neighborhood-plan.mjs [--refresh-cache]
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { parseOsm, projection, clipSegment, roadLength } from './geodata/osm.mjs';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'docs/plans/mokpo-neighborhood');
fs.mkdirSync(out, { recursive: true });
const snapshotFile = path.join(out, 'source-extract.json');
const contextBbox = [126.370, 34.779, 126.381, 34.790];
const proj = projection(contextBbox);
const center = proj.project({ lon: 126.37465, lat: 34.78230 });
const bounds = [center[0] - 300, center[1] - 300, center[0] + 300, center[1] + 300];
const inside = (p, b) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
const intersects = (points, b) => points.some(p => inside(p, b)) ||
  points.slice(1).some((p, i) => clipSegment(points[i], p, b));

if (!fs.existsSync(snapshotFile) || process.argv.includes('--refresh-cache')) {
  const raw = fs.readFileSync(path.join(root, '_work/harbor-reference.osm'));
  const osm = parseOsm(raw.toString('utf8'));
  const cb = [-proj.width / 2, -proj.depth / 2, proj.width / 2, proj.depth / 2];
  const ways = osm.ways.filter(w => (w.tags.highway || w.tags.building ||
    w.tags.natural === 'coastline' || ['550576897', '776258385'].includes(w.id)) &&
    intersects(w.refs.map(id => proj.project(osm.nodes.get(id))), cb));
  const used = new Set(ways.flatMap(w => w.refs));
  fs.writeFileSync(snapshotFile, JSON.stringify({
    source: {
      name: 'OpenStreetMap public API', retrieved: '2026-10-12', bbox: contextBbox,
      url: 'https://api.openstreetmap.org/api/0.6/map?bbox=' + contextBbox.join(','),
      rawSha256: createHash('sha256').update(raw).digest('hex'),
      attribution: '© OpenStreetMap contributors', license: 'ODbL 1.0',
      licenseUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
      selection: 'Roads, buildings, coastline and two mapped context sites intersecting the source bbox. Complete selected ways retained; maps clip them.',
    }, nodes: [...used].map(id => osm.nodes.get(id)), ways,
  }, null, 2) + '\n');
}
const snapshot = JSON.parse(fs.readFileSync(snapshotFile, 'utf8'));
assert.deepEqual(snapshot.source.bbox, contextBbox);
const nodes = new Map(snapshot.nodes.map(n => [n.id, n]));
const ways = snapshot.ways;
const xy = id => { assert.ok(nodes.has(id), `missing source node ${id}`); return proj.project(nodes.get(id)); };
const way = id => { const w = ways.find(w => w.id === id); assert.ok(w, `missing source way ${id}`); return w; };
const points = w => w.refs.map(xy);
for (const w of ways) points(w).forEach(p => assert.ok(p.every(Number.isFinite)));
const roads = ways.filter(w => w.tags.highway);
const buildings = ways.filter(w => w.tags.building);
const coast = way('134628099');
const school = way('550576897'), factory = way('776258385');
const cropBuildings = buildings.filter(w => intersects(points(w), bounds));

function chain(wayId, from, to) {
  const w = way(wayId), a = w.refs.indexOf(from), b = w.refs.indexOf(to);
  assert.ok(a >= 0 && b >= 0, 'route endpoints must be original source nodes');
  return (a <= b ? w.refs.slice(a, b + 1) : w.refs.slice(b, a + 1).reverse());
}
const A = '1481039603', B = '6525022845', J = '1481039602';
const routes = [
  { id: 'coast-yudal', name: 'Coast + Yudal approach', color: '#b45035',
    nodeIds: [...chain('711616566', A, J), ...chain('134746710', J, B).slice(1)],
    sourceWays: ['711616566', '134746710'], role: 'More direct upper approach; speed and sightlines untested.' },
  { id: 'borimadang', name: 'Borimadang winding approach', color: '#267d80',
    nodeIds: chain('134746745', A, B), sourceWays: ['134746745'],
    role: 'Alternative bends and neighborhood frontage; not a claimed shortcut.' },
];
const edgePairs = new Set(roads.flatMap(w => w.refs.slice(1).flatMap((n, i) => [w.refs[i] + '|' + n, n + '|' + w.refs[i]])));
for (const r of routes) {
  assert.equal(r.nodeIds[0], A); assert.equal(r.nodeIds.at(-1), B);
  assert.ok(r.nodeIds.every(id => inside(xy(id), bounds)), 'entire route stays in the 600 m crop');
  r.nodeIds.slice(1).forEach((id, i) => assert.ok(edgePairs.has(r.nodeIds[i] + '|' + id), 'no invented road connection'));
  r.points = r.nodeIds.map(xy); r.planLengthM = +roadLength(r.points).toFixed(1);
}

const cross = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const segmentsCross = (a,b,c,d) => cross(a,b,c)*cross(a,b,d) < 0 && cross(c,d,a)*cross(c,d,b) < 0;
const rejected = { id: 'rejected-school-cut', from: '12458235183', to: '1481039639',
  status: 'Rejected: crosses the mapped school grounds; not a proposed game road.' };
rejected.points = [xy(rejected.from), xy(rejected.to)];
const sp = points(school);
assert.ok(sp.slice(1).some((p,i) => segmentsCross(...rejected.points,sp[i],p)), 'school conflict is a geometric intersection');
rejected.lengthM = +roadLength(rejected.points).toFixed(1);

function rect(center, width, depth) {
  return [[-width/2,-depth/2],[width/2,-depth/2],[width/2,depth/2],[-width/2,depth/2]].map(([x,z]) => [center[0]+x,center[1]+z]);
}
const zones = [
  { id:'A', name:'Waterfront pickup', anchor:A, center:proj.project({lon:126.37545,lat:34.78082}), width:48, depth:40,
    program:'Pocha + workshop + small infill (3 kit buildings). Bay and doors still to design.' },
  { id:'B', name:'Upper delivery frontage', anchor:B, center:proj.project({lon:126.37560,lat:34.78420}), width:48, depth:40,
    program:'Hotteok + walk-up + infill (3 kit buildings). Stepped pad and clear turn needed.' },
  { id:'C', name:'Winding-street frontage', anchor:'1481039656', center:proj.project({lon:126.37650,lat:34.78202}), width:30, depth:24,
    program:'Two residential/workshop facades; keep the route bend visible.' },
];
function inPolygon(p, poly) {
  let hit = false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++) {
    const a=poly[i],b=poly[j];
    if((a[1]>p[1])!==(b[1]>p[1]) && p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;
  }
  return hit;
}
for(const z of zones){
  z.polygon=rect(z.center,z.width,z.depth);
  assert.ok(z.polygon.every(p=>inside(p,bounds)));
  const b=[z.center[0]-z.width/2,z.center[1]-z.depth/2,z.center[0]+z.width/2,z.center[1]+z.depth/2];
  assert.ok(!roads.some(w=>intersects(points(w),b)), `${z.id}: study box crosses a mapped road/path`);
  for(const site of [school,factory]){
    const p=points(site);
    assert.ok(!z.polygon.some(q=>inPolygon(q,p)) && !p.some(q=>inside(q,b)) &&
      !p.slice(1).some((q,i)=>clipSegment(p[i],q,b)), `${z.id}: study box overlaps a mapped context site`);
  }
}
const terrain = {
  status:'No local DEM, surveyed road heights, widths, kerbs or door levels are included.',
  footprintCoverage:'No tagged building footprints intersect this crop in the cached extract. Blank map areas do not mean vacant land.',
  gradeClaims:false,
  review:[
    {id:'T1',anchor:B,question:'Upper junction: actual road grade, retaining walls and turn visibility.'},
    {id:'T2',anchor:'1481039639',question:'School edge: road bench and school boundary heights; no through-cut.'},
    {id:'T3',anchor:A,question:'Waterfront: actual carriageway width, kerb, bay and shoreline setback.'},
  ],
};
const report = {
  status:'2D review proposal only; no runtime import', source:snapshot.source,
  sourceSnapshotSha256:createHash('sha256').update(fs.readFileSync(snapshotFile)).digest('hex'),
  projection:{type:'Local equirectangular metres',originLonLat:proj.origin,x:'east',z:'south'},
  crop:{centerLonLat:[126.37465,34.78230],widthM:600,depthM:600,boundsXZ:bounds,
    bboxLonLat:[...proj.unproject(bounds[0],bounds[3]),...proj.unproject(bounds[2],bounds[1])]},
  counts:{sourceNodes:nodes.size,sourceWays:ways.length,mappedBuildingsContext:buildings.length,mappedBuildingsCrop:cropBuildings.length},
  routes, zones, rejected, terrain,
  planningAssumptions:{sites:'A/B are fictional delivery access anchors on mapped road nodes, not real shops or surveyed doors.',
    zones:'Dashed rectangles are proposed art study areas, not observed buildings, land availability or collision-cleared plots.',
    roads:'Line thickness is symbolic; no road width, speed, journey time or grade has been verified.',
    art:'Eight kit buildings total; adapt silhouettes after photo review. One factory chimney silhouette reference; exact structure locations unknown.'},
};
fs.writeFileSync(path.join(out,'plan.json'),JSON.stringify(report,null,2)+'\n');

const C={paper:'#f4f0e6',ink:'#293b3e',muted:'#667477',road:'#77817c',water:'#dce9e8',coast:'#3a747f',build:'#c9bda8',gold:'#aa7a2f',danger:'#a44050',site:'#e0d4c1'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const text=(x,y,s,size=18,extra='')=>`<text x="${x}" y="${y}" font-size="${size}" ${extra}>${esc(s)}</text>`;
const d=(pts,map,closed=false)=>pts.map((p,i)=>(i?'L':'M')+map(p).map(v=>v.toFixed(2)).join(',')).join(' ')+(closed?'Z':'');
function lines(x,y,arr,size=18,step=27){return arr.map((s,i)=>text(x,y+i*step,s,size)).join('');}
function badge(map,p,label,color){const [x,y]=map(p);return `<circle cx="${x}" cy="${y}" r="16" fill="${C.paper}" stroke="${color}" stroke-width="3"/>`+text(x,y+6,label,18,`text-anchor="middle" font-weight="700" fill="${color}"`);}
const header=(title,subtitle)=>`<svg xmlns="http://www.w3.org/2000/svg" width="1320" height="1180" viewBox="0 0 1320 1180"><rect width="1320" height="1180" fill="${C.paper}"/><g font-family="Segoe UI, Arial, sans-serif" fill="${C.ink}">${text(42,52,title,30,'font-weight="700"')}${text(42,87,subtitle,18)}`;

function mapBase(view,size,x0,y0,id){
  const span=view[2]-view[0], scale=size/span, height=(view[3]-view[1])*scale;
  const map=([x,z])=>[x0+(x-view[0])*scale,y0+(z-view[1])*scale];
  let svg=`<defs><clipPath id="${id}"><rect x="${x0}" y="${y0}" width="${size}" height="${height}"/></clipPath><pattern id="${id}-terrain" width="15" height="15" patternUnits="userSpaceOnUse"><path d="M0,15L15,0" stroke="${C.gold}" stroke-opacity=".07"/></pattern></defs><g clip-path="url(#${id})"><rect x="${x0}" y="${y0}" width="${size}" height="${height}" fill="url(#${id}-terrain)"/>`;
  // Close the observed coastline to the south of the view only for water fill.
  // The source coast runs west -> east here; do not invent inland shore geometry.
  const coastPoints=points(coast);
  svg+=`<path d="${d([...coastPoints,[coastPoints.at(-1)[0],2000],[coastPoints[0][0],2000]],map,true)}" fill="${C.water}"/>`;
  for(const site of [school,factory]) svg+=`<path d="${d(points(site),map,true)}" fill="${C.site}" fill-opacity=".6" stroke="${C.muted}" stroke-width="1.3" stroke-dasharray="6 4"/>`;
  for(const b of buildings)svg+=`<path d="${d(points(b),map,true)}" fill="${C.build}" stroke="#9a8e79" stroke-width=".7"/>`;
  for(const w of roads){const foot=/^(steps|footway|path|pedestrian)$/.test(w.tags.highway);svg+=`<path d="${d(points(w),map)}" fill="none" stroke="${foot?'#947987':C.road}" stroke-width="${foot?1.4:w.tags.highway==='tertiary'?3:2}" ${foot?'stroke-dasharray="3 4"':''} stroke-linecap="round" stroke-linejoin="round"/>`;}
  svg+=`<path d="${d(coastPoints,map)}" fill="none" stroke="${C.coast}" stroke-width="2.5"/></g>`;
  svg+=`<rect x="${x0}" y="${y0}" width="${size}" height="${height}" fill="none" stroke="${C.ink}" stroke-width="1.3"/>`;
  svg+=text(x0+size-25,y0+30,'N ↑',19,'text-anchor="end" font-weight="700"');
  const bar=100*scale;svg+=`<path d="M${x0+20},${y0+height-34}h${bar}m0,-5v10m-${bar},-10v10" stroke="${C.ink}" stroke-width="2"/>`+text(x0+20,y0+height-46,'100 m',16);
  return {svg,map,height,scale};
}
async function save(name,svg){svg+='</g></svg>';fs.writeFileSync(path.join(out,name+'.svg'),svg);await sharp(Buffer.from(svg)).png().toFile(path.join(out,name+'.png'));}

// The core sheet separates traced alignments from all proposed game content.
{
  let svg=header('MOKPO / A NEIGHBORHOOD TO REVIEW','600 × 600 m · real street alignments + proposed game frontage · north up');
  const {svg:base,map}=mapBase(bounds,790,42,120,'core');svg+=base;
  for(const z of zones){svg+=`<path d="${d(z.polygon,map,true)}" fill="${C.gold}" fill-opacity=".12" stroke="${C.gold}" stroke-width="2" stroke-dasharray="7 5"/>`+text(...map(z.center),z.id,16,'text-anchor="middle"');}
  for(const r of routes)svg+=`<path d="${d(r.points,map)}" stroke="${C.paper}" stroke-width="10" fill="none"/>`+`<path d="${d(r.points,map)}" stroke="${r.color}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  svg+=`<path d="${d(rejected.points,map)}" stroke="${C.danger}" stroke-width="3" stroke-dasharray="6 6" fill="none"/>`;
  const crossAt=map(rejected.points.map((v,i)=>v.map((x,j)=>(x+rejected.points[1-i][j])/2))[0]);
  svg+=text(crossAt[0],crossAt[1]+8,'×',33,`fill="${C.danger}" text-anchor="middle" font-weight="700"`);
  svg+=badge(map,xy(A),'A',C.ink)+badge(map,xy(B),'B',C.ink);
  svg+=text(...map(proj.project({lon:126.37234,lat:34.78114})),'Factory site',17,'text-anchor="middle" font-weight="600"');
  svg+=text(...map(proj.project({lon:126.37425,lat:34.78165})),'School grounds',16,'text-anchor="middle" font-weight="600"');
  svg+=text(...map(proj.project({lon:126.37515,lat:34.77966})),'SOURCE SHORELINE',16,`fill="${C.coast}" text-anchor="middle"`);
  const x=870;
  svg+=text(x,144,'TWO REAL APPROACHES',21,'font-weight="700"');
  svg+=lines(x,184,[`Coast + Yudal · ${routes[0].planLengthM} m`,'Waterfront leg, then upper road.'],18);
  svg+=`<path d="M${x},228h325" stroke="${routes[0].color}" stroke-width="5"/>`;
  svg+=lines(x,250,[`Borimadang · ${routes[1].planLengthM} m`,'Winding neighborhood alternative.'],18);
  svg+=`<path d="M${x},294h325" stroke="${routes[1].color}" stroke-width="5"/>`;
  svg+=lines(x,317,['Plan distances between A / B nodes.','Doors, bays and road heights absent.','Neither route is proven faster.'],17);
  svg+=text(x,426,'PROPOSED BUILD AREAS',21,'font-weight="700"');
  svg+=lines(x,465,['A · pickup + workshop / 3 buildings','B · delivery + walk-up / 3 buildings','C · bend frontage / 2 buildings','Dashed boxes are study areas,','not surveyed building footprints.'],17);
  svg+=text(x,637,'A SHORTCUT WE SHOULD REJECT',19,`font-weight="700" fill="${C.danger}"`);
  svg+=lines(x,676,['The dotted direct cut crosses the','mapped school grounds. Keep that','boundary; start with the real routes.'],17);
  svg+=text(x,797,'ONE LOCAL LANDMARK',21,'font-weight="700"');
  svg+=lines(x,835,['Factory chimney silhouette, based on','the mapped factory site and city photos.','Exact structure positions unverified.'],17);
  svg+=lines(42,957,['Terrain confidence: NO local elevation data. Hatching marks unresolved ground, not contours.','Verify upper-junction grade, school-edge retaining walls and waterfront parking before 3D.'],19,29);
  svg+=lines(42,1040,['No mapped building footprints in this crop. Blank areas are unknown, not vacant.','Road line widths are symbolic. This proposal changes no playable worlds or delivery bindings.'],18,29);
  svg+=text(42,1140,'© OpenStreetMap contributors · ODbL 1.0 · source: cached 2026-10-12 extract · openstreetmap.org/copyright',16);
  await save('mokpo-neighborhood-plan',svg);
}

// Wider source coverage makes absent core building data visible and explicit.
{
  let svg=header('MOKPO / WHAT THE SOURCE ACTUALLY CONTAINS','Cached OSM coverage · complete ways clipped to the requested bbox · no terrain model');
  const view=[-proj.width/2,-proj.depth/2,proj.width/2,proj.depth/2];
  const {svg:base,map}=mapBase(view,700,42,120,'context');svg+=base;
  const crop=[[bounds[0],bounds[1]],[bounds[2],bounds[1]],[bounds[2],bounds[3]],[bounds[0],bounds[3]]];
  svg+=`<path d="${d(crop,map,true)}" fill="${C.gold}" fill-opacity=".07" stroke="${C.gold}" stroke-width="3" stroke-dasharray="9 5"/>`;
  svg+=badge(map,xy(A),'A',C.ink)+badge(map,xy(B),'B',C.ink);
  const x=790;
  svg+=text(x,155,'SOURCE / PROPOSAL',23,'font-weight="700"');
  svg+=lines(x,200,['Grey lines · mapped vehicle streets','Purple dotted · mapped paths / steps','Blue edge · mapped coastline','Tan shapes · mapped building footprints','Gold square · proposed 600 m study'],18,31);
  svg+=text(x,412,'THE IMPORTANT GAP',23,'font-weight="700"');
  svg+=lines(x,454,[`${buildings.length} tagged building ways in this context.`,`${cropBuildings.length} intersect the chosen 600 m crop.`,'These streets are not an empty field.','Building footprints, entrances and','plot occupancy still need verification.'],18,31);
  svg+=text(x,680,'TERRAIN / ART REFERENCE',23,'font-weight="700"');
  svg+=lines(x,722,['Official Sihwa / Borimadang photos:','stepped roofs, narrow lanes, ocean views.','Use them to guide original architecture;','the exact viewpoint is not placed here.','','Factory site is a mapped land-use area,','not a surveyed set of building outlines.'],18,31);
  svg+=lines(42,1030,['Source snapshot retains original way and node ids; see source-extract.json and NOTICE.md.','No road widths, vehicle access clearances, measured hill heights or travel times are claimed.'],18,29);
  svg+=text(42,1140,'© OpenStreetMap contributors · ODbL 1.0 · source: cached 2026-10-12 extract · openstreetmap.org/copyright',16);
  await save('mokpo-source-context',svg);
}

console.log(JSON.stringify({outputs:path.relative(root,out),counts:report.counts,
  routes:routes.map(({name,planLengthM})=>({name,planLengthM})),rejectedCutLengthM:rejected.lengthM,
  checks:'PASS source references, finite coordinates, in-crop shared-node route chains, school/cut intersection, and study boxes avoiding mapped roads/sites'},null,2));
