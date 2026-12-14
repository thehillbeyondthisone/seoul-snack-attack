// Physical pickups only. Place the truck once, then follow the route through
// steering, throttle and braking. No injected dish poses or test impulses.
import assert from 'node:assert/strict';
import {marketFixture,DT} from './midnight-market-fixture.mjs';
import {paceDriver} from './midnight-drive-input.mjs';
const wet=process.argv.includes('--wet');
const way=process.argv.includes('--reverse')?-1:1;
const f=await marketFixture(),{physics:p,drive,market,world,events}=f;
const pilot=paceDriver(f,{way,wet,limit:52,keys:!wet});
const pts=world.index.points.slice(0,-1),n=pts.length;
const entry=typeof process.env.CHEESE_START==='string'?Number(process.env.CHEESE_START):120;
const dir=pts[entry+way].clone().sub(pts[entry-way]);
const point=pts[entry].clone();point.y+=2;
p.place(point,Math.atan2(dir.x,dir.z));p.wetness=+wet;
p.controls={throttle:0,steer:0,brake:0,handbrake:true};
for(let i=0;i<155;i++)p.step(DT);
p.place=p.resetToRoad=p.teleport=()=>{throw Error('unexpected reset');};
const c=market.cheese;
assert(!market.stringDish());
for(let i=0;i<105;i++)market.fixed(DT,true);
console.log('Parked',entry,way,wet,market.snapshot().gathered);
assert(market.stringDish());
for(let i=0;i<70;i++)market.fixed(DT,true);
assert.equal(c.links.length,1);
market.fixed(DT,false);
assert.equal(market.snapshot().flung,0);
let last=entry,progress=0,count=1,span=0,peak=0,tick=0,worst=0;
for(;tick<120*180 && progress<n;tick++){
  const q=world.index.nearest(p.position.x,p.position.z);
  worst=Math.max(worst,q.distance);
  let d=q.index-last;
  if(d>n/2)d-=n;
  if(d< -n/2)d+=n;
  progress+=d*way;last=q.index;
  p.controls=drive.step(DT,pilot(tick,q));
  p.step(DT);
  market.fixed(DT,false);
  if(tick%4===0)market.update(4*DT,false);
  const list=c.links;
  if(list.length!==count){
    console.log('Linked',q.index,(tick*DT).toFixed(2),list.map(part=>part.i));count=list.length;
  }
  assert(count>=1 && count<=5,'kept cheese on the road');
  assert.equal(new Set(list).size,count);
  assert.equal(c.points.length,count+1);
  for(let i=0;i<count;i++){
    const item=list[i];
    peak=Math.max(peak,item.velocity.length());
    span=Math.max(span,item.center.distanceTo(c.points[0]));
    assert(item.center.toArray().every(Number.isFinite));
  }
}
console.log({progress,n,worst,tick,count,span,peak});
assert(progress>=n && worst<4 && count===5);
const before=market.snapshot().flung;
market.fixed(DT,true,false,'rush');
assert.equal(market.snapshot().flung,before+count);
for(let i=0;i<60;i++)market.fixed(DT,true);
market.fixed(DT,false);
assert.equal(events.filter(e=>e.id==='bell').length,1,'one ring through an extended hold');
assert.equal(c.points.length,0);
assert.equal(market.snapshot().held,false);
market.dispose();
console.log('PASS full cheese circuit, five live dishes, tape release and no auto-recapture');
