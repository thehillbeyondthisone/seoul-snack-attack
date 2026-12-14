# Mokpo — first playable neighborhood

Open **Mokpo.cmd**, choose **Locations → Studio & review → Mokpo neighborhood**,
or visit `/mokpo-study.html` on this checkout's Vite server. The reviewed server
for the soundtrack pass is `http://localhost:5273/mokpo-study.html`. The launcher
uses 5273 and manages its own server.

Drive the 1.36 km circuit in either direction, or choose **Relaxed delivery**.
Park at Patchwork Pocha, press F/B to exit, walk to its door and press E/X to
collect. Drive to Upper Hotteok, park, exit and deliver at the door. Relaxed
deliveries have no deadline, decay or visible elapsed time. Starting one keeps
the current truck/courier position. **Timed run** explicitly chooses the 240 s
collection-start timer; late delivery remains possible. **Continue relaxed**
keeps carried food and destination while permanently dropping time-result
eligibility for that attempt. A new timed attempt needs a fresh collection.
Results stay in memory. **Free roaming** releases the order. C switches cockpit/chase, V cycles
chase framing, R recovers, Space/A is handbrake/jump. **Look around** opens an
orbit overview between orders; **Dry/Wet road** compares grip. Touch and gamepad
use the existing unified controls. The small map marks the two doors and courier.
**Street views** cycles harbor shop, hillside frontage and upper shop orbit
angles without moving the truck. **Hide/Show** folds the panel for visual review.
Street views and the wide overview are unavailable during an active delivery.

## Cassette player and soundtrack

Press **P** or click/tap the persistent cassette button to open the same 3D
tape deck used in the main game. All **12 tracks**, including Dive, are available
for this free-roaming listening pass. Select a cassette, use Previous/Next,
Play/Pause and Mute, and close with P, Escape, Eject or the backdrop.
Music starts on the first supported browser gesture if autoplay is blocked.

The deck releases pointer lock and freezes driving, walking, toys, food
condition and delivery timers while the song continues. Closing it preserves
any existing manual pause. Music accompanies both driving and on-foot play;
backgrounding the page pauses it, and returning resumes only playback paused
by backgrounding. A manually paused tape stays paused.

Mokpo remembers its selected tape under `snack-attack-mokpo-*`. It does not
read or write the regular game's tape choice, delivery progression or discovery
rewards. The shared `Soundtrack` default keys and ordinary tape locks remain
unchanged. No Overdub powerup or new musical discoveries are added in this pass.

Run `node tools/bench/audio-check.mjs` for playback/storage regressions and
`node tools/bench/mokpo-music-browser-check.mjs` against the running server
(`SNACK_TEST_URL` overrides the default 5273 URL) for real MP3/UI/input checks.
The browser check writes desktop and touch-layout PNGs to
`_work/mokpo-music-qa/`. Desktop and portrait checks pass; short landscape was
checked separately with `--landscape-only`. Its deck intentionally scrolls to
retain full-size touch controls; every tape and transport control is reachable.
Physical-device audio and the experience of roaming
with the soundtrack remain player review.

## Courier gear

Choose **Try courier gear**, or open `/mokpo-study.html?gear=playground` for an
on-foot start beside the side-apron toy crate and rear-facing truck hitch.
Spring Serving Tray, Festival Umbrella and Harbor Tow Reel are playable now,
with all three immediately available. **1/2/3** select, **I / D-pad right**
cycles on foot, **J / LT** uses/holds the selected item, and **L / LB** recalls
a clear tray or releases a line. Existing movement, vehicle, prop and E/X door
controls remain intact.

Place a tray, walk onto it and hold the umbrella for a steerable descent.
Attach the crate with the reel, hold to reel, then tap again near the rear hitch
to transfer the line before entering/driving the truck. The deployed tray and
truck line survive equipment changes. Gear is available during deliveries;
only its review spawn is disabled while a job is active. Progress is session
only, with no unlock/save/economy changes. [Full guide and PNGs](COURIER-GEAR.md).

Individual native checks cover spring contact/placement, capsule glide and
winch impulses. `courier-gear-check.mjs` verifies actual GLB bounds/material
budgets and all four PNG previews, real pickup/E dispatch, native apron access,
tray-to-umbrella flight/landing, reeling/hitch transfer/truck tow, pause, recovery
and carried-order isolation. A scripted combined launch reaches a 2.23 m apex
and 8.24 m travel; the native tow moves the truck 2.69 m and crate 1.94 m.
The kit is 21,108 triangles, and static BVH/source hashes remain unchanged.
See the guide for the four narrow test commands and runner build command.
Physical controller/touch-device feel, sustained cost and player fun remain review.

