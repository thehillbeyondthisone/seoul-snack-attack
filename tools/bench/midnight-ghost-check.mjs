import assert from 'node:assert/strict';
import * as THREE from 'three';
import {Night,Circuit,SINGERS} from '../../src/midnight/night.js';
import {readTape,writeTape,cueTape,tapePose} from '../../src/midnight/lap-tape.js';
import {ghostCircuit} from '../../src/midnight/ghost.js';

const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
const n=600,points=Array.from({length:n+1},(_,i)=>new THREE.Vector3(
  205*Math.sin(i*2*Math.PI/n),.15*Math.cos(i*.02),205*Math.cos(i*2*Math.PI/n)));
const singers=SINGERS.map((s,index)=>({...s,index,point:points[Math.round(s.station*n)]}));
let q={index:0,t:0,heading:Math.PI/2};
const group=new THREE.Group();
const body=new THREE.Mesh(new THREE.BoxGeometry(3,4,5));
group.add(body);
const physics={position:new THREE.Vector3(),velocity:new THREE.Vector3(),meshPosition:new THREE.Vector3(),
  quaternion:new THREE.Quaternion()};
const night=new Night(storage);
night.start();
const player={isDriving:true};
const notices=[];
const runtime={night,physics,world:{index:{points,nearest:()=>q}},truck:{group,body},
  scene:new THREE.Scene(),camera:new THREE.PerspectiveCamera(),radio:{chime(){},sound(){}},
  player,notice:m=>notices.push(m)};
const circuit=new Circuit();
let ghost=ghostCircuit(runtime,singers,circuit);
const h=1/60;
function station(gate,dir=1){
  const index=Math.round(singers[gate].station*n);
  q={index,t:0,heading:Math.PI/2+index*2*Math.PI/n};
  physics.position.copy(points[index]);physics.meshPosition.copy(points[index]);
  physics.quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),q.heading);
  physics.velocity.set(Math.sin(q.heading)*dir,0,Math.cos(q.heading)*dir).multiplyScalar(14);
  return ghost.step(h,gate);
}
function rest(frames){
  for(let i=0;i<frames;i++)ghost.step(h,-1);
}
function lap(start,dir,frames){
  station(start,dir);
  for(let i=1;i<=6;i++){
    rest(frames-1);
    const result=station((start+dir*i+6)%6,dir);
    if(i===6)assert.ok(Math.abs(result.lap-h*frames*6)<1e-5);
  }
}
for(const dir of [1,-1]){
  ghost.reset();circuit.reset();
  lap(4,dir,600);
  const record=readTape(storage,dir);
  assert.equal(record.gate,4);
  assert.equal(record.splits.length,7);
  const t=record.splits.at(-1);
  const v=new THREE.Vector3(),rot=new THREE.Quaternion();
  for(let j=0;j<6;j++) {
    const cue=cueTape(record,j);
    for(let k=0;k<6;k++){
      assert.ok(Math.abs(cue.marks[k]-10*k)<.0001,'split rotation');
      tapePose(cue,cue.marks[k]+.01,v,rot,v.clone(),rot.clone());
      const target=singers[(j+dir*k+6)%6];
      assert.ok(v.distanceTo(target.point)<.001,'rolled to actual singer');
      assert.ok(Math.abs(rot.length()-1)<1e-5);
    }
  }
  const bad=['{}',null,'{',JSON.stringify({...record,frames:[0,1,2]}),
    JSON.stringify({...record,splits:[0,1,2,3,4,4,5]}),JSON.stringify({...record,dir:-dir})];
  for(const item of bad)assert.equal(readTape({getItem:()=>item},dir),null);
  assert.equal(writeTape({setItem:()=>{throw Error('quota');}},record),false);
  assert.equal(readTape({getItem:()=>{throw Error('blocked');}},dir),null);
  ghost.arm(dir);
  rest(10);
  const start=ghost.target.index;
  station(start,-dir);
  assert.ok(ghost.active && !ghost.race,'wrong way did not begin');
  rest(30);station(start,dir);rest(15);
  assert.ok(ghost.race && ghost.echo.mesh);
  assert.equal(ghost.race.passed,0);
  player.isDriving=false;ghost.step(h,-1);player.isDriving=true;
  assert.ok(!ghost.active && !ghost.echo.mesh.visible,'getting out stops playback');
  ghost.arm(dir);
  lap(ghost.target.index,dir,720);
  assert.equal(ghost.active,false);
  assert.equal(readTape(storage,dir).splits.at(-1),t,'slower lap retained best');
  ghost.arm(dir);
  lap(ghost.target.index,dir,540);
  assert.equal(ghost.active,false);
  assert.ok(readTape(storage,dir).splits.at(-1)<t,'faster lap replaces it');
}
night.stamp('lap');
ghost=ghostCircuit(runtime,singers,new Circuit());
assert.ok(ghost.best[1] && ghost.best[-1],'both directions reload');
ghost.reset(true);
for(const dir of [-1,1])assert.equal(readTape(storage,dir),null);
assert.ok(new Night(storage).has('lap'),'tape cleanup never alters the shift');
console.log('PASS Side A and B, 72 split poses, reset, exit, slower and faster laps, storage faults and new game');
