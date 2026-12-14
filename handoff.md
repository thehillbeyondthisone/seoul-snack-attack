# Seoul Snack Attack — current handoff

Read this first. It records only the current state, active boundaries, and next
work. The chronological journal through 2026-09-28 is preserved at
[`docs/archive/handoff-through-2026-09-28.md`](docs/archive/handoff-through-2026-09-28.md).

## Current playable work

- **Midnight Delivery / 심야 배달** is the separate, private Mokpo release.
  Launch **Play Midnight.cmd** (packaged loopback port 5364) or the Vite
  page `/midnight.html`. Use `npm run midnight:release` to refresh the
  standalone EXE and ZIP in `_work/`. Read [the player guide](MIDNIGHT-DELIVERY.md)
  and [packaging notes](MIDNIGHT-RELEASE.md) for controls, source notices
  and the distribution boundary. The original game and study remain available.
- The runtime starts in `src/midnight/main.js`. `night.js` owns the private
  save, 30 stamps, chapter flow and rhythm scoring. `orders.js` wraps native
  delivery, `market.js` drives 109 loose dishes, `rally.js` runs the two
  Gimbap courses, `steam.js` runs the cross-hill flight and `festival.js`
  handles the responsive sky. `band.js` and `percussion.js` follow the six
  singers. `parking.js` and `foot-rest.js` handle rest on shop inclines.
  `road-camera.js` handles free look, centering and rear view. `cargo.js`
  and `milk-union.js` attach the order and ground the milk followers.
  `ghost.js` records local circuit runs separately from the portable
  best time. `shoal.js` and `tidal-wake.js` add a southern tidal-flat
  detour. The five fish set rescue bits in `run.shoal` until the reunion
  at singer 2 changes it to 32. The journal still has 30 stamps.
  `cheese.js` tethers five physical dishes with Q + E and releases
  them with a fresh Q. `sauna.js` runs the western cold plunge. Each
  cooled egg sets one bit in `run.spa`. Seven unlocks the rolled towel.
  `sauna-site.js` supplies collision only to Midnight and opted-in test
  fixtures. Test with `npm run midnight:sauna` and `npm run midnight:cheese`.
  `opus-route.js` maps six 08 stops beside the singers on a closed,
  grade-aware arc. `octobus.js` carries Bori between stops, `octo-rider.js`
  seats the courier and `opus-signs.js` paints the boarding marks and LED
  displays. `npm run midnight:bus` checks simulated pad and touch trips.
  Riding is transient and the coach's wake must never grant stamps.
  `photo-angle.js` checks the subject's silhouette at open and reset.
  `tape-level.js` pairs measured durations and loudness with the original
  tapes. Keep the stock recordings intact. The trims and early cues only
  apply in Midnight. Run `npm run midnight:audio` after changing the mix.
  The striped awning pins Silver Hairtail Market at q33. `galchi-site.js`
  places the stalls and their collision on the waterfront. `galchi.js`
  links the bell, cassette and 120 Hz chimes without writing progress.
  Run `npm run midnight:galchi` for contact and browser checks. Refresh
  the three procedural previews with
  `node tools/bench/midnight-galchi-browser.mjs --previews`.
  The Shift menu's sign shop unlocks a truck design for each singer
  and the concert. `sign-paint.js` changes atlas chips and sign maps
  only in Midnight. `run.paint` travels with the backup. `footfall.js`
  plants the courier's shoes, `spill.js` buffers stunt recovery and
  `tumble.js` fits the moving body to the ground. `save-guard.js`
  pauses stale tabs to protect the current shift.
  A long bell hold in Feast mode calls the magpie and tiger. `tiger.js`
  tests real plates against the mouth opening. `tiger-art.js` poses the head.
  Older backups keep their records and start with a zero tiger best.
  Story and menus support English and Korean. Title Options includes
  JSON shift backup and restore without copying device settings.
- Run `npm run midnight:check` for isolated gameplay and presentation,
  `npm run midnight:drive` for native road and delivery trials and
  `npm run midnight:browser` for a real browser campaign. `midnight:streets`
  checks world detail and backup transfer. `midnight:journeys` covers both
  journals, all tickets, side jobs, race and lap. Browser checks use local
  Playwright or `PLAYWRIGHT_MODULE` and a disposable profile. After packaging,
  `npm run midnight:verify` exercises the actual EXE with all twelve MP3s,
  the lost parcel story and a continuous Korean campaign through the encore.
  `midnight:ghost` tests two real laps and a reload. `midnight:shore`
  checks both beach drives. `midnight:sprint` tests a race win and loss.
  `midnight:complete` runs 30/30 from scratch in both languages. See the
  packaging notes for `midnight:soak` and `midnight:audio`. Use
  `midnight:verify:full` for both 30/30 journeys through the actual EXE.

