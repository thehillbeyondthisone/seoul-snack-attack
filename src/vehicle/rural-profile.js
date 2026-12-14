// Far Cry 5 is the user's feel reference, not a source of physics constants.
// This is our own loaded utility-truck tune, isolated to the geodata study.
import { DEFAULT_PARAMS } from './physics.js';
import { STUNT_POCHA_PARAMS } from './stunt-profile.js';

export const RURAL_POCHA_PARAMS = Object.freeze({
  mass: 2050,
  inertiaScale: 1.5,
  engineForce: 12500,
  maxSpeed: 32,
  brakeForce: 27000,
  handbrakeForce: 22000,
  gripDry: 1.04,
  gripWet: .80,
  tireStiffness: 10.5,
  steerLockLow: .62,
  steerLockHigh: .16,
  steerSpeedRef: 31,
  steerResponse: 5.2,
  suspensionRest: .30,
  suspensionTravel: .38,
  springK: 33000,
  damperC: 4300,
  antiRollFront: 3000,
  antiRollRear: 2100,
  comHeight: -1.48,
  rollInfluence: .56,
  rollInfluenceAtMax: .68,
  rollInfluenceSpeedStart: .55,
  uprightTorque: 5500,
  angularDamping: 1.35,
  downforce: 3,
  surfaceResponseEnabled: true,
});

export function studyPochaParams(def, profile = 'rural') {
  if (!['rural', 'previous'].includes(profile)) throw new Error(`Unknown study handling: ${profile}`);
  return {
    ...DEFAULT_PARAMS, ...def.params, ...STUNT_POCHA_PARAMS,
    surfaceResponseEnabled: false,
    ...(profile === 'rural' ? RURAL_POCHA_PARAMS : {}),
    collisionHalf: def.collisionHalf, bumperY: def.bumperY,
  };
}

// Run at the physics timestep, so a keyboard pedal/steering ramp does not
// change with rendering frame rate. Analog sticks retain precise small inputs.
export class StudyDriveControls {
  constructor(profile = 'rural') { this.profile = profile; this.reset(); }
  reset() { this.value = { throttle: 0, brake: 0, steer: 0, handbrake: false }; }
  step(dt, raw) {
    if (this.profile === 'previous') return { ...raw };
    const approach = (a, b, rate) => a + (b - a) * (1 - Math.exp(-dt * rate));
    const steer = Math.sign(raw.steer) * Math.abs(raw.steer) ** 1.25;
    this.value.throttle = approach(this.value.throttle, raw.throttle, raw.throttle > this.value.throttle ? 5 : 12);
    this.value.brake = approach(this.value.brake, raw.brake, 12);
    this.value.steer = approach(this.value.steer, steer, steer === 0 ? 12 : (this.steerRate ?? 8));
    // The solver uses a released throttle to distinguish brake from reverse.
    // Exponential easing alone never reaches zero.
    for (const key of ['throttle', 'brake', 'steer']) if (raw[key] === 0 && Math.abs(this.value[key]) < .0001) this.value[key] = 0;
    this.value.handbrake = raw.handbrake;
    return { ...this.value };
  }
}

export function studySurface(distance) {
  if (distance <= 7) return { id: 'asphalt', gripScale: 1, rollingResistance: 0 };
  if (distance <= 10) return { id: 'gravel', gripScale: .84, rollingResistance: 45 };
  return { id: 'grass', gripScale: .52, rollingResistance: 90 };
}
