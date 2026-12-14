# Naru Harbor — locale direction and first route prototype

Working name: **나루 항구 / Naru Harbor**. An invented Korean harbor town for
Seoul Snack Attack. The user selected a harbor town with hillside backstreets,
a fast coast road and playful shortcuts. The project stays Seoul Snack Attack;
the locale's name is provisional.

## What makes this place worth driving

The town should feel like a place the courier knows better after every job.
Keep the truck's weight and suspension, and give that weight something useful
to do: carry momentum around an open coast bend, brake into a shop bay, then
thread a smaller street that saves distance. Familiarity should improve a run
without requiring a faster vehicle.

The target is a compact harbor neighborhood backed by a hill. The water gives
orientation, the upper shop terrace gives a visible destination, and a service
lane lets an observant driver cut through the town. Long sightlines belong to
the coast; shop streets should reveal the next turn before a player needs it.
Keep open approaches, recovery space and clear entrances. Density should frame
decisions, rather than turn every delivery into bumper collisions.

## Playable now

`/?world=harbor&harbor=routes&gameplay=stunt&intro=off&time=day&rain=off`

Locations → Studio & review → **Harbor route playground**. The original
`world=harbor` oval remains the handling comparison. Both use the existing
280 × 220 m terrain and eight building placements. The route prototype reuses
the building kit; Crate Club adds three original Blender prop templates and
the workshop has an original loading ramp and sign. Cat’s Cut adds a complete
authored courtyard with a small toast-window frontage beside upper Dumpling House.
No new imported geography is part of this work.

| Road | Job in the town | First handling target |
| --- | --- | --- |
| Coast loop | Broad, readable momentum route; three shop pull-offs | Existing 12 m road and 75 km/h scripted comparison |
| Terrace climb | A gentler, wider inner connection between the two shop levels | 8 m wide; 40 km/h between junctions |
| Market cut | A shorter, winding lane beside the two physical play courts | 6.5 m wide; 30 km/h between junctions |

Four shared junction nodes make three independent loops. The two new streets
are open strips, with no accidental closing segment. Junction aprons replace
the raised inner pavement and kerb in the turning openings. Road rendering and
collision share geometry. Branch terrain follows the same road heights; the
shop foundations, real entrances and bays stay in place. Quay court clutter
now sits along the pad's north edge to clear the bowling lane.

Hotteok → Dumpling now has a 210.6 m shortest road route through Market cut.
Distance is guidance, not a promise that it is quicker: turning and braking
can make the longer coast competitive. The scripted driver anticipates the
junctions and slows to 18 km/h. These are deliberate turns, not full-speed
merges. Orders still require parking, exiting and interacting at the door.

The route variant has its own save and debug tuning keys. Clock out through
the harbor panel for the on-foot toy courts; the return link keeps this route
variant. There is no new progression or reward system in this pass.

## Playable Crate Club

The quay service court now has **two-throw crate bowling**: hurl a wooden
delivery crate at six upright fish crates, then rerack with E/X at the gold
button stand. H / D-pad down grabs and throws. Scores and session best stay
in memory; deliveries keep their own cash and progression. This is available
between jobs and in clocked-out play. Choose **Harbor Crate Club** in the
review destinations for a nearby on-foot start. See [`HARBOR-BOWLING.md`](HARBOR-BOWLING.md)
for rules, MCP-only Blender source, previews and validation.

## Playable workshop jump

The lower quay workshop now has **Air Mail**, an optional loading ramp beside
the coast. Follow gold **JUMP** arrows east at 35–45 km/h to take the low steel
ramp and land in the gold box. Cream **COAST** arrows follow the full 12 m road
around it. The apron has a flush entrance and open runout; neither shops nor
the bowling court sit in the landing. Clean landings use the existing optional
stunt bonus. [MCP source, previews and checks](HARBOR-LOADING-RAMP.md).

## Playable Cat’s Cut courtyard

Glazed fish tiles lead through a foot-only pocket garden beside upper Cloud
Dumpling. **Cat’s Cut / 고양이 샛길** links the rear terrace approach to the
snack frontage through two narrow pedestrian gates. A striped **Daldal Toast**
window, planted pergola, lanterns and fish-shaped laundry make the small route
recognizable. Its resident cat, **Chairman Mackerel**, turns toward visitors;
E/X beside the bench gives an optional purr and heart between jobs. Walking
the full route reveals it once per session. No saved reward is attached.
[MCP source, previews and checks](HARBOR-COURTYARD.md).

## Quirks to prototype next

| Place | Proposed playable quirk | Why it belongs here |
| --- | --- | --- |
| Shop orders | Optional extra-broth job with a smooth-driving tip | Gives flowing coast driving a different purpose from aggressive shortcut driving |

The entries above are proposals, **not implemented features**. Crate bowling
the workshop loading jump and Cat’s Cut are implemented places to review.
Each quirk needs a clear trigger, visible outcome, quick recovery and a normal
delivery route that stays clear. Avoid compulsory waits and random loss of an
order. One well-tested physical toy is more useful than several decorative
interactions.

## Art and world shape after route review

The current oval remains visible in this first prototype. A final harbor
should grow into an asymmetric shoreline and a legible hillside district.
Treat that as a later plan review, with actual clearance and route checks,
rather than immediately filling the empty ground with buildings.

- Coast: low workshop frontage, loading yards, water gaps and one distant
  harbor landmark. Protect the view around the next bend.
- Market: narrow mixed-use shop fronts, patched paving, an open service court
  and signs readable from the delivery approach. Keep movable clutter inside
  the play courts, beyond doors and truck parking.
- Terrace: stepped building pads and a few recognizable rooflines above the
  quay. The upper destination should be visible from below.
- Favor a few authored close-up objects and reuse the existing building kit.
  Do not treat the rejected valley scenery as finished art.
- Review any larger 2D street/block/plot plan before extrusion. Preserve the
  current fast-road comparison and native courier / vehicle physics.

## Review gate

The route geometry check covers graph connectivity, shop and court support,
road guidance, junction openings and eight scripted native-physics laps:
both service-road loops, dry/wet, both directions. It does not establish
ordinary driving feel, controller acceptance or final art quality.

Browser evidence, including full building/terrain/kerb collision, is recorded
separately in `HARBOR-LAYOUT-STUDY.md`. Human review should compare the same
Hotteok → Dumpling job via coast and cut, then visit both courts. Watch for:
late turn visibility, annoying braking, courier exit clearance and whether a
shortcut is satisfying enough to use again. Keep a route only if it is fun to
drive without an order.

Commands:

```text
node tools/bench/harbor-routes-check.mjs
node tools/bench/harbor-layout-check.mjs
$env:HARBOR_ROUTES='1'; node tools/bench/harbor-browser-check.mjs
```

The browser check uses a private temporary Chrome profile and scripted initial
poses. Its manual physics laps and interaction-state probes are QA evidence,
not a human delivery playthrough.
