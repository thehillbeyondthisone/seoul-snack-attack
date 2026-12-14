// Scripted controls through the shipped rural truck and complete valley BVH.
// One initial spawn per case; no velocity injection, launch impulse or join warp.
// This records function/clearance/repeatability, not ordinary player/controller fun.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import * as T from 'three';
import { createRuralValleyWorld, districtPoint } from '../../src/world/rural-valley.js';
import { adaptValleyForCourier, refreshCourierCollision } from '../../src/world/valley-courier.js';
import { generateValleySceneryLayout, valleySceneryCollision, VALLEY_SCENERY_ASSETS } from '../../src/world/rural-valley-scenery.js';
import { VehiclePhysics } from '../../src/vehicle/physics.js';
import { studyPochaParams, StudyDriveControls } from '../../src/vehicle/rural-profile.js';
import { getVehicle } from '../../src/game/data/vehicles.js';
import { TerraceJump } from '../../src/game/terrace-jump.js';

const out='_work/river-market-terrace';fs.mkdirSync(out,{recursive:true});
const json=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const digest=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const sourceFiles=['public/data/yangpyeong-study.json','public/data/yangpyeong-valley.json'];
const sourceHashes=sourceFiles.map(digest),data=json(sourceFiles[1]);
const originalDataHash=createHash('sha256').update(JSON.stringify(data)).digest('hex');
const metadata=Object.fromEntries([...new Set(data.valley.placements.map(p=>p.id))].map(id=>[id,json(`public/assets/world/${id}.json`)]));
const baselineWorld=createRuralValleyWorld(data,{metadata,scenery:false}),baselineRoad=[];
for(let i=1;i<baselineWorld.index.points.length-2;i+=2){
  const p=baselineWorld.index.points[i],a=baselineWorld.index.points[i-1],b=baselineWorld.index.points[i+1],heading=Math.atan2(b.x-a.x,b.z-a.z);
  for(const offset of[-6.9,-4,0,4,6.9]){
    const x=p.x-Math.cos(heading)*offset,z=p.z+Math.sin(heading)*offset,hit=baselineWorld.findGround(x,z);
    baselineRoad.push({x,z,y:hit.point.y});
  }
}
const world=adaptValleyForCourier(createRuralValleyWorld(data,{metadata,scenery:false,terrace:true,terraceRampMetadata:json('public/assets/world/harbor-loading-ramp.json')}));
const junctionStart=world.terrace?.layout.paths.sourceBranchAccess[0];
if(junctionStart){
  const x=junctionStart.x??junctionStart[0],z=junctionStart.z??junctionStart[2],q=baselineWorld.index.nearest(x,z,true),points=baselineWorld.index.points,n=points.length-1;
  for(let j=-4;j<=4;j++){
    const i=(q.index+j+n)%n,a=points[i],b=points[(i+1)%n],heading=Math.atan2(b.x-a.x,b.z-a.z);
    for(let f=0;f<1;f+=.1)for(let offset=-7;offset<=7;offset+=.5){
      const x=a.x+(b.x-a.x)*f-Math.cos(heading)*offset,z=a.z+(b.z-a.z)*f+Math.sin(heading)*offset,hit=baselineWorld.findGround(x,z);
      baselineRoad.push({x,z,y:hit.point.y});
    }
  }
}
baselineWorld.dispose();
const sceneryLayout=generateValleySceneryLayout(data,{heightAt:world.benchHeight,groundAt:(x,z)=>world.findGround(x,z),entrances:world.entrances,exclude:world.terrace?.excludesScenery});
const sceneryMetadata=Object.fromEntries(Object.values(VALLEY_SCENERY_ASSETS).map(id=>[id,json(`public/assets/world/${id}.json`)]));
const sceneryParts=valleySceneryCollision(sceneryLayout,sceneryMetadata);world.addCollisionParts(sceneryParts);sceneryParts.forEach(g=>g.dispose());refreshCourierCollision(world);
const dt=1/120,up=new T.Vector3(0,1,0),def=getVehicle('pocha'),rig=json('public/assets/vehicles/pocha.json');
const neutral={throttle:0,brake:0,steer:0,handbrake:false};
const round=(n,d=3)=>+n.toFixed(d),v=p=>p?.isVector3?p.clone():new T.Vector3(...p);
const tilt=p=>Math.acos(T.MathUtils.clamp(up.clone().applyQuaternion(p.quaternion).y,-1,1))*180/Math.PI;
const report={automated:true,method:'Native rural2050kgtruck + actualwheelmetadata + fullstaticvalley/scenery; scriptedcontrols, no postspawn pose/velocity correction; subjectivefun/controllerfeel unverified',sceneryCollisionParts:sceneryParts.length,cases:[]};
const write=()=>fs.writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2)+'\n');
const observers=new WeakMap();
function observe(p){observers.get(p)?.step(dt,p,{active:true,paused:false,deliveryActive:false,driving:true});}
let maxRoadSurfaceChange=0,worstRoadSample=null;
for(const p of baselineRoad){const hit=world.findGround(p.x,p.z);assert.ok(hit,'full14m through road remains supported');const delta=Math.abs(hit.point.y-p.y);if(delta>maxRoadSurfaceChange){maxRoadSurfaceChange=delta;worstRoadSample={...p,actualY:hit.point.y};}}
if(!process.env.TERRACE_ALLOW_ROAD_MISMATCH)assert.ok(maxRoadSurfaceChange<.006,`terrace changes existing through-road surface ${maxRoadSurfaceChange}m: ${JSON.stringify(worstRoadSample)}`);
report.fastRoadSurface={samples:baselineRoad.length,maxHeightChangeM:round(maxRoadSurfaceChange,6),covers:'entire circuit, across full14m width'};

