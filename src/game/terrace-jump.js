// Session-only observations of the native truck. This module never writes a
// vehicle pose, applies an impulse, drives controls, or accesses storage.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);
const RIGHT = new THREE.Vector3(1, 0, 0);
const clamp = THREE.MathUtils.clamp;
const round = (n, digits = 2) => +n.toFixed(digits);
const copy = value => value == null ? null : JSON.parse(JSON.stringify(value));
const vector = value => value?.isVector3 ? value.clone() : new THREE.Vector3(...value);
const RUNNING = new Set(['approach', 'ramp', 'airborne', 'landing', 'braking']);

export const TERRACE_JUMP_RULES = Object.freeze({
  targetSpeedKmh: [35, 45], minLaunchSpeedKmh: 20, minApproachM: 8,
  minAirSeconds: .12, settleSeconds: .35, stopSeconds: .55, stopSpeedKmh: 2,
  maxLandingTiltDeg: 32, maxLandingLateralMps: 3.5, maxRunTiltDeg: 48,
  crashSeverityMps: 2, maxSampleDt: .1,
});

/** Layout contract: frame(position) -> {station,cross}; forward is +station.
 * runway:{start,end,width}, ramp:{start,end,width}, landing:{start,end},
 * braking:{start,end}. Station is metres from the runway's south end.
 * update/step are called AFTER native vehicle stepping, ideally at 120 Hz. */
export class TerraceJump {
  constructor({ layout, onEvent = null }) {
    if (!layout || typeof layout.frame !== 'function') throw new Error('Terrace jump needs a measured coordinate frame');
    this.layout = layout;
    this.forward = vector(layout.forward).setY(0).normalize();
    if (this.forward.lengthSq() < .9) throw new Error('Terrace jump needs a horizontal forward axis');
    this.cross = layout.landward ? vector(layout.landward).setY(0).normalize()
      : new THREE.Vector3(this.forward.z, 0, -this.forward.x);
    for (const key of ['runway', 'ramp', 'landing', 'braking']) {
      const span = layout[key];
      if (!span || !Number.isFinite(span.start) || !Number.isFinite(span.end) || span.end <= span.start) throw new Error(`Invalid terrace ${key} span`);
    }
    if (!(layout.runway.width > 0 && layout.ramp.width > 0)) throw new Error('Terrace jump needs actual runway and ramp widths');
    this.onEvent = onEvent;
    this.events = [];
    this.eventSerial = 0;
    this.attempts = 0; this.completed = 0; this.busted = 0; this.best = null;
    this.result = null; this.attempt = null; this.previous = null;
    this.state = 'ready'; this.message = 'Line up on the straight · aim for 35–45 km/h';
    this.context = { active: false, paused: false, deliveryActive: false, driving: true };
    this.pendingCrash = 0;
    this.rearmReady = true;
  }

  _event(type, detail = {}) {
    const event = { type, serial: ++this.eventSerial, ...detail };
    this.events.push(event); if (this.events.length > 32) this.events.shift();
    this.onEvent?.(event); return event;
  }

  consumeEvents() { return this.events.splice(0); }

  resetAvailability(context = this.context) {
    if (!context.active) return { ok: false, reason: 'inactive' };
    if (context.paused) return { ok: false, reason: 'paused' };
    if (context.deliveryActive) return { ok: false, reason: 'delivery' };
    if (context.driving === false) return { ok: false, reason: 'onFoot' };
    return { ok: true, reason: 'ready' };
  }

  // Root owns the actual safe review spawn. Call this only when that spawn is
  // accepted; a retry clears evidence so a warp cannot count as a jump.
  resetReview(context = this.context) {
    const available = this.resetAvailability(context); if (!available.ok) return available;
    this.context = { ...this.context, ...context };
    this.attempt = null; this.result = null; this.previous = null; this.pendingCrash = 0;
    this.rearmReady = true;
    this.state = 'ready'; this.message = 'Fresh run · aim for 35–45 km/h';
    this._event('retry'); return { ok: true, reason: 'reset' };
  }

  notifyCrash(severity) {
    if (Number.isFinite(severity)) this.pendingCrash = Math.max(this.pendingCrash, severity);
  }

