// Native pocha, terrain BVH, market, normal controls. Start on the Milk
// Union stretch and loop around the stranded hot pastries in both directions.
import * as THREE from 'three';
import assert from 'node:assert/strict';
import {marketFixture, DT} from './midnight-market-fixture.mjs';
import {paceDriver} from './midnight-drive-input.mjs';
import {shoreLane, pastries} from './midnight-shore-lane.mjs';

const f=await marketFixture();
const {world,physics:p,market,drive}=f;
const round=n=>+n.toFixed(2);
const index=shoreLane(world),lane=index.points;
const n=lane.length-1;
const up=new THREE.Vector3(0,1,0);
const park={throttle:0,brake:0,steer:0,handbrake:true};
const spawn=p.place.bind(p);
p.place=p.resetToRoad=p.teleport=f.player.resetToRoad=()=>{throw Error('no reset or teleport during a trial');};
const trace=process.argv.includes('--trace');

function run(way,wet,keys,limit) {
  const dir=lane[(way+n)%n].clone().sub(lane[(n-way)%n]);
  spawn(lane[0].clone().addScaledVector(up,2),Math.atan2(dir.x,dir.z));
  p.wetness=+wet;
  drive.reset();market.reset();
  p.controls=park;
  for(let i=0;i<140;i++)p.step(DT);
  const pilot=paceDriver({...f,world:{index}},{way,wet,keys,limit});
  const pass=[],minimum=pastries.map(()=>Infinity),waterSpeed=[],steer=[];
  const before=market.snapshot().smashes;
  let last=0,steps=0,elapsed=0,air=0,lean=0,peak=0,crashes=0,error=0;
  let leave=null,rejoin=null,west=Infinity,east=-Infinity,south=-Infinity;
  p.onCrash=()=>crashes++;
  for(let tick=0;tick<135/DT;tick++){
    const {x,z}=p.position;
    west=Math.min(west,x);east=Math.max(east,x);south=Math.max(south,z);
    const nearest=index.nearest(x,z),q=world.index.nearest(x,z,true);
    if(nearest.distance>7)throw Error('left path at '+JSON.stringify([way,wet,keys,tick,x,z,p.speedKmh,nearest]));
    error=Math.max(error,nearest.distance);
    const u=pilot(tick,nearest);
    p.controls=drive.step(DT,u);
    p.step(DT);market.fixed(DT,false);
    const now=nearest.index+nearest.t;
    steps+=way*((now-last+n*1.5)%n-n*.5);
    last=now;
    elapsed+=DT;
    lean=Math.max(lean,THREE.MathUtils.radToDeg(up.clone().applyQuaternion(p.quaternion).angleTo(up)));
    air=Math.max(air,p.airTime);
    peak=Math.max(peak,p.speedKmh);
    if(!leave && q.distance>4)leave=[q.index,x,z].map(round);
    if(pass.length===5 && !rejoin && q.distance<4)rejoin=[q.index,x,z].map(round);
    if(z>520){
      waterSpeed.push(p.speedKmh);steer.push(Math.abs(u.steer));
    }
    const origin=p.meshPosition;
    pastries.forEach(([a,b],i)=>{
      const d=Math.hypot(a-origin.x,.04-origin.y,b-origin.z);
      if(minimum[i]>=10 && d<10)pass.push(i);
      minimum[i]=Math.min(minimum[i],d);
    });
    if(trace && tick%120===0)console.log([elapsed,x,p.position.y,z,p.speedKmh,lean,nearest.distance].map(round));
    if(steps>n && q.distance<1 && p.groundedWheels>=3)break;
  }
  const summary={way,wet,keys,limit,leave,rejoin,minimum:minimum.map(round),pass,steps:round(steps),
    bounds:[west,east,south].map(round),seconds:round(elapsed),peak:round(peak),air:round(air),lean:round(lean),maxError:round(error),
    waterKph:[Math.min(...waterSpeed),waterSpeed.reduce((a,b)=>a+b,0)/waterSpeed.length,Math.max(...waterSpeed)].map(round),
    steer:round(steer.reduce((a,b)=>a+b,0)/steer.length),crashes,smashes:market.snapshot().smashes-before};
  if(trace)console.log(summary);
  assert.deepEqual(pass,way===1?[0,1,2,3,4]:[4,3,2,1,0]);
  assert.ok(leave && rejoin && steps>=n && elapsed<135,'left and regained the road');
  assert.ok(west>-258 && east<66 && south<560,'clear of edge guard');
  assert.ok(air<.15 && lean<22,'controlled entry, turn and return');
  assert.equal(crashes,0);
  return summary;
}
const limit=Number(process.argv.find(s=>s.startsWith('--speed='))?.split('=')[1]||28);
try{
  const results=[];
  for(const way of [1,-1])for(const wet of [false,true])for(const keys of [true,false]){
    const s=run(way,wet,keys,limit);
    results.push({first:way===1?'east':'west',wet,keys,seconds:s.seconds,exit:s.leave[0],rejoin:s.rejoin[0],
      farthest:Math.max(...s.minimum),waterKph:s.waterKph.join(' / '),steer:s.steer,
      lean:s.lean,air:s.air,smashes:s.smashes,south:s.bounds[2]});
  }
  console.table(results);
  console.log('PASS shore. All five automatic pickup radii, road to road, both ways.');
}finally{market.dispose();world.dispose();}
