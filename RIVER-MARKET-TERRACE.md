# Terrace Air — River Market jump and stop

This is a bounded driving prototype on the selected real-terrain terrace,
about 700 m south of River Market. **Fun comes before further scenery.**
The first goal is a readable, repeatable jump with useful speed choice,
controlled landings, braking room and a quick retry. Measured physics checks
establish function; they cannot certify that an ordinary player finds it fun.

![Terrace approach](tools/blender/previews/river-market-terrace.png)

![Native keyboard landing and clean-stop result](tools/blender/previews/river-market-terrace-result.png)

## Play

Double-click [River Market.cmd](River%20Market.cmd), then choose **Try terrace
jump** on `/geodata-study.html`. This selects the existing Rural truck.

- Aim for **35–45 km/h at the ramp**, lift off the throttle, land, then brake
  on the straight. W / RT accelerates; S / LT brakes; Space / A handbrakes.
- A result requires real airtime, a controlled landing and a stop inside the
  runout. The display shows airtime, flight distance, a score and session best.
  A miss or impact stays visible; no jump is awarded for a reset or warp.
- **Retry run** immediately returns to the approach. It preserves the session
  best and clears the current attempt. R / Y still means **reset to road**.
- For a physical return, stop on the complete straight, back/reposition toward
  the marked bay, turn at low speed, and follow the return arrows south. The
  bay at stations 96–120 m does not shorten the braking reserve.
- Start a delivery to test the ordinary job. Jump warps/retries and scoring
  disable while a job is active. The separate cones/bins pocket remains intact.

No jump results enter normal saves, delivery tips or progression. Pausing or
hiding the page freezes simulation; world changes, exiting the truck and
delivery activation invalidate an unfinished run.

## Source geography and construction

The source OSM road and Copernicus DSM files are unchanged. Access follows
**Bukhangang-ro 873beon-gil, OSM way 593436487**, from its actual shared node
5661326544 with the river road. The branch is now an explicit game surface.
The connector, jump, stopped bay and return track are authored adaptations;
they are not claims of existing real-world stunt facilities or vacant land.

The runway retains the terrain's approximately **4.32% uphill grade**. Its
central **6 m travel strip is cross-level**, including the reused 4.8 m wide
ramp. Crossfall blends over 2 m on each side toward an authored 6% outer
crossfall fitted to the DSM. The first banked version pulled ordinary
unsteered keyboard driving away from the ramp; the central strip removes
that hidden pull.

The **128 × 16 m** runway retains the planned 60 m approach, 8 m ramp,
20 m landing/settling zone, 35 m braking reserve and 5 m extra. The stopped
bay is 24 × 24 m. The 6 m return track, entry and exit use connected graded
surfaces; bank transitions are checked across their widths. The fast road's
entire **14 m** asphalt remains unchanged, with no jump object in its lanes.
The market doors and delivery court are more than 650 m away.

Metre-spaced interpolated DSM audits estimate maximum surface edits of
**1.16 m at the runway, 2.19 m at the stopped bay, 1.45 m at the return,
0.65 m at the entry and 0.53 m at the source branch**. The DSM has roughly
30 m source spacing and includes vegetation/buildings; denser interpolation
does not add surveyed detail. These are driving-surface edits, not a claim
that the original terrain mesh already supported the course.

A bounded fine terrain patch replaces coarse triangles beneath construction,
blends to the existing terrain boundary and stays below the explicit driving
surfaces. Overlap selection prioritizes actual footprints; a discovered bay
underlay ridge was removed. Entry/exit crossfall joins share their target
function. Collision and visible driving surfaces use the same geometry.

The existing MCP-authored **Air Mail loading ramp** supplies the deck and
shell. Its working profile remains 8 m long and 1.25 m high. A graded transform
places the same exported working shell in the native BVH and renderer. The
harbor sign is filtered out; no new model or scenery asset is added. Existing
visual trees/reeds in the driving footprint are cleared after deterministic
placement, preserving the distant layout. Functional paint supplies arrows,
speed, landing, braking and stopped-turn cues; it has no collision.

