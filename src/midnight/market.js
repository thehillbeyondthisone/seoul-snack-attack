// Midnight's rolling supper. The truck, courier and road keep their original
// solvers. Dishes are dynamic, so none can enter the vehicle's bumper BVH.
import * as THREE from 'three';
import { PropWorld } from '../physics/prop-world.js';
import { createMarketMeshes, loadMarketMenu, marketLayout } from './market-menu.js';
import { marketEffects } from './market-effects.js';
import { createFermentation } from './market-kimchi.js';
import { marketShadows } from './market-shadows.js';
import { cheesePull } from './cheese.js';
import { createCheeseArt } from './cheese-art.js';

const TAP = 13, HOLD = 17, COMBO_SECONDS = 3, RELAY_RADIUS = 4.3;
const chargedAt=seconds=>seconds>=.5-1e-6;
const Y = new THREE.Vector3(0, 1, 0);

export async function createMarket({ world, scene, physics, player, manager, tiger, baseUrl = '', onEvent = () => {} }) {
  const menu = await loadMarketMenu(manager, baseUrl && !baseUrl.endsWith('/') ? baseUrl + '/' : baseUrl);
  const { homes, locations } = marketLayout(world, menu);
  const group = new THREE.Group();
  group.name = '심야 분식 · Midnight street food';
  scene.add(group);
  const sim = new PropWorld({ world, autoReturn: false, fullGroundContacts: true });
  const { x, y, z } = physics.params.collisionHalf;
  const truckSize = new THREE.Vector3(x, y, z);
  sim.setVehicle({ half: truckSize, mass: physics.params.mass });
  const delta = new THREE.Vector3(), axis = new THREE.Vector3();
  const origin = new THREE.Vector3(), forward = new THREE.Vector3(), left = new THREE.Vector3();
  const byHandle = new Map();
  const foods = homes.map(({ home, orientation, dish }, i) => {
    const { mass, size, kind } = dish;
    const handle = sim.add({ position: home, quaternion: orientation, mass, size, shape: 'cylinder',
      restitution: .48, friction: .54, userData: kind });
    const rest = new THREE.Vector3(0, size.y / 2, 0).applyQuaternion(orientation).add(home);
    const item = { handle, i, dish, rest, center: rest.clone(), velocity: new THREE.Vector3(),
      radius: size.length() / 2, touched: -Infinity, displaced: 0, tick: -1, cooldown: 0, drift: 0 };
    byHandle.set(handle, item);
    return item;
  });
  const dishes = createMarketMeshes(group, menu, foods);
  const shadows = marketShadows(group, world, foods);
  function draw(position) {
    dishes(position);
    shadows.update(position);
  }
  const fx = marketEffects(group);
  const strands=createCheeseArt(group);
  const fermentation = createFermentation(foods, sim, launch, onEvent);
  const stats = { best: 0, smashes: 0, chains: 0, flung: 0, recovered: 0 };
  const combo = new Set(), captured = [], echoes = [], active = [];
  const cheese=cheesePull({player,physics,active,forward,left,push,stick(p,count){
    p.touched=time;p.cooldown=time+.33;
    fx.burst(p.center,'#ffc841','bell');
    onEvent('cheese',{count,ko:p.dish.ko});
  }});
  const threaded=p=>cheese.links.includes(p);
  let waitForUp=false;
  function stringDish() {
    if(!held || tiger?.stage==='beg'||!cheese.start(captured))return false;
    cancel();
    return true;
  }
  let time = 0, tick = 0, until = 0, charge = 0, held = false, feast = false, disposed = false;
  const playerPosition = () => player.isDriving ? physics.position : player.position;
  function nearby(distance) {
    const pos = playerPosition();
    let count = 0;
    for (const p of foods) if (p.center.distanceToSquared(pos) < distance * distance) count++;
    return count;
  }
  function snapshot() {
    return { ...stats, total: foods.length, nearby: nearby((held ? HOLD : TAP) * (feast ? 2 : 1)),
      charge, charged:chargedAt(charge), held, gathered: captured.length, combo: combo.size, awake: sim.awakeCount, pops: fermentation.pops,
      cheese:cheese.links.length,stretch:cheese.stretch };
  }
  function sync() {
    sim.forEachMoved(handle => {
      const p = byHandle.get(handle);
      sim.getRenderMatrix(handle, p.matrix);
      p.velocity.copy(p.center);
      p.center.set(0, p.dish.size.y / 2, 0).applyMatrix4(p.matrix);
      if (p.tick === tick - 1 && tick > 0) p.velocity.sub(p.center).multiplyScalar(-1 / stepTime).clampLength(0, 40);
      else p.velocity.set(0, 0, 0);
      p.tick = tick;
    });
  }
  function push(p, dv) {
    sim.applyImpulse(p.handle, dv.multiplyScalar(p.dish.mass));
  }
  function spin(p, direction, speed) {
    const { size, mass } = p.dish;
    const inertia = mass * (3 * (.5 * size.x) ** 2 + size.y ** 2) / 12;
    axis.crossVectors(Y, direction).setY(p.i % 2 ? -.34 : .34).normalize();
    sim.applyAngularImpulse(p.handle, axis.multiplyScalar(inertia * speed));
  }
  // One dish can lift a whole table. Each pulse starts where that dish was
  // struck, travels one short hop, and cannot score the same piece twice.
  function launch(p, source, direction) {
    if (source !== 'bell') p.drift=0;
    p.touched = time;
    p.cooldown = time + .62;
    const first = !combo.has(p);
    if (first) {
      combo.add(p);
      until = time + COMBO_SECONDS;
      stats.best = Math.max(stats.best, combo.size);
      if (!p.dish.jar) echoes.push({ center: p.center.clone(), due: time + .115 });
    }
    const { kind, ko, color } = p.dish;
    if (source === 'pop') {
      stats.chains++;
      push(p, delta.copy(direction).multiplyScalar(4).setY(11 + (p.i % 4)));
      spin(p, direction, 6);
    } else if (source === 'bell') {
      stats.flung++;
    } else {
      const relay = source === 'chain';
      const lift = relay ? 8.7 : source === 'truck' ? 10.5 : 7.4;
      push(p, delta.copy(direction).multiplyScalar(relay ? 4 : 2).setY(lift));
      spin(p, direction, 6.5);
      if (relay) stats.chains++; else stats.smashes++;
      onEvent(relay ? 'chain' : 'smash', { kind, ko, source, combo: combo.size });
    }
    if (p.dish.jar && source !== 'pop') fermentation.start(p, source, time, combo.size);
    fx.burst(p.center, color, source);
    return combo.size;
  }
  sim.onImpact = (handle, impulse) => {
    const p = byHandle.get(handle);
    if (impulse < p.dish.mass * .64 || !player.isDriving || physics.speedKmh < 4
      || p.due || p.cooldown > time || captured.includes(p) || threaded(p)) return;
    launch(p, 'truck', forward);
  };
  function kick() {
    // Cache only close candidates. The native contact solver owns the actual
    // hit, momentum exchange and .18 second per-body contact cooldown.
    const candidates = [];
    for (const p of active) {
      if (p.due || p.cooldown > time || captured.includes(p) || p.center.distanceToSquared(player.position) > 10) continue;
      candidates.push([p, sim.getPose(p.handle).speed]);
    }
    if (!sim.contactCharacter(player.position, player.velocity, .42, stepTime)) return;
    for (const [p, speed] of candidates) {
      if (Math.abs(sim.getPose(p.handle).speed - speed) > .1) launch(p, 'foot', forward);
    }
  }
  function relay() {
    // Wake sleeping dishes just before a fast airborne strike so the native
    // pair solver sees both participants, even far from the truck.
    for (const a of active) {
      if (!combo.has(a) || time - a.touched > 2.8 || a.velocity.lengthSq() < 16 || captured.includes(a) || threaded(a)) continue;
      for (const b of active) {
        if (a === b || b.due || combo.has(b) || captured.includes(b) || threaded(b)) continue;
        const reach = (a.dish.size.x + b.dish.size.x) / 2 + .2;
        delta.subVectors(b.center, a.center);
        if (delta.lengthSq() < reach * reach && delta.dot(a.velocity) > 0) {
          launch(b, 'chain', delta.setY(0).normalize().clone());
        }
      }
    }
    while (echoes.length && echoes[0].due <= time) {
      const { center } = echoes.shift();
      for (const p of active) {
        if (combo.has(p) || captured.includes(p) || p.due || p.cooldown > time) continue;
        const d = delta.subVectors(p.center, center).length();
        if (d > RELAY_RADIUS || d < .01 || world.raycast(center, delta.divideScalar(d), d - .05)) continue;
        launch(p, 'chain', delta.setY(0).normalize().clone());
      }
    }
  }
  function cancel() {
    tiger?.cancel();
    held = false;
    charge = 0;
    captured.length = 0;
    fx.cancel();
  }
  function wind(dt) {
    held = true;
    charge = Math.min(1, charge + dt);
    if (charge < .12) return;
    const radius = HOLD * (feast ? 2 : 1);
    for (const p of active) {
      if (p.due || captured.length >= 12 || captured.includes(p) || p.center.distanceToSquared(origin) > radius * radius) continue;
      if (p.dish.jar && captured.some(q => q.dish.jar)) continue;
      captured.push(p);
      p.drift=0;
      spin(p, forward, 2.1);
    }
    // A vertical carousel ahead of the truck keeps flying suppers out of the
    // chase camera. Velocity feedback, gravity compensation and a capped pull
    // let the orbit lag behind turns, bounce off walls and fall away at speed.
    const driving = player.isDriving, lead = driving ? 6.6 : 4.7;
    if(feast)tiger?.wind(dt,origin,forward,captured);
    const motion = driving ? physics.velocity : player.velocity;
    for (let i = captured.length - 1; i >= 0; i--) {
      const p = captured[i];
      if (p.center.distanceToSquared(origin) > 39 ** 2) { captured.splice(i, 1); continue; }
      if(tiger?.stage==='beg') {
        // Part the hanging plates like curtains so the tiger's face and
        // its timing cue are readable from either side of the windscreen.
        const side=i%2?-1:1;
        const a=time*1.35+Math.floor(i/2)*2*Math.PI/Math.ceil((captured.length-i%2)/2);
        delta.copy(origin).addScaledVector(forward,lead+Math.cos(a)*2.65)
          .addScaledVector(left,side*((driving?6.2:5.2)+Math.cos(a)*1.1));
        delta.y+=(driving?2.3:2.1)+Math.sin(a)*2.35;
      }else{
        const a = time * 1.8 + i * Math.PI * 2 / captured.length;
        delta.copy(origin).addScaledVector(forward, lead + Math.sin(a) * 1.65)
          .addScaledVector(left, Math.cos(a) * (driving ? 5.5 : 4.5));
        delta.y += (driving ? 3.8 : 3.25) + Math.sin(a) * 2.7;
      }
      delta.sub(p.center).multiplyScalar(6.7).clampLength(0, 23).add(motion).sub(p.velocity);
      delta.multiplyScalar(11).addScaledVector(Y, 9.81).clampLength(0, 110);
      push(p, delta.multiplyScalar(dt));
      p.touched = time;
    }
  }
  // Change velocity through bounded impulses, so obstacles and food pairs
  // can interrupt the arc. A new throw takes over from the old cassette.
  function drift(p,dt) {
    if (p.style==='tide') {
      push(p,delta.set(0,8*dt,0));
    } else if (p.style==='spin') {
      const angle=dt*p.spinRate;
      const dv=delta.copy(p.velocity).setY(0).applyAxisAngle(Y,angle);
      dv.x-=p.velocity.x;dv.z-=p.velocity.z;
      push(p,dv.clampLength(0,dt*80));
    }
  }
  function release(style,train=false) {
    const charged = chargedAt(charge), radius = (charged ? HOLD : TAP) * (feast ? 2 : 1);
    let count = 0;
    // Let the nearest jar (or the one in the carousel) be the soloist. The
    // rest swell in place, then pop one by one as the pressure travels.
    const serving=!train && charged && tiger?.release();
    active.sort((a, b) => Number(captured.includes(b)) - Number(captured.includes(a))
      || a.center.distanceToSquared(origin) - b.center.distanceToSquared(origin));
    for (const p of active) {
      if (p.due || train && !threaded(p)) continue;
      if (p.center.distanceToSquared(origin) > radius * radius && !captured.includes(p)) continue;
      if (time - p.touched < .25 && !captured.includes(p)) continue;
      const out = p.center.clone().sub(origin).setY(0);
      if (out.lengthSq() < .01) out.copy(forward);
      out.normalize();
      if (charged) out.multiplyScalar(.31).add(forward).normalize();
      if(train) {
        // Unspool to one side instead of slinging the plates through the cab.
        const i=cheese.links.indexOf(p);
        out.copy(forward).addScaledVector(left,cheese.side*(.34+.16*i)).normalize();
      }
      let lift = (9 + charge * 4.5) * (feast ? 1.48 : 1);
      let speed = charged ? 16 + 4 * charge : 8.5;
      p.drift=0;
      if (charged) {
        p.style=style;
        p.spinRate=3.75*(p.i%2?-1:1);
        if (style==='tide') {speed*=.35;lift*=.78;p.drift=time+2.6;}
        if (style==='spin') {speed*=.87;lift*=.78;p.drift=time+1.66;}
        if (style==='rush') {speed*=1.56;lift*=.26;out.lerp(forward,.8).normalize();}
      }
      if(train) {speed+=8*cheese.stretch;lift+=3;}
      delta.copy(out).multiplyScalar(speed).setY(lift + p.i % 3);
      if (player.isDriving && charged) delta.addScaledVector(physics.velocity, .46);
      if(serving)tiger.serve(p,delta,style,time);
      push(p, delta.sub(p.velocity).clampLength(0, 37));
      spin(p, out, (6 + charge * 4) * (feast ? 1.7 : 1));
      launch(p, 'bell', out);
      count++;
    }
    const details = { count, charged, combo: combo.size, style:charged?style:null };
    if(train)cheese.clear();
    cancel();
    fx.wave(origin, radius, charged, feast);
    onEvent('bell', details);
  }
  // The shared prop solver already tests all eight corners against the ground.
  // Deflect the leading edge of fast dishes from walls too, without introducing
  // private copies of the hill's static geometry or mutating a rigid body.
  function guardWalls(p, dt) {
    const speed = p.velocity.length();
    if (speed < 1) return;
    const ray = delta.copy(p.velocity).divideScalar(speed);
    const hit = world.raycast(p.center, ray, p.dish.size.x * .44 + dt * speed);
    if (!hit || Math.abs(hit.face.normal.y) > .75) return;
    const n = hit.face.normal;
    push(p, delta.copy(n).multiplyScalar(-1.5 * p.velocity.dot(n)).clampLength(0, 35));
  }
  function occupied(center, radius) {
    if (center.distanceToSquared(physics.position) < (radius + truckSize.length() + .35) ** 2) return true;
    return !player.isDriving && delta.copy(player.position).addScaledVector(Y, .85)
      .distanceToSquared(center) < (radius + 1.25) ** 2;
  }
  function restore(p) {
    if (occupied(p.rest, p.radius) || occupied(p.center, p.radius) || captured.includes(p) || threaded(p)) return false;
    sim.resetHandles([p.handle]);
    p.tick = -1;
    p.displaced = 0;
    p.cooldown = 0;
    p.drift = 0;
    p.touched = -Infinity;
    return true;
  }
  function tidy() {
    for (const p of foods) {
      if (p.center.distanceToSquared(p.rest) < .09) { p.displaced = 0; continue; }
      if (!p.displaced) p.displaced = time;
      if (time - p.touched < 4 || time - p.displaced < 4) continue;
      const away = p.center.distanceToSquared(playerPosition()) > 40 ** 2;
      const door = world.entrances.some(e => Math.hypot(p.center.x - e.position[0], p.center.z - e.position[2]) < 4);
      const settled = p.tick !== tick || p.velocity.lengthSq() < 1;
      if (away || p.center.y < world.killY || (settled && (door || time - p.displaced > 12))) {
        if (restore(p)) stats.recovered++;
      }
    }
  }
  function reset() {
    if (disposed) return;
    tiger?.reset();
    cheese.clear();
    waitForUp=false;
    cancel();
    fx.reset();
    combo.clear();
    echoes.length = 0;
    for (const p of foods) restore(p);
    sync();
    fermentation.reset();
    draw(playerPosition());
  }
  let stepTime = 0;
  const busLocal=new THREE.Vector3(),busSide=new THREE.Vector3();
  function wake(bus){
    // Only a passenger stirs the market. Spread the wake outside the roof
    // seat so the view stays clear. A wake never earns a driving stamp or
    // changes the score. Once the bus is gone the usual tidy rules apply.
    if(bus.phase!=='ride' || bus.speed<1)return;
    busSide.set(1,0,0).applyQuaternion(bus.quaternion);
    const nose=bus.pose.forward;
    for(const p of active){
      if(p.due || time<p.cooldown || captured.includes(p) || threaded(p))continue;
      busLocal.subVectors(p.center,bus.position);
      if(busLocal.lengthSq()>48)continue;
      const ahead=busLocal.dot(nose),across=busLocal.dot(busSide),r=p.dish.size.x*.5;
      if(ahead<.7 || ahead>3.35+r || Math.abs(across)>1.39+r || busLocal.y< -1.5 || busLocal.y>2.8)continue;
      const rate=THREE.MathUtils.clamp(bus.speed*.093,.54,1);
      const side=Math.sign(across)||1;
      delta.copy(busSide).multiplyScalar(side*10*rate).addScaledVector(nose,bus.speed*.36);
      push(p,delta.setY(6.7*rate).sub(p.velocity).clampLength(0,15));
      spin(p,busSide,side*4.6);
      p.touched=time;p.cooldown=time+1.15;
      fx.burst(p.center,'#91ffed','bell');
    }
  }
  function fixed(dt, pressed, power = false, style = 'house', bus=null) {
    if (disposed || !Number.isFinite(dt) || dt <= 0) return;
    time += dt;
    stepTime = dt;
    tick++;
    if (time >= until) combo.clear();
    feast = power;
    origin.copy(playerPosition());
    if (player.isDriving) forward.set(0, 0, 1).applyQuaternion(physics.quaternion).setY(0).normalize();
    else {
      origin.y += .85;
      forward.set(Math.sin(player.heading), 0, Math.cos(player.heading));
    }
    left.crossVectors(Y, forward);
    sim.setVehiclePose(physics.position, physics.quaternion, physics.velocity, physics.angularVelocity);
    sim.setActivityCentres(player.isDriving ? [physics.position] : [physics.position, player.position]);
    active.length = 0;
    for (const p of foods) {
      if (p.center.distanceToSquared(origin) < 44 ** 2) active.push(p);
      if (p.tick === tick - 1) {
        if (p.drift>time) drift(p,dt);
        guardWalls(p, dt);
      }
    }
    cheese.step(dt,time);
    if(!pressed)waitForUp=false;
    if(cheese.links.length){
      // The first key-up leaves the tow line attached. A fresh ring
      // spends the stored pull using the current cassette's throw style.
      if(!pressed)cheese.arm();
      else if(!cheese.held){
        captured.push(...cheese.links);
        charge=.82+cheese.stretch*.18;
        release(style,true);
        waitForUp=true;
      }
    }else if(pressed && !waitForUp)wind(dt);else if(held)release(style);
    if(bus?.active)wake(bus);
    else if (player.mode === 'onFoot') kick();
    fermentation.fixed(time, origin);
    relay();
    sim.step(dt);
    sim.applyVanReaction(physics);
    sync();
    tiger?.step(dt,push,biteBurst);
    if (tick % 24 === 0) tidy();
  }
  function biteBurst(point,color){fx.burst(point,color,'bell');}
  function update(dt, reduced = false) {
    if (disposed) return;
    draw(playerPosition());
    strands.update(dt,cheese.points,reduced);
    fx.update(dt, origin, charge, captured, feast, reduced);
    fermentation.update(time, reduced);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    group.removeFromParent();
    sim.onImpact = null;
    for (const p of foods) sim.remove(p.handle);
    shadows.dispose();
    strands.dispose();
    fx.dispose();
    group.traverse(o => {
      if (!o.isInstancedMesh) return;
      o.dispose(); o.geometry.dispose(); o.material.dispose();
    });
  }
  sync();
  draw(world.spawn.position);
  return { fixed, update, reset, cancel, snapshot, locations, dispose, group, stringDish, cheese };
}
