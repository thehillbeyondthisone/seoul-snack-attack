import * as THREE from 'three';
import { makeTracks, makePuffs, makeStreaks, RICE, PUFF, STAR, NOTE, PAIR, CLOUD, RAY } from './flour-brush.js';

const {smoothstep,damp,clamp}=THREE.MathUtils;
// In cassette order. Each tape leaves a different pair of ink colours behind.
const inks=[
  [0xff6463,0xffd963], [0xff4855,0xff91bd], [0xff6aa7,0x6dfffb],
  [0xf5f487,0xfe906b], [0xffce68,0xc695ff], [0xf8883d,0xff4c8c],
  [0x9bf995,0x63fcff], [0x3ae0ff,0x76ffc2], [0xb580ff,0xed5cae],
  [0xff6857,0xffb464], [0x73e3ff,0xff86b0], [0x7df7d7,0x74bfff],
];
const sample=()=>({at:new THREE.Vector3(),width:new THREE.Vector3(),time:0,distance:0,power:0});
const supported=w=>w.grounded && w.contact && w.normal?.y>.55;

export function createFlour({scene,physics:p,player,camera}) {
  const group=new THREE.Group();
  group.name='쌀가루 · midnight trails';
  scene.add(group);
  const u={
    leftInk:{value:new THREE.Color()},rightInk:{value:new THREE.Color()},
    elapsed:{value:0},bass:{value:0},rush:{value:0},bend:{value:0},aspect:{value:1},
  };
  const tracks=makeTracks(group,u), puffs=makePuffs(group,u), streaks=makeStreaks(group,u);
  const tires=p.wheels.filter(w=>!w.steerable).map(w=>({
    w,sign:Math.sign(w.localPos.x)||1,prev:sample(),cur:sample(),
    rolling:false,slip:0,spray:0,beatAt:-1,
  }));
  const arm=new THREE.Vector3(), v=new THREE.Vector3(), across=new THREE.Vector3();
  const source=new THREE.Vector3(), origin=new THREE.Vector3(), last=new THREE.Vector3();
  const approach=new THREE.Vector3();
  let time=0, tape=-1, seed=1939, disposed=false, driving, effect=null;
  let rush=0, landingAt=-1, diving=false, tumbling=false, flight=0, fall=0, dash=0;
  // Local stream keeps flour independent of game randomness and saves.
  function rand() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  function reset() {
    tracks.reset(); puffs.reset();
    streaks.visible=false;
    group.visible=false;
    diving=tumbling=false; driving=undefined; effect=null;
    u.elapsed.value=u.bass.value=u.rush.value=u.bend.value=0;
    time=rush=flight=fall=dash=0;
    landingAt=-1;
    for(const t of tires){
      t.rolling=false; t.slip=t.spray=0; t.beatAt=-1;
    }
  }
  reset();

  // Snapshot the point before the next batch of physics substeps lifts the
  // truck clear of its contacts. The next frame supplies motion preferences.
  function cue(type) {
    if(disposed || (type==='land' && time-landingAt<.31)) return;
    effect=type;
    if(!player.isDriving) { origin.copy(player.position); return; }
    let count=0;
    origin.set(0,0,0);
    for(const w of p.wheels) if(supported(w)) {origin.add(w.contact);count++;}
    if(count) origin.divideScalar(count);
    else origin.copy(p.position).y-=.75;
  }

  function burst(type,scale) {
    const up=type==='launch', dive=type==='dive';
    // A short on-foot dive can land in under a tenth of a second. Keep the
    // initial spray visible without covering the courier in a second one.
    if(type==='land' || dive) landingAt=time;
    rush=Math.max(rush,up ? 1 : dive ? .84 : .72*scale);
    const count=Math.round((driving ? 58 : dive ? 10 : 27)*scale);
    const vel=driving ? p.velocity : player.velocity;
    for(let i=0;i<count;i++) {
      const theta=i*2.39996+rand()*.45;
      const x=Math.sin(theta), z=Math.cos(theta);
      const kind=i%7===0 ? CLOUD : i%10===1 ? (i%3 ? PAIR : NOTE) :
        i%5===2 ? STAR : i%3===1 ? PUFF : RICE;
      const cloud=kind===CLOUD, note=kind===NOTE || kind===PAIR;
      const radius=driving ? 1.11 : .24;
      source.set(origin.x+x*radius,origin.y+(dive ? .34 : .17),origin.z+z*radius);
      const duration=(cloud ? .52 : note ? .82 : .48+rand()*.37)*(up ? 1.19 : 1);
      const reach=(driving ? 3.36 : 1.85)*(.32+rand()*.89)*scale;
      const width=(cloud ? .8+rand()*.42 : note ? .45 : .15+rand()*.23)*(driving ? 1.22 : .78);
      const carry=duration*(cloud || dive ? .12 : .42);
      const lift=cloud ? .24 : note ? 1.25+rand() : up ? 1.4*rand() : .1;
      puffs.emit(kind,source,x*reach+vel.x*carry,lift,z*reach+vel.z*carry,duration,
        i%3 ? -width : width, note || cloud ? rand()-.5 : rand()*6.28,
        (rand()-.5)*(cloud || note ? 1.75 : 18));
    }
    // Radial pen marks accent the first few frames, then the rice arcs remain.
    const rays=driving ? 19 : dive ? 6 : 10;
    for(let i=0;i<rays;i++) {
      const a=i*6.283/rays, x=Math.cos(a), z=Math.sin(a), radius=driving ? 1.3 : .4;
      source.set(origin.x+x*radius,origin.y+.28,origin.z+z*radius);
      const r=(driving ? 2.7 : 1.37)*(.67+rand()*.52);
      puffs.emit(RAY,source,r*x,rand()*(up ? 1.9 : .88),r*z,.18+rand()*.17,
        (.62+rand()*.47)*r*(i%2 ? -.81 : .81),0,0);
    }
  }

  function wheel(dt,t,speed,turn,energy) {
    const {w,sign}=t;
    if(!supported(w) || speed<2.8) {
      t.rolling=false; t.slip=t.spray=0;
      return 0;
    }
    const n=w.normal;
    // Read the actual lateral velocity at each rear contact, including yaw
    // and roll, on the support plane. Grade and freefall never count as skid.
    arm.subVectors(w.contact,p.position);
    v.crossVectors(p.angularVelocity,arm).add(p.velocity).projectOnPlane(n);
    across.set(1,0,0).applyQuaternion(p.quaternion).projectOnPlane(n).normalize();
    const lateral=v.dot(across);
    const skid=smoothstep(Math.abs(lateral),.39,2.8)*smoothstep(speed,2.8,6);
    const locked=p.controls.handbrake ? .5*smoothstep(speed,3,9) : 0;
    const fast=smoothstep(speed,16,27)*(.11+energy*.14);
    const power=Math.max(skid,turn*.75,locked,fast);
    t.slip=damp(t.slip,power,power>t.slip ? 23 : 8,dt);
    if(t.slip<.045 || v.lengthSq()<2) { t.rolling=false; return 0; }
    const {cur,prev}=t;
    cur.at.copy(w.contact).addScaledVector(n,.026);
    cur.width.crossVectors(n,v).setLength(.168+t.slip*(.222+u.bass.value*.115));
    cur.power=t.slip*sign;
    cur.time=time;
    cur.distance=0;
    if(t.rolling) {
      const d=cur.at.distanceTo(prev.at);
      if(d<.085 && time-prev.time<.06) return t.slip;
      if(d<3.5 && cur.width.dot(prev.width)>0) {
        cur.distance=prev.distance+d;
        tracks.append(prev,cur);
      }
    }
    t.prev=cur; t.cur=prev; t.rolling=true;
    // Notes rise on the beat. The tire scrubbing underneath them sheds rice.
    if(t.slip>.18 && time-t.beatAt>.32 && u.bass.value>.37) {
      puffs.emit(sign>0 ? NOTE : PAIR,cur.at,across.x*sign*1.23,1.6,across.z*sign*1.23,
        .66,sign*.46,sign*.22,-sign*.63);
      t.beatAt=time;
    }
    t.spray+=dt*t.slip*(13+energy*12);
    while(t.spray>=1) {
      t.spray--;
      const r=rand(), kind=r<.28 ? CLOUD : r<.5 ? STAR : r<.8 ? RICE : PUFF;
      const reach=sign*(.54+rand()*1.05)-clamp(.16*lateral,-.7,.7);
      const width=kind===CLOUD ? .55+.29*t.slip : .095+rand()*.12;
      const spin=(rand()-.5)*(kind===CLOUD ? 3 : 16);
      puffs.emit(kind,cur.at,across.x*reach,.36+rand()*.38,across.z*reach,
        .4+.22*rand(),width*sign,rand()-.5,spin);
    }
    return t.slip;
  }

  function update(dt,{beat=0,energy=0,reduced=false,cockpit=false,track=0}={}) {
    if(disposed) return;
    if(reduced) { reset(); return; }
    if(dt<=0) return;
    const vehicle=player.isDriving;
    const at=vehicle ? p.position : player.position;
    if(driving===vehicle && at.distanceToSquared(last)>36) reset();
    if(driving!==vehicle) {
      driving=vehicle; flight=fall=dash=0; diving=tumbling=false;
      for(const t of tires){t.rolling=false; t.slip=t.spray=0;}
    }
    last.copy(at);
    time+=dt;
    u.elapsed.value=time;
    u.bass.value=damp(u.bass.value,beat,beat>u.bass.value ? 23 : 7,dt);
    if(tape!==track) {
      tape=track;
      const [a,b]=inks[tape] ?? inks[0];
      u.leftInk.value.setHex(a); u.rightInk.value.setHex(b);
    }
    const vel=driving ? p.velocity : player.velocity;
    const speed=Math.hypot(vel.x,vel.z);
    const ground=driving ? p.groundedWheels>=2 : player.grounded;
    const dive=!driving && player.state==='dive';
    const tumble=!driving && player.state==='tumble';
    const turn=driving ? smoothstep(speed,6,15)*smoothstep(Math.abs(p.latG),.24,.78) : 0;
    let slip=0;
    rush*=Math.exp(-dt*4.45);
    let scale=diving ? .65 : 1;
    if(!ground) { flight+=dt; fall=Math.max(fall,-vel.y); approach.copy(vel); }
    else {
      // On a downhill grade most of the vertical speed runs along the road.
      // Only speed into the landing surface should kick up a new cloud.
      if(driving && flight>.13) {
        fall=0;
        for(const w of p.wheels) if(supported(w)) fall=Math.max(fall,-approach.dot(w.normal));
      }
      if(!effect && flight>.13 && (fall>(driving ? 3.5 : 7.15) || diving)) {
        cue('land');
        if(!diving) scale=.68+.39*smoothstep(fall,3.5,8);
      }
      flight=fall=0;
    }
    // A dive into an obstacle can transition to tumble in one physics step.
    if(!diving && (dive || (tumble && !tumbling))) cue('dive');
    if(!dive && diving && !effect) cue('land');
    if(effect) {
      burst(effect,scale);
      effect=null;
    }
    diving=dive; tumbling=tumble;
    if(driving) {
      for(const t of tires) slip=Math.max(slip,wheel(dt,t,speed,turn,energy));
    } else if(dive) {
      dash+=dt*27;
      while(dash>=1) {
        dash--;
        const sign=rand()>.5 ? 1 : -1;
        source.copy(at).y+=.5+rand()*.42;
        puffs.emit(rand()>.65 ? STAR : RICE,source,.55*sign,.22,(rand()-.5)*.97,
          .3,.15*sign,rand()*6,3);
      }
    }
    const peak=driving ? smoothstep(speed,19,29)*(.175+.31*u.bass.value) : dive ? .36 : 0;
    const target=Math.max(peak,rush,turn*.54,slip*smoothstep(speed,8,18)*.54);
    u.rush.value=damp(u.rush.value,target,u.rush.value<target ? 32 : 8,dt);
    u.bend.value=damp(u.bend.value,clamp(driving ? p.latG : 0,-1,1),8,dt);
    u.aspect.value=camera.aspect;
    const ink=tracks.update(), flying=puffs.update();
    streaks.visible=u.rush.value>.09;
    group.visible=!cockpit && (ink || flying || streaks.visible);
  }
  function dispose() {
    if(disposed) return;
    disposed=true; reset(); group.removeFromParent();
    for(const m of group.children){m.geometry.dispose();m.material.dispose();}
    puffs.dispose();
  }
  return {update,launch:()=>cue('launch'),land:()=>cue('land'),reset,dispose};
}
