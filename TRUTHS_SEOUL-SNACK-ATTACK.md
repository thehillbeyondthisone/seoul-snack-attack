# TRUTHS — Seoul Snack Attack

Concise facts that prevent known-good work from being repeated or broken. This
is not a diary, design backlog, or validation log. Superseded detail through
2026-09-28 is preserved in
[`docs/archive/TRUTHS-through-2026-09-28.md`](docs/archive/TRUTHS-through-2026-09-28.md).

## Project contracts

- `midnight.html` is the private Midnight Delivery entry. Its store is
  `snack-attack-midnight-v1` plus the Midnight stereo prefix. Save identifiers,
  never translated labels. Main, stunt, Overdub and the Mokpo study retain
  their own storage, routes and presets. Preserve the offline allowlist in
  `tools/midnight/assets.mjs`, per-model recipes and previews, and distribution
  notes in [MIDNIGHT-RELEASE.md](MIDNIGHT-RELEASE.md).
- Only Midnight opts into the extended shop apron grade and the grippier
  truck tune in `src/midnight/handling.js`. Use `node tools/bench/midnight-handling.mjs`
  to compare steering release against the original 7.5 response.
  The shell, interior and driver share the display offset in
  `cab.js`. Keep wheel hubs on the four native ray contacts. Buffer foot
  actions across render frames until the next 120 Hz tick. Test a full
  continuous supper trip with `tools/bench/midnight-campaign-browser.mjs`.

- The bare site URL defaults to `expanse2`. Local Quick Start and Locations
  recommend the explicit two-block Snack Street / Overdub route at dusk.
  Keep explicit legacy routes `world=proc`,
  `world=expanse`, and `world=block` working.
- Stunt mode is isolated at
  `world=pilot&building=stunt-block&gameplay=stunt`, including save and tuning
  keys. Do not leak prototype behavior into the regular game.
- The rejected 74-node rich-layout substitution is not live. Keep
  `expanse-blueprint.js` / `expanse-rich-runtime.js` isolated until a reviewed
  road plan and clearance gate replace it.
- Preserve existing saves and unlocks. Four successful deliveries advance each
  day phase; day 1–4 tapes unlock at 4/8/12/16 runs, while migrated version-2
  saves retain earlier rewards.

## Gameplay and input

- Mokpo reuses the shared cassette deck and soundtrack with all 12 tapes
  available for listening. `snack-attack-mokpo-*` remembers its own selection;
  never feed its session deliveries into main-game tape progression. Opening
  the deck pauses gameplay/timers while music continues; closing retains a
  pre-existing manual pause. The shared Soundtrack storage prefix defaults to
  the original `snack-attack` keys, and the main rack keeps its day-reward note.
- Courier equipment is opt-in and Mokpo-only. The controller's optional
  locomotion modifiers preserve ordinary/stunt defaults; the umbrella changes
  airborne descent/steering without adding ascent. Its fixed update runs before
  the native character; tray contacts run after native character/prop physics.
  A placed tray survives equipment switches, remains outside the global static
  BVH, and protects road/door/occupied/edge/ceiling placement. Tow lines own only
  the activity crate: native bounded impulses and local static-contact guards,
  no transform teleporting or shared prop-solver changes. A rear-hitch line
  survives equipment switches and entry; an unclipped hand line releases.
  Recovery/reset releases lines and clears held input. Gear is session-only,
  available during orders, and does not consume E/X or write unlock/save data.
- Mokpo activities are independent session toys available during deliveries.
  Its root arbitrates E/X once; shared ValleyDelivery defaults remain timed.
  Relaxed delivery uses an explicit policy, not an infinite duration. Switching
  to relaxed preserves food/destination and can regain timing only through a
  fresh collection. Prop handling is an explicit courier capability; enabling
  it must not enable stunt bails/dive. Native static prop contacts and all-eight-
  corner ground support are opt-in for Mokpo's crate; old worlds keep defaults.
