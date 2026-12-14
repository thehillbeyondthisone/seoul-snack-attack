// Compare the actual controller with and without Midnight's apron friction on
// the same BVH. Every scripted action and the natural braking period must match
// the original trajectory. Only a settled, supported idle is allowed to differ.
import assert from 'node:assert/strict';
import { PlayerCharacter } from '../../src/character/controller.js';
import { FestivalUmbrella } from '../../src/game/festival-umbrella.js';
import { footInput } from '../../src/midnight/foot-input.js';
import { createFootRest } from '../../src/midnight/foot-rest.js';
import { districtPoint } from '../../src/world/rural-valley.js';
import { DT, marketFixture } from './midnight-market-fixture.mjs';

const { scene, world, physics, player, market } = await marketFixture();
const original = new PlayerCharacter({
  scene, city:world, phys:physics, getVehicleDef:player.getVehicleDef, gameplayProfile:'stunt',
});
const pair = [original,player];
const forward = world.activityLayout.toss.direction;
const controls = (x=0,y=0,edge='',held='') => ({
  moveAxes:()=>({x,y}), pressed:name=>name===edge, held:name=>name===held,
});
const idle = controls();
const step = createFootRest(player);
const digits = n => +n.toFixed(3);
function place(district,along,offset) {
  const start = districtPoint(world.districts[district],along,offset);
  start.y = world.findGround(start.x,start.z).point.y;
  for (const p of pair) {
    p._setMode('onFoot');
    p.position.copy(start);
    p.group.position.copy(start);
    p.velocity.set(0,0,0);
    p.heading = p.coyote = p.jumpBuffer = p.turnRate = p.stuntTime = 0;
    p.grounded = true;
    p.state = 'idle';
    p.locomotionModifiers = null;
  }
  return start;
}
function sameStep(input,label) {
  original.updateFixed(DT,input,forward);
  step(DT,input,forward);
  for (const key of ['position','velocity']) assert.ok(player[key].equals(original[key]),label+' '+key);
  for (const key of ['state','mode','grounded','jumpBuffer','heading']) assert.equal(player[key],original[key],label+' '+key);
}

// Park at the other shop before measuring each apron.
const rows = [];
for (const [i,a,o] of [
  [0,-13,12], [0,-11,9], [0,-8,10], [0,10,12.5], [0,6.35,12.5],
  [0,-6,14.15], [0,0,13.15], [1,-11,9], [1,11,9], [1,0,12], [1,1.1,21.69],
]) {
  const other = world.districtSpawn(world.districts[1-i].id);
  physics.place(other.position,other.heading);
  const start = place(i,a,o);
  const hit = world.findGround(start.x,start.z);
  const slope = Math.acos(Math.abs(hit.face.normal.y))*180/Math.PI;
  for(let j=0;j<1200;j++) {
    original.updateFixed(DT,idle,forward);
    step(DT,idle,forward);
    assert.ok(player.position.distanceTo(start)<.001,'settled courier moved on '+[i,a,o]);
    assert.ok(player.group.position.equals(player.position) && player.state==='idle' && player.grounded);
  }
  rows.push({shop:world.districts[i].id,a,o,deg:digits(slope),
    originalM:digits(original.position.distanceTo(start)),restM:digits(player.position.distanceTo(start))});
}
console.table(rows);
assert.ok(rows[0].originalM>5 && rows[7].originalM>3,'exercise steep patches at both shops');

// From now on keep the truck away until the explicit overlap test.
const upper = world.districtSpawn('mokpo-upper');
physics.place(upper.position,upper.heading);
// Count actual ground queries rather than timing the process under variable
// load. The native solver makes one per tick. Only the first idle tick needs
// another query to prove the slope is responsible.
place(0,-13,12);
const raycast = world.raycast;
let rays=0;
try {
  world.raycast=(...args)=>{ rays++; return raycast.apply(world,args); };
  for (let j=0;j<1200;j++) step(DT,idle,forward);
} finally { world.raycast=raycast; }
assert.equal(rays,1201,'one extra ground query in ten seconds at rest');

