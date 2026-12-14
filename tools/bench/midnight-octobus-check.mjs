import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {marketFixture,DT} from './midnight-market-fixture.mjs';
import {Night} from '../../src/midnight/night.js';
import {createLastBus,OCTO_SEAT} from '../../src/midnight/octobus.js';
import {createOctoRoute} from '../../src/midnight/opus-route.js';

const f=await marketFixture({spa:true}),route=createOctoRoute(f.world);
const {player:p,world,market,physics}=f;
const night=new Night(null),events=[];
const bus=createLastBus({...f,night,route,onEvent:(event,s)=>events.push([event,s?.id])});
function advance(t){for(let i=0;i<t*120;i++)bus.fixed(DT);}
function start(s){
  p._setMode('onFoot');
  p.state='idle';p.grounded=true;p.position.copy(s.drop);
  assert.equal(bus.available(),s);
  assert.ok(bus.board(s));
  assert.equal(bus.active,true);
  assert(!bus.available() && !bus.request() && !bus.leap());
  advance(2.18);
  assert.equal(bus.phase,'ride');
}
const {stops}=route;
let maxDelta=0;
for(const reduced of [false,true]){
  night.preferences.reduced=reduced;
  for(let i=0;i<6;i++){
    const j=(i+1)%6;
    start(stops[i]);
    assert.equal(bus.next,stops[j]);
    assert(bus.request());
    assert(!bus.request());
    assert.equal(bus.requested,stops[j]);
    let time=0;
    const last=p.position.clone();
    while(bus.active && time<50){
      bus.fixed(DT);time+=DT;
      assert.ok(Number.isFinite(p.position.length()));
      assert(bus.speed<=11.51);
      maxDelta=Math.max(maxDelta,last.distanceTo(p.position));
      last.copy(p.position);
    }
    assert(!bus.active && p.grounded);
    assert(p.position.distanceTo(stops[j].drop)<.01);
    assert.deepEqual(events.at(-1),['land',stops[j].id]);
    assert(!bus.available());
    advance(1.1);
  }
}
assert(maxDelta<.32,'continuous position');
assert.equal(events.length,12*6);

// Too late for a safe stop. Continue to the following station instead.
start(stops[0]);
for(let i=0;i<3600 && bus.remaining>4;i++)bus.fixed(DT);
assert(bus.request());
assert.equal(bus.next,stops[2]);
assert(bus.leap());assert(!bus.leap());
assert(!bus.active && !p.grounded && p.velocity.y>6 && p.velocity.length()>9);
advance(2);
start(stops[2]);bus.reset();
assert(!bus.active && !bus.requested && p.velocity.length()===0);
bus.reset();
console.log('PASS requests across 12 trips, cooldown, reduced motion, late request, jump and reset. Peak step',maxDelta);

// Truck directly in the lane. Rise over it and land beside a clear curb.
const saved=physics.position.clone();
physics.position.copy(stops[2].point).y+=1.15;
start(stops[1]);
assert(bus.request());
let height=0;
for(let i=0;i<4800 && bus.active;i++){
  bus.fixed(DT);
  if(bus.position.distanceToSquared(physics.position)<55)
    height=Math.max(height,bus.position.y-physics.position.y);
}
assert.ok(height>3.8 && p.grounded);
assert(p.position.distanceTo(physics.position)>4.5);
physics.position.copy(saved);
advance(1.2);

// Full circuit. Props must actually move, with no untapped awards.
start(stops[4]);
let distance=0,s=bus.meter,min=Infinity,max=0;
const center=new Vector3();
for(let i=0;i<24000 && distance<route.length+2;i++){
  bus.fixed(DT);
  distance+=(bus.meter-s+route.length)%route.length;s=bus.meter;
  market.fixed(DT,false,false,'house',bus);
  if(distance>24)min=Math.min(bus.speed,min);
  max=Math.max(bus.speed,max);
  center.copy(OCTO_SEAT);center.y-=.548;
  center.applyQuaternion(bus.quaternion).add(bus.position);
  assert(center.distanceToSquared(p.position)<1e-8);
}
const stats=market.snapshot();
assert(distance>=route.length && min<6 && max>11);
assert.deepEqual([stats.smashes,stats.chains,stats.flung,stats.best],[0,0,0,0]);
assert(stats.recovered>0);
assert.equal(f.events.length,0);
console.log('PASS roof ride', {distance,min,max,recovered:stats.recovered});
bus.reset();
p._setMode('driving');
// Force a head-on encounter, including a moving truck. All 3D parts
// clear the road before the player's bumper crosses the bus front.
const ahead=route.sample(bus.meter+20);
physics.position.copy(ahead.position);
let dives=0;
for(let i=0;i<520;i++){
  bus.fixed(DT);
  if(bus.pose.position.distanceTo(physics.position)<4.9){
    assert.equal(bus.wet,0);
    dives++;
  }
}
assert(dives>30);
console.log('PASS empty coach yields under traffic',dives);
market.dispose();world.dispose();
