import fs from 'node:fs';
import sharp from 'sharp';
import { terrainSampler } from '../src/world/geodata-study.js';
const read=p=>JSON.parse(fs.readFileSync(p));
const data=read('public/data/mokpo-study.json'),plan=read('docs/plans/mokpo-neighborhood/plan.json'),src=read('docs/plans/mokpo-neighborhood/verified-sources.json');
const sample=terrainSampler(data),bounds=plan.crop.boundsXZ,size=820,map=([x,z])=>[42+(x-bounds[0])/600*size,120+(z-bounds[1])/600*size];
const rgb=Buffer.alloc(size*size*3);
for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const x=bounds[0]+i/(size-1)*600,z=bounds[1]+j/(size-1)*600,h=sample(x,z);
  const t=Math.min(1,h/100),shade=Math.max(.65,Math.min(1.15,1+(sample(x-6,z-6)-sample(x+6,z+6))*.012));
  const color=h<.2?[190,218,220]:[224-t*85,222-t*60,190-t*70];
  for(let k=0;k<3;k++)rgb[(j*size+i)*3+k]=Math.min(255,Math.round(color[k]*shade));
}
const image=await sharp(rgb,{raw:{width:size,height:size,channels:3}}).png().toBuffer();
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;');
const text=(x,y,s,n=19)=>`<text x="${x}" y="${y}" font-size="${n}">${esc(s)}</text>`;
const d=points=>points.map((p,i)=>(i?'L':'M')+map(p).join(',')).join(' ');
let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1320" height="1160"><rect width="1320" height="1160" fill="#f4f0e6"/><g font-family="Segoe UI,Arial,sans-serif" fill="#293b3e">${text(42,52,'MOKPO / TERRAIN + BUILDING EVIDENCE',30)}${text(42,86,'30 m source surface heights + detected footprints + the two playable shop locations',18)}<defs><clipPath id="crop"><rect x="42" y="120" width="820" height="820"/></clipPath></defs><g clip-path="url(#crop)"><image x="42" y="120" width="820" height="820" href="data:image/png;base64,${image.toString('base64')}"/>`;
for(const b of data.buildings)svg+=`<path d="${d(b.points)}Z" fill="#f2e8ca" stroke="#7b7260" stroke-width=".8"/>`;
for(const [i,r] of data.routes.entries())svg+=`<path d="${d(r.points)}" fill="none" stroke="${i?'#267d80':'#b45035'}" stroke-width="4"/>`;
for(const p of data.placements){const [w,h]=p.footprint,poly=[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(([x,z])=>[p.x+Math.cos(p.angle)*x+Math.sin(p.angle)*z,p.z-Math.sin(p.angle)*x+Math.cos(p.angle)*z]);const[x,y]=map([p.x,p.z]);svg+=`<path d="${d(poly)}Z" fill="#b52f63" stroke="#fff" stroke-width="2"/><circle cx="${x}" cy="${y}" r="15" fill="none" stroke="#b52f63" stroke-width="2"/>`+text(x+20,y-15,p.id==='patchwork-pocha'?'Pickup shop':'Hotteok',18);}
svg+=`</g><rect x="42" y="120" width="820" height="820" fill="none" stroke="#293b3e"/>${text(810,151,'N ↑',19)}`;
const lines=(y,a)=>a.forEach((s,i)=>svg+=text(900,y+i*31,s,18));
svg+=text(900,150,'SOURCE CHECK',23);lines(192,['239 detected buildings / 240 parts','Overture release: 2026-10-21.0','Source: Qian Shi et al., East Asia','','Source road checkpoints: ~2–47 m','61 terrain comparisons','Median difference: 1.45 m','Largest difference: 3.69 m']);
svg+=text(900,495,'WHAT IS ADAPTED',23);lines(537,['1.36 km closed driving circuit','8 m width; corners rounded','Maximum sideways edit: 4.61 m','Maximum profile edit: 7.07 m','','Two kit shops fit source outlines.','Doors, building heights and aprons','are authored / estimated.']);
svg+=text(900,839,'THIS IS NOT A STREET SURVEY',20);lines(877,['No verified kerb or door levels.','Terrain includes roofs / vegetation.']);
svg+=text(42,987,'The shop locations move from the first planning boxes to detected footprint fits. Source outlines remain in the data.',18);
svg+=text(42,1020,'Six background outlines are omitted from the playable geometry where widened road/apron clearance conflicts.',18);
svg+=text(42,1053,'Colour relief uses the original DSM. In-game road benches are separate authored cut/fill adaptations.',18);
svg+=text(42,1120,'© OpenStreetMap contributors · Overture Maps Foundation · Qian Shi et al. · Copernicus WorldDEM-30 · see NOTICE.md',16)+'</g></svg>';
const out='docs/plans/mokpo-neighborhood/mokpo-verified';fs.writeFileSync(out+'.svg',svg);await sharp(Buffer.from(svg)).png().toFile(out+'.png');console.log('PASS verified source / placement sheet rendered');
