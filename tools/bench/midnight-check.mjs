import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Night,STAMPS,SINGERS,Circuit,Karaoke,KEY} from '../../src/midnight/night.js';
import {rigCourier} from '../../src/midnight/courier.js';
import {animateCourier} from '../../src/character/model.js';
import {PopJump,stationPoints} from '../../src/midnight/neighborhood.js';
import {createOrders} from '../../src/midnight/orders.js';
import {createRoute} from '../../src/midnight/guide.js';
import {RECIPES,recipe} from '../../src/midnight/recipes.js';
import {SOUNDTRACK} from '../../src/game/data/soundtrack.js';
import {footInput} from '../../src/midnight/foot-input.js';
import {syllables} from '../../src/midnight/choir.js';
import {marketFixture,DT} from './midnight-market-fixture.mjs';

const edges=new Set(['grab','jump']), touch=new Set(['trick']);
const input=footInput({},e=>edges.delete(e),touch);
input.sample();input.sample();input.sample();
for (const action of ['grab','jump','dive']) {
  assert.ok(input.controls.pressed(action),'edge survives a skipped physics tick');
  assert.ok(!input.controls.pressed(action),'one action per physical press');
}
edges.add('grab');input.sample();input.clear();
assert.ok(!input.controls.pressed('grab'),'pause clears pending actions');

const storageMap=new Map([['snack-attack-save','main'],['snack-attack-mokpo-track','7']]);
const storage={getItem:k=>storageMap.get(k),setItem:(k,v)=>{assert.equal(k,KEY);storageMap.set(k,v);}};
storageMap.set(KEY,'{ invalid');
const night=new Night(storage);
assert.equal(night.run.started,false);
night.start();
night.preferences.music=.6;
night.stamp('water');
assert.equal(night.unlocked,false);
night.stamp('fling'); assert.ok(night.unlocked);
assert.equal(night.stamp('fling'),false);
assert.equal(night.stamp('__proto__'),false);
assert.equal(night.chapter,2);
for(const s of SINGERS.slice(0,3))night.stamp(s.id);
night.stamp('view');
assert.equal(night.ready,false);
night.sold('level',{condition:.42});
assert.ok(night.ready && !night.has('level'));
night.sold('level',{condition:.7});assert.ok(night.has('level'));
night.sold('express',{elapsed:166,timedResultEligible:true});assert.ok(!night.has('express'));
night.sold('express',{elapsed:10,timedResultEligible:false});assert.ok(!night.has('express'));
night.sold('express',{elapsed:135,timedResultEligible:true});assert.equal(night.run.stats.express,135);
night.sold('return',{});assert.equal(night.run.checkpoint,'mokpo-pickup');
night.record('express',140);night.record('combo',4);night.record('combo',1);night.record('combo',Infinity);
assert.equal(night.run.stats.express,135);assert.equal(night.run.stats.combo,4);
night.stamp('star');
for (const style of Object.keys(RECIPES)) {
  assert.equal(SOUNDTRACK.filter(t=>recipe(t.file)===style).length,3);
  night.sample(style);night.sample(style);
}
night.sample('bad');night.sample('__proto__');
const saved=new Night(storage);
assert.ok(saved.has('sampler') && saved.run.recipes.length===4);
assert.ok(saved.has('return') && saved.has('star') && saved.chapter===5);
assert.equal(saved.preferences.music,.6);assert.equal(saved.run.stats.sales,6);
assert.equal(new Set(STAMPS.map(s=>s.id)).size,STAMPS.length);
const badStorage=new Night({getItem(){throw Error('privacy');},setItem(){throw Error('quota');}});
badStorage.start();badStorage.stamp('strike');
assert.equal(badStorage.canSave,false);
assert.ok(badStorage.has('strike'));

const circuit=new Circuit();
for(const i of [0,1,2,1,2,3,4,5,0])assert.ok(!circuit.step(1,i,true));
circuit.step(1,0,false);assert.equal(circuit.gates,0);
for(const dir of [-1,1]) {
  circuit.reset();
  for(let i=0;i<6;i++){
    assert.ok(!circuit.step(.2,(6+dir*i)%6,true));
    assert.ok(!circuit.step(.8,-1,true));
  }
  assert.ok(Math.abs(circuit.step(.2,0,true)-6)<1e-6);
}
for(const fps of [24,60,90,144]){
  const k=new Karaoke();
  while(!k.update(1/fps)) {
    if(k.notes.some(n=>!n.result && n.at<=k.time)){
      assert.equal(k.ring().result,'perfect');assert.equal(k.ring(),null);
    }
  }
  assert.equal(k.hits,20); assert.equal(k.score,2725);
}
const silence=new Karaoke();
assert.equal(syllables.length,silence.notes.length);
assert.equal(silence.update(30),true);
assert.equal(silence.score,0);
assert.ok(silence.notes.every(n=>n.result==='miss'));