  _cancel(reason) {
    if (RUNNING.has(this.state)) {
      this._event('cancelled', { reason });
      this.message = 'Run cancelled · line up for a fresh approach';
      this.rearmReady = false;
    }
    this.attempt = null; this.previous = null; this.pendingCrash = 0;
    this.state = 'ready';
  }

  _bust(reason, message) {
    if (!RUNNING.has(this.state)) return;
    this.busted++;
    this.result = { ok: false, reason, message, attempt: this.attempts,
      metrics: this._metrics(), score: 0 };
    this.state = 'busted'; this.message = message;
    this.rearmReady = false;
    this._event('busted', copy(this.result));
  }

  _metrics() {
    const a = this.attempt;
    return a ? { launchSpeedKmh: round(a.launchSpeedKmh ?? 0), airSeconds: round(a.airSeconds, 3),
      flightDistanceM: round(a.flightDistanceM ?? 0), landingStationM: a.landingStation == null ? null : round(a.landingStation),
      landingCrossM: a.landingCross == null ? null : round(a.landingCross),
      landingTiltDeg: a.landingTilt == null ? null : round(a.landingTilt),
      landingLateralMps: a.landingLateral == null ? null : round(a.landingLateral),
      stopStationM: a.stopStation == null ? null : round(a.stopStation),
      stoppingDistanceM: a.stopStation == null || a.landingStation == null ? null : round(a.stopStation - a.landingStation),
      targetSpeed: !!a.targetSpeed } : null;
  }

  _sample(physics) {
    if (!physics?.position || !physics.quaternion || !physics.velocity) return null;
    const position = physics.position.clone(), local = this.layout.frame(position);
    const components = [position.x, position.y, position.z, local.station, local.cross,
      physics.velocity.x, physics.velocity.y, physics.velocity.z, physics.groundedWheels,
      physics.quaternion.x, physics.quaternion.y, physics.quaternion.z, physics.quaternion.w];
    if (!components.every(Number.isFinite)) return null;
    const forward = FORWARD.clone().applyQuaternion(physics.quaternion);
    const right = RIGHT.clone().applyQuaternion(physics.quaternion);
    const up = UP.clone().applyQuaternion(physics.quaternion);
    const half = physics.params?.collisionHalf;
    const halfX = Number.isFinite(half?.x) ? half.x : 1.1;
    const halfY = Number.isFinite(half?.y) ? half.y : .9;
    const halfZ = Number.isFinite(half?.z) ? half.z : 2.8;
    return { position, station: local.station, cross: local.cross,
      contacts: Math.max(0, physics.groundedWheels), speed: Math.hypot(physics.velocity.x, physics.velocity.z),
      forwardSpeed: physics.velocity.dot(this.forward), lateralSpeed: Math.abs(physics.velocity.dot(this.cross)),
      alignment: forward.dot(this.forward), tilt: THREE.MathUtils.radToDeg(Math.acos(clamp(up.y, -1, 1))),
      crossHalf: Math.abs(right.dot(this.cross)) * halfX + Math.abs(up.dot(this.cross)) * halfY + Math.abs(forward.dot(this.cross)) * halfZ };
  }

  _canArm(p) {
    return p.contacts >= 2 && p.forwardSpeed > 1 && p.alignment > .8 && p.tilt < 18
      && p.station >= this.layout.runway.start - 2 && p.station <= this.layout.ramp.start - 12
      && Math.abs(p.cross) + p.crossHalf <= this.layout.ramp.width / 2;
  }

  _arm(p) {
    this.attempts++; this.result = null;
    this.attempt = { approachStation: p.station, rampGrounded: 0, airSeconds: 0,
      launchSpeedKmh: 0, flightDistanceM: 0, settle: 0, stopped: 0 };
    this.state = 'approach'; this.message = 'Hold the line · 35–45 km/h at the ramp';
    this._event('approach', { attempt: this.attempts });
  }

