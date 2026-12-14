# River Market — bounded valley test-area plan

**Status: accepted layout; first prop pocket implemented.** The original 2D
artifacts below remain the planning snapshot. The playable ten-cone/two-bin
pocket and reset are documented in [River Market physics](RIVER-MARKET-PHYSICS.md).
The [jump scout](RIVER-MARKET-JUMP-PLAN.md) selected a separate terrace south
of this crop, now playable as [Terrace Air](RIVER-MARKET-TERRACE.md).

The direction is the existing fast, open Yangpyeong river-and-hill map. Develop
one small area in detail while keeping the complete **7.23 km circuit**
available for continuous driving and the River Market → Hill Village delivery.

## Plan and evidence

- [600 × 600 m context plan](docs/plans/river-market/river-market-plan.png)
- [River Market court and proposed pockets](docs/plans/river-market/river-market-yard.png)
- [Whole circuit and fast approach](docs/plans/river-market/river-market-network.png)
- [Source data, geometry measurements and draft zones](docs/plans/river-market/river-market-plan.json)
- [Reproducible plan generator](tools/river-market-plan.mjs)

The first crop is **600 × 600 m**, centred on the current River Market road
station at local coordinates **[-2129.855, 31.481, -540.250] m**. The centre's
height identifies the road station; it is not a proposed flat height for the
whole crop. The crop is a detailed work area within the larger map.

The crop contains **1.897 km of mapped roads across eight OSM ways and seven
actual shared-node junctions**. Side roads are source context, not newly active
driving routes. There are no OSM building footprints in this crop's extract;
the three visible storefronts are the existing authored game buildings.

Proposed reserves have been measured on a 1 m grid against the native court
mesh and road/terrain/building collision, with separate scenery-radius
exclusions. They remain **design proposals, not accepted driving footprints**.
The complete scenery collision, swept truck manoeuvres, impacts, debris spread
and fun still need the playable follow-up. Positions derive from the existing
district frame and transformed entrance records.

## Real geography and authored adaptation

Use the existing OpenStreetMap road data and Copernicus 30 m DSM as the
geographical foundation. Keep their provenance, attribution and local
coordinate transform visible in the plan metadata. The DSM supports broad
terrain shape; it does not resolve kerbs, loading ramps or a surveyed yard.

The current circuit combines approximately **2.40 km of real river road** with
a **4.83 km authored same-bank return**. The latter is not a mapped real road.
Its designed hill profile changes raw DSM heights by as much as 132 m.
The 14 m carriageway, terrain benches, shop courts, building placements and
entrances are authored game adaptations. Show source heights and existing
adapted surfaces separately; label any future cut/fill or new yard explicitly.
Preserve the original riverside strip as a comparison.

## Existing court and protected access

River Market already contains the Service Workshop, Patchwork Pocha and Ochre
Walk-up. The district owns a tapered pull-off extending approximately 110 m
each way along the road. At its centre the explicit court extends from the
road edge at offset 7 m to offset 61 m; its width falls toward both ends.
The asphalt driving region reaches offset 39 m at the centre. This is not a
vacant 220 × 54 m rectangle.

Parking cues are centred around offset 32 m. The three building placement
origins sit at setback 48 m and along offsets −18/0/+18 m; actual footprints
and entrances must be measured from their metadata. Existing shop scenery
also occupies part of the outer court.

Keep the full **14 m through road**, shoulders, readable court entries, pickup
parking, courier exit/re-entry space and Pocha's on-foot door approach clear.
Collection remains within 2 m of the real transformed entrance, with clear
line of sight and E/X. Props and play approaches must not cross that access.
Play pockets are optional diversions beside normal travel and delivery.

| Reserve | Along / inland offset in district metres | Size and purpose |
| --- | --- | --- |
| A: north prop pocket | +40…64 / 20…30 | 24 × 10 m; first run-over prop test |
| B: recovery | −54…−30 / 20…30 | 24 × 10 m; keep empty for low-speed recovery |
| C: delivery | −28…28 / 20…41 | 56 × 21 m; parking, courier access and re-entry |
| Pedestrian strip inside C | −28…28 / 38…41 | 3 m continuous strip; individual connectors to actual doors |