- The keep-level tasting tray is a new menu dish, not a remapping. Mokpo's
  opt-in job feeds `ValleyDelivery.stepFood()` after each native physics step;
  render updates must not double-charge condition. Valid native wheel normals
  compensate supported road grades locally; air/inversion/invalid support use
  world-up. No passive decay or damage on foot, and zero condition can finish.
  Ordinary Orders retains its world-up reference, decay and payout behavior.
- Terrace Air is valley-only: native wheel-contact/pose scoring requires a
  launch, controlled landing and stop in the runout. Retry clears attempt
  evidence and preserves only a session best; deliveries disable scoring and
  warps. No launch impulses, persistent rewards or vehicle-tune changes.
- Its central ±3 m travel strip and reused ramp are cross-level; retain the
  source's uphill profile and the shared bank/entry/exit height functions.
  Full straight braking space stays clear before the stopped/backing bay.
  Full-width native probes matter: centreline driving hid an underlay ridge
  and a banked-to-flat exit step, both now fixed. Preserve the entire fast road.
- River Market's twelve native props belong only to the valley study. Keep
  them outside static BVH/bumper rays. Its `autoReturn:false` prop world owns
  delayed occupancy-checked cleanup; the shared solver defaults to the prior
  automatic return behavior. Manual reset is free-drive-only and protects both
  current and home volumes from truck/courier overlap.
- Harbor Crate Club uses native movable prop bodies, pose-based scoring and
  session-only best/rounds. Keep its eight movable bodies outside the static
  BVH; only the reset stand is static. Rerack only the bowling handles, and
  consume E/X at the stand before offered-order acceptance.
- `F` / Xbox `B` enters or exits vehicles. Space/A is contextual
  handbrake/jump. Mouse and right-stick axes agree: positive X looks right and
  positive Y looks down.
  Pass frame seconds to `consumeLookAxes(dt)`: only stick velocity scales with
  elapsed time; mouse/touch travel stays unscaled. Preserve the 60 Hz look rate.
- The player controller and vehicle physics are native Three.js/BVH systems;
  do not replace them with an embedded Sketchbook/Cannon runtime.
- Capsule seam correction accumulates wall contacts only. Including walkable
  floor normals in its horizontal guard cancels uphill speed at a ramp toe.
  The courtyard check walks and sprints the actual ramp both directions.
- Stunt pickup/drop-off is an on-foot interaction within 2 m of the authored
  entrance with clear line of sight and E/X. The tall beacon is guidance, not
  the interaction volume.
- Snack Street's three shops are pilot-only. Bind them by stable assembly
  entrance id and derive transformed pickup/routing points; do not copy world
  coordinates or add them to the main city's eight-shop roster.

## World and rendering

- `/mokpo-study.html` is an isolated source-backed comparison, not a replacement
  for the valley or main city. Its two hero placements fit Overture/East Asian
  building outlines; facade/height/door and apron geometry are authored. Keep
  original footprint ids, raw Copernicus samples and game grading distinct.
  Its session delivery passes explicit job ids to `ValleyDelivery`; preserve
  the default valley job ids and existing save isolation.
  Mokpo's procedural neighborhood art interprets KTO reference photographs;
  fictional signs, roof shapes, windows, furniture and plantings are authored,
  not verified features of each address. Keep the art isolated in
  `mokpo-neighborhood-art.js` and preserve the original footprint coordinates.
- `world=harbor&harbor=routes` is the opt-in harbor route-choice prototype;
  plain `world=harbor` keeps the oval comparison. Its metadata owns explicit
  branch edges; do not connect all road nodes into one implicit loop. Keep
  this variant's save/debug keys separate from the oval and other worlds.
- Its optional loading jump is bound to `quay-workshop`, parallel to the coast.
  Keep the entire 12 m coast bypass clear and use the exported ramp shell for
  BVH collision. Remove both pavement and kerb triangles across its loading
  apron; bench coarse terrain below the approach and landing.
- Cat’s Cut is bound beside `harbor-dumpling`: a foot route through the upper
  courtyard, with 1.35 m gates, a toast-window frontage and optional session-only
  cat greeting. The toast window is scenery; the three delivery bindings stay
  intact. Resolve animated parts through the sidecar/source node names because
  Blender suffixes rebuilt objects and GLTFLoader sanitizes punctuation.
