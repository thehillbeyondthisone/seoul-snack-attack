# Real geography, driving first

The requested direction is a mix of fast open roads, sweeping hills and small
shop districts. Build the circulation and prove its scale before dressing it.

Open `/geodata-study.html` on the local Vite server. It is an isolated study
page, included in the production build. Select **Drive circuit**, **Reverse
circuit**, **Start in hills** or one of the three **Visit** buttons.
WASD/arrows drive, Space handbrakes, R resets to the road, C
toggles cockpit and V changes chase height. Existing standard gamepad input is
connected; physical controller acceptance is still pending. Expand **Road &
handling controls** to switch handling, road, weather or view. **Terrain
overview** stops simulation. **Road grip** switches the actual truck physics
between dry and fully wet.

**Visit physics area** starts at the River Market north approach. Ten native
cones and two bins sit inside the gold outlined 24 × 10 m pocket beside the
road. **Reset cones & bins** restores only those props when their current and
home spaces are clear; manual reset is disabled during deliveries. Settled
debris in the road, pickup reserve or door approaches returns individually
after a delay when safe. No source terrain, road geometry or static collision
is changed. [Physics rules, evidence and checks](RIVER-MARKET-PHYSICS.md).

**Try terrace jump** opens **Terrace Air**, a separate real-terrain uphill
course south of River Market. Its source-aligned branch access, cross-level
central lane, reused ramp, landing/braking reserve and stopped/backing bay
connect to a physical return. Aim for 35–45 km/h, land, then stop on the
straight. **Retry run** preserves a session best; active deliveries disable
jump warps and scoring. [Construction, native checks and the fun gate](RIVER-MARKET-TERRACE.md).
Further scenery stays on hold until ordinary play makes this worth repeating.

## First valley delivery

Choose **Start delivery** to park at River Market and collect a Spicy
Tteokbokki Cup from **Patchwork Pocha**. Stop the truck, press **F / controller
B** to exit, and walk to the small ring at the authored shop door. Press
**E / controller X** or the enabled action button within **2 m** and with clear
line of sight to collect. The **8-minute timer starts at collection**.

Walk back to the truck and press F/B to enter. Drive to **Moon Hotteok in Hill
Village**, pull into its court, park, exit and complete the same door
interaction. WASD/arrows move the native courier; Shift/RB sprints, Space/A
jumps, and mouse/right-stick movement turns the on-foot view. Driving reuses
the same truck, handling and chase/cockpit cameras as free driving.

The pickup truck starts parallel to the shortest road direction, about 33 m
from the road centre. Stepping out near the pickup turns the courier and
on-foot camera toward the door. A study-local parking hold stops tire creep
while the courier is outside or entering: after the truck slows below 2 km/h
with at least two grounded wheels, vehicle stepping pauses and linear/angular
velocities are zeroed. Completing entry releases the hold; mode changes clear filtered
pedal/steering inputs. Regular game vehicle behavior is unchanged.

The shortest circuit direction is **3.30 km of road plus court access**,
approximately **3.39 km door to door**; the other direction uses 3.93 km of
road. Both are valid. The job HUD identifies the current shop; the cyan map
route follows the road into the hills. A result
shows the session payout and time bonus; late deliveries still complete with
no time bonus. **Start delivery** restarts the fixed job; **Free drive** cancels
it and releases review spawns and world switching. Review warps and handling
comparisons are disabled while a job is active; use Free drive to compare.

This job uses the existing courier controller, authored storefront entrances,
menu and food display. It is session-only: no regular or stunt save reads,
cash writes, unlocks or progression. Reloading discards the result.

`node tools/bench/valley-delivery-check.mjs` passes entrance binding/support,
the exact interaction reach and actual door LOS; the native exit → walk →
collect → walk → enter sequence; rotated wall blocking; timer/pause rules;
on-time/late result, exactly-once completion, restart and free drive. The check
also rebuilds scenery collision and confirms that the native courier uses
the replacement shared BVH and refreshed bounds. The complete ordinary
pickup-to-delivery journey and physical controller feel remain player review.