- **Mokpo now has the existing cassette player and soundtrack.** Open
  `http://localhost:5273/mokpo-study.html` or **Mokpo.cmd**. P or the persistent
  cassette button opens the full 3D deck; all 12 tracks are available for this
  listening playtest. Previous/Next, Play/Pause and Mute work while driving,
  walking or carrying a delivery. Opening the deck releases pointer lock and
  pauses gameplay, toys, food condition and delivery timers while music plays;
  P/Escape/Eject/backdrop closes it and preserves any earlier manual pause.
  Backgrounding pauses music without overriding a manually paused tape.
  Mokpo remembers its tape under `snack-attack-mokpo-*`, with no main-game
  selection/progression/discovery writes. Shared stereo defaults stay intact.
  Audio/storage regressions, Mokpo activity checks and runner production build
  pass. Live browser verified selection, playback controls and Eject with no
  console warnings/errors. Real-MP3 desktop checks also verify timer/physics
  suspension, continued music, resumed driving and selection reload/isolation.
  Portrait touch fits; short landscape intentionally scrolls, with every tape
  and transport control reachable (landscape checked separately). The narrow
  browser harness and play instructions
  are in [Mokpo details](MOKPO-PLAYABLE.md#cassette-player-and-soundtrack).
  Next: play freely with the soundtrack and decide what feels missing before
  adding activities or musical discoveries. Physical-device audio and player
  feel remain review. The user's direction is an original, fantastically weird
  place to roam, with the soundtrack as a character; Promise Mascot Agency is
  a shared sensibility, not a blueprint.
- Latest authorized batch: **Spring Serving Tray, Festival Umbrella and Harbor
  Tow Reel** are playable together in Mokpo. Open
  `http://localhost:5298/mokpo-study.html?gear=playground` or **Try courier gear**.
  1/2/3 select; I/D-pad right cycles on foot; J/LT uses/holds; L/LB recalls or
  releases. Tray placement survives equipment changes, an airborne umbrella
  extends a native bounce, and the crate line can transfer to the truck's rear
  hitch. All three are immediately available session toys, including during
  deliveries; no unlock progression, economy or save writes. Review spawning
  is between jobs only. The user's explicit approval authorized this batch.
  Models were built/exported/rendered through live Blender MCP in their own
  scene, with all four required PNGs in `tools/blender/previews/`.
  `npm run courier-gear-check` passes actual GLB/bounds/budgets, real door pickup,
  native bounce/glide/landing, hand reel/hitch/vehicle tow, pause, recovery,
  delivery isolation and disposal. Character/stunt/input, Mokpo activities,
  keep-level native and legacy valley delivery regressions and runner build
  pass. Browser verified gear placement, bounce/glide, on-screen attachment,
  native reeling and rear-hitch transfer. Controller/touch feel, sustained
  performance and fun remain player review. See [the guide](COURIER-GEAR.md).
- Latest playable mechanics batch: Mokpo now has **independent on-foot
  activities**: interruptible watering at the two existing pickup-shop pots,
  a native crate toss with a forgiving target/guarded cleanup, and a continuous
  22.8 m harbor-view walk on the upper apron. All remain available with food
  carried; progress stays in the session, with no activity economy/checklist.
  **Relaxed delivery** is the default choice with no deadline; **Timed run**
  keeps the explicit 240 s challenge, and **Continue relaxed** preserves the
  food/destination while ending timing eligibility. Starts preserve current
  position. One nearest E/X action is dispatched; on-screen Use/Grab/Throw,
  mouse camera look and Escape/Pause are available. Assets and static geography
  are reused unchanged. PropWorld's static-contact/eight-corner-ground options
  apply only to this toy. Native activity checks, four dry/wet laps, complete
  timed/relaxed deliveries with activity physics, existing prop/stunt/bowling/
  valley/character regressions and runner build pass. Browser on **5298**:
  actual collection, watering with food, grab/throw and a target landing,
  timing transition and pause; no app warnings/errors. Physical-controller/
  touch-device feel and fun remain review. See [Mokpo details](MOKPO-PLAYABLE.md),
  [design intent](ON-FOOT-ACTIVITIES-PLAN.md), and the new complete
  [mechanics test index](MECHANICS-TESTING.md). Play before adding activities.
  **Keep-level delivery** now selects a new Open Soondae Tasting Tray, also
  available directly at `?delivery=level`. Native 120 Hz lean/airtime samples
  drive its visible condition meter; no idle decay/deadline, safe on foot,
  and even zero condition can finish. Normal supported grades are allowed:
  world-up alone spoiled the full route on authored apron joins, so this
  isolated job uses valid wheel-support normals for road-relative lean.
  Regular Orders retains world-up and its prior economy; new dish appended
  without remapping existing dishes. Complete native delivery retains 76.43%;
  native calm/rough/slope/drop/inversion, activity and shared delivery/stunt/
  food-display checks and build pass. Browser actual driving loses 7%, native
  exit preserves 93%; no runtime warnings/errors. Standalone Snack Street
  browser harness could not launch Chrome before game validation.
  Unlockables direction: early physical gear/costumes with bits of light
  magic, surreal powers as endgame-ish discoveries. Nine unimplemented
  candidates are in [the brainstorm](UNLOCKABLES-BRAINSTORM.md); its first three
  now have the playable prototypes described above. Other candidates remain
  proposals. Moving traffic remains tabled; courier echoes keep their gate.
- New isolated **Mokpo neighborhood**: open **Mokpo.cmd** or `/mokpo-study.html`,
  also in Locations → Studio & review. The user approved the 600 m plan, terrain/
  building verification and a small playable slice. Both OSM approaches form a
  1.36 km circuit with a session-only Pocha → Upper Hotteok job; F/B exits/enters,
  E/X collects/delivers at the real authored doors, C switches cockpit. Source
  evidence: 239 Overture buildings / 240 polygon parts and a georeferenced
  Copernicus crop cross-checked at 61 points. Source footprints now replace the
  original plan's missing-coverage assumption. Two kit shops fit detected
  outlines; 232 background masses use assumed heights. Explicit road/grade/
  apron adaptations and six omitted background outlines are documented in
  [MOKPO-PLAYABLE.md](MOKPO-PLAYABLE.md). Native dry/wet laps both directions,
  full delivery journey, old valley delivery and runner build pass. Reviewed
  browser/server: **5296**; initial **5273** probe timed out. Physical-controller
  feel and fun/art acceptance remain review. Existing worlds remain available.
  The authorized photo-informed art pass now replaces plain background masses
  with 232 detailed shells (160 pitched roofs, plaster/brick, gates/windows,
  seven fictional shopfronts), plus poles/wires, drains, stone retaining faces,
  planted pockets and shop displays. Source outlines and both driving routes
  stay intact. **Street views** cycles three orbit angles; **Hide** folds the
  panel. Original shared procedural textures, one global BVH, and the native
  full delivery/four laps still pass. Required preview:
  `tools/blender/previews/mokpo-neighborhood-art.png`. Photo/art scope and limits
  are in `MOKPO-PLAYABLE.md`; source coverage remains incomplete.
- Current map direction: the user reaffirmed the **fast, open Yangpyeong river/hill
  circuit**, with room for physics play and run-over props. The
  [River Market plan](RIVER-MARKET-TEST-AREA-PLAN.md) details a 600 × 600 m source
  crop while retaining the full 7.23 km circuit. Three top-down sheets show
  real DSM/OSM context, a measured north prop pocket, recovery and protected
  delivery access. The [first physics pocket](RIVER-MARKET-PHYSICS.md) now adds
  ten cones and two bins, a clear-home guarded reset button and delayed safe
  cleanup of settled access-lane debris. Choose **Visit physics area** on the
  valley page. Native props stay outside the static BVH; geography and the
  full fast circuit remain unchanged. **[Terrace Air](RIVER-MARKET-TERRACE.md)**
  now builds the selected 128 × 16 m real-terrain jump about 700 m south of the
  market: mapped branch access, graded entry/runway, reused ramp, landing and
  braking room, a stopped/backing bay and a physical return. **Try terrace
  jump / Retry run** give a short free-drive loop with native airtime, landing,
  clean-stop scoring and session best. The first 6% crossfall pulled ordinary
  keys away from the ramp; the central ±3 m lane/ramp are now cross-level, with
  outer grading. Full-width bay/return joins and underlying terrain are welded.
  Sources and all 14 m of fast-road asphalt remain unchanged. Jump scoring
  and warps disable during deliveries. **Fun and repeatability are the gate
  before any further scenery**; automated passes do not establish player fun.
  The [scout](RIVER-MARKET-JUMP-PLAN.md) remains the earlier planning snapshot.
  **River Market.cmd** starts/reuses the valley page directly.
  A stopped localhost server caused the last dead link; the page was restored
  and checked in-browser. Keep the launcher server window open while playing.
- Harbor comparison: the earlier **harbor town with hillside backstreets,
  a fast coast road and playful shortcuts** remains playable.
  See [`HARBOR-LOCALE.md`](HARBOR-LOCALE.md).
  New bounded route-choice prototype:
  `?world=harbor&harbor=routes&gameplay=stunt&intro=off&time=day&rain=off`,
  also in Locations → Studio & review → Harbor route playground. It adds an
  8 m Terrace climb and a 6.5 m Market cut inside the existing harbor footprint,
  with four welded junctions and three loops. The original `world=harbor`
  oval remains available. The variant owns separate save/debug keys and keeps
  the existing shops and driving defaults. **Naru Crate Club** now adds
  two-throw crate bowling in the quay service court; choose **Harbor Crate Club**
  in Studio & review for a nearby clocked-out start. H/D-pad down grabs/throws;
  E/X at the gold-button stand reracks. Scores and best stay in the session.
  Models, rules, previews and MCP-only Blender source: `HARBOR-BOWLING.md`.
  **Air Mail** now adds an optional workshop loading jump: follow gold arrows
  east at 35–45 km/h, or follow cream COAST arrows along the clear 12 m bypass.
  The apron entry and landing share native BVH collision with the MCP-authored
  ramp. Source, PNGs and checks: `HARBOR-LOADING-RAMP.md`.
  **Cat’s Cut** now connects the upper rear terrace to Cloud Dumpling on foot,
  through a lantern garden and a tiny Daldal Toast frontage. Follow fish tiles;
  the two 1.35 m gates physically refuse trucks. E/X beside Chairman Mackerel
  gives an optional cat greeting between jobs. Studio & review → Cat’s Cut
  courtyard uses `&foot=courtyard` for a nearby on-foot start. Source, PNGs and
  checks: `HARBOR-COURTYARD.md`. The toast window is scenery, not a fourth job.
  Larger harbor art and the remaining proposed quirks are still to do.
- Start here: **Quick Start [1] — Snack Street + Overdub**,
  `?world=pilot&building=stunt-block&gameplay=stunt&intro=off&time=dusk`.
  `Quick Start.cmd`, `quickstart.bat` and `npm run quickstart` share this default.
- The launcher and backtick **Locations** menu have three main choices:
  Snack Street + Overdub, Seoul City, and The Drain / Abyss.
- The bare site URL still opens `?world=expanse2` — the full Seoul rebuild.
- Deterministic Overdub review: add `&overdub=review`, or use the collapsed
  **Locations → Studio & review** section. Inspection tools are kept there.
- On-foot direction test: add `&foot=playground` to the stunt route, or choose
  **Studio & review → On-foot courier playground**. Starts beside six movable
  props; shove, target throw, and dive/recovery earn session-only mischief.
  No delivery timer; Reset playground restores the complete toy arrangement.
  Design and next play questions: [`ON-FOOT-PLAYGROUND.md`](ON-FOOT-PLAYGROUND.md).
- Building review: `/building-pilot.html`; playable assembly:
  `?world=pilot&building=street-assembly&intro=off&props=off`.
- Real-geography driving study: `/geodata-study.html`. Actual Yangpyeong OSM
  roads + Copernicus 30 m terrain, with a **7.23 km closed river/hill circuit**,
  three shop courts and nine reused authored buildings. **Drive circuit**,
  **Start in hills**, or **Visit** a court. The 3.67 km original strip remains
  a separate comparison. Separate page; game defaults remain unchanged. Details and
  evidence: [`GEODATA-DRIVING-STUDY.md`](GEODATA-DRIVING-STUDY.md).
  Defaults to a new **Rural truck · FC5 inspired** handling profile, with
  **Previous setup** comparison, existing cockpit on C and an authored
  suspension/grip course. Expand **Road & handling controls** while driving.
  **Start delivery** parks at River Market for a session-only Patchwork Pocha →
  Moon Hotteok / Hill Village job. F/B exits/enters; E/X collects/delivers on
  foot within 2 m of the authored door and with clear LOS. The 480 s timer
  starts at collection. **Free drive** cancels the job and restores review
  spawns; no regular/stunt saves or progression are read or written.
- Legacy comparisons remain available at `?world=proc`, `?world=expanse`, and
  `?world=block`. Do not remove or silently redirect them.

## Active state

Right-stick camera look now uses frame seconds in both the main game and valley
page, preserving the previous 60 Hz speed in chase, cockpit and on-foot views.
Mouse/touch travel stays unscaled. `npm run input-look-check` covers fixed and
variable refresh rates, axis directions, deadzone and pointer consumption.

The valley page now has a separate single-job gameplay slice using the same
native courier and the existing food catalog. The shortest road direction is
3.30 km; court access brings the complete route to about 3.39 km. Either
direction is valid. Park, leave the truck and collect at River Market, drive
to the hills, then park and deliver at Moon Hotteok. The timer starts at
collection, late delivery remains possible without a time tip, and results
stay in memory. Starting again restarts the fixed job; Free drive cancels it.
Review world/district warps and handling comparisons are disabled while
active; Free drive releases them. Native capsule collision uses the valley's
existing BVH through a one-identity-tile adapter; refresh its bounds after scenery merges.
The pickup truck starts parallel to the shortest route at about a 33 m court
offset. Exiting near the pickup faces the courier/camera toward the door.
Study-local parking holds the truck when outside/entering once speed is below
2 km/h with at least two grounded wheels: skip vehicle stepping and zero both
velocities. Entering driving mode releases the hold; mode changes clear
filtered inputs. Keep this behavior isolated from the regular game.

The stunt route remains a separate gameplay slice. It uses two repeated
Blender test-street blocks, its own save/tuning keys, the pocha truck, an
on-foot courier, six movable props, a shallow ramp, and a fixed Patchwork
Pocha-to-Cloud Dumpling delivery.

Collection and delivery require the courier to leave the truck, stand within
2 m of the named shop entrance with clear line of sight, and press E/X. The
timer starts at collection. The route awards controlled drift, ramp landing,
and courier-recovery bonuses. H/D-pad down grabs or throws a nearby light prop;
F/B while moving bails out; Space/A recovers.

Overdub is an opt-in, session-only 30-second stunt power-up on K/controller
Menu. Full mode projects one Butterchurn/MilkDrop canvas plus a restrained
animated colour bed across the entire 12 m stunt road. Both visual layers sit
beneath route paint and have no collision. Gentle and Off remove the road
projection without changing rewards. A completed delivery refills the charge.

Full combines blue/rose road filaments and MilkDrop highlights, two violet/pink
tire-contact wakes with pearl filaments, and a broad violet/pearl skyline band.
Real lateral slip widens the wake and bends nearby road imagery; bass accents
the light. Trails curl and dissolve in 1.65 seconds. The skyline stays above
the roofs with depth testing. The road has a soft entrance, the sky unfolds
over two seconds, and both fade through the final three seconds. Pause freezes
effect time; Gentle/Off and Dive remove the projected layers.

The user approved a stunt chase-camera adjustment in this pass. The pocha rig
now uses 10.5 m distance, 4.5 m height, 1.1 m look-up and 0.14 s velocity
look-ahead so the rear tires and nearby wake remain visible. Normal vehicle
framing and cockpit view retain their own values; garage swaps reset framing.

The review-only disclosure offers **Run drift pass**, **Look east/west**,
**Freeze / resume**, and **Record drift + music** with a downloadable WebM.
It applies scripted controls through real physics and freezes during the slide;
it is not an ordinary player drive. It refuses to run during an active order.
Restart street clears the review freeze. Normal play does not load this helper.

The regular game, its saves, cassette selection, and non-stunt handling remain
separate from the prototype.

## Last verified state

Terrace Air: 68 continuous phase cases include nine native jump/stop/back/turn/
return journeys and a missed-ramp recovery; four fixed-pedal unsteered dry/wet
awards; six full-brake probes begun only after station 88 and landing settling.
The latter stop by station 98.83 with at least 21.75 m of nose clearance before
the station-123 stopping line. 2,193 runway, 625 bay and 385 return support
probes pass; 6,496 fast-road height comparisons are unchanged. Both directions
of 80 km/h dry/wet bypass and native delivery pickup/walk/re-entry pass with
the feature enabled. Reused GLB deck/collision error is zero. Ordinary browser
W/coast/S/Space driving earns a real 0.675 s / 8.07 m landing and clean stop,
with ~0.25 m lateral drift after the crossfall fix. Physical-controller feel
and the user's repeat-play fun decision remain open. No scenery assets added.

River Market: the full-scene `river-market-physics-check.mjs` passes actual
GLB/collider sizing, twelve dynamic bodies, guarded reset and delayed road/C/
door cleanup (including an inverted cone), six dry/wet 20/40/60 km/h strikes,
the 1.10 km 80 km/h approach and 35 km/h court access, plus native pickup/walk/
re-entry with unchanged source/static collision. In-app keyboard driving
displaces four props; occupied reset refuses, clear reset restores twelve,
and active deliveries gate the controls. No app errors/warnings reported.
Valley delivery, character and stunt checks and the runner production build
pass. Preview and scope:
`RIVER-MARKET-PHYSICS.md`. Physical-controller feel remains player review.

Cat’s Cut: full-scene native walking/sprinting completes both directions
without jumps (~29 m south approach to Dumpling door), both pedestrian gates
refuse the actual truck, and native WASD/E walks the fish trail, pets the cat
and discovers the route. Cat head/tail/chime/heart are imported Blender parts;
pause and active-order gates protect the optional greeting. No toy progression
is saved. Character, stunt, courier playground, audio and navigation checks,
the eight-lap / three-handoff harbor regression and runner build pass. The
courier's capsule seam guard now ignores walkable floor corrections so uphill
movement works; existing wall, jump, dive and recovery checks pass. Model,
export and render used live Blender MCP only. Player/controller feel is review.

Air Mail: six full-scene native jumps at 35/40/45 km/h targets, dry/wet,
land cleanly with 0.45–0.58 s airtime and no bumper strikes. Four coast
bypasses peak near 75 km/h with no airtime; four apron crossings are flush,
dry/wet in/out. A live keyboard W/coast/S pass lands and the existing
delivery jump style is earned from native samples. No free-drive storage
changes. Full-scene report and in-game PNG: `HARBOR-LOADING-RAMP.md`.
Model/export/render used live Blender MCP only; keep its recipe outside
the headless catalog. Physical-controller feel and player fun remain review.

Crate Club: the native-physics check clears a real two-throw 6/6 spare. The
keyboard browser pass on **5294** grabs/carries/throws both crates, scores 4/6,
walks to the stand and reracks with E while preserving best, with unchanged
storage and no runtime errors. Pause and active deliveries block the minigame.
The harbor regression passes all eight road laps, three shop handoffs, bay
entry/exit, both earlier courts and clock-out return with 15 props / 14 bodies.
Stunt, courier-playground, navigation and production runner build pass.
Evidence and limits: `HARBOR-BOWLING.md`. The kit was modelled, exported and
rendered solely through live Blender MCP; keep that requirement for revisions.

Harbor route prototype: `harbor-routes-check.mjs` and its full-scene browser
variant pass eight native-physics laps (two inner-road circuits, dry/wet,
both directions), three shop handoffs, all bay exits/re-entries and both toy
courts. Clock out enters the on-foot playground and preserves the route variant
in its return link. Scene report and PNG: `HARBOR-LAYOUT-STUDY.md`. Production
runner build, stunt, courier playground and navigation checks pass. Reviewed
server: **5294**. These are scripted/QA checks, not player driving acceptance.

On-foot playground: `courier-playground-check.mjs`, `npm run stunt-check`,
`npm run character-check`, `npm run debug-navigation-check`, and the runner
production build pass. In-app keyboard review on 5273 earned each of the three
discoveries through real prop physics; reset and tape-deck pause/resume were
checked. Controller feel and whether the toy is fun remain player review.

Combined road / wake / skyline pass, 2026-09-29:

- PASS: `overdub-visuals-check.mjs`, `overdub-drift-check.mjs`,
  `overdub-sky-check.mjs`, `stunt-camera-check.mjs`, `audio-check.mjs`
  (all under `tools/bench/`), `npm run stunt-check`,
  `npm run vehicle-tuning-check`, and `npm run build -- --configLoader runner`.
- Composition checks cover the road loop seam and paint order, soft fades,
  bounded 30 Hz source rendering, pause/resume time, mode changes while paused,
  renderer failure fallback, Dive, restart and resource ownership.
- In-app browser on this checkout at **5273**: road/wake/sky together, all three
  chase presets, cockpit, east/west roof occlusion, and Gentle/Off removal.
  Recorded slide: 42 km/h, four ground contacts, 4.97 m/s lateral slip, 300 wake
  vertices. No runtime/shader warnings or errors reported during review.
- Evidence: `_work/overdub-pass/road-wake-sky-chase.png`, road/cockpit stills,
  and `road-wake-sky-with-music.webm` (canvas video plus cassette audio).
  The clip uses scripted controls through real physics, not keyboard driving.
- The standalone keyboard browser checker failed before game inspection at
  `Runtime.enable`; its previous success is not current-pass proof. The in-app
  browser supplied this pass's visual evidence.
- Restart after a frozen slide releases the freeze and refills Overdub. Full
  is restored; the ordinary Snack Street route is left ready to drive.

These checks do **not** establish physical-gamepad behavior, sustained hardware
frame cost, ordinary five-minute driving feel, or final player art acceptance.

## Current gate / next useful review

The map direction is the fast valley circuit and bounded River Market
physics area in `RIVER-MARKET-PHYSICS.md`. Review ordinary keyboard/controller
strikes, reset clearance, debris recovery and a normal delivery beside the
pocket. The harbor remains a separate playable comparison
described in `HARBOR-LOCALE.md`. Play its route variant and compare the same
Hotteok → Dumpling job via coast and Market cut; try Terrace climb without
an order, then clock out for the two courts. Review turn visibility, braking,
exit clearance and whether learning the cuts feels rewarding. The streets are
a bounded blockout inside the original oval, not final harbor art. The next
play review is Crate Club, Air Mail and Cat’s Cut: try bowling, the workshop
jump and coast bypass, then find the upper courtyard and greet the cat. Test
rerack, driving, narrow gates and on-foot camera with a physical controller.
All three use MCP-authored assets;
human fun/art acceptance remains open.
Keep the larger asymmetric shoreline / hillside expansion
behind a reviewed 2D street/block/plot plan.

The [Mokpo plan](MOKPO-NEIGHBORHOOD-PLAN.md) now has an explicitly authorized
[playable comparison](MOKPO-PLAYABLE.md). New source footprints and terrain
supersede the first plan's missing-data notes. The school-cut road remains
rejected. Source evidence, original outlines, estimated building heights and
authored game grading remain distinct; neither dataset is a street/door survey.
The fast valley remains a separate play direction and comparison.

### Preserved valley comparison

The valley study prioritizes fast open roads, sweeping hills and small
shop districts. The user's Far Cry 5 reference primarily means **vehicle
weight, suspension and handling**. The user authorized hill-route and shop
expansion: `/geodata-study.html` now has 2.40 km of the real river road plus a
4.83 km authored same-bank return. The new hill bends have ~147 m minimum
radius, ~6% maximum grade and 30–165 m road heights. The hill profile changes
the raw DSM by up to 132 m; this is explicitly an authored game adaptation.
River Market, Hill Village and Orchard Court each reuse three authored
buildings, set back 48 m from the road centre, beside tapered stopping courts.
The through road stays 14 m wide. Buildings, courts and terrain share one BVH;
entrances derive from metadata and stable placement keys. Four new Blender
kits dress the valley with 447 clustered pines, 21 rock groups, 56 reed tufts,
one open roadside shelter and three court prop groups. Pines/reeds/signs are
visual; rocks/shelter/props add 83 static boxes to the same global BVH.
The user rejected the kit's art quality; treat these as temporary blockout
models pending a stronger art pass, especially the pine silhouette.
Source-derived bank dressing respects the DSM water proxy and skips road
bench edits. Court clutter clears parking and all entrances. Kit batches use
240 m culling tiles and an 850 m distance, with shadows off. Each kit has its
required PNG at `tools/blender/previews/valley-{pine,rocks,roadside-stop,shop-props}.png`.
Building groups cull by district beyond 700 m, terrain spacing is
24 m and all fine road/court surfaces remain explicit. A small map follows the
truck. Compile with `node tools/geodata-valley.mjs` from the original study
data and cached DEM; compiled data ships for a fresh checkout.

Valley surface detail now defaults on: generated asphalt aggregate/repairs,
gravel and grass albedo/normal/roughness at world X/Z scales 8/4/6 m. Nine
shared mipmapped maps cost about 6 MiB; the untextured source water proxy gets
one extra terrain draw. Road & handling controls → Surface detail toggles the
comparison without changing physics. The one-off `_work/surface-detail-check.mjs`
passes unchanged position/normal vertices, 540 matching BVH hits, UV seam,
water exclusion, toggles and disposal; journey and production build pass.
Chrome verifies the visible maps/off-on toggle, but the tab was throttled near
1 Hz, so high-speed perception remains player review. Evidence:
`tools/blender/previews/valley-surface-detail.png` and `valley-surface-off.png`.

`valley-delivery-check.mjs` passes the real doors, 2 m/LOS eligibility,
native exit/walk/collect/re-entry, timer/pause, exactly-once on-time/late
results, restart/free drive, save isolation and refreshed courier collision
after the shared BVH is rebuilt. `valley-scenery-check.mjs` passes layout,
source banks, support, GLB bounds, budgets/previews and full road/court/nine
entrance collision clearance. `valley-journey-check.mjs` also completes native
exit/walk/collect/enter → 3,307.7 m continuous scripted road/court drive →
park/exit/walk/deliver with all 83 scenery parts: 181.8 s from collection,
298.2 s remaining, 80.3 km/h peak, 1.57 m maximum lane error and 4.96° tilt.
It forbids resets/teleports after initial spawn and save access. Both benchmark
and browser trucks start parallel to the shortest route; the benchmark uses
a 32 m court offset versus approximately 33 m in the browser, and keeps parking
physics running instead of using the app's hold. The latest Hill Village
browser sample is 186 draws / 290,147 triangles / 16.6 ms, with no app runtime
errors. These do not establish an ordinary complete delivery journey,
physical controller behavior or sustained frame pacing.

Final keyboard browser smoke review covers the parallel pickup, native
exit/walk-around/collect/re-enter, timer start, cyan road guidance and Free
drive. The on-foot parking latch held an exact hillside truck pose for 76
simulated seconds. Visible-frame samples varied from 16.7 to 33.4 ms; one
extension-style messaging error surfaced. Evidence: `valley-delivery.png`,
`valley-scenery-kit.png` and `bank-reeds.png` under `tools/blender/previews/`.

`rural-valley-check.mjs` passes four complete 80 km/h target laps, dry/wet both
directions, with at least 1.32 m body margin and under 5.5° tilt; all three
court entries/exits complete at 35 km/h. The original `geodata-study-check.mjs`
still passes both profiles and eight full traversals. Runner production build
passes. Chrome verification covers new world loading, district spawns,
cockpit, reset and hill keyboard acceleration. An older background Chrome tab
was throttled to ~1 fps; a fresh tab renders normally. Human complete laps,
court feel, sustained frame pacing and physical gamepad acceptance remain
player review. The east-bank tight hillside reference is still not playable.

### Separate stunt review

Play the stunt URL above with an actual controller if available. Check:

1. whether the drift wake and skyline ribbon work together in chase/cockpit views;
2. ramp approach, landing, prop impacts, bailout, recovery, grab, and throw;
3. a complete ordinary pickup-to-delivery run without debug teleports;
4. frame pacing during a full Overdub charge, compared with Off.

The scripted music clip is ready for visual review. An ordinary drive and
controlled Full-versus-Off frame-time comparison remain next. Character echoes
and wider world expansion wait for acceptance of this combined street scene.

Do not call those items passed from automated or emulated-browser evidence.

## Boundaries worth preserving

- Keep stunt gameplay isolated by its route, profile, and storage keys.
- Keep authored Snack Street shop bindings in the pilot and isolated valley
  study; do not add them to the regular city roster without approved placements.
- The rejected 74-node rich-layout substitution stays isolated in
  `expanse-blueprint.js` / `expanse-rich-runtime.js`; it is not the live city.
- Preserve the validated `world=expanse` comparison and all legacy routes.
- A custom Blender model is unfinished without
  `tools/blender/previews/<id>.png`; show that PNG when reporting the model.
- Use the narrowest relevant check after a change; use the runner config loader
  for production builds in restricted environments.
- Port 5273 may already serve an older bundle. Probe it before reuse; if needed,
  run this checkout on a different port and report which one was reviewed.

## Where deeper context lives

- Concise proven invariants: [`TRUTHS_SEOUL-SNACK-ATTACK.md`](TRUTHS_SEOUL-SNACK-ATTACK.md)
- User-facing launch, controls, and feature details: [`README.md`](README.md)
- Building workflow: [`WORLD-BUILDING-PILOT.md`](WORLD-BUILDING-PILOT.md)
- Stunt/Overdub direction: [`REACTIVE-CITY-POWERUP-PLAN.md`](REACTIVE-CITY-POWERUP-PLAN.md)
- Moving traffic reference (tabled until implementation):
  [`docs/plans/traffic-reference.md`](docs/plans/traffic-reference.md)
- Source-backed Mokpo neighborhood proposal: [`MOKPO-NEIGHBORHOOD-PLAN.md`](MOKPO-NEIGHBORHOOD-PLAN.md)
- Full historical record: [`docs/archive/handoff-through-2026-09-28.md`](docs/archive/handoff-through-2026-09-28.md)

Update this file by replacing stale state, not by appending a new dated diary.
