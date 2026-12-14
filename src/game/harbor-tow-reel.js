// A bounded native winch for the Mokpo toy crate. The line only applies
// impulses; PropWorld and the courier/truck solvers still own all movement.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const ATTACH_RANGE = 7;
const MAX_LENGTH = 16;
const MIN_LENGTH = 1.25;
const REEL_SPEED = 1.8;
const SPRING = 70;
const DAMPING = 14;
const MAX_ACCELERATION = 24;
const BLOCK_GRACE = .2;
const ROPE_SEGMENTS = 20;

export function createHarborTowReel({ world, player, physics, propWorld, handles, model = null, onNotice = () => {} }) {
  if (!world?.raycast || !player || !physics || !propWorld?.applyImpulse) throw new Error('Tow reel requires native world, courier, truck and prop physics');
  const owned = new Set((handles ?? []).map(item => typeof item === 'object' ? item.handle : item));
  const group = new THREE.Group(); group.name = 'Harbor Tow Reel · native tether';
  const positions = new Float32Array((ROPE_SEGMENTS + 1) * 3);
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({ color: '#d4ba87' });
  const rope = new THREE.Line(geometry, material); rope.name = 'Tow line'; rope.frustumCulled = false; rope.visible = false; group.add(rope);
  if (model) group.add(model);
  let tether = null, reeling = false, paused = false, disposed = false, equipped = true, lastReason = 'ready';
  let attachments = 0, transfers = 0, breaks = 0, released = 0;

  const bodyFor = handle => {
    const body = propWorld.bodies.get(handle);
    return owned.has(handle) && body && !body.static && body.mass > 0 && body.mass <= 18 ? body : null;
  };
  function hitchPoint() {
    const half = physics.params?.collisionHalf ?? { x: .9, y: .9, z: 2 };
    // The pocha collision box includes its tall roof sign and is not a bumper
    // height reference. Keep the hitch just below the native centre of mass.
    return new THREE.Vector3(0, -Math.min(.3, half.y * .2), -half.z - .25).applyQuaternion(physics.quaternion).add(physics.position);
  }
  function handPoint() {
    return player.position.clone().add(new THREE.Vector3(Math.sin(player.heading) * .48, 1.05, Math.cos(player.heading) * .48));
  }
  function anchorPoint() { return tether?.source === 'truck' ? hitchPoint() : handPoint(); }
  function nearHitch() {
    return player.mode === 'onFoot' && !player.isStunting && player.position.clone().addScaledVector(UP, .8).distanceTo(hitchPoint()) <= 2.6;
  }
  function clearStaticLine(from, to, margin = .18) {
    const direction = to.clone().sub(from), distance = direction.length();
    return distance < .1 || !world.raycast(from, direction.divideScalar(distance), Math.max(0, distance - margin));
  }
  function crossesTruck(from, to) {
    const h = physics.params?.collisionHalf;
    if (!h || !physics.position || !physics.quaternion) return false;
    const inverse = physics.quaternion.clone().invert();
    const start = from.clone().sub(physics.position).applyQuaternion(inverse);
    const end = to.clone().sub(physics.position).applyQuaternion(inverse), direction = end.sub(start), distance = direction.length();
    if (distance < .05) return false;
    const box = new THREE.Box3(new THREE.Vector3(-h.x, -h.y, -h.z), new THREE.Vector3(h.x, h.y, h.z));
    const hit = new THREE.Ray(start, direction.divideScalar(distance)).intersectBox(box, new THREE.Vector3());
    return !!hit && hit.distanceTo(start) < distance - .15;
  }
  function clearLine(from, to) { return clearStaticLine(from, to) && !crossesTruck(from, to); }
  function candidate() {
    if (disposed || paused || player.mode !== 'onFoot' || player.isStunting || player.heldProp != null) return null;
    const eye = handPoint(), forward = new THREE.Vector3(Math.sin(player.heading), 0, Math.cos(player.heading));
    let nearest = null;
    for (const handle of owned) {
      const body = bodyFor(handle); if (!body || propWorld.heldHandle === handle) continue;
      const toward = body.position.clone().sub(eye), distance = toward.length();
      if (distance < .2 || distance > ATTACH_RANGE || (nearest && distance >= nearest.distance)) continue;
      const flat = toward.clone().setY(0); if (flat.lengthSq() > .02 && flat.normalize().dot(forward) < .35) continue;
      if (!clearLine(eye, body.position)) continue;
      nearest = { handle, distance, point: body.position.clone() };
    }
    return nearest;
  }
  function release(reason = 'released', notify = false) {
    if (!tether) { reeling = false; return false; }
    if (reason === 'blocked' || reason === 'stretched') breaks++; else released++;
    tether = null; reeling = false; rope.visible = false; lastReason = reason;
    if (notify) onNotice(reason === 'blocked' ? 'The tow line caught an obstacle and released.'
      : reason === 'stretched' ? 'The line reached its limit and released.'
      : reason === 'entry' ? 'Clip the line to the rear truck hitch before driving.'
      : 'Tow line released.');
    updateVisual(); return true;
  }
  function action() {
    if (paused || disposed || player.mode !== 'onFoot' || player.isStunting) return false;
    if (!tether) {
      const target = candidate();
      if (!target) { onNotice('Face a loose crate within reach of the tow reel.'); return false; }
      const body = bodyFor(target.handle), anchor = handPoint();
      tether = { handle: target.handle, source: 'courier', length: Math.max(MIN_LENGTH, target.distance + .1),
        blockedFor: 0, tension: 0, lastBody: body.position.clone(), lastAnchor: anchor, lastTruck: physics.position.clone(), lastSpeed: body.velocity.length() };
      attachments++; lastReason = 'attached';
      onNotice('Line attached. Hold to reel, or clip it to the truck’s rear hitch.'); updateVisual(); return true;
    }
    if (tether.source === 'courier' && nearHitch()) {
      const body = bodyFor(tether.handle), hitch = hitchPoint();
      if (!body || hitch.distanceTo(body.position) > MAX_LENGTH || !clearLine(hitch, body.position)) {
        onNotice('Move the crate behind the truck so the hitch line is clear.'); return false;
      }
      tether.source = 'truck'; tether.length = Math.max(MIN_LENGTH, Math.min(MAX_LENGTH, hitch.distanceTo(body.position) + .15));
      tether.lastAnchor.copy(hitch); tether.lastTruck.copy(physics.position); transfers++; lastReason = 'truck';
      onNotice('Clipped to the rear hitch. You can drive and tow the crate.'); updateVisual(); return true;
    }
    // An already attached press begins reeling through setReeling; it never
    // grabs a second crate or silently changes the connected endpoint.
    return true;
  }
  function anchorVelocity(anchor) {
    if (tether.source !== 'truck') return player.velocity?.clone() ?? new THREE.Vector3();
    return physics.velocity.clone().add((physics.angularVelocity ?? new THREE.Vector3()).clone().cross(anchor.clone().sub(physics.position)));
  }
  function applyReaction(impulse, anchor, dt) {
    if (tether.source === 'courier') {
      if (player.velocity) player.velocity.addScaledVector(impulse, -1 / 75);
      return;
    }
    const mass = Math.max(100, physics.params?.mass ?? 1400), reaction = impulse.clone().negate();
    physics.velocity.add(reaction.clone().divideScalar(mass).clampLength(0, 3 * dt));
    if (!physics.angularVelocity || !physics.inertia) return;
    const inverse = physics.quaternion.clone().invert();
    const angular = anchor.clone().sub(physics.position).cross(reaction).applyQuaternion(inverse);
    angular.set(angular.x / Math.max(1, physics.inertia.x), angular.y / Math.max(1, physics.inertia.y), angular.z / Math.max(1, physics.inertia.z));
    physics.angularVelocity.add(angular.applyQuaternion(physics.quaternion).clampLength(0, .6 * dt));
  }
  function guardWallMotion(body, dt, blocked) {
    const direction = body.velocity.clone().setY(0), speed = direction.length();
    if (speed < .01) return;
    direction.divideScalar(speed);
    const radius = body.half.length(), reach = radius + speed * (blocked ? BLOCK_GRACE + .12 : dt) + .04;
    // The small native toy world owns ground/proxy contacts. These motion rays
    // add only a conservative wall-normal contact for its actively towed body,
    // so releasing an occluded line cannot leave winch momentum crossing a wall.
    for (const height of [0, body.half.y * .75, -body.half.y * .75]) {
      const origin = body.position.clone().addScaledVector(UP, height), hit = world.raycast(origin, direction, reach);
      if (!hit?.face?.normal || Math.abs(hit.face.normal.y) > .55) continue;
      const normal = hit.face.normal.clone().setY(0).normalize();
      if (normal.dot(direction) > 0) normal.negate();
      const inward = body.velocity.dot(normal);
      // A world contact impulse is distinct from winch motor acceleration. It
      // removes only motion into the wall, preserving spring lift and sliding.
      if (inward < 0) propWorld.applyImpulse(body.handle, normal.multiplyScalar(-inward * body.mass));
      return;
    }
  }
  function stepFixed(dt, { paused: nextPaused = paused } = {}) {
    paused = !!nextPaused;
    if (disposed || paused || !Number.isFinite(dt) || dt <= 0 || !tether) return;
    const body = bodyFor(tether.handle);
    if (!body || player.heldProp === tether.handle || propWorld.heldHandle === tether.handle) { release('grabbed'); return; }
    if (tether.source === 'courier' && player.mode !== 'onFoot') { release('entry', true); return; }
    const anchor = anchorPoint();
    const warpLimit = Math.max(.9, tether.lastSpeed * dt * 4 + .4);
    const truckWarpLimit = Math.max(3, (physics.velocity?.length() ?? 0) * dt * 4 + 1);
    if (body.position.distanceTo(tether.lastBody) > warpLimit || anchor.distanceTo(tether.lastAnchor) > 2
      || (tether.source === 'truck' && physics.position.distanceTo(tether.lastTruck) > truckWarpLimit)) { release('recovery'); return; }
    const delta = anchor.clone().sub(body.position), distance = delta.length();
    if (!Number.isFinite(distance) || distance > MAX_LENGTH) { release('stretched', true); return; }
    const clear = clearLine(anchor, body.position);
    tether.blockedFor = clear ? 0 : tether.blockedFor + dt;
    guardWallMotion(body, dt, !clear);
    if (tether.blockedFor > BLOCK_GRACE) { release('blocked', true); return; }
    // Do not apply even one pulling impulse through a newly blocked line.
    if (clear && reeling) tether.length = Math.max(MIN_LENGTH, tether.length - REEL_SPEED * dt);
    tether.tension = 0;
    if (clear && distance > tether.length && distance > .01) {
      const direction = delta.divideScalar(distance);
      const separating = anchorVelocity(anchor).sub(body.velocity).dot(direction);
      const force = Math.min(body.mass * MAX_ACCELERATION, Math.max(0, (distance - tether.length) * SPRING + separating * DAMPING));
      const impulse = direction.multiplyScalar(Math.min(force * dt, body.mass * .22));
      tether.tension = force; propWorld.applyImpulse(tether.handle, impulse); applyReaction(impulse, anchor, dt);
      guardWallMotion(body, dt, false);
    }
    tether.lastBody.copy(body.position); tether.lastAnchor.copy(anchor); tether.lastTruck.copy(physics.position); tether.lastSpeed = body.velocity.length();
    updateVisual();
  }
  function updateVisual() {
    if (disposed) return;
    const anchor = tether ? anchorPoint() : handPoint();
    if (model) {
      model.visible = !!tether || (equipped && player.mode === 'onFoot'); model.position.copy(anchor);
      if (tether?.source === 'truck') model.quaternion.copy(physics.quaternion); else model.rotation.set(0, player.heading, 0);
    }
    const body = tether && bodyFor(tether.handle); rope.visible = !!body;
    if (!body) return;
    const end = body.position, distance = anchor.distanceTo(end), sag = Math.min(.55, Math.max(0, tether.length - distance) * .3 + .025);
    for (let i = 0; i <= ROPE_SEGMENTS; i++) {
      const t = i / ROPE_SEGMENTS, point = anchor.clone().lerp(end, t); point.y -= Math.sin(Math.PI * t) * sag;
      positions[i * 3] = point.x; positions[i * 3 + 1] = point.y; positions[i * 3 + 2] = point.z;
    }
    geometry.attributes.position.needsUpdate = true;
    material.color.set(tether.blockedFor > 0 ? '#e4a085' : tether.tension > 1 ? '#f7d484' : '#d4ba87');
  }
  // Reset ownership is local to this native prop world. Intercept its public
  // rerack calls so even a tiny/no-distance reset immediately frees the line.
  const previousResetHandles = propWorld.resetHandles, previousResetAll = propWorld.resetAll;
  const resetHandles = function (list) { if (tether && list.includes(tether.handle)) release('reset'); return previousResetHandles.call(this, list); };
  const resetAll = function (...args) { release('reset'); return previousResetAll.apply(this, args); };
  propWorld.resetHandles = resetHandles; propWorld.resetAll = resetAll;
  const api = { group, rope, model, candidate, action, stepFixed, updateVisual, release,
    setReeling(value) { reeling = !!value && !paused && equipped && !!tether; },
    setEquipped(value) { equipped = !!value; if (!equipped) reeling = false; updateVisual(); },
    reset() { return release('recovery'); },
    get paused() { return paused; }, set paused(value) { paused = !!value; if (paused) reeling = false; },
    snapshot() {
      const body = tether && bodyFor(tether.handle), target = tether ? null : candidate();
      return { attached: !!body, source: tether?.source ?? null, handle: tether?.handle ?? null,
        length: tether?.length ?? 0, distance: body ? anchorPoint().distanceTo(body.position) : null,
        tension: tether?.tension ?? 0, reeling: !!body && reeling && !paused, blocked: (tether?.blockedFor ?? 0) > 0,
        nearHitch: !!body && tether.source === 'courier' && nearHitch(), hitch: hitchPoint(), candidate: target,
        action: body ? (tether.source === 'courier' && nearHitch() ? 'Clip line to rear hitch' : 'Hold to reel') : target ? 'Attach tow line' : 'Face a loose crate',
        attachments, transfers, breaks, released, reason: lastReason, paused };
    },
    dispose() {
      if (disposed) return; release('disposed'); disposed = true;
      if (propWorld.resetHandles === resetHandles) propWorld.resetHandles = previousResetHandles;
      if (propWorld.resetAll === resetAll) propWorld.resetAll = previousResetAll;
      group.removeFromParent(); if (model) model.removeFromParent(); geometry.dispose(); material.dispose();
    },
  };
  updateVisual(); return api;
}
