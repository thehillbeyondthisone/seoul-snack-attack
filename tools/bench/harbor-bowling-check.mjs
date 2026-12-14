import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import { PropWorld } from '../../src/physics/prop-world.js';
import { CrateBowling, bowlingPinDown } from '../../src/game/crate-bowling.js';
import { harborBowlingLayout, isBowlingLaunch } from '../../src/game/harbor-bowling-layout.js';
import { HARBOR_COURTS, HARBOR_PLACEMENTS } from '../../src/world/harbor-layout.js';
import { HARBOR_LANES } from '../../src/world/harbor-routes.js';
import { inspectGlb } from '../blender/inspect.mjs';

const layout=harborBowlingLayout(HARBOR_COURTS[0]),meta=JSON.parse(fs.readFileSync('public/assets/world/harbor-bowling-kit.json'));
const ground={raycast(o,d,far=100){if(d.y>=0)return null;const t=(layout.groundY-o.y)/d.y;if(t<0||t>far)return null;return {distance:t,point:o.clone().addScaledVector(d,t),face:{normal:new T.Vector3(0,1,0)}};},killY:-12};
const world=new PropWorld({world:ground});
const yaw=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-Math.PI/2);
const pins=layout.pins.map(p=>({handle:world.add({position:new T.Vector3(p.point[0],layout.groundY,p.point[1]),quaternion:yaw,size:new T.Vector3(...meta.templates.bowling_pin.size),mass:1.6}),home:p.point}));
const crates=layout.crates.map(p=>world.add({position:new T.Vector3(p.point[0],layout.groundY,p.point[1]),quaternion:yaw,size:new T.Vector3(...meta.templates.bowling_crate.size),mass:4}));
const other=world.add({position:new T.Vector3(0,layout.groundY,0),size:new T.Vector3(.4,.5,.4),mass:4});
const results=[];
const game=new CrateBowling({layout,pins,crates,onResult:r=>results.push(r)});
world.setActivityCentres([new T.Vector3(12,layout.groundY,-22)]);
const getPose=h=>world.getPose(h),dt=1/120;
function step(seconds){for(let i=0;i<seconds/dt;i++){if(game.state==='rolling')pins.forEach(p=>world.wake(p.handle));world.step(dt);game.step(dt,{getPose,heldHandle:world.heldHandle});}}
for(const handle of [...pins.map(p=>p.handle),...crates])world.wake(handle);
step(2);
assert.ok(pins.every(p=>!bowlingPinDown(getPose(p.handle),p.home)),'rack remains upright before play');
assert.equal(game.tryThrow(other,new T.Vector3(12,layout.groundY,-22),{getPose}),false,'other props do not start a shot');
assert.equal(game.tryThrow(crates[0],new T.Vector3(18,layout.groundY,-22),{getPose}),false,'throw beyond the line rejected');
assert.equal(game.tryThrow(crates[0],new T.Vector3(12,layout.groundY,-22),{getPose,allowed:false}),false,'delivery blocks scoring');
const origin=new T.Vector3(13.2,layout.groundY,-22);
function throwAt(handle,aimZ=.12){
  assert.ok(world.grab(handle));
  const target=origin.clone().add(new T.Vector3(1.05,1.05,0));
  for(let i=0;i<240;i++){world.holdAt(handle,target,dt);world.step(dt);}
  world.releaseHeld(new T.Vector3(1,.25,aimZ));
  assert.ok(game.tryThrow(handle,origin,{getPose}));
}
throwAt(crates[0]);
const time=game.elapsed;game.step(5,{getPose,paused:true});assert.equal(game.elapsed,time,'pause freezes shot');
assert.equal(game.score,0,'a throw input alone earns no points');step(8);
console.log(JSON.stringify({shot:1,score:game.score,state:game.state,pins:pins.map(p=>({position:getPose(p.handle).position.toArray().map(v=>+v.toFixed(2)),up:+(1-2*(getPose(p.handle).quaternion.x**2+getPose(p.handle).quaternion.z**2)).toFixed(2)}))}));
assert.ok(game.score>0,'native held-crate throw knocks real pins');
if(game.state!=='result'){throwAt(crates[1],.22);step(8);}
assert.equal(game.state,'result');assert.equal(results.length,1,'one result per rack');
const score=game.score;step(10);assert.equal(results.length,1);assert.equal(game.score,score,'settled pins cannot score twice');
assert.equal(score,6,'a real two-throw spare is achievable with the shipped rack');
assert.equal(game.tryThrow(crates[0],origin,{getPose}),false,'third throw blocked');
world.applyImpulse(other,new T.Vector3(12,0,0));step(.2);const unrelated=getPose(other).position.clone();
world.resetHandles([...pins.map(p=>p.handle),...crates]);game.reset();
assert.ok(getPose(other).position.distanceTo(unrelated)<1e-6,'rerack preserves unrelated props');
assert.equal(game.score,0);assert.ok(game.best>0,'session best survives rerack');
step(1);assert.ok(pins.every(p=>!bowlingPinDown(getPose(p.handle),p.home)));

