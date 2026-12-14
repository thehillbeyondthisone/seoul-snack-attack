import * as THREE from 'three';
import { SINGERS, Circuit, byId } from './night.js';
import { t } from './language.js';
import { sticker } from './characters.js';
import { foodTemplate, foodModelsForOrder } from '../game/food-display.js';
import { createMilkUnion } from './milk-union.js';
import { ghostCircuit } from './ghost.js';

export const SINGER_RADIUS = 24;
export const stationPoints = world => SINGERS.map(s =>
  world.index.points[Math.round(s.station * (world.index.points.length - 1))].clone());
const up = new THREE.Vector3(0,1,0);

// The chase camera passes through the billboard just after a ring. Fade
// before it fills the windshield. Use view depth, not distance to the truck,
// so high chase, cab, reversed and postcard views agree on apparent size.
const inView=new THREE.Vector3();
export function singerFade(renderer,scene,camera) {
  const depth=-inView.setFromMatrixPosition(this.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z;
  const size=this.scale.y*camera.projectionMatrix.elements[5];
  this.material.opacity=THREE.MathUtils.smoothstep(depth,1.15*size,1.88*size);
}

// The supper bell can wake a singer from the truck or on foot. Index each
// singer along the mapped circuit so there are three on either way uphill.
export async function createNeighborhood(runtime) {
  const {world,scene,night,player,radio,festival,notice,camera,truck}=runtime;
  const circuit = new Circuit();
  const loader = new THREE.TextureLoader();
  const group = new THREE.Group();
  scene.add(group);
  const anchors = stationPoints(world);
  const singers = await Promise.all(SINGERS.map(async (s,i) => {
    const textures = await Promise.all([false,true].map(async active => {
      const tex = await loader.loadAsync('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sticker(s.id,active)));
      tex.colorSpace = THREE.SRGBColorSpace; return tex;
    }));
    const face = new THREE.Sprite(new THREE.SpriteMaterial({map:textures[0], toneMapped:false, depthWrite:false}));
    face.onBeforeRender=singerFade;
    const point = anchors[i];
    face.position.copy(point); face.name = s.name;
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.36,3.47,56).rotateX(-Math.PI/2),
      new THREE.MeshBasicMaterial({color:s.color,side:THREE.DoubleSide,transparent:true,opacity:.75,depthWrite:false}));
    const ground = world.findGround(point.x,point.z);
    if (ground) {
      const normal = ground.face.normal.clone(); if (normal.y<0) normal.negate();
      ring.quaternion.setFromUnitVectors(up, normal);
    }
    ring.position.copy(point).y += .085;
    group.add(ring,face);
    return {...s,point,face,ring,textures,index:i,
      get name(){return byId[s.id].name;}, get line(){return byId[s.id].reward;}};
  }));
  const bottle = await foodTemplate(foodModelsForOrder({dish:{models:['banana-milk']}})[0]);
  const flock = createMilkUnion({group, bottle, world, camera, truck});
  const ghost=ghostCircuit(runtime,singers,circuit);
  let time = 0, nearest = null, lastGate = -1, following = true, gather = 0;
  function ring() {
    const p = player.activePosition;
    const s = singers.find(s => p.distanceTo(s.point) < SINGER_RADIUS);
    if (!s) return;
    if (!night.stamp(s.id)) {
      if (s.id === 'milk') {
        following = !following;
        notice(following ? t('The union returns to work.', '우유 노조, 업무 복귀!')
          : t('The milk union is on break.', '우유 노조는 지금 휴식 중이에요.'));
      } else notice(s.line);
    }
    [0,2,3].forEach((n,i) => radio.chime((s.index+n)%8,i*.16));
    festival.burst(s.face.position,.9);
  }
  function update(dt,{beat,energy},cockpit) {
    time += dt;
    const pos = player.activePosition;
    nearest = null;
    let gate = -1;
    const small = night.preferences.reduced;
    for (const s of singers) {
      const distance = pos.distanceTo(s.point), met = night.has(s.id);
      if (distance < SINGER_RADIUS) nearest = s;
      if (distance < 12) gate = s.index;
      const {face,ring} = s;
      face.visible = ring.visible = distance < 175;
      if (!face.visible) continue;
      const singing = met && (small || Math.sin(time*7)>-.2 || beat>.5);
      face.material.map = s.textures[+singing];
      face.material.rotation = small ? 0 : Math.sin(time*2.5+s.index)*(.09+energy*.13);
      const pulse = small ? 0 : Math.sin(time*3)*.22 + beat*.32;
      face.scale.setScalar((met ? 3.35 : 4) + pulse);
      face.position.y = s.point.y + 5.7 + pulse;
      ring.material.color.set(met ? '#78ffe9' : s.color);
      ring.material.opacity = .61 + pulse*.4;
    }
    const {lap,comparing}=ghost.step(dt,gate);
    if (lap) {
      night.record('lap',lap); night.stamp('lap');
      if(!comparing)notice(t(`Full circuit · ${lap.toFixed(2)} s`, `한 바퀴 완주 · ${lap.toFixed(2)}초`));
    }
    if (gate !== -1 && lastGate !== gate) {
      radio.chime(gate,0,.68);
      if (!comparing && circuit.gates >= 3) notice(t(`Night circuit · ${circuit.gates}/6 · ${circuit.seconds.toFixed(1)} s`,
        `야간 일주 · ${circuit.gates}/6 · ${circuit.seconds.toFixed(1)}초`));
    }
    lastGate = gate;
    gather = Math.max(0,gather-dt);
    const show = following && night.has('milk') && !cockpit;
    flock(dt,player.playerPose,{time,beat,energy,small,gather,show});
  }
  return {singers, circuit, ghost, update, get near() {return nearest;}, ring() { ring(); gather=1; }};
}

