// One session-only valley job. Shop positions come from the same authored
// entrance records as collision; the regular Orders/save loop is never loaded.
import * as THREE from 'three';
import { SNACK_STREET_RESTAURANTS } from './data/restaurants.js';
import { stuntPayout } from './stunt-scoring.js';
import { FoodDisplay } from './food-display.js';
import { keepLevelDamage, keepLevelVehicleSample } from './keep-level-food.js';

export const VALLEY_INTERACTION_REACH = 2;
export const VALLEY_DELIVERY_SECONDS = 480;
export const VALLEY_JOB = Object.freeze({
  pickupEntranceId: 'river-market/patchwork-pocha',
  dropoffEntranceId: 'hill-village/moon-hotteok',
});

function checkTiming(timing) {
  if (timing !== 'timed' && timing !== 'relaxed') throw new Error('Delivery timing must be timed or relaxed');
  return timing;
}

/** The same courier/door eligibility as Snack Street: on foot, 2 m, clear LOS. */
export function valleyInteraction(world, player, point) {
  const position = player?.isDriving ? player.activePosition : player?.position;
  const distance = position && point ? position.distanceTo(point) : Infinity;
  if (!point) return { allowed: false, distance, reason: 'inactive' };
  if (player?.mode !== 'onFoot') return { allowed: false, distance, reason: 'vehicle' };
  if (player.isStunting) return { allowed: false, distance, reason: 'recover' };
  if (distance > VALLEY_INTERACTION_REACH) return { allowed: false, distance, reason: 'distance' };
  const from = position.clone().add(new THREE.Vector3(0, 1.1, 0));
  const direction = point.clone().add(new THREE.Vector3(0, 1.1, 0)).sub(from);
  if (distance < .01) return { allowed: true, distance, reason: 'ready' };
  const hit = world.raycast(from, direction.divideScalar(distance), distance - .05);
  return { allowed: !hit, distance, reason: hit ? 'blocked' : 'ready' };
}

function bindShop(world, entranceId) {
  const entrance = world.entrances.find(site => site.id === entranceId);
  if (!entrance) throw new Error(`Valley delivery requires entrance ${entranceId}`);
  const restaurant = SNACK_STREET_RESTAURANTS.find(shop => shop.id === entrance.asset);
  if (!restaurant) throw new Error(`Valley delivery requires menu for ${entrance.asset}`);
  return { ...restaurant, entranceId, districtId: entrance.districtId,
    point: new THREE.Vector3(...entrance.position), front: new THREE.Vector3(...entrance.front) };
}

/** Shortest road direction plus access from both doors; never straight-line distance. */
export function valleyDeliveryRoute(world, from, to) {
  const points = world.index.points;
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths[i] = lengths[i - 1] + points[i].distanceTo(points[i - 1]);
  const a = world.index.nearest(from.x, from.z, true), b = world.index.nearest(to.x, to.z, true);
  const at = q => lengths[q.index] + (lengths[q.index + 1] - lengths[q.index]) * q.t;
  const total = lengths.at(-1), forward = (at(b) - at(a) + total) % total;
  const reverse = total - forward;
  const direction = forward <= reverse ? 1 : -1;
  return { distance: Math.min(forward, reverse) + a.distance + b.distance,
    roadDistance: Math.min(forward, reverse), forwardDistance: forward, reverseDistance: reverse,
    direction, pickupIndex: a.index, dropoffIndex: b.index };
}

export class ValleyDelivery {
  constructor({ world, player, onEvent = null, duration = VALLEY_DELIVERY_SECONDS, job = VALLEY_JOB, timing = 'timed', dishId = null }) {
    if (!Number.isFinite(duration) || duration <= 0) throw new Error('Valley delivery duration must be positive');
    this.timing = checkTiming(timing);
    this.world = world;
    this.player = player;
    this.pickup = bindShop(world, job.pickupEntranceId);
    this.dropoff = bindShop(world, job.dropoffEntranceId);
    this.route = valleyDeliveryRoute(world, this.pickup.point, this.dropoff.point);
    this.listeners = new Set(onEvent ? [onEvent] : []);
    this.duration = duration;
    this.paused = false;
    this.order = { rest: this.pickup, dish: this.pickup.dishes[0],
      dropoff: this.dropoff.point, dropoffAnchor: { nameKo: this.dropoff.nameKo, nameEn: this.dropoff.nameEn },
      route: this.route, dist: this.route.distance, timerMax: duration,
      payout: Math.round(this.pickup.dishes[0].price + this.pickup.dishes[0].tip[0] + this.route.distance * 2) };
    this.restart({ dishId });
  }

