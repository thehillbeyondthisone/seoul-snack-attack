import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {marketFixture,DT} from './midnight-market-fixture.mjs';
import {galchiSite,galchiColliders} from '../../src/midnight/galchi-site.js';
import {makeChimes,chimePhysics} from '../../src/midnight/galchi-chimes.js';
import {paceDriver} from './midnight-drive-input.mjs';

const {world,player,physics,market,drive,rig}=await marketFixture();
const site=galchiSite(world.index.points.map(p=>p.toArray()));
const bells=makeChimes(site),notes=[],hits=[];
const radio={style:'house',chime:n=>notes.push(n)};
const percussion={strike:(...args)=>hits.push(args)};
const m=chimePhysics(bells,{player,physics,radio,percussion,camera:new PerspectiveCamera()});
function run(n){
  for(let j=0;j<n;j++){
    m.fixed(DT);
    for(const {anchor,tip} of bells)assert.ok(Math.abs(anchor.distanceTo(tip)-1.88)<1e-6);
  }
}
assert.equal(bells.length,14);
let margin=Infinity;
for(const g of galchiColliders(site)){
  const p=g.attributes.position;
  for(let j=0;j<p.count;j++)margin=Math.min(margin,world.index.nearest(p.getX(j),p.getZ(j),true).distance);
  g.dispose();
}
assert.ok(margin>5.4,margin);
for(const {at,h} of site){
  const p=at(0,h,-1.38);
  assert.ok(Math.abs(world.findGround(p.x,p.z).point.y-p.y)<.01);
}
m.ring();run(135);
assert.equal(notes.length,0);
physics.place(world.index.points[33].clone().add(new Vector3(0,2,0)),0);
const before=physics.position.clone(),motifs=new Set();
for(const style of ['house','rush','tide','spin']){
  radio.style=style;notes.length=0;hits.length=0;
  m.ring();run(9);
  assert.ok(notes.length>0 && notes.length<6);
  run(150);
  assert.ok(notes.length>=12 && notes.length===hits.length);
  motifs.add(notes.join());
  assert.ok(hits.every(([,pan,gain])=>Math.abs(pan)<=1 && gain<=1));
}
assert.equal(motifs.size,4);
assert.deepEqual(physics.position,before);
run(1300);
const {tip}=bells[1];
physics.place(world.findGround(tip.x,tip.z).point.clone().add(new Vector3(0,2,0)),Math.PI/2);
physics.controls={throttle:0,brake:0,steer:0,handbrake:true};
for(let i=0;i<140;i++)physics.step(DT);
run(540);
assert.equal(m.status.strikes,1);
player.mode='onFoot';
player.position.copy(bells[5].tip);player.position.y-=1.31;
run(540);
assert.equal(m.status.strikes,2);
// Strum the northern row through steering inputs. Offset a copy of the
// driver's line, retaining the game's unmodified road and bumper contacts.
player.mode='driving';
assert.ok(player.isDriving);
const route=world.index.points;
const lane=route.map((p,i)=>{
  if(!i || i>=route.length-1)return p;
  const delta=route[i+1].clone().sub(route[i-1]);
  return p.clone().addScaledVector(new Vector3(delta.z,0,-delta.x).normalize(),-3.86);
});
for(const way of [1,-1]){
  const wet=way<0,k=way===1?9:61;
  const steer=paceDriver({physics,rig,world:{index:{points:lane}}},{way,wet,keys:false,limit:34});
  drive.reset();market.reset();physics.wetness=+wet;
  const forward=lane[k+way].clone().sub(lane[k]);
  physics.place(lane[k].clone().add(new Vector3(0,2,0)),Math.atan2(forward.x,forward.z));
  physics.controls={throttle:0,brake:0,steer:0,handbrake:true};
  for(let i=0;i<140;i++)physics.step(DT);
  const start=m.status.strikes;
  let peak=0,arrived=false;
  for(let i=0;i<22/DT;i++){
    const p=physics.position,q=world.index.nearest(p.x,p.z);
    if(way===1?q.index>=59:q.index<=10){arrived=true;break;}
    const a=lane[q.index].clone().lerp(lane[q.index+1],q.t);
    physics.controls=drive.step(DT,steer(i,{...q,x:a.x,y:a.y,z:a.z}));
    physics.step(DT);market.fixed(DT,false,false,'house');m.fixed(DT);
    peak=Math.max(peak,physics.speedKmh);
  }
  console.log('Shoulder run',{way,wet,peak,strikes:m.status.strikes-start});
  assert.ok(arrived && peak>28 && m.status.strikes-start>=7);
}
market.dispose();world.dispose();
console.log('PASS 14 stalls, lane margin',margin.toFixed(2),'m, four tape motifs, truck and courier contacts',m.status);
