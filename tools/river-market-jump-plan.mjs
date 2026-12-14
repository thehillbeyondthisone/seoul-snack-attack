// Source-derived scouting sheet only; never writes runtime terrain or roads.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { parseOsm, projection, importRoads } from './geodata/osm.mjs';
import { terrainSampler } from '../src/world/geodata-study.js';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'docs/plans/river-market-jump');
const read = file => fs.readFileSync(path.join(root, file));
const data = JSON.parse(read('public/data/yangpyeong-valley.json'));
const report = JSON.parse(read('docs/plans/river-market-jump/scout.json'));
const candidate = report.selected ?? report.candidates.find(c => c.id === 'L128-S148-O92');
if (!candidate?.sourceAndClearancePass) throw new Error('Selected terrace no longer passes the source screen');
const bytes = read('_work/geodata-study/yangpyeong.osm');
if (createHash('sha256').update(bytes).digest('hex') !== data.sources.osm.sha256) throw new Error('OSM provenance mismatch');
const project = projection(data.bbox), osm = parseOsm(bytes.toString('utf8'));
const roads = importRoads(osm, project), sample = terrainSampler(data);
const market = data.valley.districts.find(d => d.id === 'river-market');
const previous = JSON.parse(read('docs/plans/river-market/river-market-plan.json'));
const colors = { ink:'#253831', muted:'#556b60', paper:'#f5f2e8', road:'#293e3c', gold:'#edbd68', runup:'#367766', ramp:'#d7783d', landing:'#4f84a0', brake:'#876398', spare:'#909178' };
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const txt = (x,y,s,size=20,extra='') => `<text x="${x}" y="${y}" font-size="${size}" ${extra}>${esc(s)}</text>`;
const line = (points,map,close=false) => points.map((p,i) => `${i?'L':'M'}${map(p).map(v=>v.toFixed(2)).join(',')}`).join(' ')+(close?' Z':'');
const point = (station,cross=0) => {
  const along=station-candidate.lengthM/2, h=candidate.heading;
  return [candidate.center[0]+Math.sin(h)*along+Math.cos(h)*cross,
    candidate.center[2]+Math.cos(h)*along-Math.sin(h)*cross];
};
const phases = [
  { name:'Run-up', from:0, to:60, color:colors.runup },
  { name:'Ramp reserve', from:60, to:68, color:colors.ramp },
  { name:'Landing + settle', from:68, to:88, color:colors.landing },
  { name:'Brake / runout', from:88, to:123, color:colors.brake },
  { name:'Extra margin', from:123, to:128, color:colors.spare },
];
const overview = { minX:-2630,maxX:-1800,minZ:-790,maxZ:350 };
const detail = { minX:-2560,maxX:-2260,minZ:-5,maxZ:295 };
const mapOf = (v,x,y,w,h) => p => [x+(p[0]-v.minX)/(v.maxX-v.minX)*w,y+(p[1]-v.minZ)/(v.maxZ-v.minZ)*h];
const views = [
  { id:'overview', v:overview, x:60,y:162,w:620,h:852 },
  { id:'detail', v:detail, x:760,y:162,w:600,h:600 },
];
async function terrain(v,width,height) {
  const pix=Buffer.alloc(width*height*3);
  for(let j=0;j<height;j++) for(let i=0;i<width;i++) {
    const x=v.minX+(i+.5)/width*(v.maxX-v.minX),z=v.minZ+(j+.5)/height*(v.maxZ-v.minZ),h=sample(x,z);
    const shade=Math.max(.70,Math.min(1.1,.94+(sample(x-10,z)-sample(x+10,z))*.012+(sample(x,z-10)-sample(x,z+10))*.012));
    const t=Math.min(1,Math.max(0,(h-28)/140)),col=Math.abs(h-24.5)<.1?[155,201,207]:[224-112*t,223-91*t,187-83*t];
    for(let k=0;k<3;k++) pix[(j*width+i)*3+k]=Math.min(255,Math.round(col[k]*shade));
  }
  return (await sharp(pix,{raw:{width,height,channels:3}}).png().toBuffer()).toString('base64');
}
function contours(v,map) {
  const paths=[];
  for(let z=v.minZ;z<v.maxZ;z+=10) for(let x=v.minX;x<v.maxX;x+=10) {
    const p=[[x,z],[x+10,z],[x+10,z+10],[x,z+10]],h=p.map(p=>sample(...p));
    for(let level=Math.ceil(Math.min(...h)/10)*10;level<=Math.max(...h);level+=10) for(const ids of [[0,1,2],[0,2,3]]) {
      const q=[];
      for(let k=0;k<3;k++) {const a=ids[k],b=ids[(k+1)%3];if((h[a]<level)===(h[b]<level))continue;const t=(level-h[a])/(h[b]-h[a]);q.push(p[a].map((v,i)=>v+(p[b][i]-v)*t));}
      if(q.length===2) paths.push(line(q,map));
    }
  }
  return paths.join(' ');
}
function label(map,p,x,y,a,b) {
  const [px,py]=map(p);
  return `<path d="M${px},${py} L${x},${y+8}" fill="none" stroke="${colors.ink}" stroke-width="1.5"/>`+
    txt(x+8,y,a,21,'font-weight="600" paint-order="stroke" stroke="#f5f2e8" stroke-width="5" stroke-linejoin="round"')+
    txt(x+8,y+25,b,17,'paint-order="stroke" stroke="#f5f2e8" stroke-width="4" stroke-linejoin="round"');
}
let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="1510" viewBox="0 0 1440 1510"><rect width="100%" height="100%" fill="${colors.paper}"/><g font-family="Segoe UI,Arial,sans-serif" fill="${colors.ink}">`;
svg+=txt(60,57,'RIVER MARKET / TERRACE JUMP SCOUT',34,'font-weight="650"');
svg+=txt(60,94,'Selected terrain candidate · 128 × 16 m · uphill toward NNW · initial target 35–45 km/h',23);
svg+=txt(60,126,'Planning reservation only. The jump and service access are not built or site-flight validated.',18,`fill="${colors.muted}"`);
for(const sheet of views) {
  const {id,v,x,y,w,h}=sheet,map=mapOf(v,x,y,w,h),scale=w/(v.maxX-v.minX);
  svg+=`<defs><clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath></defs><g clip-path="url(#${id})">`;
  svg+=`<image x="${x}" y="${y}" width="${w}" height="${h}" href="data:image/png;base64,${await terrain(v,w,h)}"/><path d="${contours(v,map)}" stroke="#536747" stroke-opacity=".32" fill="none" stroke-width="1"/>`;
  for(const road of roads) svg+=`<path d="${line(road.points,map)}" fill="none" stroke="#59635b" stroke-width="${id==='detail'?2.5:1.5}" stroke-dasharray="7 5"/>`;
  for(const way of osm.ways.filter(w=>w.tags.building&&w.tags.building!=='no')) {
    const points=way.refs.map(id=>osm.nodes.get(id)).filter(Boolean).map(project.project);
    svg+=`<path d="${line(points,map,true)}" fill="#72776a" stroke="#505f53" stroke-width="1"/>`;
  }
  const route=data.valley.route.points.map(([x,,z])=>[x,z]);
  svg+=`<path d="${line(route,map)}" fill="none" stroke="${colors.road}" stroke-width="${14*scale}"/><path d="${line(route,map)}" fill="none" stroke="${colors.gold}" stroke-width="1.2" stroke-dasharray="5 5"/>`;
  svg+=`<path d="${line(previous.existing.courtOutline,map,true)}" fill="#ddd4b7" stroke="#667258" stroke-width="1.4"/>`;
  for(const building of previous.existing.buildings) svg+=`<path d="${line(building.footprint,map,true)}" fill="#354d43"/>`;
  for(const zone of previous.proposed.zones) svg+=`<path d="${line(zone.polygon,map,true)}" fill="${zone.id==='C'?'#37876a':'#bd6948'}" fill-opacity=".5"/>`;
  // Access coordinates are supplied by the independent source/native scout.
  const access=report.selected?.access;
  for(const [,part] of Object.entries(access??{}).filter(([key,p])=>p?.points && !key.startsWith('rejected'))) {
    svg+=`<path d="${line(part.points,map)}" fill="none" stroke="#f5f2e8" stroke-width="${Math.max(5,7*scale)}"/>`;
    svg+=`<path d="${line(part.points,map)}" fill="none" stroke="#a65c37" stroke-width="${Math.max(2,4*scale)}" stroke-dasharray="8 5"/>`;
  }
  if(access?.rejectedDirectExit) svg+=`<path d="${line(access.rejectedDirectExit.points,map)}" fill="none" stroke="#af433c" stroke-width="2.5" stroke-dasharray="3 6"/>`;
  if(access?.optionalStoppedTurnBay) {
    svg+=`<path d="${line(access.optionalStoppedTurnBay.corners,map,true)}" fill="#c68f36" fill-opacity=".16" stroke="#956225" stroke-width="2" stroke-dasharray="5 4"/>`;
    svg+=`<path d="${line(access.optionalStoppedTurnBay.maneuverCenterline,map)}" fill="none" stroke="#a65c37" stroke-width="${Math.max(2,3*scale)}" stroke-dasharray="4 4"/>`;
  }
  for(const phase of phases) {
    const poly=[point(phase.from,-8),point(phase.to,-8),point(phase.to,8),point(phase.from,8)];
    svg+=`<path d="${line(poly,map,true)}" fill="${phase.color}" fill-opacity=".80" stroke="#f5f2e8" stroke-width="1.5"/>`;
  }
  const arrow=[point(12),point(48)];
  svg+=`<path d="${line(arrow,map)}" stroke="#fff8e2" stroke-width="${id==='detail'?3:2}" marker-end="url(#arrow)"/>`;
  if(id==='overview') svg+=`<path d="${line([[detail.minX,detail.minZ],[detail.maxX,detail.minZ],[detail.maxX,detail.maxZ],[detail.minX,detail.maxZ]],map,true)}" fill="none" stroke="#a65c37" stroke-width="2" stroke-dasharray="8 5"/>`;
  svg+='</g>';
  svg+=`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${colors.ink}" stroke-width="1.5"/>`;
  svg+=`<path d="M${x+w-35},${y+75}V${y+30} l-6,12 m6,-12 l6,12" fill="none" stroke="${colors.ink}" stroke-width="2"/>`+txt(x+w-35,y+25,'N',17,'text-anchor="middle"');
  const bar=id==='detail'?50:200;
  svg+=`<path d="M${x+20},${y+h-24}h${bar*scale}" stroke="${colors.ink}" stroke-width="4"/>`+txt(x+20,y+h-36,`${bar} m`,17);
  if(id==='overview') {
    svg+=label(map,[market.center[0],market.center[2]],80,280,'River Market','Court, props and delivery stay clear');
    svg+=label(map,point(66),330,820,'Terrace candidate','≈700 m south along the riverside road');
    svg+=label(map,[-2260,-120],370,610,'14 m fast road','Keep both through lanes open');
  } else {
    svg+=label(map,point(26),770,390,'60 m run-up','Uphill approach');
    svg+=label(map,point(64),770,300,'8 m ramp reserve','20 m landing / settle beyond');
    svg+=label(map,point(106),770,205,'35 m brake / runout','5 m extra at the end');
    if(access?.optionalStoppedTurnBay) svg+=label(map,access.optionalStoppedTurnBay.corners[2],1110,240,'Turn bay','Stop first; reposition');
    svg+=label(map,candidate.nearestBranch.point,1030,690,'Mapped branch road','New driving surface needed');
    svg+=txt(780,787,'Sampled corridor → fast-road edge: 76.7 m minimum',17);
  }
}
svg+=`<defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="#fff8e2"/></marker></defs>`;
svg+=txt(760,810,'SOURCE TERRAIN / CORRIDOR PROFILE',22,'font-weight="600"');
const profile=candidate.longitudinalProfile,px=800,py=850,pw=540,ph=160,ymin=38,ymax=47;
const profileMap=([s,h])=>[px+s/128*pw,py+ph-(h-ymin)/(ymax-ymin)*ph];
for(let h=38;h<=47;h+=2) {const y=profileMap([0,h])[1];svg+=`<path d="M${px},${y}h${pw}" stroke="#cdd1bf"/>`+txt(px-10,y+6,`${h}`,15,'text-anchor="end"');}
for(const phase of phases) svg+=`<rect x="${profileMap([phase.from,38])[0]}" y="${py}" width="${(phase.to-phase.from)/128*pw}" height="${ph}" fill="${phase.color}" opacity=".12"/>`;
const band=[...profile.map(p=>[p.stationM,p.rawAcrossWidthM[0]]),...profile.toReversed().map(p=>[p.stationM,p.rawAcrossWidthM[1]])];
svg+=`<path d="${line(band,profileMap,true)}" fill="#a6b99a" opacity=".7"/>`;
svg+=`<path d="${line(profile.map(p=>[p.stationM,p.rawCenterM]),profileMap)}" fill="none" stroke="#355f40" stroke-width="3"/><path d="${line(profile.map(p=>[p.stationM,p.currentNativeCenterM]),profileMap)}" fill="none" stroke="#444c6a" stroke-width="2" stroke-dasharray="5 4"/>`;
for(const station of [0,60,68,88,128])svg+=txt(profileMap([station,38])[0],1034,String(station),14,'text-anchor="middle"');
svg+=txt(800,1060,'Distance from start (m) · height EGM2008 (m)',16);
svg+=txt(760,1090,'Green: source centre + width range. Dashed: current native mesh.',17);
svg+=txt(760,1115,'Mean uphill grade 4.3% · mean cross slope 2.8%.',18);
svg+=txt(760,1142,'Corridor grading: ≈1.4 m source / ≈1.5 m native mesh edits.',17);
svg+=txt(760,1170,'Turn bay needs ≈2 m grading; joins and maneuvers still untested.',17);
svg+=txt(60,1060,'KEEP THE SPEED ROAD OPEN',22,'font-weight="600"');
svg+=txt(60,1094,'The jump uses a separate landward terrace.',20);
svg+=txt(60,1124,'Access concept: follow the mapped southern branch.',19);
svg+=txt(60,1154,'Stop on the straight before using the proposed bay.',19);
svg+=txt(60,1184,'No direct runout into the fast-road cut bank.',20);
svg+=txt(60,1214,'No use of the market court or delivery frontage.',20);
svg+=`<path d="M60,1250H1380" stroke="#bec5b3"/>`;
svg+=txt(60,1286,'HOW TO READ THIS SCOUT',21,'font-weight="600"');
svg+=txt(60,1318,'Dark road: existing playable circuit. Dashed grey: mapped OSM roads. Orange dashes: proposed service access.',18);
svg+=txt(60,1346,'Red dots: rejected direct exit. Coloured strip: jump reserves. DSM shading / contours do not establish a vacant yard.',18);
svg+=txt(60,1374,'The ≈30 m DSM includes trees and buildings. Fine collision surfaces, welded access, tree clearing and truck tests remain.',18);
svg+=txt(60,1410,'© OpenStreetMap contributors · ODbL 1.0. Copernicus GLO-30 / DLR / Airbus / European Union / ESA.',16);
svg+=txt(60,1437,'Source provenance and full credits: scout.json + NOTICE.md. Source terrain and runtime road geometry are unchanged.',16);
svg+='</g></svg>';
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'jump-plan.svg'),svg);
await sharp(Buffer.from(svg)).png().toFile(path.join(out,'jump-plan.png'));
console.log(JSON.stringify({output:'docs/plans/river-market-jump/jump-plan.png',candidate:candidate.id,accessPaths:Object.values(report.selected?.access??{}).filter(p=>p?.points).length,sourceRoadWays:roads.length}));
