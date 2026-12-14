// A portable spring surface for native courier/PropWorld motion. It owns only
// its pad collider and contact evidence; deliveries, saves and geography are not
// read or changed. Root supplies the authored visual from the gear kit.
import * as THREE from 'three';
import { obbOverlap } from '../physics/shapes.js';

export const SPRING_TRAY_SIZE = Object.freeze([1.4, .18, 1]);
export const SPRING_TRAY_COURIER_SPEED = 9;
export const SPRING_TRAY_PROP_SPEED = 8.5;
const UP = new THREE.Vector3(0, 1, 0), IDENTITY = new THREE.Quaternion();
const SIZE = new THREE.Vector3(...SPRING_TRAY_SIZE), HALF = SIZE.clone().multiplyScalar(.5);
const MAX_SLOPE = Math.cos(12 * Math.PI / 180);

function positiveNormal(hit) {
  const normal = hit?.face?.normal?.clone?.() ?? hit?.normal?.clone?.() ?? UP.clone();
  if (normal.y < 0) normal.negate();
  return normal.normalize();
}

function radiusAlong(body, direction) {
  return Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(body.quaternion).dot(direction)) * body.half.x
    + Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(body.quaternion).dot(direction)) * body.half.y
    + Math.abs(new THREE.Vector3(0, 0, 1).applyQuaternion(body.quaternion).dot(direction)) * body.half.z;
}