## Keep-level tasting tray

Choose **Keep-level delivery**, or open `/mokpo-study.html?delivery=level`.
This selects a new **Open Soondae Tasting Tray** from Patchwork Pocha, using
the existing soondae-platter and ssamjang models. Existing dishes stay intact;
the new dish is also appended to the regular Sindang menu. Collection and
drop-off keep the same native on-foot door rules and authored shop bindings.

Mokpo's tray job is untimed. A compact condition panel remains visible when
the main panel is folded. Extra body lean beyond 0.16 radians (~9.2°), or
airtime beyond 0.25 s, costs 14 condition points per exposed second. The
reused food display follows the truck's actual attitude. Damage freezes while
paused or outside the truck and never heals during an attempt. Even zero
condition remains deliverable; the result records the final percentage.
Starting another job requires a fresh collection and restores a new tray.

The initial world-up rule spoiled a normal full journey because the authored
apron joins themselves incline the truck. Mokpo therefore compares body-up
with the averaged, valid native wheel-support normals when at least two wheels
are grounded. Wall-like references, inversion, single-wheel contact and air
fall back to world-up. Normal supported grades are allowed; extra suspension
lean and jumps remain meaningful. The regular game retains its world-up rule,
baseline time decay and existing payout system. No new economy or save data is
introduced here. `src/game/keep-level-food.js` owns the shared sampler/rates;
`ValleyDelivery.stepFood()` receives native 120 Hz samples after vehicle physics.

`npm run keep-level-check` passes boundary/grade/pose tests, atomic dish
selection, pause/foot/entry gates, exactly-once and zero-condition completion,
visual attitude reset, real native calm/rough driving, drops and inversion,
and a complete 689.06 m native pickup/drive/park/walk/delivery. The journey
retains **76.43%** with no warps/reset/save access and 0.981 m maximum path
error. A supported 7.72° road grade keeps 100%; ordinary hard steering causes
loss. Controlled drop/inversion probes are QA setups, not player routes.

Browser on 5298: direct button, native F/W and on-screen collection, re-entry,
keyboard driving/cornering drops condition to 93%, then native stop/exit
preserves it on foot. Road recovery also preserves the damage. The direct
`?delivery=level` link starts at a fresh pickup, and a 390 × 844 touch layout
keeps the meter, map and controls readable. Runtime logs are clear. Evidence:
`_work/mokpo/keep-level-browser.jpg`. The activity/valley delivery,
stunt and food-display regressions and runner build pass. The separate
`snack-street-check` could not launch its standalone Chrome before any game
validation; that browser regression is unverified in this pass. Physical
controller/touch-device feel, difficulty and fun still need player review.

## Independent activities

All three are available before a job and while carrying food, with independent
session state and no cash, XP, checklist or unlock requirements:

- **Water the shop pots:** face either existing pot beside Patchwork Pocha and
  tap E/X. A 1.15 s pour adds droplets, fresh leaves and wet soil. Movement or
  entering the truck interrupts immediately; completed pots stay watered.
- **Alley toss:** find the wooden crate and gold target on the harbor shop's
  side apron. H / D-pad down grabs/throws. Actual flight and a settled landing
  trigger a brief target response; repeat whenever you like. E/X at the small
  return ring reracks only this crate when its current/home volumes are clear.
  Lost or settled access-lane debris returns safely after a delay.
- **Harbor view:** walk the 22.8 m cream-dot ribbon across the upper apron in
  either direction, without jumping. First traversal gives a brief acknowledgement;
  the route remains open on return. Vehicle proximity and teleports do not count.

E/X selects one nearest eligible, facing, reachable interaction with clear LOS.
On-screen Use and Grab/Throw buttons share the same dispatch for touch. Entering
the truck releases held toys; food remains independent. Escape / Pause freezes
timers, pouring, flight and discovery. Click the scene for mouse camera look;
Escape releases the pointer and pauses.

The activity anchors derive from the existing shop placements and district
frames. All surfaces already belong to the apron: no road, source footprint,
terrain, building, school cut or extra right of way is changed. The crate
reuses the existing Blender bowling asset; watering overlays reuse the existing
shop pots. Native prop-only backstops mirror the existing stone edges.
`PropWorld` options `staticPropContacts` and `fullGroundContacts` are enabled
only here, retaining prior defaults elsewhere. [Design](ON-FOOT-ACTIVITIES-PLAN.md)
and [mechanics test index](MECHANICS-TESTING.md).

