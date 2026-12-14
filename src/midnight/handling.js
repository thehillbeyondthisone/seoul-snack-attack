import { studyPochaParams, StudyDriveControls } from '../vehicle/rural-profile.js';

export function midnightParams(def) {
  return {
    ...studyPochaParams(def),
    gripDry: 1.26, gripWet: 1.09, tireStiffness: 13,
    steerResponse: 14, steerLockHigh: .095, steerSpeedRef: 23,
  };
}

export class MidnightControls extends StudyDriveControls {
  steerRate = 14;
  step(dt, raw) {
    // Keep the progressive turn-in, but release the rack immediately on
    // neutral and start corrections without winding through the old input.
    if (raw.steer * this.value.steer <= 0) this.value.steer = 0;
    return super.step(dt, raw);
  }
}
