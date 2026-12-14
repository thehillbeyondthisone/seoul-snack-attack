// One rule for an open tray in both ordinary orders and the isolated study.
// Inputs are native vehicle samples; this module never advances game time.
export const KEEP_LEVEL_TILT_RADIANS = .16;
export const KEEP_LEVEL_AIR_SECONDS = .25;
export const KEEP_LEVEL_LOSS_PER_SECOND = 14;
export const KEEP_LEVEL_SPILL_PER_SECOND = 30;

export function keepLevelVehicleSample(physics = {}, { compensateGroundGrade = false } = {}) {
  const q = physics.quaternion;
  let tiltRadians = Math.abs(Number.isFinite(physics.rollAngle) ? physics.rollAngle : 0);
  let bodyUp = null;
  if (q && [q.x, q.y, q.z, q.w].every(Number.isFinite)) {
    const norm = q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w;
    // Y of the rotated body-up vector. acos retains pitch and inverted poses
    // that the old signed asin roll telemetry folds back towards zero.
    if (norm > 1e-12) {
      bodyUp = { x: 2 * (q.x * q.y - q.z * q.w) / norm,
        y: 1 - 2 * (q.x * q.x + q.z * q.z) / norm,
        z: 2 * (q.y * q.z + q.x * q.w) / norm };
      tiltRadians = Math.acos(Math.max(-1, Math.min(1, bodyUp.y)));
    }
  }
  const bodyTiltRadians = tiltRadians;
  let gradeCompensated = false, groundSlopeRadians = 0;
  // Ground grade is a reference only while real wheel contacts support an
  // upright truck. Body-relative ray normals can point down when inverted;
  // orient every valid normal towards world-up, never towards the truck.
  if (compensateGroundGrade && bodyUp?.y > 0 && physics.groundedWheels >= 2) {
    let x = 0, y = 0, z = 0, count = 0;
    for (const wheel of physics.wheels ?? []) {
      const n = wheel.normal;
      if (!wheel.grounded || !n || ![n.x, n.y, n.z].every(Number.isFinite)) continue;
      const length = Math.hypot(n.x, n.y, n.z);
      if (length < 1e-8) continue;
      const sign = n.y < 0 ? -1 : 1, ny = n.y * sign / length;
      // Vertical faces and nearly-horizontal normals are not a road support
      // reference, even if a wheel ray happens to touch one.
      if (ny <= .5) continue;
      x += n.x * sign / length; y += ny; z += n.z * sign / length; count++;
    }
    const length = Math.hypot(x, y, z);
    if (count >= 2 && length > 1e-8 && y / length > .5) {
      tiltRadians = Math.acos(Math.max(-1, Math.min(1, (bodyUp.x * x + bodyUp.y * y + bodyUp.z * z) / length)));
      groundSlopeRadians = Math.acos(Math.max(-1, Math.min(1, y / length)));
      gradeCompensated = true;
    }
  }
  return { tiltRadians, bodyTiltRadians, gradeCompensated, groundSlopeRadians,
    airSeconds: Math.max(0, Number.isFinite(physics.airTime) ? physics.airTime : 0) };
}

export function keepLevelDamage(dt, { tiltRadians = 0, airSeconds = 0 } = {}) {
  // Quaternion acos and accumulated fixed seconds can land a few ulps above
  // an exact boundary; that numerical noise must not count as a spill.
  const tilted = Math.abs(tiltRadians) > KEEP_LEVEL_TILT_RADIANS + 1e-12;
  const airborne = airSeconds > KEEP_LEVEL_AIR_SECONDS + 1e-12;
  const seconds = Number.isFinite(dt) && dt > 0 ? dt : 0;
  return { tilted, airborne, status: airborne ? 'airborne' : tilted ? 'tilt' : 'steady',
    qualityLoss: tilted || airborne ? seconds * KEEP_LEVEL_LOSS_PER_SECOND : 0,
    spillGain: tilted || airborne ? seconds * KEEP_LEVEL_SPILL_PER_SECOND : 0 };
}
