import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createMokpoWorld } from '../../src/world/mokpo-study.js';
import { VehiclePhysics } from '../../src/vehicle/physics.js';
import { studyPochaParams, StudyDriveControls } from '../../src/vehicle/rural-profile.js';
import { getVehicle } from '../../src/game/data/vehicles.js';
import { ValleyDelivery, valleyInteraction } from '../../src/game/valley-delivery.js';
import { capsuleSpawnIsClear } from '../../src/world/capsule-collision.js';

globalThis.localStorage={getItem(){throw Error('Mokpo read a save');},setItem(){throw Error('Mokpo wrote a save');}};
globalThis.document={createElement:()=>({style:{},textContent:''}),body:{appendChild(){},classList:{contains:()=>false}}};
const {PlayerCharacter}=await import('../../src/character/controller.js');
const read=p=>JSON.parse(fs.readFileSync(p)),data=read('public/data/mokpo-study.json');
const meta=Object.fromEntries(data.placements.map(p=>[p.id,read(`public/assets/world/${p.id}.json`)]));
const world=createMokpoWorld(data,{metadata:meta}),def=getVehicle('pocha'),rig=read('public/assets/vehicles/pocha.json');
const physics=new VehiclePhysics(world);Object.assign(physics.params,studyPochaParams(def));
physics.attach({wheelRadius:rig.wheelRadius,wheels:Object.fromEntries(Object.entries(rig.wheels).map(([id,w])=>[id,{localPos:new THREE.Vector3(...w.hub),radius:w.radius}]))});
const player=new PlayerCharacter({scene:new THREE.Scene(),city:world,phys:physics,getVehicleDef:()=>def,hud:{toast(){}}});
const job=new ValleyDelivery({world,player,duration:240,job:{pickupEntranceId:'mokpo-pickup/patchwork-pocha',dropoffEntranceId:'mokpo-upper/moon-hotteok'}});
const neutral={throttle:0,brake:0,steer:0,handbrake:false},dt=1/120,up=new THREE.Vector3(0,1,0);
const points=world.index.points,N=points.length-1;
let probes=0,maxHeightError=0;
for(let i=0;i<N;i+=2){const p=points[i],b=points[(i+1)%N],h=Math.atan2(b.x-p.x,b.z-p.z);for(const offset of [-3,0,3]){
  const x=p.x-Math.cos(h)*offset,z=p.z+Math.sin(h)*offset,hit=world.findGround(x,z);assert.ok(hit,'road support');
  const error=Math.abs(hit.point.y-p.y);maxHeightError=Math.max(maxHeightError,error);assert.ok(error<.18,`road covered by terrain/building at ${i}/${offset}: ${error}`);probes++;
}}
for(const site of [job.pickup,job.dropoff]){
  const p=site.point.clone().addScaledVector(site.front,1.2);p.y=world.findGround(p.x,p.z).point.y;
  player.position.copy(p);player.mode='onFoot';player.state='idle';player.grounded=true;
  assert.ok(capsuleSpawnIsClear(world,p),`courier space ${site.entranceId}`);assert.ok(valleyInteraction(world,player,site.point).allowed,`door LOS ${site.entranceId}`);
}
console.log('PASS road support / clear source-fitted doors',JSON.stringify({probes,maxHeightError,background:world.backgroundCount,suppressed:world.suppressedFootprints.length}));

function driveLap(direction,wet){
  const order=direction>0?points.slice(0,-1):points.slice(0,-1).reverse();const controls=new StudyDriveControls();
  let initial=30;const a=order[initial],b=order[initial+1];physics.place(a.clone().add(new THREE.Vector3(0,2,0)),Math.atan2(b.x-a.x,b.z-a.z));physics.wetness=wet;
  for(let i=0;i<480;i++){physics.controls=neutral;physics.step(dt);}
  let prev=initial,progress=0,maxError=0,maxTilt=0,air=0,peak=0;
  for(let i=0;i<340*120&&progress<N;i++){
    let near=0,best=Infinity;for(let j=0;j<N;j++){const d=Math.hypot(physics.position.x-order[j].x,physics.position.z-order[j].z);if(d<best){best=d;near=j;}}
    let delta=near-prev;if(delta>N/2)delta-=N;if(delta< -N/2)delta+=N;progress+=delta;prev=near;
    const speed=Math.hypot(physics.velocity.x,physics.velocity.z),look=4+speed*.42;
    let j=near,walk=0;while(walk<look){const k=(j+1)%N;walk+=order[j].distanceTo(order[k]);j=k;}
    const local=order[j].clone().sub(physics.position).applyQuaternion(physics.quaternion.clone().invert()),angle=Math.atan2(local.x,local.z);
    const steer=Math.atan2(2*rig.wheelbase*Math.sin(angle),look),lock=THREE.MathUtils.lerp(physics.params.steerLockLow,physics.params.steerLockHigh,Math.min(1,speed/physics.params.steerSpeedRef));
    let scan=0,k=near,turn=0;const forward=order[(near+1)%N].clone().sub(order[near]).setY(0).normalize();
    while(scan<8+speed*1.8){const next=(k+1)%N,dir=order[next].clone().sub(order[k]).setY(0).normalize();turn=Math.max(turn,Math.acos(THREE.MathUtils.clamp(dir.dot(forward),-1,1)));scan+=order[next].distanceTo(order[k]);k=next;}
    const target=(turn>.4||Math.abs(angle)>.4?12:28)/3.6,error=target-speed;
    const s=THREE.MathUtils.clamp(-steer/lock,-1,1);
    physics.controls=controls.step(dt,{...neutral,steer:Math.sign(s)*Math.abs(s)**(1/1.25),throttle:THREE.MathUtils.clamp(.17+error*.7,0,1),brake:THREE.MathUtils.clamp(-error*.7,0,1)});physics.step(dt);
    maxError=Math.max(maxError,best);peak=Math.max(peak,physics.speedKmh);maxTilt=Math.max(maxTilt,Math.acos(THREE.MathUtils.clamp(up.clone().applyQuaternion(physics.quaternion).y,-1,1))*180/Math.PI);if(!physics.groundedWheels)air+=dt;
    if(best>12||physics.position.y<world.killY)break;
  }
  return {direction,wet,complete:progress>=N,maxError:+maxError.toFixed(3),maxTilt:+maxTilt.toFixed(2),air:+air.toFixed(3),peak:+peak.toFixed(1)};
}
const laps=[];
for(const wet of [0,1])for(const direction of [1,-1]){const r=driveLap(direction,wet);laps.push(r);console.log(r);assert.ok(r.complete,'complete native lap');assert.ok(r.maxError<2.7,'truck stays on the 8 m road');assert.ok(r.maxTilt<22&&r.air<.2,'retains road support');}
fs.mkdirSync('_work/mokpo',{recursive:true});fs.writeFileSync('_work/mokpo/native-report.json',JSON.stringify({automated:true,probes,maxHeightError,laps,suppressedFootprints:world.suppressedFootprints},null,2));
console.log('PASS four complete native laps, dry/wet both directions; no driving teleports or reset');world.dispose();