`node tools/bench/valley-journey-check.mjs` additionally completes one
continuous scripted journey through the real courier/truck solver and all 83
scenery collision parts: exit, walk, collect, re-enter, drive 3,307.7 m, park,
exit, walk and deliver. Collection to delivery takes **181.8 s**, leaving
**298.2 s**; the drive peaks at **80.3 km/h**, with 1.57 m maximum lane tracking
error and 4.96° tilt. Reset/teleport and storage access fail the check. Its
initial truck is parked parallel to the shortest route at a 32 m court offset;
the browser also starts parallel, at approximately 33 m. The benchmark keeps
parking physics running rather than using the browser's parking hold.
Scripted success does not establish ordinary player or physical-controller
acceptance.

## River and hill circuit

The current map is a **7,229.7 m closed circuit**, with 2,396.7 m of the original
OSM riverside centreline and a **4,833.0 m authored west-bank hill return**.
Both connections share tangents and road heights; the closed ribbon seam
shares edge positions. The original east-bank Hwangsunwon road remains a
reference because its tight corners and river crossing do not fit this layout.
The original 3.67 km strip and suspension course remain separate button choices.

The through carriageway stays **14 m wide** throughout. New hill bends have a
minimum 50 m-window radius of **146.7 m**, with 4.22 km continuously above
180 m. The whole circuit retains the original river road's 101.5 m minimum.
Road heights span **29.8–165.3 m**; the new hill profile is bounded to 6% and
the retained river subset peaks at 6.01%. The terrain extract extends westward
to `[127.310, 37.570, 127.395, 37.625]` using the same cached source tile and
unmodified projection origin. No new live network dependency was introduced.

This is a game adaptation, not a newly discovered real-world loop. The hill
height profile uses the DSM as a starting point and changes it by up to
**132.2 m** to establish a broad, graded road. Road and district terrain benches
are also authored. Outside those corridors, the original DSM samples remain.
The terrain renders at approximately 24 m spacing; explicit road, verge and
court meshes supply their finer collision geometry. Forests, reeds and
direction boards are visual scenery. River water remains a DSM-coloured
visual proxy, with source-derived bank dressing described below.

Three distinct optional stopping courts each reuse three authored buildings:

| District | Buildings | Setting |
|---|---|---|
| River Market | Service Workshop, Patchwork Pocha, Ochre Walk-up | Riverside pull-off |
| Hill Village | Ochre Walk-up, Moon Hotteok, Service Workshop | Gentler crest |
| Orchard Court | Service Workshop, Cloud Dumpling, Moon Hotteok | Lower hill terrace |

Each court has a 220 m taper envelope, about 32 m of extra paved depth at its
centre, and shop building centres **48 m from the road centreline**. The road
keeps its full width through every district. Buildings share geometry and
matching texture maps, with district groups culled beyond 700 m during driving.
Their review streets/pavements are removed via the existing explicit manifest.
Authored collision boxes are transformed as rotated geometry, and special
collision meshes share the same global BVH as terrain, road and courts.
Entrance records derive from the building metadata and placement transforms;
the valley delivery above binds those stable placement ids.

`tools/geodata-valley.mjs` reproducibly compiles `yangpyeong-valley.json` from
the original study data and cached DEM; it also makes the plan preview. Runtime
needs only the compiled data and existing GLBs/sidecars. The small map tracks
the truck and shows all three courts. Visit buttons are review spawn shortcuts;
ordinary free driving connects every court continuously.

`node tools/bench/rural-valley-check.mjs` passes sample alignment/provenance,
route geometry, full-width road clearance at every sample, closed seam,
rotated building collision, court support and the actual native truck solver:

| Grip | Direction | Full lap | Minimum body margin | Maximum tilt |
|---|---|---:|---:|---:|
| Dry | Forward | 328.2 s | 3.08 m | 5.18° |
| Dry | Reverse | 328.6 s | 3.24 m | 5.41° |
| Wet | Forward | 328.6 s | 1.32 m | 5.03° |
| Wet | Reverse | 329.0 s | 1.49 m | 5.45° |

