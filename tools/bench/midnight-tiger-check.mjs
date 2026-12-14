import assert from 'node:assert/strict';
import {DT,marketFixture} from './midnight-market-fixture.mjs';
import {createTigerTrial} from '../../src/midnight/tiger.js';
import {createParking} from '../../src/midnight/parking.js';
let reduced=false,blocked=false,score;
const f=await marketFixture({makeTiger:r=>createTigerTrial({...r,reduced:()=>reduced,allowed:()=>!blocked,
  onAction:(id,d)=>{if(id==='done')score=d;}})});
const {player,market,tiger,world,physics:p,drive}=f;
const parking=createParking(p,drive);
const idle={throttle:0,brake:0,steer:0,handbrake:false};
function restart(id='mokpo-pickup') {
  score=null;
  const s=world.districtSpawn(id);
  p.place(s.position,s.heading-(id==='mokpo-upper'?.5:0));
  parking.settle(DT);
  market.reset();
}
function step(n,held=true,style='house',feast=true) {
  for(let i=0;i<n;i++) {
    parking.step(DT,idle,player.isDriving,false);
    market.fixed(DT,held,feast,style);
    if(i%4===0)market.update(DT*4,reduced);
  }
}
restart();step(340,true,'house',false);assert.equal(tiger.stage,'');
step(1,false);assert.equal(tiger.stage,'');
blocked=true;restart();step(330);assert.equal(tiger.stage,'');
blocked=false;restart();step(95);assert.equal(tiger.stage,'');
step(154);assert.ok(tiger.ready,'long charged feast summons the tiger');
market.cancel();assert.equal(tiger.stage,'');
for(const shop of ['mokpo-pickup','mokpo-upper']) {
  for(const style of ['house','rush','tide','spin']){
    restart(shop);
    step(330,true,style);
    assert.ok(tiger.ready,shop+' long charge');
    const plates=market.snapshot().gathered;
    const offset=tiger.side;
    step(1,false,style);
    assert.ok(tiger.stage==='fly' && !tiger.hits);
    step(265,false,style);
    assert.ok(score);
    console.log(shop,style,'held',plates,'offset',offset.toFixed(2),'bite',score.hits,score.count);
    assert.ok(score.hits>0 && score.hits<=score.count && score.count<=12);
    step(260,false,style);assert.equal(tiger.stage,'');
  }
}
restart();step(233);assert.ok(tiger.ready && tiger.side>4.5);step(280,false);
console.log('outer throw',score.hits,'of',score.count);
reduced=true;restart();step(382);assert.ok(Math.abs(tiger.side)<.35);step(265,false);
assert.ok(score.hits>0,'reduced motion trajectory');
console.log('reduced',score.hits,'of',score.count);
restart();step(360);market.reset();assert.equal(tiger.stage,'');
console.log('PASS Feast requirement, cancellation, both shops, all four actual arcs, reduced motion, recovery');
