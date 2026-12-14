# Harbor terraces: bounded playable layout study

The user selected this harbor direction for continued locale work. The new
route-choice variant is `/?world=harbor&harbor=routes&gameplay=stunt&intro=off&time=day&rain=off`.
It adds two inner streets within this same footprint; the original URL below
retains the oval. Direction, route roles and proposed quirks:
[`HARBOR-LOCALE.md`](HARBOR-LOCALE.md).

Launch `/?world=harbor&gameplay=stunt&intro=off&time=day&rain=off`.
Add `&foot=playground` for clocked-out physical play. Both are selectable in
Locations → Studio & review. Existing modes, building exports and defaults remain.

This is an **authored Mokpo-inspired harbor / Busan-inspired terrace study**.
It is not a geodata import or a reconstruction of either city. The reference
request targeted a candidate Mokpo waterfront bbox at longitude 126.370–126.381,
latitude 34.779–34.790. The first request failed DNS resolution. The public OSM
API request succeeded on 2026-10-12 after resuming authorized implementation.
The reference extract contains **3,186 nodes and 249 ways**: 113 highway ways,
114 tagged building ways and 29 footway/steps/path ways (the pedestrian ways
are part of the highway count). API map responses include complete intersecting
ways, so some referenced nodes lie outside the requested bounding box.

Inspected geometry includes the 50-node coastline way `134628099`, Yudong-ro,
Manho-ro, Haean-ro 163beon-gil, Yudal-ro, Dasungumi-ro and Seosan-ro. Local
evidence is `_work/harbor-reference.osm` and `_work/harbor-reference-summary.json`.
This reference supports later comparison of waterfront circulation and small
pedestrian streets; it is not a source for the current oval's coordinates.
**Actual runtime import: zero road nodes, zero building footprints and zero
terrain samples.** No government dataset, credential, paid service or new
software was used.

Reference URLs:
- https://www.openstreetmap.org/#map=16/34.7844/126.3740
- https://api.openstreetmap.org/api/0.6/map?bbox=126.370,34.779,126.381,34.790
- https://www.openstreetmap.org/copyright

OSM data, if later imported, requires © OpenStreetMap contributors attribution
and the Open Database License. No OSM-derived geometry is shipped in this pass.

The 80 m radius, two 80 m straights and 12 m carriageway occupy approximately
252 × 172 m before promenade/pull-offs; terrain is 280 × 220 m including margin.
The first 60 m curve passed dry at 75 km/h but failed the wet reverse-direction
road-only simulation, so the footprint was enlarged rather than keeping that turn.
The upper straight is 6 m above the quay. Elevations, coastline, parcel pads and
building placement are authored. Road render and collision share geometry.
Terrain conforms to authored study-road heights; existing buildings remain
upright on stepped pads. Eight placements use the six existing building types.
Three widened pull-offs serve the three existing snack shops. Two courts hold
six existing movable props, with normal shove/carry/throw/dive/recovery actions.

Harbor delivery orders cycle Pocha → Hotteok → Dumpling → Pocha; interaction is
on foot at the transformed entrance. Harbor uses separate progression and
debug tuning keys. Overdub road projection is deferred for this sloped loop.

Acceptance: dry/wet both directions; 60–80 km/h bends; brake into each bay;
overshoot, reverse and R recovery; clear side exit/re-entry; all three deliveries;
both courts; low/medium/high chase and foot camera. Automated evidence and human
driving/art acceptance must remain separate. This checkpoint does not authorize
district expansion or replacement of the existing worlds.

## Route-choice prototype validation

The continued locale pass adds two service roads inside this same footprint,
keeping the original oval selectable. `harbor-routes-check.mjs` passes three
independent loops, four welded junctions, unchanged lot support and shorter
Hotteok → Dumpling guidance (210.6 m). Eight road-only native-physics laps pass:
both new street circuits, both directions, dry/wet, using a scripted driver
that brakes before the joins. Between joins its targets are 40 km/h on Terrace
climb and 30 km/h on Market cut.

The final `HARBOR_ROUTES=1` browser check on **port 5294** passes the same eight
laps against the full building/terrain/pavement BVH. Peak tilt is 7.3°, all laps
complete without airtime, and no runtime errors are reported. It also checks
live keyboard acceleration, three on-foot shop handoffs, exit/re-entry at all
three bays, and grab/shove/throw/recovery in both courts. Initial poses and shop
interaction probes use QA teleports; this is not an ordinary delivery journey.
Clock out enters the native on-foot playground; its delivery return link keeps
the route variant. The browser also confirms the separate save and tuning keys.
The earlier run against the restricted server on 5291 failed before first
frame readiness. The server and browser on 5294 supplied the completed evidence.

Preview: `tools/blender/previews/harbor-routes.png`. Scene report:
`_work/harbor-review/routes-report.json`. The preview exposed shoulder ribbons
intersecting the road at changing grades; shoulders now share only the road's
edge, and the terrain grid is benched beneath the fine lane surfaces. A fresh
browser preview confirms the cross-road slivers are gone. Fog is scaled to
0.65 only in this variant so the waterfront and upper terrace remain legible.
Production runner build, stunt, courtyard playground and navigation checks
pass. Physical gamepad behavior, sustained frame pacing, human driving feel
and art acceptance remain unverified. Crate bowling is now implemented in the
quay service court; see [`HARBOR-BOWLING.md`](HARBOR-BOWLING.md). The remaining
proposed quirks in the locale brief are not implemented.
