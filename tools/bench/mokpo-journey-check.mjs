// Continuous native courier/truck journey. Only the initial spawn may warp.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createMokpoWorld } from '../../src/world/mokpo-study.js';
import { routeIndex } from '../../src/world/geodata-study.js';
import { VehiclePhysics } from '../../src/vehicle/physics.js';
import { studyPochaParams, StudyDriveControls } from '../../src/vehicle/rural-profile.js';
import { getVehicle } from '../../src/game/data/vehicles.js';
import { ValleyDelivery, valleyInteraction } from '../../src/game/valley-delivery.js';
import { createMokpoActivitiesFromDefinition } from '../../src/game/mokpo-activities.js';
import { KEEP_LEVEL_DISH_ID } from '../../src/game/data/restaurants.js';
globalThis.localStorage={getItem(){throw Error('save read');},setItem(){throw Error('save write');}};
globalThis.document={createElement:()=>({style:{}}),body:{appendChild(){},classList:{contains:()=>false}}};
const {PlayerCharacter}=await import('../../src/character/controller.js');
const read=p=>JSON.parse(fs.readFileSync(p)),data=read('public/data/mokpo-study.json');
const metadata=Object.fromEntries(data.placements.map(p=>[p.id,read(`public/assets/world/${p.id}.json`)]));
const world=createMokpoWorld(data,{metadata}),def=getVehicle('pocha'),rig=read('public/assets/vehicles/pocha.json');
const physics=new VehiclePhysics(world);Object.assign(physics.params,studyPochaParams(def));physics.attach({wheelRadius:rig.wheelRadius,wheels:Object.fromEntries(Object.entries(rig.wheels).map(([id,w])=>[id,{localPos:new THREE.Vector3(...w.hub),radius:w.radius}]))});
const scene=new THREE.Scene(),player=new PlayerCharacter({scene,city:world,phys:physics,getVehicleDef:()=>def,propHandling:true,hud:{toast(){}}});
// Visual GLB normalization is covered by mokpo-activities-check. Here the same
// exported extents drive the native body during the complete delivery journey.
const crateSize=new THREE.Vector3(...read('public/assets/world/harbor-bowling-kit.json').templates.bowling_crate.size);
const crateGeometry=new THREE.BoxGeometry(crateSize.x,crateSize.y,crateSize.z),crateMaterial=new THREE.MeshStandardMaterial();
const activities=createMokpoActivitiesFromDefinition({world,scene,player,physics,crateDefinition:{geometry:crateGeometry,material:crateMaterial,size:crateSize}});player.propFacade=activities.propFacade;
const level=process.argv.includes('--level'),timing=level||process.argv.includes('--relaxed')?'relaxed':'timed';
const events=[],job=new ValleyDelivery({world,player,timing,dishId:level?KEEP_LEVEL_DISH_ID:null,duration:240,onEvent:e=>events.push(e.type),job:{pickupEntranceId:'mokpo-pickup/patchwork-pocha',dropoffEntranceId:'mokpo-upper/moon-hotteok'}});
const controls=new StudyDriveControls(),dt=1/120,neutral={throttle:0,brake:0,steer:0,handbrake:false},park={...neutral,handbrake:true};
const pickup=world.districtSpawn('mokpo-pickup'),drop=world.districtSpawn('mokpo-upper'),direction=job.route.direction;
physics.place(pickup.position,pickup.heading+(direction<0?Math.PI:0));
physics.place=physics.teleport=physics.resetToRoad=()=>{throw Error('journey attempted a warp');};
let seconds=0,driven=0,last=physics.meshPosition.clone(),maxFoodTilt=0;
function step(raw=park,walking=false,forward=new THREE.Vector3(0,0,1),accept=false){
  physics.controls=controls.step(dt,raw);
  if(!player.isDriving&&physics.groundedWheels>=2&&physics.speedKmh<2){physics.velocity.set(0,0,0);physics.angularVelocity.set(0,0,0);}else physics.step(dt);
  const input={moveAxes:()=>({x:0,y:walking?1:0}),held:()=>false,pressed:a=>a==='accept'&&accept};player.updateFixed(dt,input,forward);activities.updateFixed(dt);job.stepFood(dt);job.update(dt,input);
  if(level&&job.state==='delivering'&&player.isDriving)maxFoodTilt=Math.max(maxFoodTilt,job.snapshot().tiltDegrees);
  driven+=physics.meshPosition.distanceTo(last);last.copy(physics.meshPosition);seconds+=dt;
}
function walk(target,done,label){const start=seconds;while(!done()&&seconds-start<30)step(park,true,target.clone().sub(player.position).setY(0).normalize());assert.ok(done(),`${label}: ${JSON.stringify({position:player.position.toArray(),target:target.toArray(),reason:valleyInteraction(world,player,target)})}`);}
function toDoor(site){
  const origin=physics.meshPosition.clone(),f=new THREE.Vector3(0,0,1).applyQuaternion(physics.quaternion).setY(0).normalize(),side=new THREE.Vector3(1,0,0).applyQuaternion(physics.quaternion).setY(0).normalize();
  const a=Math.sign(player.position.clone().sub(origin).dot(side)),b=Math.sign(site.point.clone().sub(origin).dot(side));
  if(a!==b)for(const sign of [a,b]){const p=origin.clone().addScaledVector(f,def.collisionHalf.z+1.5).addScaledVector(side,sign*(def.collisionHalf.x+1.15));p.y=world.findGround(p.x,p.z).point.y;walk(p,()=>Math.hypot(player.position.x-p.x,player.position.z-p.z)<.35,'walk around truck');}
  walk(site.point,()=>valleyInteraction(world,player,site.point).allowed,'native door walk');
}
for(let i=0;i<600;i++)step();assert.ok(physics.speedKmh<1&&physics.groundedWheels>=3,JSON.stringify({speed:physics.speedKmh,wheels:physics.groundedWheels,p:physics.position.toArray(),spawn:pickup.position.toArray()}));assert.ok(player.exitVehicle());toDoor(job.pickup);step(park,false,undefined,true);assert.equal(job.state,'delivering');
walk(physics.meshPosition,()=>player.position.distanceTo(physics.meshPosition)<4.5,'return to truck');assert.ok(player.beginEnterVehicle());for(let i=0;i<300&&!player.isDriving;i++)step();assert.ok(player.isDriving);
console.log('PASS native park → exit → pickup door → collect → walk → re-enter');