## Verification and the fun gate

The full native check uses the actual 2,050 kg truck, wheel metadata,
120 Hz controls, complete valley/building collision and scenery collision.
Scripted route trials do not write poses or velocities after their initial
spawn. They include road entry, jump, stop, actual backing and turning, return
to the same source junction, off-line recovery, wet/dry bypasses and delivery
pickup/walking/re-entry. A separate fixed-pedal, unsteered test protects the
ordinary keyboard approach from a path-following controller hiding problems.

Validation evidence is recorded in `_work/river-market-terrace/report.json`
and per-phase traces. The complete strict run passes:

- **68 continuous phase cases**, including nine full jump/stop/back/turn/return
  journeys and a physically recovered missed-ramp line, with no post-spawn warps.
- **Four fixed-pedal unsteered dry/wet runs** launch at 37.48–43.33 km/h, earn
  real results and drift at most 0.253 m laterally.
- **Six dedicated braking probes** maintain 35/40/45 km/h through the landing,
  wait for stable contact and station 88, then use full filtered brakes. They
  stop at stations 94.53–98.83: worst braking distance 10.77 m, with at least
  21.75 m of truck-nose clearance before the station-123 stopping line.
- **2,193 runway, 625 bay and 385 return-width support probes** match the native
  deck. **6,496 main-road comparisons** retain the original road heights.
- **80 km/h bypasses** in both directions, wet and dry, stay grounded without
  bumper impacts. The complete scene keeps the same 83 solid scenery parts.
- Native pickup, **22.81 m on foot**, E collection and re-entry pass with the
  terrace enabled. The scorer and actual reused-GLB checks pass; the deck's
  transformed visual/collision vertex error is **0 m**.

An ordinary in-app browser W/coast/S/Space pass after the crossfall fix earns
a **0.675 s, 8.07 m flight and 602-point clean-stop result**, without steering
or hidden pose/control injection. A repeat earns 601 points with 8.05 m flight;
quick retry preserves the best and clears the current result. Active delivery
disables both jump buttons and prop reset; free drive restores them, and the
twelve existing props still reset correctly. These are automated normal-key
probes, not a human fun assessment. The initial banked version missed the ramp with
more than 6 m lateral drift under the same kind of key input. This is a
concrete playability improvement; human fun and physical-controller feel
remain a playtest gate.

The production runner build and existing prop/delivery regressions pass.
The final fresh browser load has no warning/error console entries and leaves
Try terrace jump enabled in free drive. Browser evidence is in
`_work/river-market-terrace/browser-probe.json`. The ramp sidecar is fetched
normally and injected into world construction; removing a development-only
public-JSON import warning preserved the collision mesh byte for byte.

```powershell
node tools/bench/river-market-terrace-check.mjs
node tools/bench/terrace-jump-check.mjs
node tools/bench/terrace-ramp-visual-check.mjs
node node_modules/vite/bin/vite.js build --configLoader runner
```

The next scenery pass stays on hold until ordinary play answers these:

1. Does the first approach make the speed, launch and braking choice clear?
2. Do slower and faster runs feel different while remaining recoverable?
3. After a clean landing or miss, does retrying feel worth doing several times?
4. Is the physical turn/return enjoyable enough to use alongside quick retry?

A successful automated run is not a positive human answer to those questions.
Fix feel, readability and repeat friction before adding decorative content.

## Implementation

- [Source-based layout, surfaces and terrain patch](src/world/river-market-terrace.js)
- [Valley integration](src/world/rural-valley.js)
- [Reused GLB visual and collision matching](src/world/terrace-ramp-visual.js)
- [Functional route paint](src/world/terrace-guidance.js)
- [Native-pose session challenge](src/game/terrace-jump.js)
- [Page controls and fixed-step integration](src/dev/geodata-study.js)
- [Original scout snapshot](RIVER-MARKET-JUMP-PLAN.md) and
  [source attribution](docs/plans/river-market-jump/NOTICE.md)