// A short-lived physical impulse. Native wheel and capsule contacts own the
// flight, ceiling and landing. Never snap to a scripted position or orientation.
export class PopJump {
  constructor({player, physics, world, night}) {
    Object.assign(this,{player,physics,world,night});
    this.reset();
  }
  reset() { this.cooldown = 0; this.flight = null; this.bonus=null; }
  get ready() {
    const a=this.bonus;
    return !!a && this.night.rabbit && a.time>.15 && this.player.isDriving===a.driving &&
      (a.driving ? !this.physics.groundedWheels : this.player.mode==='onFoot' && !this.player.grounded && !this.player.isStunting);
  }
  launch() {
    const {night,player,physics:p,world} = this;
    if (!night.unlocked) return t('Earn two stamps to unlock the pop jump.', '도장 두 개를 모으면 뻥튀기 점프를 쓸 수 있어요.');
    const extra=this.ready;
    if (!extra && this.cooldown>0) return t('Still puffing up…', '아직 뜸 들이는 중…');
    if (!extra && (player.isDriving ? p.groundedWheels<2 : !player.grounded || player.isStunting || player.mode !== 'onFoot'))
      return t('Jump from solid ground.', '땅에 닿은 상태에서 점프하세요.');
    const from = player.activePosition;
    if (world.raycast(from.clone().addScaledVector(up,1.2),up,8)) return t('Find a patch of open sky.', '머리 위가 탁 트인 곳으로 가세요.');
    if (extra) {
      // One second impulse per grounded pop. It restores ascent without
      // doubling an already positive speed or disturbing lateral momentum.
      const v=player.isDriving?p.velocity:player.velocity;
      v.y=Math.max(v.y,player.isDriving?11.5:16);
      this.bonus=null;
      this.cooldown=1.8;
      return null;
    }
    if(night.rabbit)this.bonus={time:0,driving:player.isDriving};
    this.cooldown = night.has('star') ? 1.8 : 4.5;
    if (player.isDriving) {
      p.velocity.y = Math.max(p.velocity.y, night.has('star') ? 10.4 : 7.9);
      this.flight = 0;
    } else {
      player.velocity.y = night.has('star') ? 15.2 : 12;
      player.grounded = false;
      player.jumpBuffer = player.coyote = 0;
    }
    return null;
  }
  fixed(dt) {
    this.cooldown = Math.max(0,this.cooldown-dt);
    if(this.bonus) {
      const a=this.bonus;
      a.time+=dt;
      const landed=a.driving?this.physics.groundedWheels>0:this.player.grounded;
      if(this.player.isDriving!==a.driving || a.time>3 || (a.time>.15 && landed) || this.player.isStunting)this.bonus=null;
    }
    if (this.flight == null) return;
    if (!this.player.isDriving || this.flight > 6) { this.flight=null; return; }
    const p = this.physics;
    if (p.groundedWheels === 0) this.flight += dt;
    else if (p.groundedWheels>=2 && this.flight>.2) {
      if (up.dot(up.clone().applyQuaternion(p.quaternion)) > .7) {
        this.night.record('airtime',this.flight); this.night.stamp('leap');
      }
      this.flight=null;
    }
  }
}
