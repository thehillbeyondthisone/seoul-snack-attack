# Air Mail — optional workshop loading jump

Play **Locations → Studio & review → Harbor route playground**, or
`?world=harbor&harbor=routes&gameplay=stunt&intro=off&time=day&rain=off`.

The lower quay workshop has a reclaimed steel loading ramp. Follow the gold
**JUMP** approach east at **35–45 km/h**, leave the 1.25 m lip, and land in the
gold box. The cream **COAST** arrows stay on the entire 12 m coast road beside
it. The jump is a deliberate turn into the workshop apron. The original plain
`world=harbor` oval stays available as the comparison.

![Ramp and Air Mail sign](tools/blender/previews/harbor-loading-ramp.png)

![Workshop apron, landing and coast bypass in game](tools/blender/previews/harbor-loading-ramp-game.png)

## Geometry and gameplay

- Bound to the authored `quay-workshop` placement: ramp origin is 11 m toward
  its coast frontage, with eastbound travel. The toe is x−8 m, the lip is x,
  and the 4–18 m landing box continues along the same centre line.
- 8 m long, 4.8 m wide, 1.25 m high. The first two metres ease into the grade;
  its final grade is about 10.8°. The steel frame stays below the deck, so
  there are no raised rails across the truck's wheels or bumper.
- The asphalt apron is flush with the road within 5 mm. Both inner pavement
  and kerb triangles are removed across its opening. Coarse terrain is benched
  below the fine approach/landing surface. World X/Z asphalt UVs are shared.
- The static BVH takes the exact exported working shell and a separate sign
  box. Thin markings, plate seams and recessed bolts add no driving collision.
  No vehicle handling changes or artificial launch impulses are used.
- Existing stunt sampling awards the optional landing style after at least
  0.3 seconds airborne during a delivery. Free driving needs no order and
  writes no new progression. No new scoring or save system is added.

## MCP-only asset source

`tools/blender/recipes/harbor_loading_ramp.py` creates its own scene in the
user's live Blender through **MCP only**. Model, glTF export and PNG rendering
were performed through MCP; no Blender CLI/background process was launched.
It leaves other scenes and the user's open file intact.

- Runtime: `public/assets/world/harbor-loading-ramp.glb` and `.json`.
- Source checkpoint: `_source-assets/world/harbor/harbor-loading-ramp.blend`.
- Required preview: `tools/blender/previews/harbor-loading-ramp.png`.
- Six material primitives, **4,298 triangles / 275,508 bytes**; no exported
  lights, camera or animation. Original project geometry, no downloaded assets.

To rebuild, read the recipe and execute it in the live Blender via MCP. Then
call `bpy.ops.render.render(write_still=True, scene=owned_scene.name)` through
MCP. Do not add this recipe to the headless runner catalog.

## Verification

The complete-scene browser check uses the actual imported model, terrain,
building collision, native vehicle and live renderer on local port **5294**.

- Six jump runs: 35, 40 and 45 km/h targets, dry and wet. All land with four
  contacts, no bumper crash, 0.45–0.58 s airtime and under 13.5° peak tilt.
  First landing contact is 5.9–8.7 m beyond the lip, inside the marked zone.
- Four bypass runs: dry/wet, east/west. Peak 74.8–74.9 km/h, no airtime or crash.
- Four loading-apron crossings: dry/wet, in/out from the coast. No crash or
  airtime; peak tilt below 2.2°.
- Live keyboard W/coast/S pass: clean launch and landing, about 0.4 s airtime.
  Existing delivery style reward is earned from real ground/air samples.
  Free driving preserves local storage.
- Harbor regression: eight native road laps, three shop handoffs, all three
  shop bay exits/reentries, both toy courts and clock-out return; no runtime
  errors. Stunt checks and production runner build pass.

Commands:

```powershell
node tools/bench/harbor-ramp-check.mjs
$env:HARBOR_ROUTES='1'
$env:HARBOR_RAMP_CHECK='1'
$env:SNACK_TEST_URL='http://127.0.0.1:5294/'
node tools/bench/harbor-browser-check.mjs
```

Full report: `_work/harbor-review/ramp-report.json`. Browser runs use QA initial
poses and scripted review cameras. The keyboard probe uses real frame-loop
physics and no airborne pose correction. These establish function and clearance;
ordinary player fun, physical controller feel and final art acceptance remain
human review.