These traversals target 80 km/h and peak at 80.3 km/h. Scripted 35 km/h court
entries/exits also complete for all three sites; maximum tracking error is
0.26 m / 3.94 m / 0.28 m respectively. Human court approach feel remains review.
The original strip check and production build pass after the shared closed
ribbon change. Before the delivery/scenery pass, browser verification covered
scene loading, all three district
spawns, cockpit, reset, hill keyboard acceleration to 65 km/h and braking to
17 km/h. Chrome recorded 26 draws / 220,766 triangles on the open hill section
and 183 draws / 313,651 triangles at River Market in the cab. Short observed
frame intervals varied from 16.6–66.7 ms; an older background tab was throttled
to roughly one frame per second. These are smoke observations, not a sustained
performance benchmark. One browser messaging connection error appeared; no
study boot or asset-load failure was observed. Preview PNGs ship under
`tools/blender/previews/yangpyeong-valley.png`, `yangpyeong-valley-plan.png`,
`river-market.png`, `hill-village.png`, and `orchard-court.png`.

## Valley scenery

Four small Blender kits add a Korean pine, a rock cluster, an open roadside
shelter and shop props. The current deterministic layout places **447 pines**
in clusters, **7 hillside rock groups**, **14 riverbank rock groups**, **56 reed
tufts**, **one shelter** and **three court prop groups**. Court clutter stays
beyond the parking lane and keeps the authored entrances clear. The closest
new solid object remains 10.70 m beyond the road edge; prop collision stays at
least 17.43 m from an entrance edge. Each kit ships its GLB and collision
sidecar in `public/assets/world/`, with a PNG under
`tools/blender/previews/valley-*.png`.

Bank dressing derives from dry/water adjacencies in the original DSM's 24.5 m
water proxy, and skips locations substantially altered by road benching.
These accents make the existing proxy more readable; they do not establish a
surveyed shoreline or add swimming behavior.

Pines and reeds are visual. Rocks, shelter and court props add **83 static
collision boxes** to the existing world BVH; the courier and truck share it.
Static kit meshes with the same material are batched, then instanced in
240 m culling tiles with an 850 m draw distance and no shadows. Layout counts
are bounded rather than growing with frame time or camera movement.

`node tools/bench/valley-scenery-check.mjs` passes deterministic placement,
source-bank selection, supported origins, GLB/sidecar bounds, bounded asset
budgets and preview presence, plus road/court/all-nine-entrance clearance
against the combined collision. Sustained hardware performance and visual
acceptance while driving remain player review.

The latest Hill Village court browser sample recorded **186 draws**,
**290,147 triangles** and a **16.6 ms frame**, with no app runtime errors.
This brief scene check is not a sustained performance measurement.

Final keyboard browser review verifies the parallel pickup spawn, native
exit/walk-around/door collection, timer start, cyan road navigation, re-entry
and Free drive. The parking latch held the exact truck position on a hill
for 76 simulated seconds while on foot. Brief visible-frame samples ranged
from 16.7 to 33.4 ms; an extension-style messaging error also appeared once.
These are smoke checks, not an ordinary complete human-driven delivery or a
hardware benchmark. The production runner build passes. Evidence includes
`tools/blender/previews/valley-delivery.png`, `valley-scenery-kit.png` and
the procedural bank-reed preview `bank-reeds.png`.

## Surface detail and speed cues

The valley defaults to textured asphalt, gravel shoulders and grass. Asphalt
combines aggregate, restrained dry repairs and fine broken cracks; larger
roadside stones and grass clumps provide peripheral motion cues. All three
families have albedo, normal and roughness maps. World X/Z UVs keep their
8 m / 4 m / 6 m scales consistent through the closed seam and shop courts.
**Road & handling controls → Surface detail** compares them with the flat
materials while driving. The original strip and handling course remain their
separate comparisons.

