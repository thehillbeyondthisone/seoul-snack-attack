# Mokpo neighborhood — source-backed 2D review

The user approved this top-down neighborhood plan after the robotaxi-city
reference discussion, then authorized terrain/building verification and a small
playable slice. **Current result: [Mokpo playable](MOKPO-PLAYABLE.md).** The sheets
below preserve the original planning snapshot. Their missing-data notes describe
that first OSM-only extract; new Overture and terrain evidence supersedes those
gaps. Existing valley and harbor comparisons remain available.

![600 m neighborhood plan](docs/plans/mokpo-neighborhood/mokpo-neighborhood-plan.png)

## What this plan establishes

The 600 × 600 m crop is centered at longitude 126.37465, latitude 34.78230.
It retains the cached Mokpo shoreline and connected Haean-ro / Yudal-ro /
Borimadang-ro alignments. The school and former factory site provide real
context boundaries. A and B are fictional delivery access anchors on source
road nodes, not existing snack shops or verified door positions.

| Approach from A to B | Plan length | Role to compare |
| --- | ---: | --- |
| Haean-ro coast leg + Yudal-ro | 698.8 m | A short waterfront leg followed by the upper approach |
| Borimadang-ro | 653.9 m | More winding frontage and alternate corner sequences |

Borimadang is 44.9 m shorter in plan. That does not establish which route is
quicker or more enjoyable. Both routes share the same endpoints; all segments
come from original source ways and shared OSM nodes, without invented joins.
Lengths exclude future bays, walking, road-height changes and driveway access.
The 152.8 m dotted direct-cut idea intersects the mapped school grounds and is
rejected. The first prototype should compare the two real approaches before
inventing additional shortcuts.

## What to build after geography and layout review

The dashed rectangles reserve **study areas**, with eight close-up kit buildings
as the initial art budget: three at the pickup frontage, three at the upper
delivery frontage and two along the winding approach. Their boxes avoid mapped
road/path centrelines, school grounds and the factory site, but physical road
widths, setbacks, real occupancy and access have not been established. Doors,
parking, walking strips and foundations still need an actual layout.

Reuse the existing Korean kit for the first comparison, then adapt the art to
the compact roofs, lower alley frontages and harbor-facing layers in the official
Sihwa/Borimadang reference photographs. Do not assume the existing four/five-story
kit exactly matches this neighborhood. Background mass can remain batched;
close-up entries need deliberate composition and the existing metadata bindings.

The former factory is a candidate orientation landmark: industrial roofs and
chimney silhouettes referenced from the city record. Its OSM polygon is a site
outline, not a survey of the individual structures. Do not place an invented
factory mesh and describe it as an accurate reconstruction.

## Missing evidence and next useful work

![Wider source coverage](docs/plans/mokpo-neighborhood/mokpo-source-context.png)

The cached wider extract has 114 tagged building ways, but **none intersects
this crop**. These are inhabited streets; blank map areas are unknown, not vacant.
The gold hatch means unresolved terrain, not a measured hillside or contour map.
No local DEM or surveyed road heights were available in this source package.

Before extrusion, resolve the three terrain/access questions in `plan.json`:
upper-junction grades and visibility; school-edge benches/retaining walls; and
waterfront carriageway, kerb and stopping-bay space. Then turn the study areas
into explicit plots, doors and clear access strips. Where real geography needs
playable grades, wider roads or new parking, record those edits separately.

This bounded comparison does not replace the current fast valley direction or
establish driving feel. Any later 3D slice needs native dry/wet driving, ordinary
delivery and human fun/art review before larger scenery work.

## Rebuild and validation

Run `node tools/mokpo-neighborhood-plan.mjs`. The checked-in source snapshot
supports offline regeneration of both PNG/SVG sheets and `plan.json`.
`--refresh-cache` explicitly rebuilds that snapshot from the ignored original
`_work/harbor-reference.osm` cache; it does not fetch new data.

The generator asserts source-node existence and finite coordinates, full route
containment in the crop, original shared-node edge chains, school/cut intersection,
and study boxes clear of mapped centrelines and the two mapped context sites.
These are planning-geometry checks, not truck clearance or terrain validation.

Sources, licensing, photo shortlist and evidence limits:
[`NOTICE.md`](docs/plans/mokpo-neighborhood/NOTICE.md).
Machine-readable provenance and geometry:
[`plan.json`](docs/plans/mokpo-neighborhood/plan.json).
