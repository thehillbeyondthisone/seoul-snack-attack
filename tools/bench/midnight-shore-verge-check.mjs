// Clearance is relative to the driving bench's Catmull-Rom curve, independent
// of the verge artist's strokes. Check the original hillside sprites too.
import assert from 'node:assert/strict';
import {marketFixture} from './midnight-market-fixture.mjs';
import {shoreLane,pastries} from './midnight-shore-lane.mjs';
import {shoreLayout} from '../../src/midnight/shore-verge.js';
import {brushLayout} from '../../src/midnight/festival-hills.js';
import {festivalCircuit} from '../../src/midnight/festival-lights.js';
import {stationPoints} from '../../src/midnight/neighborhood.js';
import {SINGERS} from '../../src/midnight/night.js';

const {world,market}=await marketFixture();
try {
  const lane=shoreLane(world);
  const milk=stationPoints(world)[SINGERS.findIndex(s=>s.id==='milk')];
  const {marks}=shoreLayout(world);
  assert.deepEqual(shoreLayout(world).marks,marks,'reproducible from a fresh run');
  const minimum={road:Infinity,lane:Infinity,bun:Infinity,milk:Infinity};
  for(const {x,y,z,kind} of marks) {
    assert.ok(y>=.09 && Math.abs(world.findGround(x,z).point.y-y)<.001,'root on dry ground');
    const road=world.index.nearest(x,z,true).distance;
    const clearance=lane.nearest(x,z,true).distance;
    const bun=Math.min(...pastries.map(([a,b])=>Math.hypot(x-a,z-b)));
    minimum.road=Math.min(minimum.road,road);
    minimum.lane=Math.min(minimum.lane,clearance);
    minimum.bun=Math.min(minimum.bun,bun);
    minimum.milk=Math.min(minimum.milk,Math.hypot(x-milk.x,z-milk.z));
    if(kind<2){
      assert.ok(road>10 && road<16 && clearance>7,'pennant is on the seaward shoulder');
      assert.ok(Math.hypot(x-milk.x,z-milk.z)>24,'pennant outside the milk encounter');
    }
  }
  assert.ok(minimum.lane>5.4 && minimum.road>8 && minimum.milk>13 && minimum.bun>19);
  for(const k of [0,1]) {
    const pole=marks.filter(m=>m.kind===k);
    assert.equal(pole.length,1);
    const lamps=marks.filter(m=>m.kind===2+k);
    assert.ok(lamps.length>=5 && lamps.some(m=>m.y<1.5),'lamps reach the water');
  }
  const hills=brushLayout(world,festivalCircuit(world.index.points));
  for(const {x,z,width} of hills)if(z>473)
    assert.ok(lane.nearest(x,z,true).distance>width*.45+2.45,'pine or grass blocks trail');
  console.log('PASS shore verge',{marks:marks.length,hills:hills.length,
    clearances:Object.fromEntries(Object.entries(minimum).map(([k,v])=>[k,+v.toFixed(2)]))});
} finally {
  market.dispose();world.dispose();
}