  _complete(p) {
    const a = this.attempt; a.stopStation = p.station;
    const control = clamp(1 - a.landingTilt / 40 - a.landingLateral / 8 - Math.abs(a.landingCross) / this.layout.runway.width, 0, 1);
    const breakdown = { cleanLanding: 100, air: Math.round(Math.min(200, a.airSeconds * 160)),
      distance: Math.round(Math.min(200, a.flightDistanceM * 12)), targetSpeed: a.targetSpeed ? 100 : 0,
      control: Math.round(control * 100), stoppedInRunout: 100 };
    const score = Object.values(breakdown).reduce((sum, value) => sum + value, 0);
    const personalBest = !this.best || score > this.best.score;
    this.completed++;
    this.result = { ok: true, score, breakdown, metrics: this._metrics(), attempt: this.attempts, personalBest,
      airtime: round(a.airSeconds, 3), landingDistance: round(a.flightDistanceM), stopDistance: round(a.stopStation - a.landingStation),
      message: a.landingTilt < 12 && a.landingLateral < 1.2 && Math.abs(a.landingCross) < 1.5 ? 'BUTTER LANDING' : 'LANDED AND STOPPED' };
    if (personalBest) this.best = copy(this.result);
    this.state = 'result'; this.message = `${this.result.message}${personalBest ? ' · SESSION BEST' : ''}`;
    this.rearmReady = false;
    this._event('result', copy(this.result));
  }