  get active() { return this.state === 'toPickup' || this.state === 'delivering'; }
  get target() { return this.state === 'toPickup' ? this.pickup.point : this.state === 'delivering' ? this.dropoff.point : null; }
  get site() { return this.state === 'toPickup' ? this.pickup : this.state === 'delivering' ? this.dropoff : null; }

  subscribe(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  _emit(type) { for (const listener of this.listeners) listener({ type, delivery: this, snapshot: this.snapshot() }); }

  /** A fresh attempt always returns to collection, including a new timed run. */
  restart({ timing = this.timing, dishId = null } = {}) {
    // Validate the entire new choice before touching a carried order.
    const checkedTiming = checkTiming(timing);
    const dish = dishId == null ? this.pickup.dishes[0] : this.pickup.dishes.find(item => item.id === dishId);
    if (!dish) throw new Error(`Unknown pickup dish: ${dishId}`);
    this.timing = checkedTiming;
    this.order.dish = dish;
    this.order.payout = Math.round(dish.price + dish.tip[0] + this.route.distance * 2);
    this.timedResultEligible = this.timing === 'timed';
    this.state = 'toPickup';
    this.elapsed = 0;
    this.order.timer = this.timedResultEligible ? this.duration : null;
    this.order.timerMax = this.timedResultEligible ? this.duration : null;
    this.result = null;
    this.quality = 100;
    this.spillMeter = 0;
    this.tiltedSeconds = 0;
    this.airborneSeconds = 0;
    this.foodSample = { tiltRadians: 0, bodyTiltRadians: 0, airSeconds: 0, gradeCompensated: false };
    this.foodStatus = 'steady';
    this._emit('restart');
  }

  freePlay() {
    this.state = 'freePlay';
    this.timedResultEligible = false;
    this._emit('freePlay');
  }

  /** Drop the deadline without replacing food, destination or collection state.
   * Elapsed timed evidence is retained internally, but hidden from relaxed HUDs
   * and results. Timing can only return through a fresh collection attempt. */
  continueRelaxed() {
    if (!this.active || this.timing !== 'timed') return false;
    this.timing = 'relaxed';
    this.timedResultEligible = false;
    this.order.timer = null;
    this.order.timerMax = null;
    this._emit('timingChanged');
    return true;
  }

  /** Manual button interactions use the same eligibility as keyboard/controller. */
  interact() {
    if (this.paused || !this.active || !valleyInteraction(this.world, this.player, this.target).allowed) return false;
    if (this.state === 'toPickup') {
      this.state = 'delivering';
      this.elapsed = 0;
      this.order.timer = this.timedResultEligible ? this.duration : null;
      this._emit('collected');
    } else {
      const timed = this.timedResultEligible;
      const payout = stuntPayout(this.order.payout, timed ? this.order.timer : 0, this.duration, new Set());
      this.result = { ...payout, timing: this.timing, timedResultEligible: timed,
        elapsed: timed ? this.elapsed : null, lateBy: timed ? Math.max(0, this.elapsed - this.duration) : null,
        distance: this.route.distance, dish: this.order.dish.nameEn, destination: this.dropoff.nameEn,
        condition: this.order.dish.type === 'level' ? this.quality / 100 : null,
        qualityLost: this.order.dish.type === 'level' ? 100 - this.quality : null,
        spillMeter: this.order.dish.type === 'level' ? this.spillMeter : null,
        tiltedSeconds: this.tiltedSeconds, airborneSeconds: this.airborneSeconds };
      this.state = 'result';
      this._emit('delivered');
    }
    return true;
  }

  update(dt, input = null) {
    if (this.paused || !this.active) return;
    if (this.state === 'delivering' && this.timedResultEligible && Number.isFinite(dt) && dt > 0) {
      this.elapsed += dt;
      this.order.timer = Math.max(0, this.duration - this.elapsed);
    }
    // Only consume E/X at an eligible door, so one edge cannot collect AND
    // deliver across fixed-step subframes or be confused with F/B vehicle use.
    if (valleyInteraction(this.world, this.player, this.target).allowed && input?.pressed('accept')) this.interact();
  }

  /** Call once after each fixed native vehicle step, never from render update.
   * The open tray only reacts while the collected food is aboard a driven
   * truck. Walking and elapsed time alone do not damage it. */
  stepFood(dt, physics = this.player?.phys) {
    if (this.paused || this.state !== 'delivering' || this.order.dish.type !== 'level'
      || this.player.mode !== 'driving' || !Number.isFinite(dt) || dt <= 0 || !physics) return null;
    this.foodSample = keepLevelVehicleSample(physics, { compensateGroundGrade: true });
    const damage = keepLevelDamage(dt, this.foodSample);
    this.foodStatus = damage.status;
    this.quality = Math.max(0, this.quality - damage.qualityLoss);
    this.spillMeter = Math.min(100, this.spillMeter + damage.spillGain);
    if (damage.tilted) this.tiltedSeconds += dt;
    if (damage.airborne) this.airborneSeconds += dt;
    return damage;
  }

  snapshot() {
    const eligibility = valleyInteraction(this.world, this.player, this.target);
    return { state: this.state, active: this.active, target: this.target, site: this.site,
      canInteract: eligibility.allowed, distance: eligibility.distance, reason: eligibility.reason,
      action: this.state === 'toPickup' ? 'Collect order' : this.state === 'delivering' ? 'Deliver order' : null,
      timing: this.timing, timedResultEligible: this.timedResultEligible,
      seconds: this.timing === 'timed' ? this.order.timer : null,
      totalSeconds: this.timing === 'timed' ? this.duration : null,
      elapsed: this.timing === 'timed' ? this.elapsed : null,
      result: this.result, route: this.route, dish: this.order.dish,
      condition: this.order.dish.type === 'level' ? this.quality / 100 : null,
      foodStatus: this.order.dish.type !== 'level' ? null : this.state === 'toPickup' ? 'awaitingPickup'
        : this.state === 'result' ? 'delivered' : this.state === 'freePlay' ? null : this.paused ? 'paused'
        : this.player.mode !== 'driving' ? 'onFoot' : this.foodStatus,
      tiltDegrees: this.order.dish.type === 'level' ? this.foodSample.tiltRadians * 180 / Math.PI : null,
      bodyTiltDegrees: this.order.dish.type === 'level' ? this.foodSample.bodyTiltRadians * 180 / Math.PI : null,
      gradeCompensated: this.order.dish.type === 'level' ? this.foodSample.gradeCompensated : false,
      airSeconds: this.order.dish.type === 'level' ? this.foodSample.airSeconds : null };
  }
}

/** Reuses the game's food catalog/display; root owns prompts, HUD and pause. */
export function createValleyDeliveryVisuals({ scene, delivery, compact = false }) {
  const marker = new THREE.Group();
  marker.name = 'Valley delivery · authored shop door';
  marker.visible = delivery.active;
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.68, 1.85, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ff537c', side: THREE.DoubleSide, transparent: true, opacity: .7, depthWrite: false }));
  ring.position.y = .065;
  if (compact) ring.scale.setScalar(.45);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, 5.2, 8),
    new THREE.MeshBasicMaterial({ color: '#ff537c', transparent: true, opacity: .65, depthWrite: false }));
  beacon.position.y = 2.6;
  beacon.visible = !compact;
  marker.add(ring, beacon);
  scene.add(marker);
  const food = new FoodDisplay(marker, scene);
  const handleEvent = ({ type }) => {
    if (type === 'restart') { food.root.rotation.x = food.root.rotation.z = 0; food.setOrder(delivery.order); }
    else if (type === 'delivered' || type === 'freePlay') food.clear();
  };
  const unsubscribe = delivery.subscribe(handleEvent);
  if (delivery.active) food.setOrder(delivery.order);
  function update(dt) {
    marker.visible = delivery.active;
    if (delivery.target) marker.position.copy(delivery.target);
    const color = delivery.state === 'toPickup' ? '#ff537c' : '#45e4cd';
    ring.material.color.set(color);
    beacon.material.color.set(color);
    food.update(dt, delivery.player?.phys?.meshPosition);
    if (delivery.order.dish.type === 'level') food.root.rotation.x = food.root.rotation.z = 0;
    if (delivery.state === 'delivering') {
      if (delivery.player?.isDriving) {
        food.followVehicle(delivery.player.phys.meshPosition);
        if (delivery.order.dish.type === 'level') food.root.quaternion.copy(delivery.player.phys.quaternion);
      }
      else if (delivery.player?.group) food.followCourier(delivery.player.group);
    }
  }
  return { marker, food, update,
    dispose() { unsubscribe(); food.clear(); food.root.removeFromParent(); marker.removeFromParent(); ring.geometry.dispose(); ring.material.dispose(); beacon.geometry.dispose(); beacon.material.dispose(); } };
}