## Photo-informed neighborhood art

![Mokpo hillside frontage art](tools/blender/previews/mokpo-neighborhood-art.png)

The 232 background shells now have original procedural facades instead of solid
blockout colours: 160 pitched/corrugated roofs among flat parapet roofs, plaster
and brick walls, 2,042 windows, metal gates, sills, pipes, meter boxes, condensers,
some rooftop tanks and antennas. Seven roadside shells receive fictional Korean
storefronts with glass panels, signs and shallow striped awnings. Threshold paving
and low side walls join nearby frontages to the existing ground.

The street pass adds 32 utility poles with sagging cable bundles and lamps,
116 graded stone retaining segments, drain grates, Korean advisory paint,
48 planted pockets, small shop display/bench pockets, and low stone/metal garden
edges behind the stopping areas. Shared asphalt,
shoulder and grass maps give surfaces metre-scale detail. Terrain under the
two aprons has an extra coarse-grid clearance margin to remove intersections.

The reference is the [KTO Borimadang / Sihwa gallery](https://english.visitkorea.or.kr/svc/contents/contentsView.do?vcontsId=34238),
viewed 2026-10-23: Yeonhee's shop (`3585921`) informs the shallow striped awning,
small display and metal-frame language; the tailor/street scene (`3585925`)
informs plaster, utility poles and restrained signboards; the hillside
(`3585932`) informs mixed cobalt/green/rust roofs; the stair alley (`3585936`)
informs stonework, rails and pipes. Photographs are visual references, not
shipped textures. Businesses, materials and placements of details are authored.
The gallery's real signs, photographs and murals are not reproduced.

This is a stylized neighborhood art pass, not a photograph-matched reconstruction
of individual addresses. Detected outlines, body height assumptions and shop
placement/entrance bindings are retained. Roofs add an authored 0.12–1.67 m
above the prior body heights. Roof/windows/cables/vegetation are visual detail;
background interiors are sealed. Poles, retaining walls, side returns and the
larger shop display furniture join the same global static BVH. No live traffic,
new streets or new persistent progression are introduced.

`src/world/mokpo-neighborhood-art.js` owns the isolated art. Eleven material
batches hold ~250k visual triangles; textures are generated once and shared.
No new dependency, downloaded art pack or per-house texture is needed. The two
existing hero-shop GLBs remain reused. The procedural model's required PNG is
`tools/blender/previews/mokpo-neighborhood-art.png`; additional shop review image:

![Harbor shop dressing](docs/plans/mokpo-neighborhood/mokpo-harbor-art.png)

## Verified source evidence

![Terrain and footprint verification](docs/plans/mokpo-neighborhood/mokpo-verified.png)

The original planning extract had no mapped building footprints in this crop.
An Overture query now supplies **239 detected buildings, comprising 240 polygon
parts**, from release **2026-10-21.0**, retrieved 2026-10-23. Their source records
identify Qian Shi et al.'s East Asian building dataset, DOI 10.5281/zenodo.8174931.
Original feature ids, polygon coordinates and provider metadata are preserved
in `verified-sources.json`; only millimetre rounding is applied in local metres.
This is detected footprint coverage, not cadastral or door-level verification.

The N34/E126 Copernicus GLO-30 tile supplies a **32 × 27 sample crop**. Its
point-centred GeoTIFF georeference is read from the file; no assumed half-pixel
shift is applied. Source road checkpoint heights range approximately **2–47 m**.
At 61 checkpoints within the comparison tile, Mapzen terrain differs by a
median **1.447 m**, maximum **3.690 m**. This is a consistency check between
elevation products, not a measured street survey. Copernicus is a surface model
including roofs and vegetation; source dates/resolutions and datums limit how
closely individual streets can be inferred.

The playable shops move from the initial boxes to positions where the existing
kit footprints fit inside these detected outlines:

| Fictional shop | Source footprint id |
| --- | --- |
| Patchwork Pocha | `5ff164a8-62da-44ef-af17-3f1bd8c3f9e4` |
| Upper Hotteok | `54dbe0de-fd85-48da-92e8-795dd1c6d0ed` |

These are authored businesses and facade replacements, not verified real shops.
Their entry records and rotated collision derive from the existing kit metadata.

## Recorded game adaptations

- Preserve the two mapped approaches as one closed circuit. Rounded corners
  differ from original alignments by at most **4.605 m**. The shared road mesh
  and native collision use the same vertices.
- Use an authored **8 m** carriageway. Smooth the source profile toward a 14%
  grade envelope, changing height by at most **7.067 m**. The rounded compiled
  profile peaks at 14.03%; the playable road spans 1.858–47.105 m.
- Lower coarse terrain below the explicit road and grade two stopping aprons.
  These cut/fill benches and flat parking pads are game construction, not source
  terrain measurements. No school-cut road is added.
- Keep 232 source footprint parts as background building shells. Body heights
  of 3.7/5.5/7 m are assumptions. Two parts receive the authored shop replacements;
  six background outlines are omitted where widened road/apron clearance conflicts.
  Original records and suppressed ids remain available for audit.
- Reuse two authored shop GLBs and the native truck/courier. The subsequent
  procedural neighborhood art pass is described above; no downloaded facade
  texture, traffic system or persistent progression is added.

## Validation and limits

The activity pass adds `npm run mokpo-activities-check`: native pot approaches,
movement interruption, pause, session changes while carrying food; four 22.8 m
walking/sprinting traversals in both directions; two real grab/hold/throw target
landings; guarded own-only rerack/cleanup; held-prop vehicle release; single
keyboard E/gamepad X edge dispatch; prop-only capability without stunt bailouts.
Source/collision hashes stay unchanged. The four original dry/wet laps still
pass. Complete native timed and relaxed journeys include the active toy physics:
689.06 m driving, 0.981 m maximum tracking error, 130.25 s for the timed result;
the relaxed result exposes no elapsed time. Existing valley delivery, character,
stunt, props and harbor bowling checks pass, as does the runner production build.

Browser on 5298: native F/W door approach, on-screen collection, planter watering
while carrying food, on-screen crate grab and native H throw with a real target
landing, relaxed/timed switching and pause. No runtime warnings/errors reported.
Screenshot: `_work/mokpo/activities-browser.jpg`. Physical controller/touch-device
feel and subjective fun remain player review.

`npm run mokpo-check` tests the actual full-scene collision and native controllers:
1,020 full-width road support probes; clear courier capsules and door LOS; four
complete laps (dry/wet, both directions), about 29 km/h peak, under 1.5 m maximum
tracking error, under 13.1° tilt, with no airborne time. A continuous ~689 m
pickup/drive/park/walk/delivery journey completes in about 130 s after collection
without warps, resets or save access. The scene retains one global static BVH.

The browser check covers actual data/GLB loading, native keyboard F/W/E pickup,
timer start and same-truck entry. Additional driving, cockpit, wet/overview
controls and runtime console checks are recorded alongside the screenshots.
After the art pass, the same checks pass with every new static collider present:
1,020 support probes (maximum height difference 0.076 m), all four complete
dry/wet laps with unchanged tracking/tilt limits, and a continuous 689.06 m
delivery in 130.25 s with maximum tracking error 0.981 m. The full journey caught
an upper-court side wall intruding into its turning approach; side walls and
garden edges now begin behind the shop centre, and the journey passes again.
A finite-coordinate
check also covers every generated visual vertex. The browser repeats actual
F/W/E collection, F re-entry, driving at 22 km/h with four wheel contacts,
all three street-review angles, panel hiding and a clean runtime console.
The runner production build passes. Recorded reports accompany the screenshots.

These are automated/emulated checks; physical controller feel, sustained frame
pacing and the user's fun/art acceptance remain open. The remaining sparse
coverage is a source limitation; this pass does not invent additional building
locations or claim complete coverage of the real neighborhood.

Existing valley delivery checks, camera-input/navigation/launcher checks and
the runner production build also pass. The new `ValleyDelivery` job option
preserves the original default entrance ids for the valley.

## Reproduce

Runtime data ships in `public/data/mokpo-study.json`; a fresh checkout needs no
Python, API key or source download to play. `npm run mokpo-build` regenerates it
from the checked-in verified source crop and initial plan. Run
`node tools/mokpo-verified-plan.mjs` to regenerate the evidence sheet.

Raw source downloads remain in `_work/mokpo/`. The optional extraction script
`tools/geodata/mokpo-sources.mjs` reads those cached files and records SHA-256
digests. Building retrieval used the official `overturemaps` 1.0.2 reader with
`--bbox=126.3710,34.7793,126.3783,34.7853 -f geojson --type=building`.
All installed reader packages are task-local in ignored scratch, not runtime
dependencies. Full URLs, credits and license terms: [source notice](docs/plans/mokpo-neighborhood/NOTICE.md).