function makeTruck(position,heading,wet=0){
  const p=new VehiclePhysics(world);Object.assign(p.params,studyPochaParams(def));
  p.attach({wheels:Object.fromEntries(Object.entries(rig.wheels).map(([id,w])=>[id,{localPos:new T.Vector3(...w.hub),radius:w.radius}]))});
  const point=v(position),ground=world.findGround(point.x,point.z);assert.ok(ground,'initial spawn has native ground');point.y=ground.point.y+2.5;
  p.place(point,heading);p.wetness=wet;
  for(let i=0;i<480;i++){p.controls={...neutral,handbrake:true};p.step(dt);}
  assert.ok(p.groundedWheels>=3&&p.speedKmh<2,'initial native truck settles');
  const forbid=()=>{throw new Error('Native terrace case attempted post-spawn reset/teleport');};p.place=forbid;p.teleport=forbid;p.resetToRoad=forbid;
  return{p,input:new StudyDriveControls()};
}
function pathInfo(raw){
  const points=raw.map(v),arc=[0];for(let i=1;i<points.length;i++)arc.push(arc.at(-1)+Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z));
  return{points,arc,length:arc.at(-1)};
}
function nearest(path,position,previous=0){
  let best={distance:Infinity,index:previous,t:0,station:0};
  for(let i=Math.max(0,previous-5);i<Math.min(path.points.length-1,previous+35);i++){
    const a=path.points[i],b=path.points[i+1],dx=b.x-a.x,dz=b.z-a.z,l2=dx*dx+dz*dz;
    const t=l2?T.MathUtils.clamp(((position.x-a.x)*dx+(position.z-a.z)*dz)/l2,0,1):0;
    const distance=Math.hypot(position.x-a.x-dx*t,position.z-a.z-dz*t);
    if(distance<best.distance)best={distance,index:i,t,station:path.arc[i]+(path.arc[i+1]-path.arc[i])*t};
  }
  return best;
}
function command(p,input,path,q,targetKmh,{reverse=false,lookBase=5}={}){
  const speed=Math.hypot(p.velocity.x,p.velocity.z),look=(targetKmh>55?10:lookBase)+speed*(targetKmh>55?.5:.35);
  let aim=q.index,walk=0;while(aim<path.points.length-1&&walk<look){walk+=path.points[aim].distanceTo(path.points[aim+1]);aim++;}
  const local=path.points[aim].clone().sub(p.position).applyQuaternion(p.quaternion.clone().invert());
  const angle=Math.atan2(reverse?-local.x:local.x,reverse?-local.z:local.z);
  const steering=Math.atan2(2*rig.wheelbase*Math.sin(angle),look),lock=T.MathUtils.lerp(p.params.steerLockLow,p.params.steerLockHigh,Math.min(1,speed/p.params.steerSpeedRef));
  const steer=T.MathUtils.clamp((reverse?1:-1)*steering/lock,-1,1),error=targetKmh/3.6-speed;
  const raw={...neutral,steer:Math.sign(steer)*Math.abs(steer)**(1/1.25),throttle:reverse?T.MathUtils.clamp(-error*.7,0,1):T.MathUtils.clamp(.1+error*.7,0,1),brake:reverse?T.MathUtils.clamp(.15+error*.6,0,1):T.MathUtils.clamp(-error*.65,0,1)};
  p.controls=input.step(dt,raw);p.step(dt);observe(p);
}
function drive(truck,raw,{name='drive',speedKmh=15,stop=true,maxSeconds=90,maxError=4,onStep,reverse=false}={}){
  const {p,input}=truck,path=pathInfo(raw),trace=[],impacts=[];let previous=0,progress=0,peak=0,maxTilt=0,error=0,air=0,airRun=0,longestAir=0,time=0,stopped=false,driven=0,last=p.meshPosition.clone();
  const old=p.onCrash;p.onCrash=(severity,point)=>{impacts.push({severity:round(severity),point:point.toArray().map(n=>round(n))});old?.(severity,point);};
  try{
    for(let i=0;i<maxSeconds/dt;i++){
      const q=nearest(path,p.meshPosition,previous);previous=Math.max(previous,q.index);progress=Math.max(progress,q.station);error=Math.max(error,q.distance);
      const remaining=path.length-progress,speed=Math.hypot(p.velocity.x,p.velocity.z);
      if(stop&&remaining<2.5&&speed<.55){stopped=true;break;}
      if(!stop&&remaining<1.5){stopped=true;break;}
      let target=typeof speedKmh==='function'?speedKmh({q,progress,remaining,p}):speedKmh;
      if(stop)target=Math.min(target,Math.sqrt(2*1.8*Math.max(0,remaining-1.5))*3.6);
      command(p,input,path,q,target,{reverse});time+=dt;peak=Math.max(peak,p.speedKmh);maxTilt=Math.max(maxTilt,tilt(p));
      if(!p.groundedWheels){air+=dt;airRun+=dt;longestAir=Math.max(longestAir,airRun);}else airRun=0;
      const current=p.meshPosition.clone();driven+=current.distanceTo(last);last.copy(current);
      if(i%12===0)trace.push({t:round(time),station:round(progress),position:current.toArray().map(n=>round(n)),speedKmh:round(p.speedKmh,2),grounded:p.groundedWheels,tilt:round(tilt(p),2)});
      onStep?.({p,q,progress,time});
      assert.ok([...p.position.toArray(),...p.quaternion.toArray()].every(Number.isFinite)&&p.position.y>world.killY+10,`${name}: finite supported world position`);
      assert.ok(q.distance<maxError,`${name}: path error ${q.distance.toFixed(2)}m at ${progress.toFixed(1)}/${path.length.toFixed(1)}: ${JSON.stringify({position:p.meshPosition.toArray(),speed:p.speedKmh})}`);
      assert.ok(maxTilt<40,`${name}: excessive tilt ${maxTilt.toFixed(2)}deg`);
    }
  }finally{p.onCrash=old;fs.writeFileSync(`${out}/${name}.json`,JSON.stringify({name,lengthM:round(path.length),trace,impacts},null,2)+'\n');}
  assert.ok(stopped,`${name}: continuous native path reaches endpoint without reset`);
  const result={name,seconds:round(time),drivenM:round(driven),peakKmh:round(peak,2),maxTilt:round(maxTilt,2),maxErrorM:round(error),airSeconds:round(air),longestAir:round(longestAir),impacts:impacts.length,final:p.meshPosition.toArray().map(n=>round(n)),grounded:p.groundedWheels};
  report.cases.push(result);write();return result;
}
function hold(truck,seconds=1){for(let i=0;i<seconds/dt;i++){truck.p.controls=truck.input.step(dt,{...neutral,handbrake:true});truck.p.step(dt);observe(truck.p);}}