- The isolated geodata study combines an OSM river-road subset with an authored
  same-bank hill return. Its 7.23 km circuit is not a surveyed real road. Keep
  the original strip selectable and source/adaptation metadata intact. Shop
  entrances derive from placement transforms and facade metadata; rotated
  building collision joins the road/terrain BVH.
- Further valley scenery waits until ordinary play establishes that its
  extracurricular physics loops are worth repeating. Scripted native checks
  demonstrate function and clearance; they cannot certify subjective fun.

- Bind gameplay sites to building ids, frontage, and entrance records—not
  hand-typed transforms that drift when generation changes.
- A road graph is not a city: generate streets → blocks → plots/buildings and
  review the 2D plan before extrusion. Weld coincident nodes before planar face
  walking; compare recovered faces with Euler (`E - V + 1`).
- Expanse collision is one global BVH. Do not add chunk-boundary physics seams
  without profiling evidence.
- Pooled practical lights must remain visible; dim inactive light intensity to
  zero. Changing `visible` changes shader light counts. Prepare the settled rig
  against the postprocessor render target before async compilation.
- Asphalt uses world X/Z UVs so intersecting roads share normal/roughness
  sampling. Underwater cameras inherit the active vehicle's rig values.
- Overdub road and skyline share one 384-square MilkDrop canvas, capped at
  30 Hz and driven by gameplay time. Pause must not become a feedback time jump.
  Render road layers before transparent route paint; clear Full-only layers in
  Gentle/Off, Dive and visualizer failure, even when paused.
- The stunt pocha's wider chase framing is user-approved. Keep its rear contacts
  and nearby wake visible; preserve normal rig and cockpit framing. Camera
  defaults must reset on garage swaps just like handling parameters.

## Asset pipeline

- Terrace construction receives the exported ramp sidecar through
  `terraceRampMetadata`; browser boot fetches it, and native checks read the
  same JSON. Avoid static JS imports from `public/`, which trigger Vite dev
  asset warnings. The visual uses the layout's exact graded ramp matrix.
- Every custom 3D model ships `tools/blender/previews/<id>.png`. No PNG means
  unfinished, and the preview must be shown when reporting the model.
- Headless Blender: `--background --factory-startup --python-exit-code 1
  --python <recipe>`. `--python-exit-code 1` prevents false success with stale
  outputs.
- Harbor bowling, loading-ramp and courtyard recipes are MCP-only exceptions:
  model, export and render in live Blender through MCP; keep their required
  PNGs and separate checkpoints. Do not run those recipes with the CLI.
- Food GLBs use metres, ground-centre origin, Principled BSDF, and the colour
  bible. Runtime normalizes their largest dimension to 1 m; silhouette and
  colour matter more than millimetres. Add a new dish instead of remapping an
  existing one.
- Vehicles use a different +Z-forward normalization contract. Never run vehicle
  assets through the food pipeline.
- Use Blender for countable close-up objects, not hundreds of unique city
  buildings. The city mass remains instanced geometry plus textures.
- Verify exported assets in Three.js, not only Blender. For sampled paint hexes,
  author sRGB values explicitly so exported linear factors match the atlas.

## Validation shortcuts

- Dev server convention is port 5273, but probe it before reuse because it may
  be another checkout or stale bundle.
- Use the narrowest relevant script in `package.json`; use
  `npm run build -- --configLoader runner` in the restricted environment.
- `npm run snack-street-check` is the proof for all three authored pilot
  deliveries. `npm run vehicle-tuning-check` guards pocha rollover behavior.
  `npm run stunt-check` covers the isolated stunt rules.
- Browser checks do not prove physical controller behavior, real-device mobile
  behavior, sustained performance, or player feel. Report those separately.

Keep this file short. Add a fact only when it is proven, portable, and likely
to prevent redundant or regressive work; replace obsolete facts instead of
appending history.
