// Offline planning artifact only. Never mutates the playable valley or source data.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { parseOsm, projection, importRoads, clipSegment, roadLength } from './geodata/osm.mjs';
import { terrainSampler, routeIndex } from '../src/world/geodata-study.js';
import { createRuralValleyWorld, districtPoint, valleyBuildingGeometry } from '../src/world/rural-valley.js';
import { BUILDINGS } from '../src/world/building-catalog.js';
import { generateValleySceneryLayout } from '../src/world/rural-valley-scenery.js';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'docs/plans/river-market');
const read = (p) => fs.readFileSync(path.join(root, p));
const data = JSON.parse(read('public/data/yangpyeong-valley.json'));
const osmBytes = read('_work/geodata-study/yangpyeong.osm');
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
if (digest(osmBytes) !== data.sources.osm.sha256) throw new Error('Cached OSM does not match the study provenance');
const project = projection(data.bbox);
if (project.origin.some((v, i) => Math.abs(v - data.origin[i]) > 1e-10)) throw new Error('Projection origin changed');
const osm = parseOsm(osmBytes.toString('utf8'));
const market = data.valley.districts.find(d => d.id === 'river-market');
const sample = terrainSampler(data), index = routeIndex(data.valley.route);
const view = { minX: market.center[0] - 300, maxX: market.center[0] + 300, minZ: market.center[2] - 300, maxZ: market.center[2] + 300 };
const bounds = [view.minX, view.minZ, view.maxX, view.maxZ];
const rounded = (v) => Math.round(v * 1000) / 1000;
const inside = ([x, z]) => x >= view.minX && x <= view.maxX && z >= view.minZ && z <= view.maxZ;
const p2 = (p) => [p.x, p.z];
const worldAt = (along, offset) => p2(districtPoint(market, along, offset));
const rectangle = (a0, a1, o0, o1) => [[a0,o0],[a1,o0],[a1,o1],[a0,o1]].map(([a,o]) => worldAt(a,o));
const clipRoad = (road) => {
  const parts = []; let points = [], nodeIds = [];
  const flush = () => { if (points.length > 1) parts.push({ osmId: road.osmId, tags: road.tags, points, nodeIds }); points = []; nodeIds = []; };
  for (let i = 1; i < road.points.length; i++) {
    const seg = clipSegment(road.points[i-1], road.points[i], bounds);
    if (!seg) { flush(); continue; }
    const [a,b,lo,hi] = seg;
    if (points.length && Math.hypot(points.at(-1)[0]-a[0],points.at(-1)[1]-a[1]) > .001) flush();
    if (!points.length) { points.push(a); nodeIds.push(lo === 0 ? road.nodeIds[i-1] : null); }
    points.push(b); nodeIds.push(hi === 1 ? road.nodeIds[i] : null);
    if (hi < 1) flush();
  }
  flush(); return parts;
};
const roads = importRoads(osm, project).flatMap(clipRoad);
const memberships = new Map();
for (const r of roads) for (const id of r.nodeIds.filter(Boolean)) {
  if (!memberships.has(id)) memberships.set(id, new Set());
  memberships.get(id).add(r.osmId);
}
const junctions = [...memberships].filter(([,ways]) => ways.size > 1).map(([id,ways]) => ({ id, ways: [...ways], point: project.project(osm.nodes.get(id)) }));
const mappedBuildings = osm.ways.filter(w => w.tags.building && w.tags.building !== 'no').map(w => ({
  osmId: w.id, tags: w.tags, points: w.refs.map(id => project.project(osm.nodes.get(id))),
})).filter(b => b.points.some(inside));
const metadata = Object.fromEntries([...new Set(data.valley.placements.map(p => p.id))].map(id => [id, JSON.parse(read(`public/assets/world/${id}.json`))]));
const world = createRuralValleyWorld(data, { metadata, scenery: false });
const entranceData = valleyBuildingGeometry(data.valley, metadata);
const scenery = generateValleySceneryLayout(data, { heightAt: world.benchHeight, groundAt: (x,z) => world.findGround(x,z), entrances: entranceData.entrances });
const localScenery = scenery.records.filter(p => inside([p.x,p.z]) && p.category !== 'forest' && p.category !== 'bankReed');
const buildings = data.valley.placements.filter(p => p.districtId === market.id).map(lot => {
  const meta = metadata[lot.id], [w,d] = meta.footprint;
  const transform = ([x,z]) => [lot.x + Math.cos(lot.angle)*x + Math.sin(lot.angle)*z, lot.z - Math.sin(lot.angle)*x + Math.cos(lot.angle)*z];
  return { ...lot, name: BUILDINGS.find(b => b.id === lot.id).name, footprint: [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(transform), entry: entranceData.entrances.find(e => e.id === lot.key).position };
});
const courtGeometry = world.courts.find(c => c.id === market.id).geometry;
const court = courtGeometry.attributes.position, courtBvh = new MeshBVH(courtGeometry);
const courtRay = new THREE.Ray(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
function courtRing(outerColumn) {
  const ring = []; for(let row = 0; row < 45; row++) ring.push([court.getX(row*8+outerColumn),court.getZ(row*8+outerColumn)]);
  for(let row = 44; row >= 0; row--) ring.push([court.getX(row*8),court.getZ(row*8)]);
  return ring;
}
const courtOutline = courtRing(7), asphaltOutline = courtRing(4);
const zones = [
  { id:'A', name:'Prop strike pocket', status:'proposed; first playable follow-up', frame:{ along:[40,64],offset:[20,30] }, polygon:rectangle(40,64,20,30), targetSpeedKmh:[20,40], purpose:'About 12 movable cones/bins; single-layer layout and one-action reset. No launch ramp.' },
  { id:'B', name:'Recovery reserve', status:'proposed; keep clear', frame:{ along:[-54,-30],offset:[20,30] }, polygon:rectangle(-54,-30,20,30), purpose:'Empty low-speed recovery space; full truck turnback remains untested. Shifted inland court reservation 10m along the road to avoid an existing terrain/court overlap; retain access to static dressing.' },
  { id:'C', name:'Delivery access reserve', status:'proposed clearance protection', frame:{ along:[-28,28],offset:[20,41] }, polygon:rectangle(-28,28,20,41), purpose:'Preserve parking and truck re-entry. Continuous pedestrian strip at offset38–41m, with individual connectors to the three real authored doors. No targets or jump runout.' },
];
const exampleTargets = [...[45,49,53,57,61].flatMap(a=>[23,27].map(o=>({kind:'cone',along:a,offset:o,point:worldAt(a,o)}))), ...[45,57].map(a=>({kind:'bin',along:a,offset:25,point:worldAt(a,25)}))];
const strikeLine = [[90,12],[70,20],[62,25],[42,25],[32,14],[20,4]].map(([a,o])=>worldAt(a,o));
function zoneAudit(zone) {
  const {along:[a0,a1],offset:[o0,o1]} = zone.frame;
  const hits = [], raw = [], distances = [], entries = [], statics = [], overlaps = [];
  for(let a=a0;a<=a1;a+=1) for(let o=o0;o<=o1;o+=1) {
    const [x,z] = worldAt(a,o);
    courtRay.origin.set(x,300,z);
    const hit = courtBvh.raycastFirst(courtRay,THREE.DoubleSide,0,1000), worldHit = world.findGround(x,z);
    if (!hit || !worldHit) throw new Error(`Missing native court support in zone ${zone.id} at ${a}/${o}`);
    overlaps.push(Math.max(0,worldHit.point.y-hit.point.y));
    hits.push(hit.point.y); raw.push(sample(x,z)); distances.push(index.nearest(x,z,true).distance);
    entries.push(Math.min(...buildings.map(b => Math.hypot(x-b.entry[0],z-b.entry[2]))));
    statics.push(Math.min(...localScenery.map(p => Math.hypot(x-p.x,z-p.z)-p.radius)));
  }
  const audit = { samples:hits.length, rawDsmHeightM:[Math.min(...raw),Math.max(...raw)].map(rounded), currentCourtHeightM:[Math.min(...hits),Math.max(...hits)].map(rounded), maxWorldAboveCourtM:rounded(Math.max(...overlaps)), minRoadEdgeClearanceM:rounded(Math.min(...distances)-7), minDoorDistanceM:rounded(Math.min(...entries)), minSceneryRadiusClearanceM:rounded(Math.min(...statics)) };
  if (Math.max(...overlaps)>.001) throw new Error(`Existing geometry occludes court surface in zone ${zone.id}`);
  if (zone.id !== 'C' && (audit.minRoadEdgeClearanceM < 5 || audit.minDoorDistanceM < 12 || audit.minSceneryRadiusClearanceM < 4 || Math.max(...hits)-Math.min(...hits) > .5)) throw new Error(`Zone ${zone.id} failed plan clearance/support`);
  return audit;
}
for(const z of zones) z.audit = zoneAudit(z);
const regionRoadLength = roads.reduce((sum,r) => sum+roadLength(r.points),0);
const localRoute = clipRoad({osmId:'current-river-road',tags:{},points:data.valley.route.points.slice(0,data.valley.route.hillStartIndex+1).map(([x,,z])=>[x,z]),nodeIds:data.valley.route.points.map(()=>null)});
const approach = data.valley.route.points.slice(Math.max(0,market.index-110),market.index+111);
const approachLength = approach.slice(1).reduce((s,p,i)=>s+Math.hypot(p[0]-approach[i][0],p[2]-approach[i][2]),0);
const gridStepM = 10, gridSize = 61;
const rawGrid = Array.from({length:gridSize},(_,j)=>Array.from({length:gridSize},(_,i)=>rounded(sample(view.minX+i*gridStepM,view.minZ+j*gridStepM))));
const report = {
  version:1, status:'design proposal; no runtime changes', title:'River Market: fast road + physics pockets',
  coordinateSystem:{originLonLat:data.origin,units:'metres',x:'east',z:'south',heightDatum:'EGM2008',scale:'1:1; no horizontal compression or vertical exaggeration'},
  crop:{...view,widthM:600,depthM:600,southwest:project.unproject(view.minX,view.maxZ),northeast:project.unproject(view.maxX,view.minZ)},
  sources:data.sources, sourceContext:'OSM cached study extract dated 2026-10-15; Copernicus GLO-30 AWS 2021 DSM. About 30m source samples; 10m grid below is bilinear interpolation, not finer source data.',
  terrain:{gridStepM,rawGrid,waterProxyHeightM:24.5,waterCaution:'Flat DSM proxy; no surveyed shoreline, river access or swimming claim'},
  roads,mappedBuildings,junctions,existing:{market,buildings,courtOutline,asphaltOutline,localScenery,localRoute,fullCircuitLengthM:data.valley.route.lengthM,fullCircuitSource:data.valley.route.source,throughWidthM:14,approachLengthM:rounded(approachLength)},
  proposed:{zones,exampleTargets,strikeLine,strikeLineStatus:'Illustrative entry from the north taper and exit before central delivery reserve; steering, braking, impacts and debris escape untested',resetCandidate:worldAt(35,35),deferred:['A 55–65m skid pad: no supported site selected','A 90–110m jump corridor: no supported site selected','Breakage/deformation/stacking: additional systems needed'],mainRoad:'Keep all 14m clear; no fixed targets in through lanes. 40–80km/h is a playtest range, not a measured speed guarantee.'},
  summary:{mappedRoadM:rounded(regionRoadLength),mappedWays:new Set(roads.map(r=>r.osmId)).size,sharedNodeJunctions:junctions.length,mappedBuildings:mappedBuildings.length,sourceDsmHeightM:[Math.min(...rawGrid.flat()),Math.max(...rawGrid.flat())].map(rounded)},
};
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'river-market-plan.json'),JSON.stringify(report,null,2)+'\n');