const f=await marketFixture();
const {player,world,physics,market}=f;
const glb=readFileSync('public/midnight/midnight-courier.glb');
const model=await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength),'');
const bori=rigCourier(player,model.scene);
assert.equal(Object.keys(bori.rig).length,14);
const body=new THREE.Box3().setFromObject(bori.visual);
assert.ok(body.max.y<1.90&&body.max.y>1.84&&Math.abs(body.min.y)<.001);
for(const state of ['idle','walk','sprint','dive','tumble','recovering','jump','fall']) {
  for(let i=0;i<45;i++) {
    animateCourier(player.group,1/60,{state,speed:state==='idle'?0:5,impact:.4,grounded:!['jump','fall'].includes(state)});
    player.group.updateMatrixWorld(true);
    for(const joint of Object.values(bori.rig))assert.ok(joint.matrixWorld.elements.every(Number.isFinite));
  }
}
const route=createRoute(world.index);
const sites=stationPoints(world);
for(let i=0;i<sites.length;i++){
  const from=sites[i],to=sites[(i+1)%sites.length];
  const road=route(from,to);
  assert.ok(road.distance>95&&road.distance<440 && road.path.at(-1)===to);
  assert.ok(road.ahead.distanceTo(from)<34);
}
const [a,b]=world.entrances.map(e=>new THREE.Vector3(...e.position));
const d1=route(a,b,world.spawn.heading), d2=route(a,b,world.spawn.heading+Math.PI);
assert.ok(d1.distance>670&&d2.distance>670);
assert.ok(d1.ahead.distanceTo(d2.ahead)>22);
assert.equal(route(a,a).distance,0);
const power=new PopJump({...f,night:saved});
for(let i=0;i<180;i++)physics.step(DT);
assert.equal(power.launch(),null);
assert.ok(power.launch());
for(let i=0;i<420;i++) {physics.step(DT);power.fixed(DT);}
assert.ok(saved.has('leap') && saved.run.stats.airtime>.8 && physics.groundedWheels>=2);
assert.equal(saved.complete,false);
for(const s of STAMPS)saved.stamp(s.id);
assert.ok(new Night(storage).complete && saved.rabbit);
power.reset();
assert.equal(power.launch(),null);
let air=0;
for(let i=0;i<700;i++){
  physics.step(DT);power.fixed(DT);
  if(!physics.groundedWheels)air+=DT;
  if(i===110){
    assert.ok(power.ready);
    assert.equal(power.launch(),null);
    assert.ok(physics.velocity.y>=11.5);
    assert.ok(power.launch(),'must not permit a third jump');
  }
}
assert.ok(air>2 && physics.groundedWheels>=2,'land a double jump on the apron');
console.log('Moon rabbit airtime',air.toFixed(2));
saved.preferences.rabbit=false;
saved.save();
assert.ok(!new Night(storage).rabbit);
assert.equal(power.launch(),null);
for(let i=0;i<110;i++){physics.step(DT);power.fixed(DT);}
assert.ok(!power.ready && power.launch());
for(let i=0;i<410;i++){physics.step(DT);power.fixed(DT);}
const stats=saved.run.stats;
const fresh=new Night(storage);fresh.newGame();
assert.equal(fresh.count,0);assert.equal(fresh.preferences.music,.6);
assert.equal(fresh.run.job,'supper');
assert.deepEqual([...storageMap.keys()].sort(),['snack-attack-save','snack-attack-mokpo-track',KEY].sort());
const orders=createOrders({...f,night:fresh,radio:{sound(){}},say(){},notice(){}});
orders.init();
assert.ok(!orders.choose('return'));
assert.ok(orders.choose('level'));
assert.deepEqual(orders.delivery.order.dish.models,['soondae-platter']);
fresh.run.quality=65;fresh.run.carried=true;fresh.save();
const resumed=new Night(storage);
const replay=createOrders({...f,night:resumed,radio:{sound(){}},say(){},notice(){}});
replay.init();assert.equal(replay.delivery.quality,65);assert.equal(replay.delivery.state,'delivering');
assert.equal(replay.choose('express'),false);
replay.cancel();assert.ok(replay.choose('express'));
resumed.run.carried=true;resumed.save();
assert.equal(new Night(storage).run.carried,false,'clocked tickets resume at pickup');
console.log('PASS Midnight journal, storage failure, restart, route, circuit, 20-note encore, Bori joints, truck jump and ticket recovery',stats);
market.dispose();world.dispose();