// The module-specific run list is below. Keep its paths sourced from the same
// returned construction metadata as the live page; do not reconstruct joins.

async function pickupGate(){
  globalThis.localStorage={getItem(){throw new Error('Terrace check read a save');},setItem(){throw new Error('Terrace check changed a save');}};
  globalThis.document={createElement:()=>({style:{},textContent:''}),body:{appendChild(){},classList:{contains:()=>false}}};
  const [{PlayerCharacter},{ValleyDelivery,valleyInteraction}]=await Promise.all([import('../../src/character/controller.js'),import('../../src/game/valley-delivery.js')]);
  const district=world.districts.find(d=>d.id==='river-market'),point=districtPoint(district,0,32),truck=makeTruck(point,district.heading+Math.PI);
  const {p,input:pedals}=truck,player=new PlayerCharacter({scene:new T.Scene(),city:world,phys:p,getVehicleDef:()=>def,hud:{toast(){}}});
  const delivery=new ValleyDelivery({world,player});let time=0,walked=0,last=null;
  function step(walking=false,forward=up,accept=false){
    p.controls=pedals.step(dt,{...neutral,handbrake:true});p.step(dt);
    const input={moveAxes:()=>({x:0,y:walking?1:0}),held:()=>false,pressed:action=>action==='accept'&&accept};player.updateFixed(dt,input,forward);delivery.update(dt,input);
    if(!player.isDriving&&last)walked+=player.position.distanceTo(last);last=player.isDriving?null:player.position.clone();time+=dt;
  }
  function walk(target,done,label){const begin=time;while(!done()&&time-begin<20)step(true,target.clone().sub(player.position).setY(0).normalize());assert.ok(done(),`terrace:true ${label} via native courier`);}
  for(let i=0;i<120;i++)step();assert.ok(player.exitVehicle(),'terrace:true courier exits parked actual truck');
  const origin=p.meshPosition.clone(),forward=new T.Vector3(0,0,1).applyQuaternion(p.quaternion).setY(0).normalize(),side=new T.Vector3(1,0,0).applyQuaternion(p.quaternion).setY(0).normalize();
  const fromSide=Math.sign(player.position.clone().sub(origin).dot(side)),targetSide=Math.sign(delivery.pickup.point.clone().sub(origin).dot(side));
  if(fromSide!==targetSide)for(const sign of[fromSide,targetSide]){
    const waypoint=origin.clone().addScaledVector(forward,def.collisionHalf.z+1.4).addScaledVector(side,sign*(def.collisionHalf.x+1.1));waypoint.y=world.findGround(waypoint.x,waypoint.z).point.y;
    walk(waypoint,()=>Math.hypot(player.position.x-waypoint.x,player.position.z-waypoint.z)<.3,'bumper walkaround');
  }
  walk(delivery.pickup.point,()=>valleyInteraction(world,player,delivery.pickup.point).allowed,'real Patchwork Pocha door');step(false,up,true);assert.equal(delivery.state,'delivering');
  walk(p.meshPosition.clone(),()=>player.position.distanceTo(p.meshPosition)<4.5,'same truck reentry');assert.ok(player.beginEnterVehicle());for(let i=0;i<300&&!player.isDriving;i++)step();assert.ok(player.isDriving);
  report.pickup={terraceEnabled:true,exitWalkCollectEnter:true,walkedM:round(walked),seconds:round(time),remainingSeconds:round(delivery.order.timer)};write();
}