// Static maps use the study's metre projection. Geographic outlines below are
// always from source coordinates or existing game geometry, never hand drawn.
const C={ink:'#23312f',muted:'#53675e',paper:'#f3f0e5',line:'#d3d3be',road:'#293c3c',gold:'#f3c36c',ref:'#626c62',prop:'#be4f31',recovery:'#7c5490',access:'#28705e',court:'#ddd5bd',water:'#9bc9cf'};
const escape = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
function text(x,y,s,size=20,extra='') { return `<text x="${x}" y="${y}" font-size="${size}" ${extra}>${escape(s)}</text>`; }
function pathD(points,map,close=false) { return points.map((p,i)=>`${i?'L':'M'}${map(p).map(v=>v.toFixed(2)).join(',')}`).join(' ')+(close?' Z':''); }
function contourPaths(v,map,step=10) {
  const parts=[];
  for(let z=v.minZ;z<v.maxZ;z+=step) for(let x=v.minX;x<v.maxX;x+=step) {
    const ps=[[x,z],[Math.min(x+step,v.maxX),z],[Math.min(x+step,v.maxX),Math.min(z+step,v.maxZ)],[x,Math.min(z+step,v.maxZ)]];
    const vs=ps.map(p=>sample(...p));
    for(let level=Math.ceil(Math.min(...vs)/10)*10;level<=Math.max(...vs);level+=10) for(const ids of [[0,1,2],[0,2,3]]) {
      const cross=[];
      for(let k=0;k<3;k++) { const a=ids[k],b=ids[(k+1)%3]; if((vs[a]<level)===(vs[b]<level))continue;const t=(level-vs[a])/(vs[b]-vs[a]);cross.push(ps[a].map((p,i)=>p+(ps[b][i]-p)*t)); }
      if(cross.length===2)parts.push(pathD(cross,map));
    }
  }
  return parts.join(' ');
}
async function terrainImage(v,size) {
  const pixels=Buffer.alloc(size*size*3),span=v.maxX-v.minX;
  for(let j=0;j<size;j++)for(let i=0;i<size;i++) {
    const x=v.minX+(i+.5)/size*span,z=v.minZ+(j+.5)/size*(v.maxZ-v.minZ),h=sample(x,z);
    const shade=Math.max(.68,Math.min(1.12,.94+(sample(x-10,z)-sample(x+10,z))*.012+(sample(x,z-10)-sample(x,z+10))*.012));
    const t=Math.min(1,Math.max(0,(h-28)/140)),col=Math.abs(h-24.5)<.1?[155,201,207]:[221-112*t,220-91*t,181-83*t];
    for(let k=0;k<3;k++)pixels[(j*size+i)*3+k]=Math.min(255,Math.round(col[k]*shade));
  }
  return (await sharp(pixels,{raw:{width:size,height:size,channels:3}}).png().toBuffer()).toString('base64');
}
function existingShapes(map,scale,yard=false) {
  let svg=`<path d="${pathD(courtOutline,map,true)}" fill="${C.court}" stroke="#8c8976" stroke-width="1.5"/><path d="${pathD(asphaltOutline,map,true)}" fill="#b3b7a9"/>`;
  for(const r of localRoute) svg+=`<path d="${pathD(r.points,map)}" fill="none" stroke="${C.road}" stroke-width="${14*scale}"/>`;
  for(const r of localRoute) svg+=`<path d="${pathD(r.points,map)}" fill="none" stroke="${C.gold}" stroke-width="${Math.max(1,scale*.2)}" stroke-dasharray="${4*scale} ${4*scale}"/>`;
  for(const b of buildings)svg+=`<path d="${pathD(b.footprint,map,true)}" fill="#354b45" stroke="${C.paper}" stroke-width="1.5"/>`;
  for(const p of localScenery) {const [x,y]=map([p.x,p.z]);svg+=`<circle cx="${x}" cy="${y}" r="${p.radius*scale}" fill="#555a48" stroke="#faf4d9" stroke-width="1"/>`;}
  for(const zone of zones) {
    const color=zone.id==='A'?C.prop:zone.id==='B'?C.recovery:C.access;
    svg+=`<path d="${pathD(zone.polygon,map,true)}" fill="${color}" fill-opacity=".16" stroke="${color}" stroke-width="${yard?3:2}" stroke-dasharray="9 6"/>`;
    const center=worldAt((zone.frame.along[0]+zone.frame.along[1])/2,(zone.frame.offset[0]+zone.frame.offset[1])/2),[x,y]=map(center);
    svg+=`<circle cx="${x}" cy="${y}" r="${yard?15:12}" fill="${color}"/>${text(x,y+6,zone.id,yard?19:16,'text-anchor="middle" fill="#fff9e8" font-weight="600"')}`;
  }
  if(yard)svg+=`<path d="${pathD(rectangle(-28,28,38,41),map,true)}" fill="${C.access}" fill-opacity=".22"/>`;
  for(const b of buildings){
    const [x,y]=map([b.entry[0],b.entry[2]]);
    const dx=b.entry[0]-market.center[0],dz=b.entry[2]-market.center[2],along=dx*Math.sin(market.heading)+dz*Math.cos(market.heading);
    if(yard)svg+=`<path d="${pathD([worldAt(along,41),[b.entry[0],b.entry[2]]],map)}" stroke="${C.access}" stroke-width="3"/>`;
    svg+=`<circle cx="${x}" cy="${y}" r="${yard?5:3}" fill="#fff9e8" stroke="${C.access}" stroke-width="2"/>`;
  }
  return svg;
}
function leader(map,point,x,y,line1,line2,color=C.ink) {
  const [px,py]=map(point);
  const width=Math.max(line1.length*11.5,(line2?.length??0)*9),anchorX=px>x?x+width+8:x-8,anchorY=y+(line2?36:10);
  return `<path d="M${px},${py} L${anchorX},${anchorY}" stroke="${color}" stroke-width="1.5" fill="none"/>`+text(x,y,line1,22,`fill="${color}" font-weight="600"`)+(line2?text(x,y+27,line2,18,`fill="${C.muted}"`):'');
}
function svgStart(w,h) {return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${C.paper}"/><g font-family="Segoe UI,Arial,sans-serif" fill="${C.ink}">`;}
async function save(name,svg){fs.writeFileSync(path.join(out,`${name}.svg`),svg);await sharp(Buffer.from(svg)).png().toFile(path.join(out,`${name}.png`));}

// 600m source-context map; more detailed proposed pockets are on the yard sheet.
{
  const size=1200,x0=100,y0=152,scale=size/600;
  const map=([x,z])=>[x0+(x-view.minX)*scale,y0+(z-view.minZ)*scale];
  let svg=svgStart(1400,1640)+text(100,58,'RIVER MARKET / FAST ROAD + PHYSICS POCKETS',31,'font-weight="600"')+text(100,94,'Top-down proposal · 600 × 600 m detail area · full 7.23 km circuit stays open',21)+text(100,124,'REAL SOURCE TERRAIN + MAPPED ROADS   /   CURRENT COURT + PROPOSED PLAY ZONES',16,`fill="${C.muted}"`);
  svg+=`<defs><clipPath id="crop"><rect x="${x0}" y="${y0}" width="${size}" height="${size}"/></clipPath></defs><g clip-path="url(#crop)"><image x="${x0}" y="${y0}" width="${size}" height="${size}" href="data:image/png;base64,${await terrainImage(view,size)}"/><path d="${contourPaths(view,map)}" stroke="#506348" stroke-opacity=".30" stroke-width="1" fill="none"/>`;
  for(let d=0;d<=600;d+=100){const x=x0+d*scale,y=y0+d*scale;svg+=`<path d="M${x},${y0}V${y0+size} M${x0},${y}H${x0+size}" stroke="#f3f0e5" stroke-opacity=".38" stroke-width="1"/>`;}
  for(const b of mappedBuildings)svg+=`<path d="${pathD(b.points,map,true)}" fill="#6e7466" fill-opacity=".45" stroke="#4c574d" stroke-width="1"/>`;
  for(const r of roads)svg+=`<path d="${pathD(r.points,map)}" fill="none" stroke="${C.ref}" stroke-width="2.5" stroke-dasharray="8 5"/>`;
  svg+=existingShapes(map,scale);
  for(const j of junctions){const [x,y]=map(j.point);svg+=`<circle cx="${x}" cy="${y}" r="4.5" fill="${C.ref}" stroke="${C.paper}" stroke-width="1.4"/>`;}
  svg+='</g>';
  svg+=`<rect x="${x0}" y="${y0}" width="${size}" height="${size}" fill="none" stroke="${C.ink}" stroke-width="1.5"/>`;
  const marketP=worldAt(0,36),mp=map(marketP);
  svg+=leader(map,marketP,mp[0]-310,mp[1]-44,'River Market','A / B / C detailed on yard sheet');
  const roadLabelPoint=data.valley.route.points[market.index+34];
  svg+=leader(map,[roadLabelPoint[0],roadLabelPoint[2]],850,310,'14 m fast through road','Keep fixed targets out of both lanes');
  svg+=text(180,270,'INLAND SLOPE',24,'font-weight="600"')+text(180,301,'Source contours every 10 m',18)+text(180,329,'Side roads shown as references',18);
  svg+=text(1050,1040,'BUKHANGANG',24,'text-anchor="middle" font-weight="600"')+text(1050,1070,'DSM water proxy',18,'text-anchor="middle"');
  svg+=text(1240,200,'N ↑',25,'text-anchor="middle" font-weight="600"');
  for(let d=0;d<=600;d+=100)svg+=text(x0+d*scale,y0+size+30,`${d} m`,16,`text-anchor="${d===0?'start':d===600?'end':'middle'}" fill="${C.muted}"`);
  svg+=`<path d="M100,1420H300 M100,1411V1429 M300,1411V1429" stroke="${C.ink}" stroke-width="3"/>`+text(100,1450,'100 metres',17);
  svg+=text(390,1415,`${rounded(regionRoadLength/1000)} km mapped roads · ${junctions.length} shared-node junctions`,21,'font-weight="600"')+text(390,1447,'Dashed grey = mapped context, not newly playable streets',19)+text(390,1477,'Dark road / beige court = current authored widths and surfaces',19);
  svg+=text(100,1520,`Raw DSM heights ${report.summary.sourceDsmHeightM.map(v=>v.toFixed(1)).join('–')} m EGM2008 · ~30 m source · interpolated contours do not survey road decks.`,18)+text(100,1550,'The existing market bench is authored. No new terrain cut/fill, road, prop or physics is implemented here.',18);
  svg+=text(100,1591,'© OpenStreetMap contributors · ODbL · Copernicus WorldDEM-30 © DLR e.V. / Airbus, EU / ESA',15)+text(100,1616,'Plan source and full credits: river-market-plan.json · river-market-plan.NOTICE.txt',15)+'</g></svg>';
  await save('river-market-plan',svg);
}

// North-up close-up of the actual court with proposed reserves, not a new pad.
{
  const center=worldAt(0,30),v={minX:center[0]-110,maxX:center[0]+110,minZ:center[1]-110,maxZ:center[1]+110};
  const size=1050,x0=80,y0=145,scale=size/220,map=([x,z])=>[x0+(x-v.minX)*scale,y0+(z-v.minZ)*scale];
  let svg=svgStart(1600,1380)+text(80,58,'RIVER MARKET / COURT RESERVATIONS',31,'font-weight="600"')+text(80,94,'Existing curved, tapered court · north-up · proposals shown with dashed outlines',21);
  svg+=`<defs><clipPath id="yard"><rect x="${x0}" y="${y0}" width="${size}" height="${size}"/></clipPath></defs><g clip-path="url(#yard)"><image x="${x0}" y="${y0}" width="${size}" height="${size}" href="data:image/png;base64,${await terrainImage(v,size)}"/><path d="${contourPaths(v,map)}" stroke="#506348" stroke-opacity=".3" stroke-width="1" fill="none"/>${existingShapes(map,scale,true)}`;
  // Example target centres are proposals; no runtime bodies are created.
  svg+=`<path d="${pathD(strikeLine,map)}" stroke="${C.prop}" stroke-width="2" fill="none" stroke-dasharray="3 7"/>`;
  for(const target of exampleTargets){const [x,y]=map(target.point);svg+=target.kind==='cone'?`<circle cx="${x}" cy="${y}" r="4" fill="${C.prop}"/>`:`<rect x="${x-4}" y="${y-4}" width="8" height="8" fill="${C.prop}"/>`;}
  const [rx,ry]=map(worldAt(35,35));svg+=`<rect x="${rx-6}" y="${ry-6}" width="12" height="12" fill="${C.prop}" stroke="${C.paper}" stroke-width="2"/>`;
  svg+='</g>';
  svg+=`<rect x="${x0}" y="${y0}" width="${size}" height="${size}" fill="none" stroke="${C.ink}" stroke-width="1.5"/>`;
  svg+=text(1080,190,'N ↑',25,'text-anchor="middle" font-weight="600"');
  svg+=leader(map,worldAt(54,25),170,330,'A · prop strike pocket','24 × 10 m; targets are examples',C.prop);
  svg+=leader(map,worldAt(-42,25),170,1010,'B · recovery reserve','24 × 10 m; keep empty',C.recovery);
  svg+=leader(map,worldAt(0,32),170,710,'C · delivery reserve','56 × 21 m; no prop targets',C.access);
  const pocha=buildings.find(b=>b.id==='patchwork-pocha');
  svg+=leader(map,[pocha.x,pocha.z],170,820,'Patchwork Pocha','Existing pickup door / parking');
  const sideX=1170;
  svg+=text(sideX,184,'NEXT PLAYABLE STEP',22,'font-weight="600"');
  const lines=[['A · RUN-OVER PROPS',C.prop],['~12 cones / bins',C.ink],['Tumble and slide',C.ink],['Start at 20 / 40 km/h',C.ink],['One-action reset',C.ink],['',C.ink],['B · ROOM TO RECOVER',C.recovery],['Reverse / recover slowly',C.ink],['No permanent targets',C.ink],['',C.ink],['C · ORDINARY DELIVERY',C.access],['Park → exit → collect',C.ink],['Clear doors + re-entry',C.ink],['',C.ink],['FAST ROAD STAYS OPEN',C.ink],['14 m clear width',C.ink],['40–80 km/h test range',C.ink],['Full 7.23 km circuit',C.ink],['',C.ink],['LATER / SITE NOT FOUND',C.muted],['Jump + long runout',C.muted],['Large drift / skid yard',C.muted],['Breakage / deformation',C.muted]];
  lines.forEach(([s,c],i)=>svg+=text(sideX,230+i*35,s,19,`fill="${c}" ${s.includes('·')||s==='FAST ROAD STAYS OPEN'||s.startsWith('LATER')?'font-weight="600"':''}`));
  svg+=`<path d="M80,1240H${80+20*scale} M80,1231V1249 M${80+20*scale},1231V1249" stroke="${C.ink}" stroke-width="3"/>`+text(80,1272,'20 metres',17);
  svg+=text(340,1235,'A/B/C are proposed reserves on an existing bench; dotted strike/exit line needs driving tests.',19)+text(340,1266,'Small marks = 12 example props · outlined square = reset candidate · dark circles = static scenery.',17);
  svg+=text(80,1310,'Speeds are future test targets. Prop impacts, debris escape, handling and controller feel still need validation.',19)+text(80,1340,'Real DSM + OSM source context; exact support/clearance measurements and full credits are in the plan JSON.',17)+'</g></svg>';
  await save('river-market-yard',svg);
}

// Whole-route context makes the difference between detail scope and driving
// extent explicit. Both routes below retain their original current geometry.
{
  const route=data.valley.route, xs=route.points.map(p=>p[0]),zs=route.points.map(p=>p[2]);
  const span=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...zs)-Math.min(...zs))+400;
  const cx=(Math.max(...xs)+Math.min(...xs))/2,cz=(Math.max(...zs)+Math.min(...zs))/2;
  const v={minX:cx-span/2,maxX:cx+span/2,minZ:cz-span/2,maxZ:cz+span/2};
  const size=1050,x0=80,y0=140,map=([x,z])=>[x0+(x-v.minX)/span*size,y0+(z-v.minZ)/span*size];
  let svg=svgStart(1210,1370)+text(80,55,'RIVER MARKET / KEEP THE FAST CIRCUIT',29,'font-weight="600"')+text(80,93,'600 m detail scope inside the existing 7.23 km driving world',21);
  svg+=`<image x="${x0}" y="${y0}" width="${size}" height="${size}" href="data:image/png;base64,${await terrainImage(v,size)}"/>`;
  const road2=pts=>pts.map(([x,,z])=>[x,z]);
  svg+=`<path d="${pathD(road2(route.points.slice(0,route.hillStartIndex+1)),map)}" stroke="${C.road}" stroke-width="7" fill="none"/>`;
  svg+=`<path d="${pathD(road2(route.points.slice(route.hillStartIndex)),map)}" stroke="#75634f" stroke-width="6" stroke-dasharray="11 5" fill="none"/>`;
  svg+=`<path d="${pathD(road2(approach),map)}" stroke="${C.gold}" stroke-width="4" fill="none"/>`;
  const crop=[[view.minX,view.minZ],[view.maxX,view.minZ],[view.maxX,view.maxZ],[view.minX,view.maxZ]];
  svg+=`<path d="${pathD(crop,map,true)}" fill="${C.prop}" fill-opacity=".10" stroke="${C.prop}" stroke-width="3"/>`;
  for(const d of data.valley.districts){const [x,y]=map([d.center[0],d.center[2]]),left=d.id!=='river-market';svg+=`<circle cx="${x}" cy="${y}" r="7" fill="${C.paper}" stroke="${C.ink}" stroke-width="2"/>`+text(x+(left?-17:18),y-12,d.name,21,`text-anchor="${left?'end':'start'}" font-weight="600"`);}
  svg+=text(220,300,'4.83 km authored hill return',20,'font-weight="600"')+text(220,328,'Preserve existing comparison geometry',17);
  svg+=text(735,870,'2.40 km OSM river alignment',20,'font-weight="600"')+text(735,899,'Current road heights / width adapted',17);
  svg+=text(1030,185,'N ↑',25,'font-weight="600"')+text(80,1230,'Gold = 1.10 km existing river-road approach around River Market; a review segment, not a speed guarantee.',18)+text(80,1262,'Rust square = detailed test area. Driving can continue beyond all four edges; no new boundary walls.',18);
  svg+=text(80,1305,'Real Copernicus DSM backdrop; authored hill profile is not represented by the source-height shading.',17)+text(80,1337,'© OpenStreetMap contributors · Copernicus WorldDEM-30 · Full provenance in the plan JSON / NOTICE.',16)+'</g></svg>';
  await save('river-market-network',svg);
}
const notice=`River Market planning artifacts (PNG, SVG, JSON)\n\nRoad records, mapped building outlines and shared-node junctions derive from OpenStreetMap.\n© OpenStreetMap contributors, available under ODbL 1.0: https://www.openstreetmap.org/copyright\nSource URL: ${data.sources.osm.url}\nSource SHA-256: ${data.sources.osm.sha256}\n\n${data.sources.dem.credit}.\n${data.sources.dem.product}\nSource URL: ${data.sources.dem.url}\nSource SHA-256: ${data.sources.dem.sha256}\n\nSource terrain is a digital surface model including vegetation and buildings.\nTen-metre contours and interpolated grids are visualization, not a road-deck survey.\nThe blue water area is a DSM-height proxy, not surveyed shoreline geometry.\nCurrent road widths, road-height smoothing, forecourt bench, building placements,\nphysics pocket reservations and target layouts are authored game adaptations.\nExisting full circuit includes a 4.83km authored hill return. No runtime changes are made.\n`;
fs.writeFileSync(path.join(out,'river-market-plan.NOTICE.txt'),notice);
world.dispose();
console.log(JSON.stringify({outputs:path.relative(root,out),summary:report.summary,approachLengthM:report.existing.approachLengthM,zones:zones.map(z=>({id:z.id,frame:z.frame,audit:z.audit}))},null,2));
