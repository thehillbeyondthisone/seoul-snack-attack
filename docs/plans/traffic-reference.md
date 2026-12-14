# Moving traffic — deferred reference

Status: tabled at the user's request on 2026-10-23. Read this when implementing
moving traffic. This note does not authorize a traffic implementation or a
performance rewrite of the current game. Existing street-life cars are parked
scenery; River Market's small dynamic-prop set is not a traffic simulation.

## Source

[Traffic Architect: SoA results, GPU interpolation and worker progress](https://www.reddit.com/r/threejs/comments/1wiz97n/followup_on_10000_cars_in_threejs_what_the_soa/)

The developer reports measured gains from stable instance slots, changed-data
uploads and GPU interpolation. Typed-array collision work helped less than
expected because several passes were limited by their algorithms. Repeated
pathfinding after road edits caused a major stall. The worker implementation
was still in progress in this post. These are the author's results, not measured
Seoul Snack Attack improvements.

## Apply when traffic work starts

- Give moving vehicles stable simulation identities and rendering slots; avoid
  repacking every visible car each frame. Update colors only when changed and
  profile matrix upload ranges before optimizing them.
- If traffic simulation ticks less often than rendering, interpolate visual
  poses between published states. Keep collision state authoritative and check
  vehicle lights, shadows and nearby player interactions against that split.
- Route on spawn or destination/topology changes, reuse paths where possible,
  and budget/stagger searches. Profile pathfinding before broad data-layout or
  worker rewrites. Connectivity checks and full route searches are different
  operations; use the cheaper operation when it answers the actual question.
- Keep simulation state and event outputs explicit if a worker becomes useful.
  Compare identical traffic scenarios before and after each change, including
  junctions, road changes and despawning. Do not assume the unfinished worker
  described by the post is a reusable implementation.
- Measure an ordinary delivery drive with representative moving traffic:
  frame-time p95, long frames, simulation/routing/render-sync cost, draw calls
  and resident memory. A 10,000-car demonstration is not our gameplay target.

Start with a small traffic slice that proves yielding, junction behavior,
player collisions and delivery access, then scale according to measurements.
Preserve the existing native physics, saves, isolated gameplay variants and
global static collision BVH.
