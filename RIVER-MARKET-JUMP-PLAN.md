# River Market — terrace jump scout

**Scout snapshot; the playable follow-up is [Terrace Air](RIVER-MARKET-TERRACE.md).**
The source-screen report and map below retain the proposal's original
conditional status. The implemented version resolves access and banked joins,
and cross-levels the central driving strip after keyboard play exposed camber
pull. Its measured source grading and actual truck checks are in the follow-up.

Original proposal: reserve a
**128 × 16 m** uphill corridor about **700 m south of River Market** along the
source riverside road. Its landward position keeps the fast road, market
physics pocket and delivery frontage outside the jump footprint. This is a
location study, not a playable jump or an accepted service-road loop.

![Source map and corridor profile](docs/plans/river-market-jump/jump-plan.png)

The [source/native scout report](docs/plans/river-market-jump/scout.json),
[map generator](tools/river-market-jump-plan.mjs) and
[scout generator](tools/river-market-jump-scout.mjs) retain the coordinates,
clearances, profiles and source hashes. Source credits are in
[NOTICE](docs/plans/river-market-jump/NOTICE.md).

## Location and space

Candidate `L128-S148-O92` has local centre **X −2408.897, Z 136.378 m**
(approximately **127.337658° E, 37.596274° N**). X is east, Z is south;
the study origin is 127.365° E, 37.5975° N. Drive the proposed jump toward
NNW, uphill along heading −3.05094 radians.

| Reservation | Length | Station from start |
| --- | ---: | ---: |
| Run-up | 60 m | 0–60 m |
| Ramp footprint | 8 m | 60–68 m |
| Landing and settling | 20 m | 68–88 m |
| Braking / runout | 35 m | 88–123 m |
| Extra margin | 5 m | 123–128 m |

Start testing at **35–45 km/h**. These are spatial reserves, not measured
site acceleration, flight or stopping distances. The 16 m corridor includes
lateral recovery room; a final ramp width and shape have not been selected.

The sampled corridor edge is **76.7 m from the current fast-road edge**,
**36.5 m from the nearest mapped branch centreline**, and more than **650 m
from the authored market doors**. Solid scenery has about 30 m of sampled
radius clearance. These are grid-screen measurements, not continuous swept
truck-envelope acceptance. Visual forest dressing overlaps the proposed
footprint and needs selective clearing in a later implementation.

## Real terrain and the access condition

The source surface rises from about **39.1 to 45.8 m EGM2008**, with a
**4.3% mean longitudinal grade** and **2.8% mean cross slope**. Those are mean
grades. Local cross slopes reach about 11% in the interpolated DSM. A 1 m
sampling comparison estimates roughly **1.4 m maximum source cut/fill** to
a cross-level longitudinal plane, or **1.5 m against the current native mesh**.
The finer sampling interpolates the same roughly 30 m source; it adds no
survey detail. No existing broad terrain flattening hides this corridor's
source relief.

Access should follow mapped **Bukhangang-ro 873beon-gil, OSM way 593436487**
from its shared river-road junction, then a roughly 38 m connector to the
southern run-up. The mapped branch is source context: it does **not** yet have
a playable road surface. A new source-aligned surface must meet the existing
road without occupying or narrowing its 14 m through lanes or shoulders.

The illustrated landward return is a proposal, with a **24 × 24 m stopped
turning bay** beside stations 96–120 m and a 6 m wide return track.
**Keep the entire straight runout clear, stop first, then back/reposition into
the bay.** Its illustrative turn at station 108 m does not shorten the 35 m
braking reserve. This maneuver has not been driven. A source-based banked
bay fit needs up to **1.94 m source / 2.06 m native grading**; the shortened
108 m return can join the bay at a proposed 6% descent, with about 1.38 m
maximum source edits across its width.

The original turn beyond the northern end is rejected at about 29% source
grade. The current branch connection reaches about 15% native grade; it also
needs an explicit constructed surface. **The access is not ready to drive.**
The bay/return target is connected at one join, but the runway crossfall
transition, southern connector and branch still need one welded construction
profile. The next implementation step must resolve those joins, then test
the real truck's turning envelope, braking and passage through every join.

The direct eastward exit is rejected: it crosses the existing cut bank at
roughly **17% source / 34% native grade**. The landing and runout must remain
on the terrace, with a low-speed return to the southern junction. No jump
path uses the market court, recovery pocket, pickup doors or delivery parking.

## Evidence and limits

The scout screened **4,500** combinations within 1 km along the river road
either side of River Market. Eleven passed the declared source and clearance
thresholds; three overlapping 128 m options occupy this terrace. Near-market
options failed raw relief / grading screens, even where the current authored
bench looked flatter. The selected option remains conditional on access.

Native rural-truck comparisons on a **synthetic flat surface** measured
19.56 m acceleration to 45 km/h and 19.19 m braking to 2 km/h on wet grass.
The existing Air Mail ramp shell on flat test terrain landed 6.2–9.7 m beyond
the lip at 35–45 km/h target speeds. These support reserving generous space;
they do **not** validate this sloping site. The flat comparison data and
reproduction script remain in `_work/river-market-jump/physics-study.*`.

Checks for this work: scout source hashes and unchanged native collision;
independent 1 m corridor source/native sampling; source road-node connectivity;
plan rendering and visual inspection. No ramp, source data, runtime road or
terrain geometry was changed. Copernicus GLO-30 is a DSM containing vegetation
and buildings, and OSM coverage does not establish a vacant real-world plot.

## Opening the playable physics area

Double-click [River Market.cmd](River%20Market.cmd). It starts or reuses the
local server and opens `/geodata-study.html`; keep the server window open
while playing. A localhost link cannot start a stopped server. The `valley`
launcher profile and existing port-recovery checks pass. The restored page
was verified in the browser with **Visit physics area** and no warning/error
console entries. Choose **Reset cones & bins** when the truck and courier
are clear. The jump shown above remains a plan.