function join(...parts){const out=[];for(const part of parts)for(const p of part.map(v))if(!out.length||out.at(-1).distanceTo(p)>.001)out.push(p);return out;}

assert.ok(world.terrace?.layout,'feature-enabled native world owns terrace construction');
const terrace=world.terrace,layout=terrace.layout;
assert.equal(layout.runway.end,128,'complete straight runout remains open');
assert.equal(layout.ramp.start,60);assert.equal(layout.ramp.end,68);assert.equal(layout.braking.end,123);
let supportSamples=0,maxSurfaceMismatch=0,minUpNormal=1,worstSurfaceSample=null;
for(let station=0;station<=128;station++)for(let cross=-8;cross<=8;cross++){
  // Probe the interior side of geometric edges: world-space Float32 vertices
  // can place an exact mathematical lip/outer edge fractions of a mm outside.
  const queryStation=station===68?67.99:station===0?.01:station===128?127.99:station,queryCross=Math.abs(cross)===8?Math.sign(cross)*7.99:cross;
  const point=layout.sample(queryStation,queryCross),hit=world.findGround(point.x,point.z);assert.ok(hit,`native full-width terrace support at ${station}/${cross}`);
  const mismatch=Math.abs(point.y-hit.point.y);if(mismatch>maxSurfaceMismatch){maxSurfaceMismatch=mismatch;worstSurfaceSample={station,cross,expected:point.toArray(),actual:hit.point.toArray()};}minUpNormal=Math.min(minUpNormal,Math.abs(hit.face?.normal?.y??1));supportSamples++;
}
assert.ok(maxSurfaceMismatch<.08,`native terrace surface occluded/mismatched by ${maxSurfaceMismatch}m: ${JSON.stringify(worstSurfaceSample)}`);
assert.ok(minUpNormal>.85,'full-width driving surfaces retain usable upward normals');
report.terraceSupport={samples:supportSamples,stepM:1,edgePolicy:'Lip and outer-edge queries inset10mm to sample interior of Float32 collision triangles; the underlying runway is also continuous below the ramp.',maxSurfaceMismatchM:round(maxSurfaceMismatch),minUpNormal:round(minUpNormal)};write();
let baySamples=0,bayMismatch=0,returnSamples=0,returnMismatch=0,worstReturn=null;
for(let station=96;station<=120;station++)for(let cross=-4;cross<=20;cross++){
  const s=station===96?96.01:station===120?119.99:station,c=cross===-4?-3.99:cross===20?19.99:cross;
  const point=layout.baseSample(s,c),hit=world.findGround(point.x,point.z);assert.ok(hit,'stopped bay has full-width native support');bayMismatch=Math.max(bayMismatch,Math.abs(point.y-hit.point.y));baySamples++;
}
assert.ok(bayMismatch<.006,`stopped bay underlay ridge/mismatch ${bayMismatch}m`);
for(const [i,row] of layout.paths.return.entries())for(let offset=-3;offset<=3;offset++){
  const path=layout.paths.return,center=i===0?v(row).lerp(v(path[1]),.005):i===path.length-1?v(row).lerp(v(path[i-1]),.005):v(row);
  const cross=Math.abs(offset)===3?Math.sign(offset)*2.99:offset,point=layout.returnSample(layout.frame(center).station,16+cross);
  const hit=world.findGround(point.x,point.z);assert.ok(hit,'return lane has full-width native support');const delta=Math.abs(point.y-hit.point.y);if(delta>returnMismatch){returnMismatch=delta;worstReturn={point:point.toArray(),actual:hit.point.toArray()};}returnSamples++;
}
assert.ok(returnMismatch<.006,`return lane support ridge/mismatch ${returnMismatch}m: ${JSON.stringify(worstReturn)}`);
report.bayReturnSupport={baySamples,returnSamples,stepM:1,maxBayMismatchM:round(bayMismatch,6),maxReturnMismatchM:round(returnMismatch,6)};write();

