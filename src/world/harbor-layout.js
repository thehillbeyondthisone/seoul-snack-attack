// Authored handling study. No surveyed elevations or imported OSM geometry.
import { BUILDINGS } from './building-catalog.js';
export const HARBOR = Object.freeze({ radius:80, straight:80, roadWidth:12, sidewalk:2.4 });
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function harborPath(){
  const p=[],r=HARBOR.radius;
  for(let x=-40;x<40;x+=2)p.push([x,-r,0]);
  for(let i=0;i<96;i++){const a=-Math.PI/2+i*Math.PI/96,z=r*Math.sin(a);p.push([40+r*Math.cos(a),z,(z+r)/r*3]);}
  for(let x=40;x>-40;x-=2)p.push([x,r,6]);
  for(let i=0;i<96;i++){const a=Math.PI/2+i*Math.PI/96,z=r*Math.sin(a);p.push([-40+r*Math.cos(a),z,(z+r)/r*3]);}
  return p;
}
export const HARBOR_PLACEMENTS = [
  {id:'patchwork-pocha',key:'harbor-pocha',x:-24,z:-40.6,y:0,angle:Math.PI},
  {id:'moon-hotteok',key:'harbor-hotteok',x:24,z:-40.6,y:0,angle:Math.PI},
  {id:'service-workshop',key:'quay-workshop',x:0,z:-39,y:0,angle:Math.PI},
  {id:'ochre-walkup',key:'quay-walkup',x:-8,z:-22,y:1.8,angle:0},
  {id:'cloud-dumpling',key:'harbor-dumpling',x:21,z:40.6,y:6,angle:0},
  {id:'blue-office',key:'upper-office',x:-23,z:41,y:6,angle:0},
  {id:'ochre-walkup',key:'upper-walkup',x:0,z:40,y:6,angle:0},
  {id:'service-workshop',key:'upper-workshop',x:-24,z:19,y:4.2,angle:Math.PI},
].map(p=>Math.abs(p.z)>35?{...p,z:p.z+Math.sign(p.z)*20}:p);
export const HARBOR_SHOPS = [{id:'patchwork-pocha',entranceId:'harbor-pocha'},{id:'moon-hotteok',entranceId:'harbor-hotteok'},{id:'cloud-dumpling',entranceId:'harbor-dumpling'}];
export const HARBOR_COURTS = [{id:'quay-court',x:15,z:-20,y:1.8,width:22,depth:14},{id:'terrace-court',x:12,z:20,y:4.2,width:24,depth:14}];
export const HARBOR_PROPS = HARBOR_COURTS.flatMap(c=>[{key:'street:0',point:[c.x-4,c.z]},{key:'street:2',point:[c.x-1,c.z]},{key:'street:13',point:[c.x+5,c.z-3]}]);
export const HARBOR_PLAYGROUND = {spawn:[10,-20],truck:[24,-70],heading:Math.PI/2,target:[16,-20],targetRadius:1.8,props:HARBOR_PROPS};
export function harborBayExtra(x,z){
  const centres=z<0?[-24,24]:[21];if(Math.abs(z)<HARBOR.radius-1)return 0;
  return Math.max(...centres.map(cx=>5*clamp((16-Math.abs(x-cx))/6,0,1)));
}
export function harborKerbTop(x,z){return .275-.225*clamp(harborBayExtra(x,z)/4,0,1);}
const path=harborPath();
export function harborHeightAt(x,z){
  let y=z < -HARBOR.radius-12 ? -4 : clamp((z+HARBOR.radius)/HARBOR.radius*3,0,6),best=Infinity,roadY=0,roadX=x,roadZ=z;
  for(let i=0;i<path.length;i++){
    const a=path[i],b=path[(i+1)%path.length],dx=b[0]-a[0],dz=b[1]-a[1];
    const t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1),d=Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);
    if(d<best){best=d;roadY=a[2]+(b[2]-a[2])*t;roadX=a[0]+dx*t;roadZ=a[1]+dz*t;}
  }
  const reach=8.4+harborBayExtra(roadX,roadZ),w=clamp((reach+8-best)/8,0,1);y+=(roadY-y)*w;
  for(const lot of HARBOR_PLACEMENTS){const width=BUILDINGS.find(b=>b.id===lot.id).footprint[0]+2,d=Math.max(Math.abs(x-lot.x)-width/2,Math.abs(z-lot.z)-7);if(d<3)y+=(lot.y-y)*clamp(1-d/3,0,1);}
  for(const c of HARBOR_COURTS){const d=Math.max(Math.abs(x-c.x)-c.width/2,Math.abs(z-c.z)-c.depth/2);if(d<5)y+=(c.y-y)*clamp(1-d/5,0,1);}
  return y;
}
