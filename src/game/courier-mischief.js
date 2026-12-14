// Session-only experiments. These points never become delivery money or save
// progress. Input alone earns nothing: watch the resulting prop motion instead.
export const MISCHIEF_TASKS = Object.freeze([
  { id: 'shove', title: 'Clear a path', hint: 'G / RT · shove a prop at least 0.8 m', points: 100 },
  { id: 'airmail', title: 'Special delivery', hint: 'H / D-down · grab, then throw into the cyan ring', points: 150 },
  { id: 'pinball', title: 'Still deliverable', hint: 'Q / LT · dive into a prop, then Space / A to recover', points: 200 },
]);

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class CourierMischief {
  constructor({ target, radius, onEarn = () => {} }) {
    this.target = target;
    this.radius = radius;
    this.onEarn = onEarn;
    this.reset();
  }

  reset() {
    this.earned = new Set();
    this.score = 0;
    this.clearAttempts();
  }

  clearAttempts() {
    this.shoveAttempt = null;
    this.throwAttempt = null;
    this.hitDuringDive = false;
    this.diveStarted = false;
  }

  _earn(id) {
    if (this.earned.has(id)) return;
    const task = MISCHIEF_TASKS.find(task => task.id === id);
    this.earned.add(id);
    this.score += task.points;
    this.onEarn(task, this.earned.size === MISCHIEF_TASKS.length);
  }

  action(type, data = {}) {
    if (type === 'shove' && data.hits > 0) this.shoveAttempt = { poses: data.poses, age: 0 };
    if (type === 'throw' && data.pose) this.throwAttempt = { handle: data.handle, start: data.pose.position.clone(), age: 0, travelled: false, settled: 0 };
    if (type === 'dive') { this.hitDuringDive = false; this.diveStarted = true; }
    if (type === 'impact' && this.diveStarted && data.propContacts > 0) this.hitDuringDive = true;
    if (type === 'recover') {
      if (this.hitDuringDive) this._earn('pinball');
      this.hitDuringDive = false;
      this.diveStarted = false;
    }
    if (type === 'reset' || type === 'vehicle') this.clearAttempts();
  }

  update(dt, { getPose, heldHandle, groundAt, paused = false }) {
    if (paused) return;
    const shove = this.shoveAttempt;
    if (shove) {
      shove.age += dt;
      for (const [handle, start] of shove.poses) {
        const pose = getPose(handle);
        if (pose && distance(pose.position, start) >= 0.8) {
          this._earn('shove');
          this.shoveAttempt = null;
          break;
        }
      }
      if (shove.age > 3) this.shoveAttempt = null;
    }
    const thrown = this.throwAttempt;
    if (!thrown) return;
    const pose = getPose(thrown.handle);
    thrown.age += dt;
    if (!pose || heldHandle === thrown.handle || thrown.age > 8) { this.throwAttempt = null; return; }
    if (distance(pose.position, thrown.start) >= 1) thrown.travelled = true;
    const ground = groundAt(pose.position.x, pose.position.z);
    const inTarget = distance(pose.position, this.target) <= this.radius;
    const landed = ground != null && Math.abs(pose.position.y - ground) < 0.65 && pose.speed < 1.2;
    thrown.settled = thrown.travelled && inTarget && landed ? thrown.settled + dt : 0;
    if (thrown.settled >= 0.35) {
      this._earn('airmail');
      this.throwAttempt = null;
    }
  }
}
