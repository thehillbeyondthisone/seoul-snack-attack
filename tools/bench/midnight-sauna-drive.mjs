// Measure the actual terrain triangles and sightlines, then put the pocha
// through the plunge and back to the road in both directions, rain and dry.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {routeIndex} from '../../src/world/geodata-study.js';
import {ChaseCamera} from '../../src/vehicle/camera.js';
import {BATH, TURN, PLUNGE, FIELD, bathColliders} from '../../src/midnight/sauna-site.js';
import {brushLayout} from '../../src/midnight/festival-hills.js';
import {festivalCircuit} from '../../src/midnight/festival-lights.js';
import {marketFixture, DT} from './midnight-market-fixture.mjs';
import {paceDriver} from './midnight-drive-input.mjs';

const fixture=await marketFixture({spa:true});
const {world,market,physics:p,drive}=fixture;
const strokes=brushLayout(world,festivalCircuit(world.index.points));
const V=THREE.Vector3, up=new V(0,1,0), round=x=>+x.toFixed(3);

// The merged collision mesh keeps its original vertex stream, even though
// MeshBVH rearranges the triangle index. Identify every contact by source.
const terrain=world.group.children[0].geometry;
const streets=world.group.children.filter(o=>o.geometry===world.road||o.name==='Flush shoulder'||o.name.endsWith('grass verge'));
const endOfRoad=terrain.index.count+streets.reduce((sum,o)=>sum+o.geometry.index.count,0);
const front=BATH.x+BATH.depth/2;
const splash=PLUNGE.radius;
const roof=BATH.y+8.05;
const surface=(x,z)=>world.findGround(x,z).point.y;
assert.ok(Math.abs(surface(BATH.x-.05,BATH.z)-roof)<.001,'ridge collider');
assert.ok(Math.abs(surface(BATH.x-1.56,BATH.z+5.63)-BATH.y-14.2)<.001,'chimney collider');
assert.ok(Math.abs(surface(BATH.x+4.475,BATH.z)-BATH.y-10.78)<.001,'sign collider');
for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
  const radius=dx?BATH.depth/2:BATH.width/2;
  const origin=new V(BATH.x+dx*(radius+2),BATH.y+1,BATH.z+dz*(radius+2));
  const wall=world.raycast(origin,new V(-dx,0,-dz),3);
  assert.ok(wall && Math.abs(wall.distance-2)<.001,'wall collider');
}
const normal=new V();
function clipped(poly,axis,limit,sign) {
  const next=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i], b=poly[(i+1)%poly.length];
    const da=sign*(a[axis]-limit),db=sign*(b[axis]-limit);
    if(da>=0) next.push(a);
    if((da<0)!==(db<0))next.push(a.clone().lerp(b,da/(da-db)));
  }
  return next;
}
function survey(name,x0,x1,z0,z1) {
  const bounds=new THREE.Box3(new V(x0,-200,z0),new V(x1,300,z1));
  let triangles=0,streets=0,obstacles=0,low=Infinity,high=-Infinity,grade=0;
  world.bvh.shapecast({
    intersectsBounds: b=>bounds.intersectsBox(b),
    intersectsTriangle(tri,i) {
      if(!bounds.intersectsTriangle(tri))return;
      const vertex=world.collision.index.getX(3*i);
      if(vertex>=endOfRoad){obstacles++;return;}
      if(vertex>=terrain.index.count){streets++;return;}
      let poly=[tri.a,tri.b,tri.c];
      for(const [axis,start,end] of [['x',x0,x1],['z',z0,z1]]) {
        poly=clipped(clipped(poly,axis,start,1),axis,end,-1);
      }
      if(!poly.length)return;
      triangles++;
      tri.getNormal(normal);
      grade=Math.max(grade,100*Math.hypot(normal.x,normal.z)/Math.abs(normal.y));
      for(const q of poly) {low=Math.min(low,q.y); high=Math.max(high,q.y);}
    },
  });
  const plants=strokes.filter(s=>bounds.distanceToPoint(s)<=s.width*.54);
  const trees=plants.filter(s=>s.kind<3).length;
  return {name,triangles,streets,obstacles,low:round(low),high:round(high),grade:round(grade),trees,brush:plants.length-trees};
}
const plots=[
  ['field',FIELD.x-FIELD.halfX,FIELD.x+FIELD.halfX,FIELD.z-FIELD.halfZ,FIELD.z+FIELD.halfZ],
  ['bath',front-BATH.depth,front,BATH.z-BATH.width/2,BATH.z+BATH.width/2],
  ['pool',PLUNGE.x-splash,PLUNGE.x+splash,PLUNGE.z-splash,PLUNGE.z+splash],
  ['buffer',-352,-275,372,428], ['track',-281,-227,396,404], ['turn',-227,-205,388,414],
];
const plotsData=plots.map(plot=>survey(...plot));
console.table(plotsData);
const bathFaces=bathColliders().reduce((sum,g)=>sum+(g.index||g.attributes.position).count/3,0);
for(const s of plotsData) {
  assert.equal(s.obstacles,s.name==='bath'||s.name==='buffer'?bathFaces:0,'Only the bathhouse may stand on the site');
  assert.ok(s.triangles && s.low>.04);
}
for(const s of plotsData.slice(0,4)){
  assert.equal(s.trees+s.brush+s.streets,0);
  assert.ok(s.grade<6);
}
const [field,bath,poolPatch]=plotsData;
assert.ok(bath.grade<2 && bath.high-bath.low<.25,'stable plinth');
assert.ok(poolPatch.grade<field.grade);

