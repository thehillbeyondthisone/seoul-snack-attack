# Courier gear — first playable prototypes

Open [the Mokpo gear playground](http://localhost:5298/mokpo-study.html?gear=playground)
on the reviewed server, or choose **Try courier gear** in Mokpo's main panel.
The launcher normally uses port 5273; substitute its printed port if needed.
The playground starts on foot beside the shop's side apron, with a nearby crate
and a parked truck whose rear hitch faces the toy area.

All three items are available immediately. Equipment and deployed toys last for
this session; there are no unlock requirements, progression rewards, save writes
or new economy. The gear also works during deliveries. The **Try courier gear**
review spawn is unavailable during an active job, so it cannot move a carried
order. The gear panel itself remains available.

## Controls

| Action | Keyboard / controller |
| --- | --- |
| Select spring tray / umbrella / tow reel | **1 / 2 / 3**, or the on-screen item buttons |
| Cycle equipment on foot | **I / D-pad right** |
| Use selected item; hold to glide or reel | **J / LT**, or hold the on-screen gear-use button |
| Recall selected tray or release line | **L / LB** |
| Walk, jump, enter/exit, grab/throw | Existing **WASD/stick, Space/A, F/B, H/D-pad down** controls |
| Shop/activity interaction | Existing **E/X**; gear does not consume it |
| Pause | **Escape** or **Pause** |

These gear bindings apply to the isolated Mokpo study. Other worlds retain
their existing controls. Driving retains its steering and pedal bindings.

## Spring Serving Tray

Choose **1**, face a clear patch in the side apron and tap **J** to place one
spring tray. At the playground start, the first footprint is directly ahead.
Walk or jump onto the tray for an automatic bounce, or drop the wooden crate
onto it. A new real landing can bounce again; carrying a crate across it does
not launch the held object. The tray launches the courier and light props,
not the truck.

The tray stays placed when equipment changes. To pack it, select **1**, step
away, move objects clear and press **L**. Occupied space prevents recall.
Placement protects mapped roads, shop doors, the truck, unsupported edges,
steep patches and low ceilings. No static terrain or building is moved.

## Festival Umbrella

Choose **2** and hold **J** while airborne. Movement steers the glide; release
to fold the umbrella and resume ordinary falling. It slows descent without
boosting the ascent of a normal jump or spring launch. Landing, entering the
truck, recovery, pause or unequipping closes it.

A quick combination: place a tray, choose the umbrella, walk onto the tray,
then hold **J** and steer your descent across the apron. No delivery is needed.

## Harbor Tow Reel

Choose **3**, face the loose wooden crate and tap **J** to attach a hand line.
Hold **J** to shorten the line and reel the crate toward you. Walk around with
it, pull it across the spring tray, or bring the line to the truck's rear hitch.
When **Clip to rear hitch** is offered, tap **J** again. Enter with **F/B** and
drive to tow the crate; press **L/LB** to release, even if another item is selected.

A clipped truck line stays attached when switching equipment. An unclipped
hand line releases safely during vehicle entry. An obstructed or overstretched
line releases rather than pulling through geometry. Recalling/resetting the
owned crate and recovering the courier/truck also release its line.

## Assets and verification

The three original metre-scale Blender templates ship together in
`public/assets/world/courier-gear-kit.glb`, with sidecar template metadata.
The kit is 574,580 bytes and 21,108 triangles; runtime batches each item into
seven material groups. Native player/prop/vehicle solvers own all movement.
Deployed gear stays separate from the global static BVH and source geography.

![Courier equipment kit](tools/blender/previews/courier-gear-kit.png)

Individual required previews:
[spring tray](tools/blender/previews/spring-serving-tray.png),
[umbrella](tools/blender/previews/festival-umbrella.png), and
[tow reel](tools/blender/previews/harbor-tow-reel.png).
Model, export and studio render use the live-Blender MCP recipe
`tools/blender/recipes/courier_gear.py`.

Run the narrow native checks and production build:

```text
node tools/bench/spring-tray-check.mjs
node tools/bench/festival-umbrella-check.mjs
node tools/bench/harbor-tow-reel-check.mjs
node tools/bench/courier-gear-check.mjs
npm run build -- --configLoader runner
```

The integration check uses the full Mokpo collision, actual crate/gear GLBs and
native controllers. It covers a real door pickup, one E/X consumer, walking
around the existing bench, first tray placement, a tray-to-umbrella launch and
landing, hand reeling, hitch transfer, equipment switching, native truck towing,
pause, recovery, delivery preservation and disposal ownership. The combined
launch reaches a 2.23 m apex and 8.24 m travel in the scripted check; the native
truck/line journey moves the truck 2.69 m and crate 1.94 m. The checks also guard
asset bounds/origins, preview files and unchanged static collision/source hashes.

These establish function and access. Ordinary controller/touch-device feel,
sustained performance, difficulty and whether combinations are fun remain for
player review. The remaining [unlockable ideas](UNLOCKABLES-BRAINSTORM.md) are
proposals; there is no permanent equipment-unlock system yet.
