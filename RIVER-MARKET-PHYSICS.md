# River Market — knockable physics pocket

Double-click [River Market.cmd](River%20Market.cmd) to start/reuse the local
server and open `/geodata-study.html`; keep that launcher window open while
playing. A localhost link alone cannot start a stopped server. Choose
**Visit physics area**. It starts the
truck at the north approach to the gold outlined pocket beside River Market.
Drive over **ten cones and two bins**, then use **Reset cones & bins** to put
them back. WASD/arrows drive, Space handbrakes, F/B exits or enters, and R
returns the truck to the road. The props are existing catalog models at their
actual catalog dimensions; no new model export is part of this pass.

![River Market physics area](tools/blender/previews/river-market-physics.png)

## Space and geography

The accepted [top-down plan](RIVER-MARKET-TEST-AREA-PLAN.md) owns the layout.
The twelve homes occupy only **A**, along +40…64 m / inland offset 20…30 m
in the existing `river-market` district frame. Positions and heights derive
from that district and the final scenery collision; there are no copied world
positions. The 24 × 10 m border is paint with no collision.

The **14 m through road**, shoulders, recovery reserve B, and delivery reserve
C start clear. Existing parking, the three door approaches and the complete
**7.23 km circuit** remain available. Source road/terrain data and static
collision are unchanged. The existing court is an authored bench on imported
terrain; the hill return remains an authored adaptation, as documented in
[the geography study](GEODATA-DRIVING-STUDY.md).

## Physics, reset and cleanup

The pocket uses the existing native `PropWorld` at 120 Hz, including truck
reaction and normal courier walking contact. Cone mass is 4.5 kg; bin mass
is 11 kg. Mesh bounds are normalized to the catalog metre extents and base
origin, matching their collision extents. Props tumble and slide; this pass
does not add fracture, deformation, a ramp or a larger skid yard.

Movable meshes never join the static BVH or vehicle bumper raycasts. There
are twelve bodies and two instanced prop meshes. The study's original truck
handling, courier modes, delivery timer and session-only rewards remain in use.

Manual reset is available in valley free drive. It refuses while paused,
outside the valley, during an active delivery, or when the truck/courier
overlaps any prop's current or home volume. Move clear before resetting.
Reset affects only these twelve handles and leaves the truck, courier,
scenery, order state and stored progress alone.

Moving debris can briefly cross an access lane. After at least five seconds,
a settled prop intruding into the road/shoulder, central delivery reserve or
an actual door approach returns individually when both its current and home
spaces are clear. Lost props use the same occupancy guard. Cleanup also runs
during deliveries. It preserves the initial impact and flight, uses no
invisible walls, and does not respawn a prop inside the player or truck.

The pocket owns cleanup through `PropWorld({autoReturn:false})`; the new option
defaults to true, retaining existing city/toy behavior. Switching study worlds
deactivates the pocket. Hidden-tab simulation is paused. No new save keys or
progression are introduced.

## Validation and limits

`node tools/bench/river-market-physics-check.mjs` uses the actual compressed
source prop meshes and the full valley with all 83 scenery collision boxes.
It checks bounds, body count, reset/occupancy/pause/delivery guards, delayed
road/door cleanup, dry/wet 20/40/60 km/h strikes, the 1.10 km fast approach at
80 km/h, court entry/exit at 35 km/h, native exit/walk/collect/re-entry, and
unchanged source/static collision data.

Related checks are `node tools/bench/valley-delivery-check.mjs`,
`npm run character-check`, `npm run stunt-check`, and
`npm run build -- --configLoader runner`. Browser evidence covers loading,
ordinary keyboard input, the reset button, active-delivery restrictions and
the visible pocket. This does not establish physical-controller feel,
sustained frame pacing or player acceptance.

The final native run passes six strikes at 20.2/40.1/60.1 km/h, dry and wet.
Peak truck reaction is 0.011 m/s and tilt stays below 2.85°. The 80.3 km/h
approach retains at least 1.95 m truck-body margin; 35.5 km/h court entry/exit
has no prop contacts. The native pickup walks 22.81 m and returns to the same
truck. The script writes a structured report to
`_work/river-market-physics/report.json`. This is a 1.10 km approach check,
not another complete circuit lap.

In-app keyboard driving displaces four props and exercises automatic cleanup.
Reset is refused near the truck, then restores all twelve once clear. Starting
a delivery disables visit/reset; Free drive releases them. Browser inspection
reports no runtime errors or warnings in this pass. The screenshot above shows
the normal playable scene, not a scripted drive.

Implementation: [pocket module](src/game/river-market-physics.js),
[study integration](src/dev/geodata-study.js),
[controls](geodata-study.html),
[native check](tools/bench/river-market-physics-check.mjs).