const loop=world.index.points,N=loop.length-1,mod=i=>(i+N)%N;
const aq=world.index.nearest(pickup.position.x,pickup.position.z,true),bq=world.index.nearest(drop.position.x,drop.position.z,true);
const sideAt=(p,q)=>(p.x-q.x)*(-Math.cos(q.heading))+(p.z-q.z)*Math.sin(q.heading);
const aOffset=sideAt(pickup.position,aq),bOffset=sideAt(drop.position,bq),start=aq.index,end=bq.index;
const indices=[start];while(indices.at(-1)!==end){indices.push(mod(indices.at(-1)+direction));assert.ok(indices.length<=N);}
const lane=indices.map((idx,j)=>{const p=loop[idx].clone(),a=loop[mod(idx-1)],b=loop[mod(idx+1)],h=Math.atan2(b.x-a.x,b.z-a.z);
  const remain=indices.length-1-j,offset=aOffset*Math.max(0,1-j/20)**2+bOffset*Math.max(0,1-remain/28)**2;
  p.x-=Math.cos(h)*offset;p.z+=Math.sin(h)*offset;p.y=world.findGround(p.x,p.z).point.y;return p;});
lane[0]=pickup.position.clone();lane[0].y=world.findGround(lane[0].x,lane[0].z).point.y;
lane[lane.length-1]=drop.position.clone();lane.at(-1).y=world.findGround(drop.position.x,drop.position.z).point.y;
const index=routeIndex({points:lane.map(p=>p.toArray())}),lengths=[0];for(let i=1;i<lane.length;i++)lengths[i]=lengths[i-1]+lane[i].distanceTo(lane[i-1]);
let stopped=false,maxError=0;
for(let i=0;i<220*120;i++){
  const q=index.nearest(physics.meshPosition.x,physics.meshPosition.z,true);maxError=Math.max(maxError,q.distance);
  assert.ok(q.distance<5,`continuous route support: ${JSON.stringify({position:physics.position.toArray(),pathIndex:q.index,error:q.distance,speed:physics.speedKmh,wheels:physics.groundedWheels})}`);const progress=lengths[q.index]+(lengths[q.index+1]-lengths[q.index])*q.t,remaining=lengths.at(-1)-progress;
  const speed=Math.hypot(physics.velocity.x,physics.velocity.z);if(remaining<2&&speed<.65){stopped=true;break;}
  const look=4+speed*.4;let j=q.index,scan=0;while(j<lane.length-1&&scan<look){scan+=lane[j].distanceTo(lane[j+1]);j++;}
  const local=lane[j].clone().sub(physics.position).applyQuaternion(physics.quaternion.clone().invert()),angle=Math.atan2(local.x,local.z),steer=Math.atan2(2*rig.wheelbase*Math.sin(angle),look),lock=THREE.MathUtils.lerp(physics.params.steerLockLow,physics.params.steerLockHigh,Math.min(1,speed/physics.params.steerSpeedRef));
  const court=q.index<24||q.index>lane.length-32,target=Math.min((court?12:22)/3.6,Math.sqrt(2*1.2*Math.max(0,remaining-1))),error=target-speed,s=THREE.MathUtils.clamp(-steer/lock,-1,1);
  step({...neutral,steer:Math.sign(s)*Math.abs(s)**(1/1.25),throttle:THREE.MathUtils.clamp(.17+error*.8,0,1),brake:THREE.MathUtils.clamp(-error*.7,0,1)});
}
assert.ok(stopped,'truck parks after the continuous road journey');for(let i=0;i<240;i++)step();assert.ok(player.exitVehicle());toDoor(job.dropoff);step(park,false,undefined,true);assert.equal(job.state,'result');if(timing==='timed')assert.ok(job.result.elapsed<240);else assert.equal(job.result.elapsed,null);
assert.equal(events.filter(t=>t==='collected').length,1);assert.equal(events.filter(t=>t==='delivered').length,1);
if(level){assert.ok(job.result.condition>.7,`complete native delivery preserves most of the tray: ${JSON.stringify(job.result)}`);assert.equal(job.order.dish.id,KEEP_LEVEL_DISH_ID);}
const report={automated:true,timing,dish:job.order.dish.id||'default',condition:job.result.condition,tiltedSeconds:job.result.tiltedSeconds,airborneSeconds:job.result.airborneSeconds,maxLeanDegrees:maxFoodTilt,activityBodies:activities.placements.length,direction,pathM:lengths.at(-1),drivenM:driven,seconds:job.result.elapsed,maxErrorM:maxError,events};fs.mkdirSync('_work/mokpo',{recursive:true});fs.writeFileSync(`_work/mokpo/journey-${level?'level':timing}-report.json`,JSON.stringify(report,null,2));console.log('PASS complete native pickup → drive → park → exit → door delivery with activities; no warps or save access',report);activities.dispose();crateGeometry.dispose();crateMaterial.dispose();world.dispose();
