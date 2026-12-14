// Native support, passengers, swept chassis and sightlines for one full bus
// circuit. No rendering or gameplay actions are necessary for this check.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {marketFixture,DT} from './midnight-market-fixture.mjs';
import {createOctoRoute} from '../../src/midnight/opus-route.js';
import {createLastBus} from '../../src/midnight/octobus.js';
import {createOctoRider} from '../../src/midnight/octo-rider.js';
import {bandStops} from '../../src/midnight/band.js';
import {brushLayout} from '../../src/midnight/festival-hills.js';
import {festivalCircuit,addLanterns} from '../../src/midnight/festival-lights.js';
import {SINGER_RADIUS,singerFade} from '../../src/midnight/neighborhood.js';
import {loadMarketMenu,marketLayout} from '../../src/midnight/market-menu.js';
import {capsuleSpawnIsClear,resolveCapsule} from '../../src/world/capsule-collision.js';

const {world,market,manager,physics}=await marketFixture({spa:true});
const route=createOctoRoute(world);
const {length,sample,nearest,stops}=route;
const V=THREE.Vector3,up=new V(0,1,0),round=x=>+x.toFixed(3);
const road=world.index,band=bandStops(world);
const circuit=festivalCircuit(road.points);
const trees=brushLayout(world,circuit);
const menu=await loadMarketMenu(manager,'/');
const {homes}=marketLayout(world,menu);
const dishes=homes.map(({home,orientation,dish})=>{
  const centre=new V(0,dish.size.y*.5,0).applyQuaternion(orientation).add(home);
  const half=dish.size.clone().multiplyScalar(.5);
  return {centre,half,box:new THREE.Box3(half.clone().negate(),half),inverse:orientation.clone().invert()};
});
const rightOffset=(p,q)=>(p.z-q.z)*Math.sin(q.heading)-(p.x-q.x)*Math.cos(q.heading);
const wrap=s=>Math.min(Math.abs(s),Math.abs(s-length),Math.abs(s+length));

function verifyStops(){
  assert.deepEqual(stops.map(s=>s.id),band.map(s=>s.id));
  const report=[];
  for(const [i,{id,s,point,drop}] of stops.entries()){
    assert.ok(s>0 && s<length && (!i || stops[i-1].s<s));
    assert.ok(sample(s).position.distanceTo(point)<1e-6);
    assert.ok(wrap(nearest(drop)-s)<.1,'shoulder maps to door at '+id);
    const q=road.nearest(drop.x,drop.z), gate=band[i].point.distanceTo(drop);
    const alignment=rightOffset(drop,q), door=point.distanceTo(drop);
    assert.ok(alignment>4.8 && alignment<5.3 && door>2.85 && door<3.4);
    assert.ok(gate>14 && gate<SINGER_RADIUS,'stay outside steam prompt and inside supper bell');
    const clear=Math.min(...band[i].stands.flat().map(p=>p.distanceTo(drop)));
    const dish=Math.min(...homes.map(h=>h.home.distanceTo(drop)));
    const bus=Math.min(...homes.map(h=>h.home.distanceTo(point)));
    const grass=Math.min(...trees.map(t=>Math.hypot(drop.x-t.x,drop.z-t.z)-.54*t.width));
    assert.ok(clear>10 && dish>5 && bus>4 && grass>2.5,'obstacle at '+id);
    const f=world.findGround(drop.x,drop.z);
    assert.ok(f.point.distanceTo(drop)<1e-5 && Math.abs(f.face.normal.y)>.98);
    assert.equal(world.raycast(drop.clone().addScaledVector(up,.2),up,4),null);
    // Sweep a wide strip between the passenger door and the waiting area.
    const {forward}=sample(s);
    for(const offset of [-.75,0,.75])for(let j=0;j<=10;j++){
      const a=point.clone().lerp(drop,j*.1).addScaledVector(forward,offset);
      const floor=world.findGround(a.x,a.z).point;
      assert.ok(Math.abs(floor.y-a.y)<.12 && capsuleSpawnIsClear(world,floor),'board at '+id);
      const trial=floor.clone();
      const contact=resolveCapsule(world,trial,new V(0,-.01,0));
      assert.ok(contact.grounded && trial.distanceTo(floor)<.015);
    }
    report.push({id,q:Math.round(q.index+q.t),s:round(s),door:round(door),gate:round(gate),
      band:round(clear),dishes:round(dish),grass:round(grass)});
  }
  console.table(report);
}