function sampleStations(a,b,cross=0){const n=Math.ceil(Math.abs(b-a)/1);return Array.from({length:n+1},(_,i)=>layout.sample(a+(b-a)*i/n,cross));}
const paths=layout.paths,access=join(paths.sourceBranchAccess,paths.entry),returnRoute=join(paths.return,paths.exit,paths.sourceBranchReturn);
const keyboardOnly=process.env.TERRACE_CASE==='keyboard',brakesOnly=process.env.TERRACE_CASE==='brakes';
const cases=keyboardOnly||brakesOnly?[]:process.env.TERRACE_CASE?[process.env.TERRACE_CASE]:['dry35','dry40','dry45','wet35','wet40','wet45','offset-right','offset-left','repeat-dry45','miss-right'];
report.selection=process.env.TERRACE_CASE?'single-case diagnostic':'complete';
for(const name of cases){
  const miss=name==='miss-right',wet=name.startsWith('wet')?1:0,target=miss?35:name.includes('35')?35:name.includes('40')?40:45,offset=miss?4.2:name==='offset-right'?.6:name==='offset-left'?-.6:0;
  const heading=Math.atan2(access[1].x-access[0].x,access[1].z-access[0].z),truck=makeTruck(access[0],heading,wet),jump=new TerraceJump({layout});observers.set(truck.p,jump);truck.p.onCrash=severity=>jump.notifyCrash(severity);
  drive(truck,access,{name:`${name}-access`,speedKmh:12,maxError:3.5,maxSeconds:120});hold(truck,.7);
  const runway=miss?Array.from({length:124},(_,s)=>layout.sample(s,offset*Math.min(1,s/20))):sampleStations(0,123,offset);let firstAir=null,firstLanding=null,wasAir=false;
  const flight=drive(truck,runway,{name:`${name}-jump-stop`,speedKmh:target,maxError:3,maxSeconds:45,onStep:({p})=>{
    const f=layout.frame(p.position);
    if(!p.groundedWheels){firstAir??={station:f.station,cross:f.cross,speedKmh:p.speedKmh};wasAir=true;}
    else if(wasAir&&firstLanding===null)firstLanding={station:f.station,cross:f.cross,speedKmh:p.speedKmh,tilt:tilt(p)};
  }});
  hold(truck,1);
  const score=jump.snapshot();
  fs.writeFileSync(`${out}/${name}-score.json`,JSON.stringify({snapshot:score,events:jump.consumeEvents(),firstAir,firstLanding},null,2)+'\n');
  const finalFrame=layout.frame(truck.p.meshPosition),nose=def.collisionHalf.z;
  assert.ok(truck.p.speedKmh<2&&truck.p.groundedWheels>=3&&finalFrame.station+nose<128,`${name}: physical stop retains nose margin before runway end`);
  if(miss){
    assert.ok(flight.longestAir<.05&&flight.impacts===0,'a missed-ramp line stays supported with a clear recovery route');
    assert.equal(score.completed,0,'a missed ramp never invents a landing award');
  }else{
    assert.ok(firstAir&&firstLanding&&flight.longestAir>.15,`${name}: actual sustained native launch and landing`);
    assert.ok(firstLanding.station>=68&&firstLanding.station<=88,`${name}: landing inside the measured landing area`);
    assert.ok(score.result?.ok,`${name}: actual native samples award landing/stopping result: ${JSON.stringify(score)}`);
    assert.equal(score.completed,1,`${name}: exactly one award`);
  }
  report.cases.push({name:`${name}-native-score`,targetKmh:target,wet:!!wet,crossOffsetM:offset,firstAir:firstAir?{...firstAir,station:round(firstAir.station),speedKmh:round(firstAir.speedKmh,2)}:null,firstLanding:firstLanding?{...firstLanding,station:round(firstLanding.station),speedKmh:round(firstLanding.speedKmh,2)}:null,noseMarginM:round(128-finalFrame.station-nose),result:score.result});write();
  // Brake first on the complete straight, then physically back to the stopped
  // bay staging point. No turn is introduced at station108 while still fast.
  const backing=miss?Array.from({length:30},(_,i)=>layout.sample(finalFrame.station+(108-finalFrame.station)*i/29,finalFrame.cross*(1-i/29))):sampleStations(finalFrame.station,108,offset);
  drive(truck,backing,{name:`${name}-reverse-to-bay`,speedKmh:6,maxError:3,reverse:true,maxSeconds:45});hold(truck,.6);
  drive(truck,paths.bayTurn,{name:`${name}-stopped-bay-turn`,speedKmh:8,stop:false,maxError:3,maxSeconds:45});
  drive(truck,returnRoute,{name:`${name}-return-to-source-junction`,speedKmh:12,maxError:3.5,maxSeconds:120});hold(truck,.5);
  assert.ok(truck.p.speedKmh<2,'return physically stops at the original source junction');
  console.log(`PASS ${name}: native source junction → access → jump → stop → reverse/bay → return; ${flight.longestAir.toFixed(3)}s air`);
}

