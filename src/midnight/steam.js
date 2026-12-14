import * as THREE from 'three';
import {t} from './language.js';
import {byId} from './night.js';

// Crosswind from the dumpling steamer to the red pepper hotline. The canopy
// rides a pressure wave. Only velocities are changed. Bori's normal capsule,
// headroom checks, impact response and ground contact own the whole trip.
const {damp,clamp,smoothstep}=THREE.MathUtils;
const up=new THREE.Vector3(0,1,0);
const delta=new THREE.Vector3();
const altitude=(a,s)=>a.origin.y+(a.dest.y-a.origin.y)*s+57*Math.sin(Math.PI*s)**.76;
export function createSteam({world,player,gear,street,night,notice,say,radio,rumble}) {
  const stops=street.singers.filter(s=>s.id==='mandu' || s.id==='cake');
  let current=null, cool=0;
  const modifiers={airResponse:.1,airSpeed:0,gravityScale:.24,maxFallSpeed:15};
  function available() {
    if(current || cool>0 || player.mode!=='onFoot' || player.isStunting || !player.grounded || player.heldProp!=null)return null;
    return stops.find(s=>night.has(s.id) && player.position.distanceToSquared(s.point)<14**2) || null;
  }
  function launch() {
    const start=available();
    if(!start)return false;
    if(gear.tow.snapshot().attached) {
      notice(t('Release the tow line before takeoff.','이륙하기 전에 견인 줄을 풀어 주세요.'));
      return false;
    }
    const origin=player.position.clone();
    if(world.raycast(origin.clone().addScaledVector(up,1.4),up,32)) {
      notice(t('Launch under open sky by the singer.','가수 옆 탁 트인 곳에서 출발하세요.'));
      return false;
    }
    const end=stops.find(s=>s!==start);
    const dest=end.point.clone();
    const dir=dest.clone().sub(origin).setY(0);
    const length=dir.length();dir.normalize();
    const side=new THREE.Vector3(-dir.z,0,dir.x);
    const kind=start.id;
    const a=current={kind,origin,dest,end,dir,side,length,elapsed:0,progress:0,lateral:0,
      speed:0,hits:0,gates:[],slope:0};
    const bends=kind==='mandu'?[0,-7.8,0,7.8,-4.2]:[-6,6,-6.8,7.6,0];
    for(const [i,offset] of bends.entries()) {
      const s=.15+.16*i;
      const point=origin.clone().lerp(dest,s).addScaledVector(side,offset);
      point.y=altitude(a,s)+1;
      a.gates.push({point,radius:5.6,result:null,metres:s*length,offset});
    }
    gear.select('umbrella');gear.setHeld(true);
    player.heading=Math.atan2(dir.x,dir.z);
    player.velocity.y=21;
    player.grounded=false;
    player.jumpBuffer=player.coyote=0;
    say(kind,kind==='mandu'
      ? t('Quick! My steam is escaping. Ride it to the red hotline!','앗, 김이 샌다! 이 김에 매운맛 상담소까지 날아가요!')
      : t('Tell Mandu I’ve got a new recipe. One part rice cake, nine parts jet fuel.','만두한테 새 조리법 좀 전해 줘요. 떡 하나에 추진력 아홉!'));
    radio.sound('pop');
    return true;
  }
  function reset() {
    if(!current)return;
    if (player.locomotionModifiers===modifiers)player.locomotionModifiers=null;
    current=null;cool=1.5;
    gear.setHeld(false);
  }
  function beforeFixed(dt,axes) {
    cool=Math.max(0,cool-dt);
    const a=current;
    if(!a)return;
    if(player.mode!=='onFoot' || player.isStunting || !gear.umbrella.open) {
      reset();return;
    }
    a.elapsed+=dt;
    player.locomotionModifiers=modifiers;
    const {velocity:v,position:p}=player;
    const s=clamp(a.progress/a.length,0,1);
    const dock=smoothstep(s,.82,.96);
    const cruise=(13.2+3.6*axes.y)*smoothstep(a.elapsed,.02,.85);
    const forward=THREE.MathUtils.lerp(cruise,clamp((a.length-a.progress)*1.45,-4,cruise),dock);
    const recover=Math.max(0,Math.abs(a.lateral)-12)*2.8*Math.sign(a.lateral);
    const lateral=THREE.MathUtils.lerp(axes.x*10-recover,clamp(-a.lateral*2,-10,10),dock);
    const ahead=clamp((a.progress+forward*.38)/a.length,0,1);
    const lift=clamp((altitude(a,ahead)-p.y)*2.65,-14,21);
    const vertical=a.elapsed<.36?21:s>.985?-5:lift;
    // Apply a gentle restoring crosswind at the outside of the corridor.
    // The last quarter levels the canopy for the return to the street.
    a.speed=damp(v.dot(a.dir),forward,4,dt);
    v.addScaledVector(a.dir,a.speed-v.dot(a.dir));
    v.addScaledVector(a.side,(lateral-v.dot(a.side))*(1-Math.exp(-5.5*dt)));
    v.y=damp(v.y,vertical,7,dt);
  }
  function afterFixed() {
    const a=current;
    if(!a)return;
    delta.subVectors(player.position,a.origin);
    a.progress=delta.dot(a.dir);a.lateral=delta.dot(a.side);
    for (let i=0;i<a.gates.length;i++) {
      const gate=a.gates[i];
      if(gate.result || a.progress<gate.metres)continue;
      const pass=Math.hypot(a.lateral-gate.offset,player.position.y+1-gate.point.y)<gate.radius;
      gate.result=pass?'hit':'miss';
      if(pass) {
        a.hits++;
        rumble?.pulse('ring');
        radio.chime(i+2);radio.chime(i+3,.105,.72);
      }
    }
    if(player.grounded || a.elapsed>44) {
      const landed=player.grounded && player.position.distanceToSquared(a.dest)<12**2;
      if(landed) {
        night.stamp('steam');
        if(a.hits===a.gates.length)night.stamp('cloud');
        radio.sound('sell');
        notice(`${byId[a.end.id].name} · ${a.hits}/5 ${t('steam rings','구름 고리')}`);
      } else notice(t('Flight ended · try again by either steamer','비행 종료 · 양쪽 출발지에서 다시 도전하세요'));
      reset();
    }
  }
  const center=new THREE.Vector3(), eye=new THREE.Vector3(), look=new THREE.Vector3();
  function frame(camera,dt) {
    const a=current;
    const s=clamp(a.progress/a.length,0,1);
    const ahead=clamp(s+.115,0,1);
    const slope=(altitude(a,ahead)-player.position.y)/(.115*a.length);
    a.slope=damp(a.slope,clamp(slope,-.76,.82),4.5,dt);
    center.copy(player.position).y+=1.45;
    eye.copy(a.dir).multiplyScalar(-7.5).setY(1.35-7.5*a.slope);
    const d=eye.length(),hit=world.raycast(center,eye.normalize(),d);
    camera.position.copy(center).addScaledVector(eye,hit?Math.max(.45,hit.distance-.2):d);
    look.copy(center).addScaledVector(a.dir,8).y+=8*a.slope+1.45;
    camera.up.set(0,1,0);camera.lookAt(look);camera.fov=62;camera.updateProjectionMatrix();
  }
  return {available,launch,beforeFixed,afterFixed,frame,reset,get active(){return current;},
    get near(){
      const pos=player.activePosition;
      return stops.find(s=>s.point.distanceToSquared(pos)<85**2)?.id || null;
    }};
}
