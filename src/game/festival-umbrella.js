// Optional courier aerodynamics. The native capsule, jump and BVH own movement.
// The supplied art is a root-owned clone; this module never disposes shared art.
import * as THREE from 'three';

export const UMBRELLA_DESCENT_SPEED = 2.6;
export const UMBRELLA_AIR_SPEED = 6;
export const UMBRELLA_GRAVITY_SCALE = .24;

export class FestivalUmbrella {
  constructor({ player, visual = null, onNotice = () => {} }) {
    if (!player?.group || !player?.velocity) throw new Error('Festival umbrella requires the native courier');
    this.player = player;
    this.onNotice = onNotice;
    this.equipped = true;
    this.held = false;
    this.open = false;
    this.descending = false;
    this.paused = false;
    this.disposed = false;
    this.glideSeconds = 0;
    this._opening = 0;
    this._modifiers = { gravityScale: 1, maxFallSpeed: UMBRELLA_DESCENT_SPEED,
      airSpeed: UMBRELLA_AIR_SPEED, airResponse: 3.2 };
    this.mount = new THREE.Group();
    this.mount.name = 'Festival umbrella · courier mount';
    // Supplied art is metre-scale with its shaft's bottom at the origin.
    this.mount.position.set(.16, 1.16, .06);
    this.mount.visible = false;
    if (visual) this.mount.add(visual);
    player.group.add(this.mount);
    const previous = player.onPlayAction;
    this._actionListener = (type, data) => {
      previous?.(type, data);
      if (type === 'reset' && !this.disposed) this.reset();
    };
    this._previousAction = previous;
    player.onPlayAction = this._actionListener;
  }

  setHeld(held) { this.held = !!held; }

  setEquipped(equipped) {
    this.equipped = !!equipped;
    if (!this.equipped) this.reset();
  }

  _clearMovement() {
    if (this.player.locomotionModifiers === this._modifiers) this.player.locomotionModifiers = null;
  }

  _close() {
    this.open = this.descending = false;
    this._clearMovement();
    this.mount.visible = false;
    this._opening = 0;
  }

  /** Call BEFORE PlayerCharacter.updateFixed(), after an optional tray launch.
   * Holding while rising opens the canopy but never boosts the jump's ascent. */
  stepFixed(dt, { paused = false } = {}) {
    this.paused = !!paused;
    const player = this.player;
    const available = !this.disposed && !this.paused && this.equipped && this.held
      && player.mode === 'onFoot' && !player.isStunting && !player.grounded;
    if (!available || !Number.isFinite(dt) || dt <= 0) { this._close(); return false; }
    const wasOpen = this.open;
    this.open = true;
    this.descending = player.velocity.y <= .15;
    this._modifiers.gravityScale = this.descending ? UMBRELLA_GRAVITY_SCALE : 1;
    // A terminal speed bounds a fall rather than adding an upward impulse.
    this.player.locomotionModifiers = this._modifiers;
    if (this.descending) this.glideSeconds += dt;
    if (!wasOpen) this.onNotice('Festival umbrella open · steer your descent.', 'umbrella');
    return true;
  }

  /** Render update also closes immediately if entry/landing happened this step. */
  updateVisual(dt, { paused = this.paused } = {}) {
    this.paused = !!paused;
    const player = this.player;
    if (this.disposed || paused || !this.equipped || !this.held
      || player.mode !== 'onFoot' || player.grounded || player.isStunting) {
      this._close(); return;
    }
    this.mount.visible = this.open;
    if (!this.open) return;
    const seconds = Number.isFinite(dt) && dt > 0 ? dt : 0;
    this._opening = Math.min(1, this._opening + seconds * 9);
    this.mount.scale.setScalar(.72 + .28 * this._opening);
    // Lean against motion in the courier's local frame, without touching physics.
    const c = Math.cos(player.heading), s = Math.sin(player.heading);
    const sideways = player.velocity.x * c - player.velocity.z * s;
    const forward = player.velocity.x * s + player.velocity.z * c;
    this.mount.rotation.set(THREE.MathUtils.clamp(forward * .018, -.13, .13), 0,
      THREE.MathUtils.clamp(-sideways * .018, -.13, .13));
  }

  reset() {
    this.held = false;
    this._close();
  }

  snapshot() {
    return { equipped: this.equipped, held: this.held, open: this.open,
      descending: this.descending, glideSeconds: this.glideSeconds,
      descentSpeed: UMBRELLA_DESCENT_SPEED, paused: this.paused };
  }

  dispose() {
    if (this.disposed) return;
    this.reset(); this.disposed = true;
    if (this.player.onPlayAction === this._actionListener) this.player.onPlayAction = this._previousAction;
    this.mount.removeFromParent();
  }
}