// Human-shaped open-loop keyboard trials. Timing is fixed before the run:
// zero steer throughout, no target-speed/heading controller and no pose help.
if(keyboardOnly||!process.env.TERRACE_CASE){
  report.keyboard=[];
  for(const wet of[0,1])for(const throttleSeconds of[3.2,3.3]){
    const name=`keyboard-${wet?'wet':'dry'}-W${throttleSeconds}`,truck=makeTruck(layout.baseSample(0),layout.heading,wet),{p,input}=truck,jump=new TerraceJump({layout});
    observers.set(p,jump);const impacts=[];p.onCrash=severity=>{impacts.push(severity);jump.notifyCrash(severity);};
    const trace=[],phases=[{name:'W',seconds:throttleSeconds,raw:{...neutral,throttle:1}},{name:'coast',seconds:6,raw:neutral},{name:'S',seconds:1.5,raw:{...neutral,brake:1}},{name:'Space',seconds:2,raw:{...neutral,handbrake:true}}];
    let time=0,maxCross=0,maxTilt=0,air=0;
    for(const phase of phases)for(let i=0;i<phase.seconds/dt;i++){
      p.controls=input.step(dt,phase.raw);p.step(dt);observe(p);time+=dt;const f=layout.frame(p.position);
      maxCross=Math.max(maxCross,Math.abs(f.cross));maxTilt=Math.max(maxTilt,tilt(p));if(!p.groundedWheels)air+=dt;
      if(i%12===0)trace.push({t:round(time),phase:phase.name,station:round(f.station),cross:round(f.cross),speedKmh:round(p.speedKmh,2),grounded:p.groundedWheels,state:jump.state});
    }
    const snapshot=jump.snapshot(),final=layout.frame(p.meshPosition),result={name,wet:!!wet,phases:phases.map(({name,seconds})=>({name,seconds})),steerAlwaysZero:true,headingFeedback:false,maxCrossM:round(maxCross),maxTiltDeg:round(maxTilt,2),airSeconds:round(air),finalStationM:round(final.station),finalSpeedKmh:round(p.speedKmh,2),impacts:impacts.length,snapshot};
    fs.writeFileSync(`${out}/${name}.json`,JSON.stringify({...result,trace},null,2)+'\n');report.keyboard.push(result);write();
    assert.ok(snapshot.result?.ok,`${name}: unsteered native keyboard sequence earns a real controlled landing/stop: ${JSON.stringify(result)}`);
    assert.ok(snapshot.result.metrics.launchSpeedKmh>=35&&snapshot.result.metrics.launchSpeedKmh<=45,`${name}: actual launch remains in35–45km/h target`);
    assert.ok(maxCross<1.2&&impacts.length===0&&p.speedKmh<2,`${name}: natural straight line stays controllable and stops without impacts`);
    console.log(`PASS ${name}: unsteered keyboard sequence, ${snapshot.result.airtime}s air, ${round(maxCross)}m maxcross`);
  }
}