`src/world/rural-surface-detail.js` generates nine shared maps once at boot,
about 6 MiB with mipmaps. Filtering uses mipmaps and up to 8× anisotropy.
Mean-linear albedo compensation preserves the base palette. The source water
proxy has its own untextured terrain group, adding one terrain draw; no
positions, normals, road paint, physical grip or collision surfaces change.

The one-off `_work/surface-detail-check.mjs` compares 104,772 position/normal
vertices and 540 BVH samples with the flat world, checks world-scale UVs and
closed seam, water exclusion, repeated toggling and complete map disposal.
It passes, as do the continuous valley journey and runner production build.
Chrome smoke review verifies visible surface detail, the off/on comparison
and keyboard input. The review tab was throttled near 1 Hz; it does not prove
high-speed perception or sustained performance. Evidence:
`tools/blender/previews/valley-surface-detail.png` and `valley-surface-off.png`.

## Vehicle feel: current priority

The user's Far Cry 5 reference primarily means **vehicle weight, suspension
and handling**. Keep that ahead of further city dressing. This is our own
utility-truck interpretation; no Far Cry physics constants are claimed.

The page defaults to **Rural truck · FC5 inspired**. **Previous setup** restores
the original study's stunt tune. Switching rebuilds the complete physics rig,
including mass, inertia and centre of mass, and stops/resets nearby. Both use
the same road, existing truck model and accepted wide chase framing. The
existing cockpit inherits actual chassis motion and G-based head sway.

The rural profile uses 2,050 kg, more rotational inertia, 0.38 m additional
suspension travel, softer springs, reduced aerodynamic downforce and a lower
centre of mass. Fixed-timestep pedal and steering ramps make keyboard input
progressive while retaining analog precision. Tire forces now distinguish
asphalt, gravel and grass through an opt-in world capability. Legacy profiles
retain their old forces. The river road has sloping verges instead of the
previous 37 cm shoulder-to-bench ledge.

**Suspension course** opens separate authored test ground: a 480 m route with
rolling 13 cm bumps over 10 m wavelengths between amber posts, loose shoulders
and rough grass. It uses the same rendered/collision surface and truck solver.
It is not imported Korean geography or the proposed final world. Try it around
60 km/h, brake, then repeat with the other profile and cockpit view.

Actual solver measurements on level ground / the authored course:

| Measurement | Previous setup | Rural truck |
|---|---:|---:|
| 0–60 km/h | 2.69 s | 3.33 s |
| 0–80 km/h | 4.13 s | 4.84 s |
| Settled top speed | 98.6 km/h | 112.2 km/h |
| Stop from 80 km/h, dry asphalt | 24.9 m | 34.6 m |
| Peak brake dive from 80 km/h | 46.9° | 5.8° |
| Peak vertical acceleration, rolling bumps at 60 km/h | 1.65 g | 1.31 g |
| Bump samples with at least three wheel-ray contacts | 86.2% | 100% |

The previous profile's large 80 km/h brake pitch is measured here; it is not
an intended handling target. Rural grass stopping distance is 44.4 m, wet
asphalt 35.2 m. Wet behavior is more pronounced during cornering: a full-lock
60 km/h entry produces 1.58° peak chassis slip versus 0.89° dry. At 95 km/h
full-lock entry, peak body roll stays below 7.3° dry and 5.6° wet; yaw settles
after releasing steering. These are scripted comparisons, not player approval.

## Original strip: imported data

- Yangpyeong/Bukhangang bbox: west 127.335, south 37.575, east 127.395, north
  37.620. Local X is east; local +Z is south. Scale is metres, approximately
  5,286 × 5,004 m, without horizontal compression or vertical exaggeration.
- The 2026-10-15 OSM API extract contains 13,428 nodes and 566 ways. The
  compiler retains 412 clipped motor-road parts with original OSM way ids and
  tags. Other roads provide scouting context; only the selected riverside
  strip is rendered as playable asphalt.
