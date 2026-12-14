import assert from 'node:assert/strict';
import * as THREE from 'three';
import {marketFixture,DT} from './midnight-market-fixture.mjs';
import {Night} from '../../src/midnight/night.js';
import {readBackup,encodeBackup} from '../../src/midnight/backup.js';
import {tidePush,FLATS,rescueTrack} from '../../src/midnight/shoal.js';

const {physics,world,player}=await marketFixture();
const noop=()=>{};
const runtime={physics,player,radio:{chime:noop},rumble:{pulse:noop},festival:{burst:noop},notice:noop,say:noop};
let raw;
const storage={setItem:(_,data)=>raw=data,getItem:()=>raw};
let night=new Night(storage);
night.start();
let group=rescueTrack({...runtime,night});
for(const [x,z] of FLATS) {
  for(let i=0;i<120;i++){
    const theta=i*Math.PI/60;
    const floor=world.findGround(x+11.68*Math.cos(theta),z+11.68*Math.sin(theta));
    assert.ok(floor && floor.point.y<.066,'foam clears the sandbar');
  }
}
let total=0;
for(const i of [3,4,0,2,1]){
  const [x,z]=FLATS[i];
  physics.position.set(x,1,z+19);
  group.ring();
  assert.equal(group.count,total,'out of range');
  physics.position.z-=3;
  group.update(.05);
  assert.equal(group.count,total,'only a ring reaches across the flat');
  if(i%2)group.ring();
  else { physics.position.z-=8;group.update(.05); }
  assert.equal(group.count,++total);
  group.ring();group.update(.05);
  assert.equal(group.count,total,'duplicate collection');
  night=new Night(storage);
  group=rescueTrack({...runtime,night});
  assert.equal(group.count,total,'rescue retained');
  assert.equal(readBackup(encodeBackup(night)).run.shoal,night.run.shoal);
  if(total<5)assert.equal(group.ring('fish'),false);
}
assert.equal(group.ring('milk'),false);
assert.equal(group.ring('fish'),true);
assert.equal(group.ring('fish'),false);
assert.equal(group.count,5);assert.equal(group.complete,true);
assert.equal(new Night(storage).run.shoal,32);
assert.equal(night.count,0,'side story independent of stamp book');
group.update(10);night.preferences.fish=false;group.pop();
assert.equal(group.parade,0);
night.preferences.fish=true;group.pop();
assert(group.parade>3);

// Outgoing impulses are reined in on all three wet edges. Carry lateral
// momentum through the wave, even when holding the throttle out to sea.
for(const [axis,sign,start,end] of [['x',-1,-397,-417],['x',1,241,262],['z',1,564,584]]){
  for(const speed of [2,12,30,48]){
    const body={position:new THREE.Vector3(-50,1,516),velocity:new THREE.Vector3(0,0,0)};
    const cross=axis==='z'?'x':'z';
    body.position[axis]=start;body.velocity[axis]=sign*speed;body.velocity[cross]=2;
    for(let tick=0;tick<960;tick++){
      body.position.addScaledVector(body.velocity,DT);
      body.velocity[axis]+=sign*DT*7;
      tidePush(body,DT);
      assert.ok((end-body.position[axis])*sign>3.2,'both axles stay supported');
      assert.equal(body.velocity[cross],2);
    }
  }
}
physics.place(new THREE.Vector3(-114,2,535),0);
physics.controls={throttle:1,brake:0,steer:0,handbrake:false};
let peak=535;
for(let tick=0;tick<1440;tick++){
  physics.step(DT);group.fixed(DT);
  peak=Math.max(peak,physics.position.z);
  assert.ok(physics.position.z>=534.8 && physics.position.z<581 && physics.position.y>0);
}
assert.ok(peak>569);
night.newGame();assert.equal(night.run.shoal,0);
console.log('PASS 600 supported rim points, bell & crossing, resume, backup, reunion and three tide limits',peak);