// Independent braking-reserve proof: hold the requested road speed through
// landing until station88 and a settled3-wheel pose, then full filtered brake.
// No endpoint-PID early deceleration, automatic parking or velocity changes.
if(brakesOnly||!process.env.TERRACE_CASE){
  report.braking=[];
  for(const wet of[0,1])for(const target of[35,40,45]){
    const name=`braking-${wet?'wet':'dry'}-${target}`,truck=makeTruck(layout.baseSample(0),layout.heading,wet),{p,input}=truck,jump=new TerraceJump({layout});
    observers.set(p,jump);const impacts=[];p.onCrash=severity=>{impacts.push(severity);jump.notifyCrash(severity);};
    let time=0,wasAir=false,settled=0,start=null,stop=null,maxCross=0;const trace=[];
    for(let i=0;i<30/dt;i++){
      const frame=layout.frame(p.position);
      if(!p.groundedWheels){wasAir=true;settled=0;}else if(wasAir&&p.groundedWheels>=3&&tilt(p)<18)settled+=dt;else if(wasAir)settled=0;
      if(!start&&frame.station>=88&&settled>=.35)start={stationM:frame.station,speedKmh:p.speedKmh,settledSeconds:settled,timeSeconds:time};
      if(start&&p.speedKmh<2){stop={stationM:frame.station,speedKmh:p.speedKmh,timeSeconds:time};break;}
      const error=(target-p.speedKmh)/3.6,raw=start?{...neutral,brake:1}:{...neutral,throttle:T.MathUtils.clamp(.14+error*.8,0,1),brake:T.MathUtils.clamp(-error*.7,0,1)};
      p.controls=input.step(dt,raw);p.step(dt);observe(p);time+=dt;maxCross=Math.max(maxCross,Math.abs(layout.frame(p.position).cross));
      if(i%12===0)trace.push({t:round(time),station:round(layout.frame(p.position).station),speedKmh:round(p.speedKmh,2),contacts:p.groundedWheels,rawBrake:raw.brake,filteredBrake:round(p.controls.brake),state:jump.state});
    }
    assert.ok(start&&stop,`${name}: native filtered full brake reaches below2km/h`);hold(truck,1);
    const snapshot=jump.snapshot(),result={name,targetKmh:target,wet:!!wet,steerAlwaysZero:true,brakeStartStationM:round(start.stationM),brakeStartSpeedKmh:round(start.speedKmh,2),settledBeforeBrakingSeconds:round(start.settledSeconds),brakeTo2M:round(stop.stationM-start.stationM),brakeSeconds:round(stop.timeSeconds-start.timeSeconds),stopStationM:round(stop.stationM),brakingNoseMarginM:round(123-stop.stationM-def.collisionHalf.z),runwayNoseMarginM:round(128-stop.stationM-def.collisionHalf.z),maxCrossM:round(maxCross),impacts:impacts.length,snapshot};
    fs.writeFileSync(`${out}/${name}.json`,JSON.stringify({...result,trace},null,2)+'\n');report.braking.push(result);write();
    assert.ok(Math.abs(start.speedKmh-target)<2&&start.stationM>=88&&start.settledSeconds>=.35,`${name}: full-speed settled entry into actual braking reserve`);
    assert.ok(result.brakingNoseMarginM>0&&impacts.length===0&&snapshot.result?.ok,`${name}: truck stops and scores entirely before123m braking end: ${JSON.stringify(result)}`);
    console.log(`PASS ${name}: full brake starts${round(start.stationM)}m/${round(start.speedKmh,2)}km/h, stops${round(stop.stationM)}m`);
  }
}