- Copernicus GLO-30, AWS 2021 release, tile N37/E127: 220 × 165 retained
  samples including interpolation guard. Elevations span 24.5–426.729 m
  (EGM2008). GeoTIFF `RasterPixelIsPoint` tiepoints identify sample centres;
  do not add a half-pixel shift when reading these tags directly.
- The playable Bukhangang-ro chain uses 163 source points from 13 OSM ways;
  its original length is 3,669.456 m. A centripetal spline and approximately
  5 m resampling produce 3,669.959 m of test road. Bridge, tunnel, nonzero-layer,
  motorway/trunk and explicitly restricted ways are excluded from selection.
  A geometric crossing does not create a graph junction.
- Hwangsunwon-ro is a separate 4.24 km **reference**, not playable. Its minimum
  50 m-window circumradius is only 28 m, unsuitable for the requested flowing
  driving without redesign. Its sampled DSM grades also need review. Do not
  quietly activate it because the map looks attractive from above.

## Explicit adaptations and limits

The riverside carriageway is **14 m for the test**; this is not an OSM-derived
width claim. The source X/Z road shape is retained through a spline; there is
no invented oval or loop closure. The strip ends at the extract boundary.
Use the other-end start or turn around before the end markers.

Copernicus is a **digital surface model**, including vegetation and buildings;
it is not a survey of road decks. The road profile starts from bilinear DSM
samples, uses a 55 m moving average, smooths vertical curvature and bounds
grades to 6%. This changes the centreline height by at most 6.753 m versus the
raw samples. The resulting profile ranges from 30.365–57.589 m. The terrain
is benched locally around the road; outside that corridor it retains the
source height field. Bridge decks, detailed drainage, retaining walls,
intersection construction, off-road river/swimming behavior and final scenery
are not established by this study. The blue reservoir is a flat-elevation
visual proxy, not an imported shoreline/water classification.

The minimum 50 m-window plan circumradius is about 101.5 m; the longest
continuous stretch above 150 m radius is 1.56 km. Those are geometry screening
numbers, not certified safe speeds or proof of enjoyable handling.

The original strip has no buildings; the circuit above has three shop courts.
The existing pocha GLB, native truck
solver, input system and chase/cockpit cameras are reused. The rural handling
profile is isolated to this page; the previous stunt setup remains selectable.
The session-only valley job does not load regular Orders, progression or
tuning saves, and the study does not change game
world choices or defaults. It reads the existing saved chase-height preference
but does not write it when V is pressed.

## Rebuild and checks

Raw downloads are cached under ignored `_work/geodata-study/`. The derived,
attributed runtime extract ships at `public/data/yangpyeong-study.json`, with
source URLs and SHA-256 digests. The game and study make no live external
geodata requests. A fresh checkout can run the study from the compiled data.

```powershell
node tools/geodata-study.mjs --fetch  # fetch missing public sources only
node tools/geodata-study.mjs          # repeat compilation offline from cache
node tools/geodata-valley.mjs         # extend DSM and compile the closed circuit
node tools/bench/valley-delivery-check.mjs
node tools/bench/valley-journey-check.mjs
node tools/bench/valley-scenery-check.mjs
node tools/bench/rural-valley-check.mjs
node tools/bench/geodata-study-check.mjs
node tools/bench/rural-handling-check.mjs
node tools/bench/vehicle-tuning-check.mjs
node node_modules/vite/bin/vite.js build --configLoader runner
```

The compiler uses `sharp`, already installed by the existing asset toolchain.
It fails on missing sources, invalid heights or unsupported TIFF metadata;
there is no synthetic terrain fallback. Local `npm` was unavailable during
this pass, so Vite's equivalent build command above was used directly.

The check passes source clipping/connectivity, bridge exclusion, alignment to
DEM sample centres, metre-scale bounds, terrain/asphalt clearance across the
whole strip and road normals. Eight full traversals use the actual pocha
physics from rest with scripted steering and an 80 km/h target:

