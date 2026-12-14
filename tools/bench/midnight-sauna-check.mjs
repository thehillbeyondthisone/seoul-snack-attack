// Real slope, wall and ground queries. No renderer or time scaling.
import assert from 'node:assert/strict';
import {marketFixture,DT} from './midnight-market-fixture.mjs';
import {eggRoll} from '../../src/midnight/sauna.js';
import {FIELD,PLUNGE} from '../../src/midnight/sauna-site.js';
import {Night} from '../../src/midnight/night.js';

const f=await marketFixture({spa:true});
const {world,physics,player}=f;
let raw=null,writes=0;
const store={getItem:()=>raw,setItem:(k,v)=>{raw=v;writes++;}};
const night=new Night(store);
night.start();
const splashes=[],hits=[];
const g=eggRoll({...f,night,onSplash:(p,n,first)=>splashes.push({point:p.clone(),n,first}),
  onKnock:(id,speed)=>hits.push({id,speed})});
const advance=s=>{
  for(let i=0;i<Math.round(s/DT);i++){
    g.fixed(DT);
    for(const e of g.eggs){
      const {x,y,z}=e.center;
      assert.ok(Math.abs(x-FIELD.x)<=FIELD.halfX && Math.abs(z-FIELD.z)<=FIELD.halfZ);
      assert.ok(y>=e.floor && y<e.floor+5 && Math.abs(e.rotation.lengthSq()-1)<.00001);
    }
  }
};
const set=(p,x,z,add)=>p.set(x,world.findGround(x,z).point.y+add,z);
const park=(x,z)=>set(physics.position,x,z,1);
const snapshot=()=>g.eggs.map(e=>[e.center.toArray(),e.rotation.toArray(),e.velocity.toArray()]);

for(const wet of [false,true]){
  night.newGame();
  night.preferences.wet=wet;
  g.reset();
  const start=writes;
  park(-279,399);
  const idle=snapshot();
  advance(6);
  assert.deepEqual(idle,snapshot());
  assert(!g.ring(true),'beyond bell range');
  assert.equal(night.run.spa,0);
  for(const e of g.eggs){
    if(e.i===1){
      // Call this one on foot, without the truck anywhere near it.
      player._setMode('onFoot');
      set(player.position,e.home.x+6,e.home.z,0);
    }else park(e.home.x+6,e.home.z);
    assert.equal(g.closestEgg(),e);
    assert(g.ring(true));
    advance(.25);
    assert(e.center.y>e.floor+1.32 && Math.abs(e.rotation.w)<.99);
    advance(4.6);
    assert.equal(g.count,e.i+1);
    assert.equal(night.run.spa,(1<<(e.i+1))-1);
    assert.equal(new Night(store).run.spa,night.run.spa);
    if(e.i===1)player._setMode('driving');
    assert(e.cool);
    g.reset();
    assert(e.cool);
  }
  assert(g.complete);
  assert.equal(night.run.stamps.length,0);
  assert.equal(night.run.job,'supper');
  assert.equal(writes,start+3);
  park(PLUNGE.x,PLUNGE.z);
  assert(!g.ring(false));
  assert(g.canReplay && g.ring(true) && g.replay);
  assert(g.complete && g.count===0);
  park(-284,400);
  assert(g.ring(true));
  advance(6);
  assert.equal(g.count,1);
  assert.equal(writes,start+3);
  assert.equal(splashes.at(-1).first,false);
  g.reset();
  assert(g.complete && g.count===3 && !g.replay);
}
for(const {point} of splashes)assert(Math.hypot(point.x-PLUNGE.x,point.z-PLUNGE.z)<=PLUNGE.radius);

night.newGame();
g.reset();
const [a,b]=g.eggs;
physics.quaternion.identity();
park(a.home.x,a.home.z+2.98);
physics.velocity.set(0,0,-9);
advance(DT);
assert(a.velocity.z< -11,'rear of a reversing truck must hit the egg');
physics.velocity.set(0,0,0);
park(-273,398);
advance(1.85);
assert(a.velocity.z>0,'pink border returns the egg');
advance(18);
assert(a.velocity.length()<.01);

g.reset();
player._setMode('onFoot');
set(player.position,a.home.x+1.31,a.home.z,0);
player.velocity.set(-5,0,0);
advance(DT);
assert(a.velocity.x< -10,'walking kick');
player.velocity.set(0,0,0);
set(player.position,a.home.x+5,a.home.z,0);
g.reset();
assert(g.ring(false));
advance(.1);
assert(a.velocity.x< -9 && a.velocity.y>0);
g.reset();
a.center.copy(b.center);
a.center.x+=2.1;
a.velocity.x=-7;a.rolling=true;
advance(.045);
assert(b.velocity.x< -5 && Math.abs(a.velocity.x)<1,'elastic transfer');
assert(hits.length>4);
console.log('PASS cold plunge, grade, truck, courier, rebounds, elastic collisions, replay, dry/wet and retained progress',splashes.length);
f.market.dispose();
world.dispose();