function survey(){
  const worst={},reached=new Set();
  const peak=(name,value,q)=>{if(!(worst[name]?.value>=value))worst[name]={value,q:q.index};};
  const temp=new V(),a={},b={};
  const identity=sample(0);
  const vectors=[identity.position,identity.forward,identity.quaternion];
  for(const s of [length,-length,length*3,-length*3]){
    assert.equal(sample(s,identity),identity);
    assert.ok(identity.position.distanceTo(sample(0).position)<1e-9);
  }
  assert.ok(vectors[0]===identity.position && vectors[1]===identity.forward && vectors[2]===identity.quaternion);
  for(let s=0;s<length;s+=.125){
    sample(s,a);sample(s+.125,b);
    const p=a.position,q=road.nearest(p.x,p.z);
    reached.add(q.index);
    const side=rightOffset(p,q);
    assert.ok(side>1.6 && side<2.5,'rightward at q'+q.index);
    const floor=world.findGround(p.x,p.z);
    peak('floorError',Math.abs(floor.point.y-p.y),q);
    peak('tiltDegrees',Math.acos(temp.copy(up).applyQuaternion(a.quaternion).y)*180/Math.PI,q);
    peak('degreesPerMetre',a.quaternion.angleTo(b.quaternion)*8*180/Math.PI,q);
    peak('stepError',Math.abs(p.distanceTo(b.position)*8-1),q);
    assert.ok(a.forward.distanceTo(temp.set(0,0,1).applyQuaternion(a.quaternion))<1e-7);
    assert.ok(a.forward.dot(temp.subVectors(b.position,p).normalize())>.97);
    if(s%1===0)assert.ok(wrap(nearest(p)-s)<1e-6);
    for(const x of [-1.5,-1.1,1.1,1.5])for(const z of [-2.7,0,2.7]){
      const v=temp.set(x,0,z).applyQuaternion(a.quaternion).add(p);
      const ground=world.findGround(v.x,v.z).point;
      peak('cornerRise',Math.abs(v.y-ground.y),q);
      const off=rightOffset(v,road.nearest(v.x,v.z));
      peak('armRight',off,q);peak('armAcrossCentre',-off,q);
      if(Math.abs(x)<1.2)assert.ok(off>0 && off<4,'body outside right lane at '+q.index);
    }
  }
  assert.equal(reached.size,road.points.length-1);
  console.table(worst);
  assert.ok(worst.floorError.value<.02 && worst.stepError.value<.01);
  assert.ok(worst.degreesPerMetre.value<17 && worst.tiltDegrees.value<10);
  assert.ok(worst.cornerRise.value<.18 && worst.armRight.value<4 && worst.armAcrossCentre.value<.35);
}