| Grip | Direction | Time | Peak | Minimum body clearance | Maximum tilt |
|---|---|---:|---:|---:|---:|
| Dry | Forward | 161.5 s | 80.2 km/h | 4.52 m | 4.23° |
| Dry | Reverse | 161.4 s | 80.2 km/h | 4.38 m | 4.55° |
| Wet | Forward | 161.8 s | 80.2 km/h | 3.85 m | 4.24° |
| Wet | Reverse | 161.7 s | 80.2 km/h | 4.13 m | 4.54° |

The table above is the previous setup. Rural profile results on the same road:

| Grip | Direction | Time | Peak | Minimum body clearance | Maximum tilt |
|---|---|---:|---:|---:|---:|
| Dry | Forward | 162.1 s | 80.3 km/h | 3.08 m | 5.40° |
| Dry | Reverse | 162.0 s | 80.3 km/h | 3.24 m | 5.41° |
| Wet | Forward | 162.5 s | 80.3 km/h | 1.32 m | 5.42° |
| Wet | Reverse | 162.3 s | 80.3 km/h | 1.50 m | 5.45° |

The controller accounts for each profile's analog steering curve; physics,
pedal/steering easing, tire forces and the full road BVH run unchanged.
`rural-handling-check.mjs` also covers real bump traversal, grass contacts,
acceleration/braking, bilateral dry/wet steering recovery, pedal release to
reverse, frame-rate-independent input ramps and complete comparison restore.
The existing `vehicle-tuning-check.mjs` still passes for normal/stunt profiles.

These are road-envelope checks. Human enjoyment, ordinary complete driving,
physical controller behavior and sustained hardware performance remain player
review. Browser smoke review on 5273 verifies loading, keyboard acceleration
(53 km/h in the captured reverse-start view), the visible existing truck and
chase view, the wet-grip switch, reset to 0 km/h and overview mode. No app
console warnings/errors were captured during that initial study review.
Current handling browser review uses Chrome: keyboard acceleration to 60 km/h,
wet course acceleration to 91 km/h and braking, actual cab rendering, complete
1,700/2,050 kg profile switches, repeated R resets and V camera cycling. The
in-app preview ran at roughly one animation frame per second during automation;
Chrome showed roughly 16.7 ms frames in these short checks. This is not a
sustained performance benchmark. Chrome logged one browser messaging connection
error; no study boot error or shader failure was observed. See the PNGs below.
Do not treat a screenshot or scripted pass as acceptance of a finished world.

## Next acceptance and development

Drive the completed circuit in both directions and visit each court through
ordinary steering. Judge whether 60–90 km/h feels relaxed, the 6% climbs and
descents feel weighty, and the shop approaches are easy to read and leave.
Complete the River Market → Hill Village delivery using ordinary driving,
parking and walking. Compare cockpit/chase and dry/wet grip. Physical gamepad
handling, sustained frame pacing, scenery composition and ordinary player
enjoyment remain human review. Further city density should follow that review;
the current three clusters are intentional.

## Sources and previews

- [OSM extract](https://api.openstreetmap.org/api/0.6/map?bbox=127.335,37.575,127.395,37.620)
- [OpenStreetMap attribution and ODbL](https://www.openstreetmap.org/copyright)
- [Copernicus public dataset and access](https://registry.opendata.aws/copernicus-dem/)
- [Copernicus GLO-30 product and notices](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)
- Plan: `tools/blender/previews/yangpyeong-study-plan.png`
- Actual browser drive view: `tools/blender/previews/yangpyeong-study.png`
- Rural handling / cockpit: `tools/blender/previews/rural-handling.png`,
  `tools/blender/previews/rural-handling-cockpit.png`
- Authored suspension course: `tools/blender/previews/rural-handling-course.png`
- Valley kits: `tools/blender/previews/valley-pine.png`, `valley-rocks.png`,
  `valley-roadside-stop.png`, `valley-shop-props.png`

The OSM-derived road records and adapted road geometry are available under
ODbL 1.0. The terrain retains its Copernicus terms and notice; see
`public/data/yangpyeong-study.NOTICE.txt`.