// Native fast-road and court circulation use the same feature-enabled static
// world, including the actual source-branch junction and terrain cuts.
if(!process.env.TERRACE_CASE){
  const junction=layout.paths.sourceBranchAccess[0],near=world.index.nearest(...[v(junction).x,v(junction).z],true),points=world.index.points,n=points.length-1;
  const circuitAt=i=>points[(i+n)%n].clone();
  for(const wet of[0,1])for(const direction of[-1,1]){
    const path=Array.from({length:101},(_,j)=>circuitAt(near.index-direction*50+direction*j)),heading=Math.atan2(path[1].x-path[0].x,path[1].z-path[0].z),truck=makeTruck(path[0],heading,wet);
    let minBodyMargin=Infinity;
    const result=drive(truck,path,{name:`fast-${wet?'wet':'dry'}-${direction}`,speedKmh:80,stop:false,maxError:5,maxSeconds:60,onStep:({p})=>{
      const q=world.index.nearest(p.meshPosition.x,p.meshPosition.z,true),normal=new T.Vector3(-Math.cos(q.heading),0,Math.sin(q.heading));
      const half=def.collisionHalf,span=Math.abs(new T.Vector3(1,0,0).applyQuaternion(p.quaternion).dot(normal))*half.x+Math.abs(up.clone().applyQuaternion(p.quaternion).dot(normal))*half.y+Math.abs(new T.Vector3(0,0,1).applyQuaternion(p.quaternion).dot(normal))*half.z;
      minBodyMargin=Math.min(minBodyMargin,7-q.distance-span);
    }});assert.ok(result.peakKmh>78&&result.longestAir<.05&&result.impacts===0&&minBodyMargin>.3,`entire native fast bypass retains body margin ${minBodyMargin.toFixed(3)}m through the branch junction`);result.minBodyMarginM=round(minBodyMargin);write();
  }
  const district=world.districts.find(d=>d.id==='river-market');
  for(const wet of[0,1])for(const direction of[-1,1]){
    const path=Array.from({length:61},(_,i)=>{
      const j=direction*(i-30),at=district.index+j,p=circuitAt(at),a=circuitAt(at-1),b=circuitAt(at+1),heading=Math.atan2(b.x-a.x,b.z-a.z),offset=Math.abs(j)<=22?23*Math.cos(j/22*Math.PI/2)**2:0;
      p.add(new T.Vector3(-Math.cos(heading)*offset*district.side,0,Math.sin(heading)*offset*district.side));p.y=world.findGround(p.x,p.z).point.y;return p;
    });
    const heading=Math.atan2(path[1].x-path[0].x,path[1].z-path[0].z),truck=makeTruck(path[0],heading,wet),result=drive(truck,path,{name:`court-${wet?'wet':'dry'}-${direction}`,speedKmh:30,stop:false,maxError:3.5,maxSeconds:100});assert.ok(result.impacts===0&&result.longestAir<.05,'ordinary court circulation stays clear with terrace enabled');
  }
  await pickupGate();
  const a=report.cases.find(c=>c.name==='dry45-native-score'),b=report.cases.find(c=>c.name==='repeat-dry45-native-score');
  assert.ok(Math.abs(a.result.airtime-b.result.airtime)<.02&&Math.abs(a.result.landingDistance-b.result.landingDistance)<.1,'same dry45 native drive repeats the measured jump');
}
assert.deepEqual(sourceFiles.map(digest),sourceHashes,'source geography remains byte-identical');
assert.equal(createHash('sha256').update(JSON.stringify(data)).digest('hex'),originalDataHash,'construction keeps source-derived data immutable');
report.result=process.env.TERRACE_ALLOW_ROAD_MISMATCH?'diagnostic-road-mismatch-bypassed':process.env.TERRACE_CASE?'diagnostic-subset-pass':'pass';report.sourceHashes=Object.fromEntries(sourceFiles.map((file,i)=>[file,sourceHashes[i]]));write();world.dispose();
console.log(report.selection==='complete'&&report.result==='pass'
  ? 'PASS native terrace construction, source access/return, flight and stopping, scoring, fast route and pickup. Automated evidence is not player fun/controller acceptance.'
  : `DIAGNOSTIC ONLY: ${cases.join(', ')||process.env.TERRACE_CASE}; complete matrix/road/court/pickup gates were not all run or a gate was bypassed.`);