export function createSpringTray({ world, player, physics, propWorld, handles = [], model = null,
  scene = null, onNotice = () => {} } = {}) {
  if (!world?.findGround || !world?.raycast || !player || !propWorld) throw new Error('Spring tray needs the native world, courier and prop solver');
  const group = new THREE.Group(); group.name = 'Spring Serving Tray'; group.visible = false;
  const visual = model?.clone?.(true) ?? new THREE.Group(); group.add(visual); scene?.add(group);
  const base = new THREE.Vector3(), normal = UP.clone(), rotation = new THREE.Quaternion(), inverse = new THREE.Quaternion();
  const ownedHandles = () => typeof handles === 'function' ? handles() : handles;
  const propContacts = new Map();
  let active = false, paused = false, disposed = false, collider = null, playerContact = null;
  let compression = 0, courierBounces = 0, propBounces = 0, lastReason = 'packed';

  const local = point => point.clone().sub(base).applyQuaternion(inverse);
  const inside = (point, margin = 0) => Math.abs(point.x) <= HALF.x + margin && Math.abs(point.z) <= HALF.z + margin;
  const bodyCenter = (position, quaternion, size = SIZE) => position.clone().add(new THREE.Vector3(0, size.y / 2, 0).applyQuaternion(quaternion));

  function isOccupied(point, quaternion, { protectCourier = true } = {}) {
    const center = bodyCenter(point, quaternion), half = HALF.clone().addScalar(.15);
    if (protectCourier && player.mode !== 'driving' && player.position) {
      const courierCenter = player.position.clone().addScaledVector(UP, .86);
      if (obbOverlap(center, quaternion, half, courierCenter, IDENTITY, new THREE.Vector3(.42, .86, .42))) return true;
    }
    if (physics?.position && physics.quaternion && physics.params?.collisionHalf) {
      const h = physics.params.collisionHalf;
      // Protect the whole parked truck's footprint, including its underbody.
      const truckCenter = physics.position.clone(); truckCenter.y = center.y;
      if (Math.abs(physics.position.y - point.y) < 4 && obbOverlap(center, quaternion, half,
        truckCenter, physics.quaternion, new THREE.Vector3(h.x + .2, 1, h.z + .2))) return true;
    }
    for (const body of propWorld.bodies.values()) {
      if (body.handle === collider || body.static) continue;
      if (obbOverlap(center, quaternion, half, body.position, body.quaternion, body.half)) return true;
    }
    return false;
  }

  function placement({ position = null, heading = player.heading } = {}) {
    if (paused || disposed || player.mode !== 'onFoot' || player.isStunting) return { ok: false, reason: 'onFoot' };
    if (active) return { ok: false, reason: 'deployed' };
    const point = position?.clone?.() ?? player.position.clone().add(new THREE.Vector3(Math.sin(heading) * 1.65, 0, Math.cos(heading) * 1.65));
    if (![point.x, point.y, point.z, heading].every(Number.isFinite)) return { ok: false, reason: 'unsupported' };
    if (player.position.distanceTo(point) > 3) return { ok: false, reason: 'reach' };
    const hit = world.findGround(point.x, point.z);
    if (!hit || Math.abs(hit.point.y - player.position.y) > .65) return { ok: false, reason: 'unsupported' };
    point.y = hit.point.y;
    const n = positiveNormal(hit);
    if (n.y < MAX_SLOPE) return { ok: false, reason: 'slope' };
    const forward = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading)).addScaledVector(n, -new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading)).dot(n)).normalize();
    const right = new THREE.Vector3().crossVectors(n, forward).normalize();
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, n, forward));
    const padRadius = Math.hypot(HALF.x, HALF.z);
    if (world.index?.nearest(point.x, point.z, true).distance < 6.5 + padRadius) return { ok: false, reason: 'road' };
    if ((world.entrances ?? []).some(site => Math.hypot(point.x - site.position[0], point.z - site.position[2]) < 3 + padRadius)) return { ok: false, reason: 'door' };
    const eye = player.position.clone().addScaledVector(UP, 1.05), aim = point.clone().addScaledVector(UP, .35).sub(eye), distance = aim.length();
    if (distance > .1 && world.raycast(eye, aim.divideScalar(distance), distance - .08)) return { ok: false, reason: 'blocked' };
    // All nine points must share the actual supporting plane. A centre-only
    // ray would allow a floating pad over a ledge or two unrelated surfaces.
    for (const x of [-HALF.x, 0, HALF.x]) for (const z of [-HALF.z, 0, HALF.z]) {
      const corner = new THREE.Vector3(x, 0, z).applyQuaternion(quaternion).add(point);
      const support = world.findGround(corner.x, corner.z);
      if (!support || Math.abs(support.point.y - corner.y) > .08 || positiveNormal(support).dot(n) < .98) return { ok: false, reason: 'edge' };
      const overhead = corner.clone().addScaledVector(UP, .25);
      if (world.raycast(overhead, UP, 2)) return { ok: false, reason: 'ceiling' };
    }
    if (isOccupied(point, quaternion)) return { ok: false, reason: 'occupied' };
    return { ok: true, reason: 'ready', point, quaternion, normal: n };
  }

  function clearEvidence() { playerContact = null; propContacts.clear(); compression = 0; }
  function deploy(options = {}) {
    const result = placement(options); lastReason = result.reason;
    if (!result.ok) return result;
    base.copy(result.point); normal.copy(result.normal); rotation.copy(result.quaternion); inverse.copy(rotation).invert();
    collider = propWorld.add({ position: base, quaternion: rotation, size: SIZE, static: true, restitution: 0, userData: 'gear/spring-tray' });
    group.position.copy(base); group.quaternion.copy(rotation); group.visible = true; active = true; clearEvidence();
    onNotice('Spring tray down. Step onto it or drop a crate on top.');
    return { ok: true, reason: 'deployed' };
  }

  function recall() {
    if (paused || disposed || !active) return { ok: false, reason: 'unavailable' };
    if (isOccupied(base, rotation)) return { ok: false, reason: 'occupied' };
    propWorld.remove(collider); collider = null; active = false; group.visible = false; clearEvidence(); lastReason = 'packed';
    onNotice('Spring tray folded.'); return { ok: true, reason: 'recalled' };
  }

  function launchSpeed(top, requested, gravity) {
    const hit = world.raycast(top, UP, requested * requested / (2 * gravity) + .2);
    if (!hit) return requested;
    // Unheld props have no ceiling solver, so bound the actual ballistic apex
    // below the static roof rather than hoping a render-only model stops it.
    const clearance = Math.max(0, hit.distance - .12);
    return Math.min(requested, Math.sqrt(2 * gravity * clearance) * .9);
  }

  function movedTooFar(previous, point, speed, dt) {
    return previous && point.distanceTo(previous.position) > Math.max(.75, (previous.speed + speed) * dt * 2 + .15);
  }

  function updateCourier(dt) {
    const point = player.position.clone(), p = local(point), speed = player.velocity.length();
    const previous = playerContact;
    const contact = { position: point, local: p, speed, armed: previous?.armed ?? true };
    playerContact = contact;
    if (player.mode !== 'onFoot' || player.isStunting) { contact.armed = true; return; }
    if (!previous || movedTooFar(previous, point, speed, dt)) { contact.armed = !inside(p, .2); return; }
    if (!inside(p, .18) || p.y > SIZE.y + .55) contact.armed = true;
    const entered = !inside(previous.local, .18) && inside(p, .18);
    const crossed = previous.local.y >= SIZE.y - .04 && p.y <= SIZE.y + .065;
    const supportedStep = entered && player.grounded && p.y >= -.08 && p.y <= SIZE.y + .12;
    if (!contact.armed || !inside(p, .18) || player.velocity.y > .7 || (!crossed && !supportedStep) || p.y < -.12) return;
    const lift = Math.max(0, SIZE.y - p.y) / normal.y;
    if (lift > .3) return;
    const top = point.clone(); top.y += lift + .008 + 1.75;
    const bounce = launchSpeed(top, SPRING_TRAY_COURIER_SPEED, 19.5);
    contact.armed = false;
    if (bounce < 3) { lastReason = 'ceiling'; return; }
    // Resolve the small real top-face penetration; this is collision response,
    // never a recovery warp or a catch of a courier passing below the pad.
    player.position.y += lift + .008;
    player.velocity.y = Math.max(player.velocity.y, bounce);
    player.grounded = false; player.coyote = 0; player.jumpBuffer = 0; player.state = 'jump';
    player.group?.position.copy(player.position);
    contact.position.copy(player.position); contact.local.copy(local(player.position));
    courierBounces++; compression = 1; lastReason = 'courier';
    onNotice('Boing! Hold your umbrella to glide.');
  }

  function updateProps(dt) {
    const live = new Set();
    for (const handle of ownedHandles() ?? []) {
      const body = propWorld.bodies.get(handle);
      if (!body || body.static || body.mass > 18) continue;
      live.add(handle);
      const p = local(body.position), previous = propContacts.get(handle);
      const bottom = p.y - radiusAlong(body, normal), speed = body.velocity.length();
      const contact = { position: body.position.clone(), local: p, bottom, speed, velocityY: body.velocity.y, armed: previous?.armed ?? true };
      propContacts.set(handle, contact);
      if (handle === propWorld.heldHandle || handle === player.heldProp) { contact.armed = true; continue; }
      if (!previous || movedTooFar(previous, body.position, speed, dt)
        || (!body.awake && speed < .01 && body.position.distanceTo(previous.position) > .25)) { contact.armed = !inside(p, .4); continue; }
      const extentX = radiusAlong(body, new THREE.Vector3(1, 0, 0).applyQuaternion(rotation));
      const extentZ = radiusAlong(body, new THREE.Vector3(0, 0, 1).applyQuaternion(rotation));
      const onPad = Math.abs(p.x) <= HALF.x + extentX - .04 && Math.abs(p.z) <= HALF.z + extentZ - .04;
      const wasOnPad = Math.abs(previous.local.x) <= HALF.x + extentX - .04 && Math.abs(previous.local.z) <= HALF.z + extentZ - .04;
      if (!onPad || bottom > SIZE.y + .5) contact.armed = true;
      const crossed = previous.bottom >= SIZE.y - .08 && bottom <= SIZE.y + .11;
      const entered = !wasOnPad && onPad && bottom >= -.1 && bottom <= SIZE.y + .11;
      if (!contact.armed || !onPad || (body.velocity.y > 1 && previous.velocityY >= 0) || bottom < -.25 || (!crossed && !entered)) continue;
      const top = body.position.clone(); top.y += radiusAlong(body, UP) + .035;
      const bounce = launchSpeed(top, SPRING_TRAY_PROP_SPEED, Math.abs(propWorld.gravity) || 9.81);
      contact.armed = false;
      if (bounce < 1) continue;
      propWorld.applyImpulse(handle, new THREE.Vector3(0, Math.max(0, bounce - body.velocity.y) * body.mass, 0));
      propBounces++; compression = 1; lastReason = 'prop';
    }
    for (const handle of propContacts.keys()) if (!live.has(handle)) propContacts.delete(handle);
  }

  function stepFixed(dt, { paused: nextPaused = paused } = {}) {
    paused = !!nextPaused;
    if (disposed || !active || !Number.isFinite(dt) || dt <= 0) return;
    if (paused) { playerContact = null; propContacts.clear(); return; }
    compression = Math.max(0, compression - dt * 5);
    updateCourier(dt); updateProps(dt);
    visual.scale.y = 1 - compression * .22;
  }

  function reset({ remove = false } = {}) {
    clearEvidence(); visual.scale.y = 1;
    if (remove && active) return recall();
    return { ok: true, reason: 'evidence-reset' };
  }

  return { group, visual, deploy, recall, placement, stepFixed, reset,
    get paused() { return paused; }, set paused(value) { paused = !!value; if (paused) clearEvidence(); },
    snapshot() { return { active, paused, position: active ? base.clone() : null, quaternion: rotation.clone(),
      compression, courierBounces, propBounces, lastReason, colliderHandle: collider }; },
    dispose() { if (disposed) return; if (collider != null) propWorld.remove(collider); collider = null; active = false; disposed = true; clearEvidence(); group.removeFromParent(); },
  };
}
