import { FestivalUmbrella } from './festival-umbrella.js';
import { createSpringTray } from './spring-tray.js';
import { createHarborTowReel } from './harbor-tow-reel.js';
import { loadCourierGearKit } from '../world/courier-gear-kit.js';

export const COURIER_GEAR = Object.freeze(['tray', 'umbrella', 'tow']);
export const COURIER_GEAR_NAMES = Object.freeze({ tray: 'Spring Serving Tray', umbrella: 'Festival Umbrella', tow: 'Harbor Tow Reel' });

export async function createCourierGear(options) {
  const kit = await loadCourierGearKit(options.manager, options.baseUrl);
  return createCourierGearFromModels({ ...options, models: kit.models, disposeModels: () => kit.dispose() });
}

/** Local session equipment. The three native systems keep independent state. */
export function createCourierGearFromModels({ world, scene, player, physics, activities,
  models = {}, disposeModels = () => {}, onNotice = () => {} }) {
  const propWorld = activities.world, handles = activities.placements.map(p => p.handle);
  const tray = createSpringTray({ world, scene, player, physics, propWorld, handles, model: models.tray, onNotice });
  const umbrella = new FestivalUmbrella({ player, visual: models.umbrella, onNotice });
  const tow = createHarborTowReel({ world, player, physics, propWorld, handles, model: models.tow, onNotice });
  scene.add(tow.group);
  let selected = 'tray', paused = false, held = false, disposed = false;
  umbrella.setEquipped(false); tow.setEquipped(false);
  const api = {
    tray, umbrella, tow,
    select(id) {
      if (disposed || !COURIER_GEAR.includes(id)) return false;
      selected = id; held = false;
      umbrella.setEquipped(id === 'umbrella'); umbrella.setHeld(false);
      tow.setEquipped(id === 'tow'); tow.setReeling(false);
      onNotice(`${COURIER_GEAR_NAMES[id]} equipped.`); return true;
    },
    cycle() { return api.select(COURIER_GEAR[(COURIER_GEAR.indexOf(selected) + 1) % COURIER_GEAR.length]); },
    setHeld(value) {
      held = !!value && !paused && player.mode === 'onFoot';
      umbrella.setHeld(held && selected === 'umbrella');
      tow.setReeling(held && selected === 'tow');
    },
    use() {
      if (disposed || paused || player.mode !== 'onFoot' || player.isStunting) return false;
      if (selected === 'tray') {
        const result = tray.deploy();
        if (!result.ok) {
          const messages = { deployed: 'Tray is already down. Recall it with L / LB.', road: 'Place the tray in a side pocket, clear of the road.', door: 'Give the shop door a little room.', occupied: 'Give the tray some clear space.', ceiling: 'Choose somewhere with room above.', slope: 'Choose a flatter patch.', edge: 'The whole tray needs solid ground.' };
          onNotice(messages[result.reason] || 'Stand on clear ground and face a place for the tray.');
        }
        return result.ok;
      }
      if (selected === 'tow') return tow.action();
      onNotice('Hold J / LT while airborne to glide. Space / A jumps.'); return true;
    },
    recall() {
      if (disposed || paused) return false;
      if (player.isDriving && tow.snapshot().attached) return tow.release('manual');
      if (selected === 'tray') {
        if (!tray.snapshot().active) { onNotice('Tray is already packed.'); return false; }
        const result = tray.recall();
        if (!result.ok) onNotice('Step clear of the tray and move loose objects before recalling it.');
        return result.ok;
      }
      if (selected === 'tow') return tow.release('manual');
      umbrella.reset(); held = false; return true;
    },
    beforeCharacterFixed(dt) {
      if (disposed) return;
      umbrella.stepFixed(dt, { paused });
      tow.stepFixed(dt, { paused });
    },
    afterPhysicsFixed(dt) { if (!disposed) tray.stepFixed(dt, { paused }); },
    update(dt, { paused: nextPaused = paused } = {}) {
      paused = !!nextPaused; tray.paused = paused; tow.paused = paused;
      if (paused) api.setHeld(false);
      umbrella.updateVisual(dt, { paused }); tow.updateVisual();
    },
    onModeChange() { held = false; umbrella.reset(); tow.setReeling(false); },
    reset() { held = false; umbrella.reset(); tow.reset(); tray.reset(); },
    snapshot() {
      const t = tray.snapshot(), u = umbrella.snapshot(), r = tow.snapshot();
      const hint = player.mode !== 'onFoot' ? (r.source === 'truck' ? 'Line on rear hitch · drive to tow, L / LB releases.' : 'Park and step out to use your gear.')
        : selected === 'tray' ? (t.active ? 'Tray stays placed when you switch. Step on it or drop a crate onto it.' : 'Face a clear side apron, then place your tray.')
        : selected === 'umbrella' ? 'Jump or bounce, then hold J / LT and steer your glide.'
        : r.attached ? (r.nearHitch ? 'Tap J / LT to clip the line to the rear hitch.' : r.source === 'truck' ? 'Line on rear hitch. Enter the truck to tow.' : 'Hold J / LT to reel. Bring the line to the rear hitch to tow.')
        : r.candidate ? 'Face this crate and tap J / LT to attach.' : 'Face a loose crate within reach.';
      return { selected, name: COURIER_GEAR_NAMES[selected], paused, held, hint, tray: t, umbrella: u, tow: r };
    },
    dispose() {
      if (disposed) return; disposed = true;
      // Reverse construction order restores chained action/reset hooks.
      tow.dispose(); umbrella.dispose(); tray.dispose(); disposeModels();
    },
  };
  return api;
}