// Use the release's render-to-fixed edge queue. Check identical reads on
// the triggering tick, the second (already consumed) tick, and after landing.
place(0,-8,10);
const streams=pair.map(()=>{
  const reads = [];
  const actions = footInput({
    moveAxes(){ reads.push('axes'); return {x:0,y:0}; },
    held(id){ reads.push('held-'+id); return false; },
  },id=>id==='jump',new Set());
  const consume = actions.controls.pressed;
  actions.controls.pressed=id=>{reads.push('edge-'+id);return consume(id);};
  actions.sample();
  return {reads,actions};
});
let launches=0;
for (let i=0;i<144;i++) {
  const before=player.grounded;
  original.updateFixed(DT,streams[0].actions.controls,forward);
  step(DT,streams[1].actions.controls,forward);
  if (before && !player.grounded) launches++;
  assert.deepEqual(streams[0].reads,streams[1].reads);
  assert.equal(streams[1].reads.filter(s=>s==='axes').length,1);
  for (const s of streams) { s.actions.clear(); s.reads.length=0; }
}
assert.equal(launches,1,'single jump press');
console.log('PASS  One input sample per tick, one jump, '+rays+' slope queries over 1200 idle ticks');

for (const move of [controls(.01,0),controls(.4,.8),controls(0,1,'','sprint')]) {
  place(0,-8,10);
  for (let i=0;i<46;i++) sameStep(move,'stick / sprint');
  for (let i=0;i<36;i++) sameStep(idle,'native deceleration');
  for (let i=0;i<72;i++) step(DT,idle,forward);
  const settled = player.position.clone();
  for (let i=0;i<360;i++) step(DT,idle,forward);
  assert.ok(player.position.distanceTo(settled)<.001,'stays put after releasing stick');
}
for (const action of ['jump','dive','umbrella','pop']) {
  place(0,-8,10);
  const umbrellas = action==='umbrella' ? pair.map(p=>new FestivalUmbrella({player:p})) : [];
  if (action==='pop') for (const p of pair) { p.velocity.y=15.2; p.grounded=false; }
  for (let i=0;i<360;i++) {
    for (const u of umbrellas) { u.setHeld(true); u.stepFixed(DT); }
    sameStep(i===0 ? controls(0,0,action==='umbrella'?'jump':action) : idle,action);
    if (action==='dive' ? i>50 && player.state==='tumble' : i>2 && player.grounded) break;
    assert.ok(i<359,action+' completes');
  }
  for (const u of umbrellas) { assert.ok(u.glideSeconds>.1); u.dispose(); }
}
// Even a small outside force must wake a resting courier. A continuous pull
// like the tow reel resets the timer on every step.
place(0,10,12.5);
for (let i=0;i<90;i++) step(DT,idle,forward);
for (let i=0;i<132;i++) {
  for (const p of pair) p.velocity.x+=.002;
  sameStep(idle,'tiny continuous impulse');
}
place(0,-13,12);
for (let i=0;i<90;i++) step(DT,idle,forward);
for (const p of pair) p.velocity.x+=3;
for (let i=0;i<36;i++) sameStep(idle,'external shove');

// Move the truck into a settled capsule by a few millimetres, well below
// the possible downhill shift. This is a real vehicle overlap inside updateFixed.
const contact = place(0,10,12.5);
for (let i=0;i<90;i++) step(DT,idle,forward);
physics.quaternion.identity();
physics.position.copy(contact).add(physics.comOffset);
physics.position.x+=player.getVehicleDef().collisionHalf.x+.32-.004;
physics.position.y+=.9;
sameStep(idle,'truck contact');
assert.ok(player.position.x<contact.x-.0039,'vehicle still displaces courier');
assert.ok(player.beginEnterVehicle() && original.beginEnterVehicle());
for (let i=0;i<240 && !player.isDriving;i++) sameStep(idle,'vehicle entry');
assert.ok(player.isDriving);
market.dispose();
world.dispose();
console.log('PASS  Idle on both aprons, normal braking, stick, sprint, jump, dive, umbrella, pop, impulses, truck contact and entry');