A has 275/275 support samples, a 4.8 cm court-height range, at least **7.73 m
clearance from the through-road edge** and **26.38 m from the nearest door**.
Its raw DSM is 37.23–40.10 m while the existing court is 31.46–31.51 m:
this is an existing authored bench, not a naturally flat yard. B and C also
pass support/clearance checks; exact sample results are in the JSON. An earlier
B location had up to 8 cm of terrain above the court, so the plan moves it
10 m along the road rather than requiring a terrain fix in this pass.

The example strike line enters A from the north taper and returns toward the
road before C. Start slowly; steering, braking and flying props require native
testing. Keep existing static scenery in place, and do not drive the toy line
through pickup parking. The highlighted **1.10 km existing approach segment**
extends beyond the detail crop; the complete circuit remains available.

## First playable follow-up: a small knockable yard

After reviewing the plan, add roughly **a dozen native movable props** across
the north pocket: primarily existing 4.5 kg cones and 11 kg bins. The drawing
shows ten cones and two bins as an example. Keep B clear for recovery and use
a short, open strike line with room to reverse or leave the court.

Reuse native rigid-body movement and provide a clear, session-only reset for
these handles. The same light objects can later support courier shove,
carry and throw. Verify actual mesh and collision sizes before placement.
These objects tumble and slide: **fracture, crushing, soft deformation and
stacked-crate destruction are outside this first follow-up**. Decorative
rubbish is visual, not a soft-body obstacle.

The first follow-up now wires `PropWorld` fixed-step vehicle pose, prop stepping,
truck reaction and render updates into the valley page. Movable bodies stay
outside the static BVH and bumper raycasts. Keep the count small: the solver caps
awake bodies at 32 and skips prop-pair collision above 24; it explicitly does
not promise stacking. Preserve delivery parking behavior and save isolation.

## Reserve larger driving toys for a verified site

Do not squeeze a skid yard or jump into the pickup forecourt. First locate
supported land using the source terrain and actual court/building geometry,
then show the required authored grading and access in a revised plan.

- A useful skid yard needs roughly **55–65 m square**, including runoff, for
  an initial 30–40 km/h handling review. This is a search requirement, not a
  confirmed available parcel.
- An optional low jump needs a straight corridor around **90–110 m long and
  14–16 m wide**, with separate approach, ramp, landing and braking/runout.
  The existing Air Mail ramp is a possible asset reference. Its 35–45 km/h
  harbor evidence does not validate the valley's heavier rural truck.

Keep both features deferred until their full footprints fit without using
the through road, river, pickup parking or shop entrances as recovery space.

## Delivery phases and acceptance

1. **Review the 2D plan.** Verify source/adapted terrain, crop dimensions,
   through-road width, tapered court shape, full building bounds, entrances,
   parking and draft pocket exclusions. Report measured conflicts and terrain
   support before accepting a pocket. Produce updated images and JSON together.
2. **Build only the accepted prop pocket.** Integrate the existing native
   solver, reuse the light prop catalog and add reset. No handling retune,
   new progression or large terrain expansion is required for this step.
3. **Validate the complete local journey.** Check dry/wet strikes at 20 and
   40 km/h before evaluating 60 km/h; verify visible motion, bounded truck
   reaction, settling, reset and reverse/recovery. Check the fast bypass and
   both court entry/exit directions with the normal rural profile. Complete
   park → exit → walk → collect → return → drive without debug repositioning.
   Repeat the existing narrow valley delivery/scenery/journey and through-road
   checks affected by the implementation, then the runner production build.
4. **Review ordinary play, then expand.** Check physical-controller access,
   chase/cockpit visibility, frame pacing and whether the optional pocket is
   enjoyable. Only then select a terrain-supported larger toy footprint.

For this planning-only pass, validation concerns reproducible source geometry
and artifact consistency. Future native-physics and browser checks establish
function and clearance; human driving feel and controller acceptance remain
separate review gates. See [the current geography study](GEODATA-DRIVING-STUDY.md)
and [project contracts](TRUTHS_SEOUL-SNACK-ATTACK.md) for the existing boundaries.

Regenerate offline with `node tools/river-market-plan.mjs`. It verifies the
cached OSM digest, clips source geometry, checks court support and point-sampled
clearances with scenery-radius exclusions, and writes three SVG/PNG sheets plus JSON and a
[source notice](docs/plans/river-market/river-market-plan.NOTICE.txt).
The cached raw OSM is required for regeneration; the saved artifacts can be
reviewed without it. No game runtime or source dataset is modified.