// Conservative sightlines. Opaque rectangles cover the entire brush atlas,
// including wind displacement. Ignore the final 20 cm of fascia because the
// solid proxy wall sits 19.5 cm in front of it.
const targets=[new V(front-.195,BATH.y+4.82,BATH.z),new V(BATH.x,BATH.y+14.2,BATH.z)];
const nearby=strokes.filter(s=>s.x<-191 && s.x>-351 && s.z>345 && s.z<455);
function visible(origin,target) {
  const d=target.clone().sub(origin),distance=d.length();
  const xz2=d.x*d.x+d.z*d.z;
  for(const s of nearby){
    const u=((s.x-origin.x)*d.x+(s.z-origin.z)*d.z)/xz2;
    if(u<=0 || u>=1)continue;
    const h=origin.y+u*d.y;
    if(h<s.y-s.height*.137 || h>s.y+s.height*.932)continue;
    if(Math.hypot(s.x-origin.x-u*d.x,s.z-origin.z-u*d.z)<s.width*.54)return false;
  }
  const stop=target===targets[0]?distance*.20/-d.x:0;
  return !world.raycast(origin,d.normalize(),distance-stop);
}
const clear=[];
for(let i=TURN.q-13;i<=TURN.q+13;i++){
  const q=world.index.points[i];
  if([2,5].every(y=>targets.every(t=>visible(q.clone().addScaledVector(up,y),t))))clear.push(i);
}
console.log('Clear road views of sign and chimney',clear.join(', '));
assert.ok(world.index.points[TURN.q].distanceTo(new V(TURN.x,surface(TURN.x,TURN.z),TURN.z))<.01);
for(let i=TURN.q-2;i<=TURN.q+2;i++)assert.ok(clear.includes(i),'blocked sightline from q'+i);

// Also check the real moving chase camera. Include the roof sign and mirrors
// in the obstruction test, using the entire bounds of the vehicle model.
const half=new V(...fixture.rig.body.half);
const truck=new THREE.Box3(half.clone().negate(),half);
function framed(camera,t) {
  const q=t.clone().project(camera);
  if(Math.max(Math.abs(q.x),Math.abs(q.y),Math.abs(q.z))>1)return false;
  const inv=p.quaternion.clone().invert();
  const local=camera.position.clone().sub(p.meshPosition).applyQuaternion(inv);
  const dir=t.clone().sub(camera.position).applyQuaternion(inv).normalize();
  return !new THREE.Ray(local,dir).intersectsBox(truck) && visible(camera.position,t);
}

function lane() {
  const road=i=>{const {x,z}=world.index.points[i];return [x,z];};
  const path=[
    road(79),road(87),road(94),road(103),road(108),
    [-214,406],[-221,403],[-231,402],[-243,402],[-263,406],
    [-284,414],[-298,418],[-306,418],[-318.73,412.73],[PLUNGE.x,PLUNGE.z],
    [-318.73,387.27],[-306,382],[-298,382],[-284,386],[-263,394],
    [-243,398],[-231,398],[-218,396],[-211,392],
    road(123),road(129),road(136),road(145),road(151),
    // paceDriver works with a closed path. Neither trial uses this arc.
    [-155,350],[-157,450],[-189,468],
  ];
  const spline=new THREE.CatmullRomCurve3(path.map(([x,z])=>new V(x,0,z)),true);
  spline.arcLengthDivisions=2200;
  const points=spline.getSpacedPoints(Math.ceil(spline.getLength()/1.35));
  for(const pt of points)pt.y=surface(pt.x,pt.z);
  return routeIndex({points:points.map(pt=>pt.toArray())});
}