// Exercise the live camera at 60 fps with the truck still at the harbor.
// Bounds err on the side of flagging art in the rider's silhouette. Dishes
// below the roof intentionally move with the wake during gameplay.
function cameraPass(){
  const canopy=new THREE.Group();
  const shops=world.placements.map(lot=>({
    width:lot.footprint[0],
    at:(x,y,z)=>new V(x,y,z).applyAxisAngle(up,lot.angle).add(new V(lot.x,lot.y,lot.z)),
  }));
  addLanterns(canopy,circuit,shops,{});
  const {pin,style}=canopy.children[1].geometry.attributes,pins=[];
  for(let i=0;i<pin.count;i++)if(style.getY(i)>=0)pins.push(new V().fromBufferAttribute(pin,i));
  const camera=new THREE.PerspectiveCamera(61,16/9,.1,2200);
  const eye=camera.position,target=new V(),ray=new THREE.Ray(),local=new THREE.Ray();
  const rider=new V(),u=new V(),v=new V(),body=new V();
  const reports={};
  const hit=(kind,q)=>(reports[kind]??=new Set()).add(q.index);
  const singer=new THREE.Sprite(new THREE.SpriteMaterial());
  const origin=stops.at(-1),pose=sample(origin.s);
  const heading=Math.atan2(pose.forward.x,pose.forward.z);
  const player={mode:'onFoot',grounded:true,heading,position:origin.drop.clone(),velocity:new V(),group:new THREE.Group()};
  const night={preferences:{reduced:false}};
  const bus=createLastBus({route,world,physics,night,player});
  // This pass only moves the camera. The separate octo-pose check mounts
  // the full GLBs and measures the boot, seat and glove contacts.
  const bori={rig:{mittL:{position:new V(0,-.21,0)}}};
  const rig=createOctoRider({player,night,bus,world,camera,foot:{yaw:heading+Math.PI},bori});
  const still={x:0,y:0};
  eye.copy(player.position).addScaledVector(pose.forward,-4).y+=2;
  assert.ok(bus.board(origin));
  let minimum=Infinity,biggest=0,s=0;
  while(s<length && bus.clock<200){
    const before=bus.meter;
    bus.fixed(DT);bus.fixed(DT);rig.frame(DT*2,still);
    if(bus.phase!=='ride')continue;
    s+=(bus.meter-before+length)%length;
    const p=bus.position,q=road.nearest(p.x,p.z);
    target.copy(player.position).y+=1.22;
    camera.updateMatrixWorld();
    const distance=target.distanceTo(eye);
    const wall=world.raycast(target,v.subVectors(eye,target).normalize(),distance+.35);
    if(wall){hit('wall',q);minimum=Math.min(minimum,wall.distance);}
    body.copy(p).y+=1.4;
    for(const d of dishes){
      if(d.centre.distanceToSquared(p)>14**2)continue;
      local.origin.copy(eye).sub(d.centre).applyQuaternion(d.inverse);
      for(const point of [target,body]){
        local.direction.subVectors(point,eye).normalize().applyQuaternion(d.inverse);
        if(local.intersectBox(d.box,v) && v.distanceTo(local.origin)<eye.distanceTo(point)){
          hit(point===target?'riderDish':'skirtDish',q);
        }
      }
    }
    rider.copy(target).y+=.68;
    const treesInView=trees.filter(t=>t.kind<3 && Math.abs(t.x-eye.x)<16 && Math.abs(t.z-eye.z)<16);
    for(const point of [rider,target,body]){
      ray.origin.copy(eye);ray.direction.subVectors(point,eye).normalize();
      const range=point.distanceTo(eye);
      for(const t of treesInView){
        v.set(t.x,t.y,t.z);
        const k=((v.x-eye.x)*ray.direction.x+(v.z-eye.z)*ray.direction.z)/(1-ray.direction.y**2);
        if(k<2.5 || k>=range)continue;
        ray.at(k,u);
        if(u.y>v.y && u.y<v.y+t.height && Math.hypot(u.x-v.x,u.z-v.z)<.52*t.width)hit('tree',q);
      }
      for(const lamp of pins){
        if(lamp.distanceToSquared(eye)>13**2)continue;
        const proj=v.subVectors(lamp,eye).dot(ray.direction);
        if(proj<1.6 || proj>=range)continue;
        ray.at(proj,u);
        if(Math.hypot(u.x-lamp.x,u.z-lamp.z)<.4 && lamp.y-u.y<1.05 && lamp.y>u.y)hit('lamp',q);
      }
    }
    for(const gate of band){
      if(gate.point.distanceToSquared(p)>15**2)continue;
      for(const scale of [3.35,4,4.62]){
        singer.position.copy(gate.point).y+=5.7+Math.max(0,scale-4);
        singer.scale.setScalar(scale);singer.updateMatrixWorld();
        singerFade.call(singer,null,null,camera);
        u.copy(singer.position).applyMatrix4(camera.matrixWorldInverse);
        if(-u.z<distance && Math.abs(u.x)<scale*.5 && Math.abs(u.y)<scale*.5+.68){
          biggest=Math.max(biggest,singer.material.opacity);
          if(singer.material.opacity>.25)hit('singer',q);
        }
      }
    }
  }
  assert.ok(s>=length,'ride covered a full circuit');
  for(const [name,indices] of Object.entries(reports))console.log(name,[...indices].join(', '));
  console.log('Closest eye stop',Number.isFinite(minimum)?minimum:'none','Peak singer alpha in front of rider',biggest);
  for(const [name,indices] of Object.entries(reports))if(name!=='skirtDish'){
    assert.fail(name+' interrupts sightline at q'+[...indices].join(', '));
  }
  singer.material.dispose();
  canopy.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
}

try {
  verifyStops();survey();cameraPass();
  console.log('PASS Last Octobus',round(length),'m');
} finally {
  market.dispose();world.dispose();
  for(const item of menu){item.geometry.dispose();item.lid?.dispose();}
}