  step(dt, physics, context = {}) {
    this.context = { active: false, paused: false, deliveryActive: false, driving: true, ...context };
    // A pause freezes existing evidence. A delivery/world change invalidates
    // it; resuming never stitches together portions of two different drives.
    if (!this.context.active || this.context.deliveryActive || this.context.driving === false) {
      this._cancel(!this.context.active ? 'inactive' : this.context.deliveryActive ? 'delivery' : 'onFoot');
      return;
    }
    if (this.context.paused || !Number.isFinite(dt) || dt <= 0) return;
    const p = this._sample(physics);
    if (!p || dt > TERRACE_JUMP_RULES.maxSampleDt) { this._bust('sample-gap', 'Run interrupted · line up again'); this.previous = null; return; }
    const previous = this.previous; this.previous = p;
    const crash = this.pendingCrash; this.pendingCrash = 0;
    if (previous && p.position.distanceTo(previous.position) > Math.max(3, (previous.speed + p.speed) * dt * 1.5 + 1)) {
      this._bust('repositioned', 'Run interrupted by a reset · line up again'); return;
    }
    if (!RUNNING.has(this.state)) {
      // A failed early approach must remain visible. Re-enter from the start
      // or service lane, rather than silently restarting at the crash point.
      if (!this.rearmReady && (p.station <= this.layout.runway.start + 4 && p.contacts >= 2
        || Math.abs(p.cross) > this.layout.runway.width / 2 + 1)) this.rearmReady = true;
      if (!this.rearmReady) return;
      if (this._canArm(p)) this._arm(p);
      return;
    }
    if (crash >= TERRACE_JUMP_RULES.crashSeverityMps || context.crashed) { this._bust('crash', 'BUSTED · truck impact'); return; }
    if (Math.abs(p.cross) + p.crossHalf > this.layout.runway.width / 2) { this._bust('off-lane', 'BUSTED · outside the clear runway'); return; }
    if (p.tilt > TERRACE_JUMP_RULES.maxRunTiltDeg) { this._bust('rollover', 'BUSTED · truck tipped too far'); return; }
    if (p.station > this.layout.braking.end + .15) { this._bust('runout', 'BUSTED · passed the stopping line'); return; }
    if (p.forwardSpeed < -1 || (previous && p.station < previous.station - .15)) { this._bust('reversed', 'Run reset · use a fresh forward approach'); return; }
    const a = this.attempt;
    if (this.state === 'approach') {
      if (p.station >= this.layout.ramp.start - 1) {
        if (p.station - a.approachStation < TERRACE_JUMP_RULES.minApproachM || p.contacts < 2) {
          this._bust('approach', 'BUSTED · approach the ramp on your wheels'); return;
        }
        if (Math.abs(p.cross) + p.crossHalf > this.layout.ramp.width / 2 || p.alignment < .8) {
          this._bust('missed-ramp', 'BUSTED · missed the ramp'); return;
        }
        this.state = 'ramp'; this.message = 'Ramp · keep it straight'; this._event('ramp');
      }
    }
    if (this.state === 'ramp') {
      if (Math.abs(p.cross) + p.crossHalf > this.layout.ramp.width / 2 || p.alignment < .75) {
        this._bust('missed-ramp', 'BUSTED · left the ramp'); return;
      }
      if (p.contacts >= 1 && p.station >= this.layout.ramp.start) a.rampGrounded += dt;
      if (p.contacts === 0) {
        if (!previous || previous.contacts < 1 || a.rampGrounded < 2 / 120
          || p.station < this.layout.ramp.end - 1.5 || p.station > this.layout.ramp.end + 3.5
          || p.speed * 3.6 < TERRACE_JUMP_RULES.minLaunchSpeedKmh) {
          this._bust('launch', 'BUSTED · no clean launch from the lip'); return;
        }
        a.launch = p.position.clone(); a.launchStation = p.station;
        a.launchSpeedKmh = p.speed * 3.6;
        a.targetSpeed = a.launchSpeedKmh >= TERRACE_JUMP_RULES.targetSpeedKmh[0] && a.launchSpeedKmh <= TERRACE_JUMP_RULES.targetSpeedKmh[1];
        a.airSeconds = dt;
        this.state = 'airborne'; this.message = 'AIRBORNE'; this._event('launch', { speedKmh: round(a.launchSpeedKmh), targetSpeed: a.targetSpeed });
      } else if (p.station > this.layout.ramp.end + 4) {
        this._bust('no-air', 'BUSTED · no airborne launch'); return;
      }
      return;
    }
    if (this.state === 'airborne') {
      if (p.contacts === 0) { a.airSeconds += dt; return; }
      if (a.airSeconds < TERRACE_JUMP_RULES.minAirSeconds) { this._bust('no-air', 'BUSTED · no sustained airtime'); return; }
      a.landingStation = p.station; a.landingCross = p.cross;
      a.landingTilt = p.tilt; a.landingLateral = p.lateralSpeed;
      a.flightDistanceM = Math.hypot(p.position.x - a.launch.x, p.position.z - a.launch.z);
      if (p.station < this.layout.landing.start || p.station > this.layout.landing.end
        || p.tilt > TERRACE_JUMP_RULES.maxLandingTiltDeg || p.lateralSpeed > TERRACE_JUMP_RULES.maxLandingLateralMps || p.alignment < .65) {
        this._bust('landing', 'BUSTED · missed a controlled landing'); return;
      }
      this.state = 'landing'; this.message = 'WHEELS DOWN · settle, then brake';
      this._event('landing', this._metrics());
    }
    if (this.state === 'landing' || this.state === 'braking') {
      const controlled = p.contacts >= 3 && p.tilt < 18 && p.lateralSpeed < 1.8 && p.alignment > .8;
      if (this.state === 'landing') {
        a.settle = controlled ? a.settle + dt : 0;
        if (a.settle >= TERRACE_JUMP_RULES.settleSeconds) {
          this.state = 'braking'; this.message = 'BRAKE · stop past the landing zone'; this._event('settled');
        }
      }
      if (this.state === 'braking') {
        a.stopped = controlled && p.station >= this.layout.braking.start && p.speed * 3.6 < TERRACE_JUMP_RULES.stopSpeedKmh ? a.stopped + dt : 0;
        if (a.stopped >= TERRACE_JUMP_RULES.stopSeconds) this._complete(p);
      }
    }
  }

  update(...args) { return this.step(...args); }

  snapshot() {
    const availability = this.resetAvailability();
    return { title: 'Terrace Jump', state: this.state, message: this.message, attempts: this.attempts, completed: this.completed,
      busted: this.busted, metrics: this._metrics(), result: copy(this.result), best: copy(this.best),
      retryReady: availability.ok, retryReason: availability.reason,
      targetSpeedKmh: [...TERRACE_JUMP_RULES.targetSpeedKmh], eventSerial: this.eventSerial };
  }
}