const index=lane();
const spawn=p.place.bind(p), corner=new V();
p.place=p.resetToRoad=p.teleport=fixture.player.resetToRoad=()=>{throw Error('unexpected reset');};
const park={throttle:0,brake:0,steer:0,handbrake:true};
const trace=process.argv.includes('--trace');
function run(way,wet,keys,limit) {
  const road=world.index.points;
  const start=way===1?94:136;
  const dir=road[start+way].clone().sub(road[start-way]);
  spawn(road[start].clone().addScaledVector(up,2),Math.atan2(dir.x,dir.z));
  p.wetness=+wet;
  drive.reset();market.reset();
  p.controls=park;
  for(let i=0;i<140;i++)p.step(DT);
  const camera=new THREE.PerspectiveCamera(60,16/9,.1,2200);
  const chase=new ChaseCamera(camera,world),seen=[0,0];
  chase.snapTo(p);
  const pilot=paceDriver({...fixture,world:{index}},{way,wet,keys,limit});
  let air=0,lean=0,peak=0,crashes=0,error=0,seconds=0,west=0,clearance=Infinity,pool=Infinity;
  let left=null,rejoin=null,done=false;
  const before=market.snapshot().smashes, passes=[];
  p.onCrash=()=>crashes++;
  for(let tick=0;tick<95/DT;tick++){
    const {x,z}=p.position;
    const q=world.index.nearest(x,z,true), near=index.nearest(x,z);
    if(!left && q.distance>4)left=q.index;
    if(pool<splash && !rejoin && q.distance<4)rejoin=q.index;
    if(rejoin && (way===1 ? q.index>=131 : q.index<=98) && q.distance<1 && p.groundedWheels>=3){done=true;break;}
    if(near.distance>5)throw Error('left path '+JSON.stringify({way,wet,keys,x,z,near}));
    west=Math.min(west,x);
    pool=Math.min(pool,Math.hypot(x-PLUNGE.x,z-PLUNGE.z));
    if(tick%2===0){
      chase.update(2*DT,p);camera.updateMatrixWorld();
      if(west>FIELD.x && x<-211)targets.forEach((t,i)=>{if(framed(camera,t))seen[i]+=2*DT;});
    }
    if(x<-310){
      const {collisionHalf:h,bumperY}=p.params;
      for(const a of [-h.x,h.x])for(const b of [-h.z,h.z]) {
        corner.set(a,bumperY,b).applyQuaternion(p.quaternion).add(p.meshPosition);
        clearance=Math.min(clearance,corner.x-front);
      }
    }
    if(Math.abs(x+240)<.1 && passes.length<(pool<splash?2:1))passes.push(round(z));
    error=Math.max(error,near.distance);
    if(trace && tick%60===0)console.log([seconds,x,z,p.speedKmh,near.distance,clearance].map(round));
    p.controls=drive.step(DT,pilot(tick,near));
    p.step(DT);market.fixed(DT,false);
    seconds+=DT;
    lean=Math.max(lean,THREE.MathUtils.radToDeg(up.clone().applyQuaternion(p.quaternion).angleTo(up)));
    air=Math.max(air,p.airTime);peak=Math.max(peak,p.speedKmh);
  }
  const row={way,wet,keys,left,rejoin,passes:passes.join('/'),pool:round(pool),clearance:round(clearance),
    seconds:round(seconds),peak:round(peak),lean:round(lean),air:round(air),error:round(error),
    viewSec:seen.map(round).join('/'),crashes,smashes:market.snapshot().smashes-before};
  assert.ok(done && left && rejoin,JSON.stringify(row));
  assert.ok(!crashes && air<.14 && lean<22,JSON.stringify(row));
  assert.ok(pool<splash && clearance>4 && passes.length===2,JSON.stringify(row));
  assert.ok(seen.every(v=>v>1),JSON.stringify(row));
  return row;
}
try {
  const limit=Number(process.argv.find(s=>s.startsWith('--speed='))?.split('=')[1]||21);
  const results=[];
  for(const way of [1,-1])for(const wet of [false,true])for(const keys of [true,false]){
    results.push(run(way,wet,keys,limit));
  }
  console.table(results);
  console.log('PASS west bath. Real terrain, clear approach, visible signs, pool and return.');
}finally{market.dispose();world.dispose();}
