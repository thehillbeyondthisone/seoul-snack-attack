// Compile a bounded, offline playable comparison from the verified source crop.
import fs from 'node:fs';
import * as THREE from 'three';
import { terrainSampler, routeIndex } from '../src/world/geodata-study.js';
import { routeStats } from '../src/world/rural-valley-layout.js';
const read=p=>JSON.parse(fs.readFileSync(p));
const plan=read('docs/plans/mokpo-neighborhood/plan.json'),src=read('docs/plans/mokpo-neighborhood/verified-sources.json');
const sample=terrainSampler(src),round=v=>+v.toFixed(3);
const sourceLoop=[...plan.routes[0].points,...plan.routes[1].points.slice(0,-1).reverse()];
const curve=new THREE.CatmullRomCurve3(sourceLoop.slice(0,-1).map(([x,z])=>new THREE.Vector3(x,0,z)),true,'centripetal');
curve.arcLengthDivisions=6000;
const routePoints=curve.getSpacedPoints(Math.ceil(curve.getLength()/2));
const raw=routePoints.map(p=>sample(p.x,p.z)),N=routePoints.length-1;
const heights=raw.slice(0,N).map((_,i)=>Array.from({length:11},(_,j)=>raw[(i+j-5+N)%N]).reduce((a,b)=>a+b)/11);
for(let pass=0;pass<100;pass++){
  const prev=heights.slice();
  for(let i=0;i<N;i++)heights[i]=(prev[(i+N-1)%N]+2*prev[i]+prev[(i+1)%N])/4;
  for(const order of [Array.from({length:N},(_,i)=>i),Array.from({length:N},(_,i)=>N-1-i)])for(const i of order){const j=(i+N-1)%N,d=routePoints[i].distanceTo(routePoints[j]);heights[i]=THREE.MathUtils.clamp(heights[i],heights[j]-.14*d,heights[j]+.14*d);}
}
routePoints.forEach((p,i)=>p.y=heights[i%N]);
const route={id:'mokpo-loop',label:'Mokpo · two-route neighborhood',closed:true,testWidthM:8,points:routePoints.map(p=>p.toArray().map(round)),
  source:'OSM coast/Yudal and Borimadang chains; rounded corners and a smoothed 14% grade envelope are game adaptations',
  maxProfileEditM:round(Math.max(...routePoints.map((p,i)=>Math.abs(p.y-raw[i]))))};
route.stats=routeStats(route.points,true);
const index=routeIndex(route),original=routeIndex({points:sourceLoop.map(([x,z])=>[x,0,z])});
route.maxHorizontalEditM=round(Math.max(...routePoints.map(p=>original.nearest(p.x,p.z,true).distance)));
function contains(point,polygon){let hit=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const a=polygon[i],b=polygon[j];if((a[1]>point[1])!==(b[1]>point[1])&&point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;}
const configs=[{id:'patchwork-pocha',key:'mokpo-pickup/patchwork-pocha',name:'Harbor pickup',footprintId:'5ff164a8-62da-44ef-af17-3f1bd8c3f9e4'},
  {id:'moon-hotteok',key:'mokpo-upper/moon-hotteok',name:'Upper Hotteok',footprintId:'54dbe0de-fd85-48da-92e8-795dd1c6d0ed'}];
const placements=[],districts=[];
for(const c of configs){
  const f=src.buildings.find(f=>f.id===c.footprintId),polygon=f.points.slice(0,-1),meta=read(`public/assets/world/${c.id}.json`),[w,d]=meta.footprint;
  const minX=Math.min(...polygon.map(p=>p[0])),maxX=Math.max(...polygon.map(p=>p[0])),minZ=Math.min(...polygon.map(p=>p[1])),maxZ=Math.max(...polygon.map(p=>p[1]));
  let best=null;
  for(let x=minX;x<=maxX;x+=.5)for(let z=minZ;z<=maxZ;z+=.5){
    const q=index.nearest(x,z,true);if(q.distance<20||q.distance>45)continue;
    const side=((x-q.x)*(-Math.cos(q.heading))+(z-q.z)*Math.sin(q.heading))>0?1:-1;
    const angle=Math.atan2(Math.cos(q.heading)*side,-Math.sin(q.heading)*side);
    const transform=(u,v)=>[x+Math.cos(angle)*u+Math.sin(angle)*v,z-Math.sin(angle)*u+Math.cos(angle)*v];
    if(![-w/2,w/2].every(u=>[-d/2,0,d/2].every(v=>contains(transform(u,v),polygon)))||
      ![-d/2,d/2].every(v=>[-w/2,0,w/2].every(u=>contains(transform(u,v),polygon))))continue;
    const score=q.distance+Math.hypot(x-(minX+maxX)/2,z-(minZ+maxZ)/2)*.05;
    if(!best||score<best.score)best={x,z,q,side,angle,score};
  }
  if(!best)throw Error('No source-footprint fit for '+c.id);
  const {x,z,q,side,angle}=best,districtId=c.key.split('/')[0];
  placements.push({...c,districtId,x:round(x),y:round(q.y),z:round(z),angle,sourceFootprintId:c.footprintId,
    placementEvidence:'Asset footprint fits inside detected source outline; facade, height, door and forecourt are authored',footprint:meta.footprint});
  districts.push({id:districtId,name:c.name,center:[q.x,q.y,q.z],heading:q.heading,side,halfLength:Math.max(15,w/2+7),depth:q.distance+12,buildingDistance:q.distance,index:q.index});
}
const data={version:1,origin:src.origin,terrain:src.terrain,extent:{minX:plan.crop.boundsXZ[0]-40,minZ:plan.crop.boundsXZ[1]-40,width:680,depth:680},
  route,routes:plan.routes.map(r=>({id:r.id,name:r.name,points:r.points,planLengthM:r.planLengthM})),
  placements,districts,buildings:src.buildings,sourceSites:JSON.parse(fs.readFileSync('docs/plans/mokpo-neighborhood/source-extract.json','utf8')).ways.filter(w=>['550576897','776258385'].includes(w.id)),
  sources:src.sources,verification:{crosscheck:src.crosscheck,sourceHeightRangeM:[src.terrain.min,src.terrain.max],
    roadWidths:'8 m playable strip; authored, not surveyed',buildingHeights:'Low-rise background heights are assumed; authored shops retain existing kit heights',
    referencePlan:'MOKPO-NEIGHBORHOOD-PLAN.md',roadGradeSurvey:false,doorSurvey:false}};
fs.writeFileSync('public/data/mokpo-study.json',JSON.stringify(data)+'\n');
fs.copyFileSync('docs/plans/mokpo-neighborhood/NOTICE.md','public/data/mokpo-study.NOTICE.txt');
console.log(JSON.stringify({route:route.stats,profileEditM:route.maxProfileEditM,horizontalEditM:route.maxHorizontalEditM,placements},null,2));
