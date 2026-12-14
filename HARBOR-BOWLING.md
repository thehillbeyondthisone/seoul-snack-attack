# Naru Crate Club — harbor service-court bowling

Crate bowling is playable in the **quay service court** of the route variant:
`?world=harbor&harbor=routes&gameplay=stunt&intro=off&time=day&rain=off`.
Walk there between deliveries, or choose **Locations → Studio & review →
Harbor Crate Club** to start clocked out near the court. The original harbor
oval and all other worlds keep their existing prop arrangements.

## Play

- Stand behind the cyan line, facing the six teal fish crates.
- **H / D-pad down** grabs a nearby wooden crate. Press it again to throw.
  Each rack allows two throws; either wooden crate can be used.
- Physical toppling or more than 0.6 m displacement knocks a target down.
  An input by itself earns no points. Carried targets are excluded.
- All six in one throw earns **FRESH STRIKE!**; all six in two earns
  **CLEAN SPARE!**. Otherwise the fish judge the final count.
- Walk to the stand's gold button and press **E / X** to rerack. The nearby
  screen button does the same. This resets only the eight bowling bodies.
- The session best and completed-round count survive reracks. They disappear
  on reload and never become delivery cash, unlocks or saved progression.

Scoring and reracking are available on foot while idle, offered an order or
in free play. An active delivery disables bowling scoring; the props remain
physical. Returning to a vehicle or resetting the courier cancels a pending
shot. Pause freezes physics and the shot window. A pre-disturbed rack needs
reracking before its first scored throw. E at the stand is consumed before
the order system, so reracking cannot also accept an offered delivery.

The first shot settles before the next one, with a seven-second upper bound.
If the second crate is thrown early it consumes the second throw and restarts
the settling window. Scores latch each target once per rack.

## Placement and physics

The layout derives from the stable `quay-court` record. It occupies the inside
of that pad, clear of the roads, shop entrances and parking bays. The three
original loose props move to the north edge of the same court; the upper court
stays available for the earlier shove/throw/dive toy. Its cyan landing target
is now also the generic clocked-out playground target.

Two wooden throwing crates and six upright fish crates live in the existing
`PropWorld`. They remain absent from the static driving BVH. The stand has a
static box in the shared BVH. Its visual is one instanced Blender template.
During a live shot the controller wakes only the six pins each fixed step,
because the existing solver tests awake-versus-awake prop contacts. That lets
the flying crate meet the rear rack beyond the courier's proximity wake range.
The harbor now has 15 prop instances: 14 dynamic bodies and the static stand.
There is no global change to throw force, prop contact response or handling.

## Blender source — MCP only

The user explicitly requires **Blender through MCP only** for this work.
Modelling, GLB export, checkpoint and PNG rendering were all executed through
the connected Blender MCP. Do not rebuild this kit with a terminal Blender
process. Run `tools/blender/recipes/harbor_bowling.py` inside the live Blender
using MCP `execute_blender_code` instead.

The recipe creates a separate owned scene, preserving the original open scene.
It exports base-centred, metre-scale templates before arranging the preview.
It writes a separate library checkpoint without saving over the open file.

- Runtime kit: `public/assets/world/harbor-bowling-kit.glb` and `.json`
- Required preview: `tools/blender/previews/harbor-bowling-kit.png`
- In-game court: `tools/blender/previews/harbor-bowling-court.png`
- Native keyboard result: `tools/blender/previews/harbor-bowling-game.png`
- Source checkpoint: `_source-assets/world/harbor/harbor-bowling-kit.blend`

The kit contains three templates: `bowling_crate`, `bowling_pin` and
`bowling_sign`. It has 11,703 triangles, is about 700 KiB, and contains no
cameras or lights. The loader bakes the exported mesh transforms, preserves
its material primitives and registers native physics sizes from the sidecar.

## Verified and remaining review

`harbor-bowling-check.mjs` passes a real two-throw 6/6 spare through native
PropWorld grab, hold and release. It also checks zero input-only points,
strike/spare rules, pause, held targets, third-throw rejection, rerack isolation,
session best, clear placement, GLB budget and the required PNG.

The browser check on **5294** completes native H grab → walk → throw → retrieve
second crate → throw → walk to stand → E rerack. It scored **4/6**, preserved
its session best, left storage unchanged and passed pause / active-order gates.
One initial courier pose and scripted camera/aim are QA setup; the later walks,
grabs, throws and rerack use keyboard input. No prop pose is scripted. Evidence:
`_work/harbor-review/bowling-report.json`. The court PNG uses a review camera.

The full harbor regression passes eight scripted dry/wet laps in both
directions, all three shop handoffs, all bay exits/re-entries, both earlier toy
courts and the clock-out return link, with the new kit loaded and no runtime
errors. Stunt, courier playground, navigation and the runner build also pass.
These do not establish physical controller feel, sustained frame pacing or
human fun/art acceptance. Review pickup readability, aiming and the short walk
to the rerack stand with an actual controller next.

```text
node tools/bench/harbor-bowling-check.mjs
$env:HARBOR_ROUTES='1'; $env:HARBOR_BOWLING_CHECK='1'; $env:SNACK_TEST_URL='http://127.0.0.1:5294/'; node tools/bench/harbor-browser-check.mjs
```
