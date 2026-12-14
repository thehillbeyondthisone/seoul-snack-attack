// Use the actual study contact solver, including the keyboard ramp, at
// 120 Hz. Vary only the rendering cadence, never the physics timestep.
import assert from 'node:assert/strict';
import {marketFixture,DT} from './midnight-market-fixture.mjs';
import {createTread} from '../../src/midnight/tread.js';

const shared=await marketFixture();
const {physics:p,world,drive,scene,market}=shared;
market.dispose();
const preferences={reduced:false};
const tread=createTread({...shared,night:{preferences}});
const mesh=scene.getObjectByName('타이어 자국 · skid marks');
const {geometry:g}=mesh,{mark,position}=g.attributes;
const start=world.index.points[43],heading=world.index.nearest(start.x,start.z).heading;
const rows=[];

function place(speed,point=start) {
  p.place(point.clone().setY(point.y+2),heading);
  drive.reset();tread.reset();
  p.controls={throttle:0,brake:0,steer:0,handbrake:true};
  for(let i=0;i<150;i++)p.step(DT);
  p.velocity.set(0,0,speed).applyQuaternion(p.quaternion);
}
const trials=[
  // label, initial speed m/s, throttle, pedal, steering, handbrake, seconds, expect saturation
  ['launch',0,1,0,0,false,2,true],
  ['coast',22,0,0,0,false,1,false],
  ['cruise',15,.48,0,.18,false,.65,false],
  ['bend',11,.54,0,.47,false,.74,false],
  ['drift',15,.55,0,1,true,.7,true],
  ['hard stop',18,0,1,0,false,1,true],
  ['soft stop',12,0,.22,0,false,1,false],
  ['reverse',0,0,1,0,false,1,false],
  ['power turn',8,1,0,.91,false,.66,true],
  ['handbrake',14,0,0,0,true,.9,true],
];
const A=p.position.clone(),B=A.clone();
for(const ticks of [2,4])for(const wet of [0,1]) {
  p.wetness=wet;
  const tally={fps:120/ticks,wet};
  for(const [name,speed,throttle,brake,steer,handbrake,length,expected] of trials) {
    place(speed);
    for(let i=0;i<Math.round(length/DT);i++){
      p.controls=drive.step(DT,{throttle,brake,steer,handbrake});
      p.step(DT);
      if((i+1)%ticks===0)tread.update(DT*ticks);
    }
    const count=g.drawRange.count/6;
    assert.equal(mesh.visible,expected,name+' visibility');
    assert.equal(count>0,expected,name+' deposits');
    tally[name]=count;
    for(let j=0;j<count*4;j+=2) {
      A.fromBufferAttribute(position,j);B.fromBufferAttribute(position,j+1);
      assert.ok(Math.abs(A.distanceTo(B)-.332)<.001);
      A.lerp(B,.5);
      assert.ok(Math.abs(world.findGround(A.x,A.z).point.y-A.y)<.015,'mark off ground');
      assert.equal(world.surfaceAt(A).id,'asphalt');
      assert.equal(mark.getW(j)<0,!!wet);
    }
  }
  const clock=mesh.material.uniforms.clock;
  const time=clock.value,count=g.drawRange.count;
  tread.update(0);
  assert.equal(clock.value,time);assert.equal(g.drawRange.count,count);
  p.velocity.set(0,0,0);p.angularVelocity.set(0,0,0);
  tread.update(3.4);
  assert.equal(mesh.visible,!wet);
  tread.update(13);
  assert.equal(mesh.visible,false);
  rows.push(tally);
}
console.table(rows);
for(const z of [495,543]){
  const q=world.findGround(-210,z).point;
  assert.notEqual(world.surfaceAt(q).id,'asphalt');
  place(12,q);
  for(let i=0;i<72;i++) {
    p.step(DT);
    if(i%2===1)tread.update(2*DT);
  }
  assert.equal(mesh.visible,false,'rubber appeared on grass or tide');
}

// Force one rear wheel airborne. Its old contacts are still populated and
// must be ignored. Feed the other side through several complete buffer rolls.
place(10);
p.wheels[3].grounded=false;
const side=p.wheels[2];
for(let i=0;i<3000;i++) {
  side.contact.x=start.x+Math.sin(i*.03)*8;
  side.contact.z=start.z;
  tread.update(1/60);
  if(i===5)assert.ok(g.drawRange.count>0 && g.drawRange.count<=5*6);
}
assert.equal(g.drawRange.count,g.index.count);
assert.ok(mark.updateRanges.length<=g.index.count/6);
assert.ok(mark.array.every(Number.isFinite));
p.position.z+=16;tread.update(1/60);
assert.equal(mesh.visible,false);
tread.dispose();
assert.equal(mesh.parent,null);
console.log('Dry and rain, motion cadence, road conformity, airborne and crop boundaries passed.');
