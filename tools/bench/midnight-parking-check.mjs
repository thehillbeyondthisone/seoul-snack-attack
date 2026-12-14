import assert from 'node:assert/strict';
import {marketFixture,DT} from './midnight-market-fixture.mjs';
import {createParking} from '../../src/midnight/parking.js';
import {PopJump} from '../../src/midnight/neighborhood.js';
const {physics:p,drive,world,player}=await marketFixture();
const park=createParking(p,drive);
const jump=new PopJump({player,physics:p,world,night:{unlocked:true,has:()=>false}});
const idle={throttle:0,brake:0,handbrake:false,steer:0};
function ticks(n,controls={},driving=true) {
  const raw={...idle,...controls};
  for(let i=0;i<n;i++)park.step(DT,raw,driving,jump.flight!=null);
}
for(const id of ['mokpo-pickup','mokpo-upper'])for(const wet of [0,1]){
  const s=world.districtSpawn(id);
  p.wetness=wet;
  function spawn(){
    jump.reset();
    p.place(s.position,s.heading-(id==='mokpo-upper'?.5:0));
    park.settle(DT);
    assert.ok(park.held && p.groundedWheels>=3,id+' wheels settled');
    assert.equal(p.speedKmh,0);
    return p.position.clone();
  }
  const pos=spawn();
  ticks(1200);
  ticks(300,{handbrake:true},false);
  ticks(300,{steer:.35});
  assert.ok(pos.equals(p.position) && park.held,'no drift during idle, F or steering');
  assert.ok(p.steerAngle<-.1,'steering still turns at rest');
  ticks(280);
  assert.ok(Math.abs(p.steerAngle)<.001 && park.held,'centers at rest');
  for(const key of ['throttle','brake']){
    const start=spawn();
    ticks(1,{[key]:1}); assert.ok(!park.held);
    ticks(95,{[key]:1});
    assert.ok(start.distanceTo(p.position)>.25,key+' pulls away');
    assert.equal(Math.sign(p.forwardSpeed),key==='throttle'?1:-1);
    ticks(20); assert.ok(!park.held,'coasting without handbrake');
  }
  p.resetToRoad();
  park.settle(DT);
  assert.ok(park.held && p.groundedWheels>=3,'reset');
  p.velocity.x=.08;ticks(60);assert.ok(park.held && p.speedKmh===0,'small plate impact');
  p.velocity.x=1; ticks(1);assert.ok(!park.held,'external impulse');
  const start=spawn();
  assert.equal(jump.launch(),null);
  ticks(32,{handbrake:true});
  assert.ok(!park.held && p.position.y-start.y>1 && p.groundedWheels===0,'pop clears brake');
  console.log('PASS',id,wet?'rain':'dry','park, depart both ways, coast, reset, pop');
}