// Deterministic rule edges complement the actual-physics throw above.
const pose=p=>({position:new T.Vector3(p[0],layout.groundY,p[1]),quaternion:new T.Quaternion(),speed:0,spin:0});
const poses=new Map(pins.map(p=>[p.handle,pose(p.home)]));poses.set(crates[0],pose([12,-22]));
const fake=h=>poses.get(h),rule=new CrateBowling({layout,pins,crates});
rule.tryThrow(crates[0],origin,{getPose:fake});
pins.forEach(p=>{poses.get(p.handle).position.x+=1;});
rule.step(.8,{getPose:fake,heldHandle:pins[0].handle});assert.equal(rule.score,5,'held pin excluded');
rule.step(.4,{getPose:fake});assert.equal(rule.result,'FRESH STRIKE!');assert.equal(rule.rounds,1);
rule.reset();pins.forEach(p=>poses.set(p.handle,pose(p.home)));
rule.tryThrow(crates[0],origin,{getPose:fake});rule.step(1.3,{getPose:fake});
rule.tryThrow(crates[1],origin,{getPose:fake});pins.forEach(p=>poses.get(p.handle).position.x+=1);
rule.step(1.2,{getPose:fake});assert.equal(rule.result,'CLEAN SPARE!');
rule.reset();assert.equal(rule.tryThrow(crates[0],origin,{getPose:fake}),false);assert.equal(rule.state,'dirty','pre-knocked rack cannot farm a strike');
assert.ok(isBowlingLaunch(layout,origin));

for(const p of [...layout.pins,...layout.crates]){
  const court=HARBOR_COURTS[0];assert.ok(Math.abs(p.point[0]-court.x)<court.width/2-1&&Math.abs(p.point[1]-court.z)<court.depth/2-1,'all game bodies clear pad edges');
  for(const lane of HARBOR_LANES)assert.ok(lane.points.every(q=>Math.hypot(q[0]-p.point[0],q[1]-p.point[1])>lane.width/2+2),'through road stays clear');
  for(const lot of HARBOR_PLACEMENTS)assert.ok(Math.hypot(lot.x-p.point[0],lot.z-p.point[1])>10,'shop approach stays clear');
}
const asset=await inspectGlb('public/assets/world/harbor-bowling-kit.glb');
assert.equal(asset.cameras,0);assert.equal(asset.lights,0);assert.ok(asset.tris<15000);assert.ok(asset.bytes<1000000);
assert.ok(fs.statSync('tools/blender/previews/harbor-bowling-kit.png').size>10000,'new model ships PNG');
console.log(`PASS real two-throw round ${score}/6, scoring/pause/rerack/isolation, court clearance and MCP-authored kit ${asset.tris} tris`);
