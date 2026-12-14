// Public source verification/extraction; raw downloads remain in ignored _work.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { projection } from './osm.mjs';
import { terrainSampler } from '../../src/world/geodata-study.js';

const root=path.resolve(import.meta.dirname,'../..'), scratch=path.join(root,'_work/mokpo');
const plan=JSON.parse(fs.readFileSync(path.join(root,'docs/plans/mokpo-neighborhood/plan.json')));
const project=projection(plan.source.bbox), bbox=[126.3708,34.7791,126.3785,34.7855];
const buffer=fs.readFileSync(path.join(scratch,'N34E126-dem.tif'));
function numbers(tag){
  if(buffer.toString('ascii',0,2)!=='II'||buffer.readUInt16LE(2)!==42)throw Error('Unsupported source TIFF');
  const ifd=buffer.readUInt32LE(4);
  for(let i=0;i<buffer.readUInt16LE(ifd);i++){
    const at=ifd+2+i*12;if(buffer.readUInt16LE(at)!==tag)continue;
    const type=buffer.readUInt16LE(at+2),n=buffer.readUInt32LE(at+4),o=buffer.readUInt32LE(at+8);
    if(![3,12].includes(type))throw Error('Unexpected TIFF numeric tag');
    return Array.from({length:n},(_,j)=>type===12?buffer.readDoubleLE(o+j*8):buffer.readUInt16LE((n<=2?at+8:o)+j*2));
  }throw Error('Missing georeference tag '+tag);
}
const scale=numbers(33550),tie=numbers(33922),keys=numbers(34735);
if(!Array.from({length:keys[3]},(_,i)=>keys.slice(4+i*4,8+i*4)).some(k=>k[0]===1025&&k[3]===2))throw Error('Expected point-centred raster');
const left=Math.floor((bbox[0]-tie[3])/scale[0])-1,top=Math.floor((tie[4]-bbox[3])/scale[1])-1;
const width=Math.ceil((bbox[2]-tie[3])/scale[0])-left+2,height=Math.ceil((tie[4]-bbox[1])/scale[1])-top+2;
const raw=await sharp(buffer).extract({left,top,width,height}).raw({depth:'float'}).toBuffer({resolveWithObject:true});
const values=new Float32Array(raw.data.buffer,raw.data.byteOffset,raw.data.length/4);
const heights=Array.from({length:width*height},(_,i)=>+values[i*raw.info.channels].toFixed(3));
if(heights.some(h=>!Number.isFinite(h)||h< -100||h>9000))throw Error('Invalid DSM');
const terrain={west:tie[3]+left*scale[0],north:tie[4]-top*scale[1],lonStep:scale[0],latStep:scale[1],width,height,heights,min:Math.min(...heights),max:Math.max(...heights)};
const sample=terrainSampler({origin:project.origin,terrain});
const tileInfo=JSON.parse(fs.readFileSync(path.join(scratch,'terrain-check.json')));
const checkBuffer=fs.readFileSync(path.join(scratch,'terrain-check.png'));
const check=await sharp(checkBuffer).removeAlpha().raw().toBuffer({resolveWithObject:true});
function other(x,z){const[lon,lat]=project.unproject(x,z),n=2**tileInfo.z;
  const fx=((lon+180)/360*n-tileInfo.x)*256-.5,fy=((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n-tileInfo.y)*256-.5;
  if(fx<0||fy<0||fx>=255||fy>=255)return null;
  const ix=Math.floor(fx),iy=Math.floor(fy),tx=fx-ix,ty=fy-iy;
  const h=(a,b)=>{const i=(b*256+a)*check.info.channels;return check.data[i]*256+check.data[i+1]+check.data[i+2]/256-32768;};
  return (h(ix,iy)*(1-tx)+h(ix+1,iy)*tx)*(1-ty)+(h(ix,iy+1)*(1-tx)+h(ix+1,iy+1)*tx)*ty;
}
const buildings=JSON.parse(fs.readFileSync(path.join(scratch,'buildings.geojson')));
const state=JSON.parse(fs.readFileSync(path.join(scratch,'buildings.geojson.state')));
const round=v=>+v.toFixed(3);
const records=buildings.features.flatMap(f=>{
  const polys=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.type==='MultiPolygon'?f.geometry.coordinates:null;
  if(!polys)throw Error('Unsupported footprint geometry '+f.geometry.type);
  return polys.map((rings,i)=>({id:polys.length===1?f.id:`${f.id}:${i}`,sourceId:f.id,source:f.properties.sources,lonLat:rings[0],
    points:rings[0].map(([lon,lat])=>project.project({lon,lat}).map(round)),
    holes:rings.slice(1).map(r=>r.map(([lon,lat])=>project.project({lon,lat}).map(round)))}));
});
if(records.some(f=>f.points.length<4||f.points.some(p=>p.some(v=>!Number.isFinite(v)))))throw Error('Invalid footprint ring');
const differences=[];
const profiles=plan.routes.map(r=>{
  const samples=r.points.map(([x,z])=>{const a=sample(x,z),b=other(x,z);if(b!==null)differences.push(Math.abs(a-b));return {x,z,dsmM:round(a),mapzenM:b===null?null:round(b)};});
  return {id:r.id,name:r.name,samples,minM:Math.min(...samples.map(p=>p.dsmM)),maxM:Math.max(...samples.map(p=>p.dsmM))};
});
differences.sort((a,b)=>a-b);
const verified={origin:project.origin,terrain,buildings:records,profiles,
  sources:{dem:{url:'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N34_00_E126_00_DEM/Copernicus_DSM_COG_10_N34_00_E126_00_DEM.tif',sha256:createHash('sha256').update(buffer).digest('hex'),retrieved:'2026-10-23',credit:'Copernicus WorldDEM-30; DLR e.V. 2010-2014 and Airbus Defence and Space GmbH 2014-2018',kind:'30 m digital surface model; includes roofs/vegetation; EGM2008 vertical datum, not road survey'},
    buildings:{release:state.last_release,retrieved:'2026-10-23',bbox:state.bbox,sha256:createHash('sha256').update(fs.readFileSync(path.join(scratch,'buildings.geojson'))).digest('hex'),provider:'Overture Maps Foundation; Qian Shi et al., East Asian Buildings, doi:10.5281/zenodo.8174931',license:'Overture buildings ODbL; underlying East Asian dataset CC BY 4.0',accuracy:'Detected outlines, not cadastral survey; no building/door heights supplied'},
    crosscheck:{...tileInfo,sha256:createHash('sha256').update(checkBuffer).digest('hex'),kind:'Mapzen Terrain Tiles; regional comparison only, mixed source dates/resolutions; not street validation'}},
  crosscheck:{samples:differences.length,medianAbsDifferenceM:round(differences[Math.floor(differences.length/2)]),maxAbsDifferenceM:round(differences.at(-1))}};
fs.writeFileSync(path.join(root,'docs/plans/mokpo-neighborhood/verified-sources.json'),JSON.stringify(verified,null,2)+'\n');
console.log(JSON.stringify({raster:[width,height],heightRange:[terrain.min,terrain.max],buildings:records.length,profiles:profiles.map(({id,minM,maxM})=>({id,minM,maxM})),crosscheck:verified.crosscheck},null,2));
