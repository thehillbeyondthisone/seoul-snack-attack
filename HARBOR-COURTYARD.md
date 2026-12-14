# Cat’s Cut / 고양이 샛길

A foot-only pocket courtyard beside upper Cloud Dumpling House. Follow glazed
fish tiles through the gates, past a striped **Daldal Toast** window, garden
pergola, paper lanterns, hanging fish flags and **Chairman Mackerel** asleep
on his bench. The rear terrace approach reaches the existing Dumpling door
through about 29 m of continuous walking surface. The route works both ways.

**Visit:** Locations → Studio & review → **Cat’s Cut courtyard**, or
`?world=harbor&harbor=routes&gameplay=stunt&foot=courtyard&intro=off&time=day&rain=off`.
This starts on foot beside the south approach and parks the truck in the
upper bay. Ordinary harbor-route play keeps its existing driving start.

![Blender courtyard kit](tools/blender/previews/harbor-courtyard.png)

![Chairman Mackerel greeting in game](tools/blender/previews/harbor-courtyard-cat.png)

[Courtyard in the upper terrace](tools/blender/previews/harbor-courtyard-game.png).

## Finding the route

- From Cloud Dumpling, turn left toward the small **CAT’S CUT** gate. From
  the rear terrace, take the shallow stone approach toward the fish markers.
- **WASD / left stick** walks; **Shift / RB** sprints. No jump is required.
  The 1.35 m wide, 2.2 m high gates fit the courier and physically refuse the
  truck. The surrounding walls make the entrances unambiguous.
- Walking through both gates and the interior reveals the route once in the
  session. Truck proximity and checkpoint teleports do not count. No cash,
  saved unlock or delivery progression is attached.
- Between jobs, stand beside the cat and press **E / X**. His head turns,
  tail flicks and a small heart rises with a soft procedural purr. The wind
  chime sways. The greeting has a short cooldown and consumes the action
  before offered-order acceptance. Pause freezes animation and discovery.
- The Daldal Toast window is an authored frontage within the courtyard. The
  existing three delivery restaurants, real entrances and road graph remain
  the active job network. The original plain `world=harbor` oval stays separate.

## Model and collision

The placement derives from `harbor-dumpling`; no duplicate world pose is kept
in gameplay. A continuous floor and simple boxes form the native static BVH.
The south approach overlaps the terrain at its toe, with coarse terrain
benched below the walking surface. A threshold apron joins the north gate
to the existing shop foundation. Planting, lanterns and paint do not add tiny
capsule obstacles. Head, tail, heart and chime remain independent mesh nodes.

Foot testing exposed a shared capsule bug: its final horizontal seam guard
treated a walkable slope correction as a wall and erased uphill speed.
`capsule-collision.js` now accumulates wall contacts for that guard. Normal
floor resolution and the existing wall/dive/recovery behavior retain their
checks. The courtyard harness exercises the actual courier on the exported
approach, walking and sprinting both directions.

**Blender MCP only:** `tools/blender/recipes/harbor_courtyard.py` creates a
dedicated scene, exports the selected kit and renders the required PNG through
the user's live Blender MCP connection. No Blender CLI/background process is
used. Other scenes and the open file are preserved. Rebuilds can receive
Blender name suffixes; the sidecar preserves each source node name, and the
runtime resolves it through GLTFLoader’s retained `userData.name`.

- Runtime: `public/assets/world/harbor-courtyard.glb` and `.json`.
- Source checkpoint: `_source-assets/world/harbor/harbor-courtyard.blend`.
- Preview: `tools/blender/previews/harbor-courtyard.png`.
- **30,013 triangles / 1,986,876 bytes**; five authored nodes, 16 materials,
  no exported lights, camera or animation clips. Runtime animates the parts.
- Keep the recipe outside the headless Blender catalog. Execute and render
  through MCP when revising it.

## Verification

The complete-scene browser on local **5294** checks the real imported meshes,
terrain, buildings, capsule and truck. `_work/harbor-review/courtyard-report.json`
records the results; initial setup poses and review cameras are QA tools.

- Native walking and sprinting in both directions: four complete runs, no
  jumps, grounded at the finish, largest per-step travel about 5 cm.
- Both pedestrian gates physically stop the truck before it enters.
- Actual WASD walks the fish trail, E pets the cat without accepting an order,
  and walking out at Dumpling discovers the route. The imported head and heart
  visibly react. The in-game cat PNG captures this native interaction.
- Pause and active-order gates protect the greeting; free play writes no
  progression. The discovery check also covers warping and vehicle mode.
- The nearby on-foot start works with props disabled; the normal profile and
  original oval still load with three delivery shops. The oval has no courtyard.
- Eight harbor driving laps, all three shop handoffs and parking exits,
  both earlier toy courts and clock-out return pass without runtime errors.
- `character-check`, `stunt-check`, `courier-playground-check`, audio,
  navigation and production runner build pass.

```powershell
node tools/bench/harbor-courtyard-check.mjs
$env:HARBOR_ROUTES='1'
$env:HARBOR_COURTYARD_CHECK='1'
$env:SNACK_TEST_URL='http://127.0.0.1:5294/'
node tools/bench/harbor-browser-check.mjs
```

These checks establish traversal, physical exclusion and interaction behavior.
Physical-controller feel, camera comfort and whether the discovery is fun
remain player review.
