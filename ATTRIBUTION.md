# Asset Attribution

> **Fork note (Seoul Snack Attack):** this fork inherits **all** licensing terms,
> restrictions and provenance warnings of the parent Seoul Delivery project
> unchanged. Everything below applies as-is to this fork.

Seoul Delivery — asset sources and licenses.

## Seoul Snack Attack additions

- `docs/plans/mokpo-neighborhood/` — source-backed top-down neighborhood proposal,
  source road/shoreline/site snapshot and SVG/PNG maps, now extended by the
  isolated `public/data/mokpo-study.json` playable crop. © OpenStreetMap
  contributors and Overture Maps Foundation, ODbL 1.0; Qian Shi et al.'s East
  Asian building footprints (CC BY 4.0); modified Copernicus WorldDEM-30 terrain.
  Authored road/grade/shop adaptations and source geometry remain distinct.
  Credits, source digests and linked photo-reference shortlist:
  [Mokpo plan notice](docs/plans/mokpo-neighborhood/NOTICE.md).

- `docs/plans/river-market/` — source-derived 2D planning maps and road extract,
  using the existing OSM/Copernicus study sources. OSM records retain source
  ids and ODbL attribution; DSM, current authored geometry and proposed play
  reserves are distinguished. Full credits, source URLs and digests:
  [plan notice](docs/plans/river-market/river-market-plan.NOTICE.txt).

- `tools/blender/recipes/harbor_courtyard.py` →
  `public/assets/world/harbor-courtyard.glb` — original Cat’s Cut garden,
  fictional Daldal Toast frontage, cat, lanterns and chime. Modelled, exported
  and rendered solely in live Blender through MCP. No downloaded mesh or
  texture assets. Preview: `tools/blender/previews/harbor-courtyard.png`.

- `tools/blender/recipes/harbor_loading_ramp.py` →
  `public/assets/world/harbor-loading-ramp.glb` — original steel loading ramp
  and fictional Air Mail workshop sign. Modelled, exported and rendered in
  live Blender through MCP only; no external mesh or texture sources.
  Preview: `tools/blender/previews/harbor-loading-ramp.png`.

- `public/data/yangpyeong-study.json` — real Yangpyeong road geometry derived
  from © OpenStreetMap contributors, under [ODbL 1.0](https://www.openstreetmap.org/copyright),
  plus cropped Copernicus GLO-30 elevation data and explicitly adapted road
  profiles. Copernicus notice: produced using Copernicus WorldDEM-30
  © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided
  under COPERNICUS by the European Union and ESA; all rights reserved.
  [Source access](https://registry.opendata.aws/copernicus-dem/),
  [data notices](public/data/yangpyeong-study.NOTICE.txt) and
  [study provenance](GEODATA-DRIVING-STUDY.md). The derived road database is
  supplied with source ids; the terrain retains its Copernicus terms.
- `public/data/yangpyeong-valley.json` extends the same Copernicus source tile
  westward and retains the original OSM road records. The hill return, road
  grade adaptations, district benches and shop placements are authored for
  this game. [Circuit data notice](public/data/yangpyeong-valley.NOTICE.txt);
  preview: `tools/blender/previews/yangpyeong-valley.png`.
- `src/world/expanse-street-detail.js` — original generated bins, planters,
  bollards, drain grates, tactile pads and shop-light gradients. No third-party
  meshes or textures. Preview: `tools/blender/previews/seoul-street-kit.png`.
- `tools/blender/recipes/dash_hippo.py` → `public/assets/vehicles/dash-hippo.glb`
  — original model authored from the user's visual reference; separate animated
  head and body. Preview: `tools/blender/previews/dash-hippo.png`.

- `src/character/` and `src/world/capsule-collision.js` — original implementation
  authored for this project. The control feel and state-oriented design were
  informed by swift502's MIT-licensed Sketchbook project
  (https://github.com/swift502/Sketchbook), but no Sketchbook engine, Cannon.js
  dependency, character asset, or copied source file is bundled. The courier is
  original runtime primitive geometry; preview:
  `tools/blender/previews/player-character.png`.
- `src/vehicle/physics.js` remains this project's original BVH raycast solver;
  its effective roll-centre control uses the `rollInfluence` concept exposed by
  Sketchbook's MIT-licensed Cannon RaycastVehicle setup. No Cannon.js or
  Sketchbook runtime dependency is bundled.

- `_source-assets/vehicles/sushi-truck/` — built into `public/assets/vehicles/pocha.glb`
  (`?car=pocha`). "Sushi Truck" by Quaternius, https://poly.pizza/m/OgrROxABGT,
  **CC0 1.0**. Backup: `_source-assets/vehicles/quaternius-truck/` (same author/license).
  Details and rejected candidates: `_source-assets/vehicles/LICENSES.md`.
- `_staging/cassette-tapes/source/cassette_tape.glb` — cassette tape model,
  pruned/re-encoded into `public/assets/ui/cassette.glb` for the cassette-deck
  music player overlay (Sketchfab-style export; embedded textures). Source:
  owner-provided asset pack. License: **open** — confirmed by the owner on
  2026-08-25; cleared for use in this project.
- `tools/blender/recipes/tteokbokki_cup.py` → `public/assets/food/tteokbokki-cup.glb`,
  `tools/blender/recipes/hotteok.py` → `public/assets/food/hotteok.glb`,
  `tools/blender/recipes/banana_milk.py` → `public/assets/food/banana-milk.glb`,
  `tools/blender/recipes/soondae_platter.py` → `public/assets/food/soondae-platter.glb` —
  original procedural models authored headlessly in Blender 5.2 for this
  fork. No third-party meshes or textures. Process: `tools/blender/README.md`.
- `tools/blender/recipes/pocha_interior.py` →
  `public/assets/vehicles/pocha-interior.glb` — original procedural first-person
  cab interior authored headlessly in Blender 5.2 for this fork. No third-party
  meshes or textures; it is **not** derived from the Quaternius sushi truck
  above and shares no geometry with it, only its measured proportions
  (wheelbase, track, overall width) taken from `public/assets/vehicles/pocha.json`.
  Previews: `tools/blender/previews/pocha-interior*.png`.
- `public/assets/textures/asphalt/asphalt_normal.webp`,
  `public/assets/textures/asphalt/asphalt_roughness.webp` — downloaded
  ambientCG "Asphalt 033" 2K PBR pack (OpenGL normal + roughness), resampled
  to 1024² webp for runtime. Provenance is recorded in
  `src/world/proc/texture-pack.js`. License: **CC0 1.0**,
  https://ambientcg.com/a/Asphalt033. ambientCG is explicit that attribution
  is not required; included here as the project's audit trail. Used as an
  *optional* comparison against the procedural asphalt pool — the default
  road look is still fully procedural, and the debug menu's
  "텍스처 · Textures" folder is the only entry point.

## Vehicles

- `_source-assets/vehicles/grace-van/` — Korean van (Hyundai Grace style), OBJ + PBR texture set. Source: owner-provided asset pack. License: TBD by owner.

### Bubble microcar — **RETIRED 2026-08-25, was ripped game content (blocker resolved by removal)**

`_source-assets/vehicles/compact/` WAS built by
`tools/build-vehicle.mjs` into `public/assets/vehicles/compact.glb` and was selectable
in-game via `?car=compact`.

**Retired on 2026-08-25.** The vehicle was removed from the playable roster
(`src/game/data/vehicles.js`), its recipe deleted from `tools/vehicle-recipes.mjs`,
and its build outputs (`public/assets/vehicles/compact.glb` / `.json`) deleted.
It is no longer shipped in any form. The source pack itself stays quarantined,
unbuilt, under `_source-assets/vehicles/compact/` for the record; stale saves
that still name `compact` fall back to `pocha` via `loadSave()`.

Despite the pack name it was not a Seoul compact car: it is a stylised two-seat
bubble microcar, and its `Thumbnail.jpg` carries a visible **AGENTS OF MAYHEM**
watermark — i.e. it is extracted content from the Volition / Deep Silver
commercial game. The sibling pack `02- Seoul.Small.Van/` is from the same rip
and carries a `JEGUNG` livery from the same game.

This is a worse provenance than anything else in the project: the Sketchfab
packs are at least unattributed third-party uploads, whereas this is
first-party content from a shipped commercial title, used here as the *hero*
vehicle rather than as background dressing.

**Was retained deliberately** until retirement — the owner had selected it on
2026-08-14 for an
internal demo on the grounds that it has the best rig data of any vehicle in
the original media library now quarantined under `_staging/unused/media-library/`
(per-corner wheel groups, semantic tire/light materials).
It must not be reintroduced for any public, external or commercial use of this
build. The recipe-based pipeline that made the swap cheap is unchanged: adding a
legitimate replacement vehicle is a new recipe in `tools/vehicle-recipes.mjs` plus a rebuild.

Candidates evaluated and rejected for this slot, for the record:

| Asset | Rig quality | Why not |
|---|---|---|
| `MERRORStudio/01- …Seoul.Taxi` | none — wheels welded into the body mesh | best thematic fit and legitimate studio work (ME.RROR), but needs a manual wheel split in Blender first |
| `TimSamedov/01- SsangYong.Transtar.Bus` | good — named front wheels, splittable rear axle | 11.5 m; will not turn in the block grid without its own vehicle class |
| `baronkri/02- Seoul.Small.Van` | fair — named front wheels, no tire material | same Agents of Mayhem rip; rear wheels not separable by material |
| `NikolaJankovic/01–02 Car` | none — single `defaultMaterial` group | already shipped as static props |
| `ConorNorwood/01- Seoul.Streetcar` | none | rail-bound, single group |

## City
- `_source-assets/city/Untitled4.glb` — hand-built Seoul-inspired city block (Blender, exported via Khronos glTF Blender I/O v4.4.56). Contains embedded third-party props (Sketchfab "Orange Bollard vjctceu", leaf assets). License: TBD by owner.

## Street texture kit
- `_staging/unused/media-library/textures/` — currently unused sidewalk/road/manhole/tactile-paving PBR sets (Poly Haven / ambientCG-style naming), Korean storefront facades (Google Street View–style captures and Gemini-generated images), Korean road decals. License: TBD by owner.

## Street props — **SHIPPED, UNLICENSED (release blocker)**

`_source-assets/props/NikolaJankovic/` — 8 OBJ + PBR packs, attributed only by the
folder name. The GUID filenames, `Thumbnail.jpg` and channel-suffixed maps are a
Sketchfab bulk-download signature, so "NikolaJankovic" is almost certainly the
Sketchfab username; no license file, URL or author statement ships with them.

These are no longer just raw material: `tools/build-props.mjs` cuts them into 78
individual props and writes them to `public/assets/props/*.glb`, which **is**
build output and **is** committed. That moves them from a gitignored working
directory into the shipped payload.

| Pack | Built as | Contents |
|---|---|---|
| `01- Car` | `car-microvan.glb` | Korean microvan — a recognisable real vehicle |
| `02- Car` | `car-truck.glb` | walk-through delivery truck — likewise |
| `03- Seoul.Props.10` | `bikes.glb` | 3 bicycles + cargo trike |
| `04- Seoul.Props.9` | `barriers.glb` | pedestrian guardrails, bike rack, tree guard |
| `05- Seoul.Props.4` | `signage.glb` | Korean shop signage (contains real brand/shop names) |
| `06- Seoul.Props.7` | `hvac.glb` | AC condensers, utility boxes, ducts |
| `07- Seoul.Props.2` | `trafficsigns.glb` | Korean traffic and speed-limit signs |
| `08- Seoul.Props.1` | `street.glb` | bollards, cone, hydrant, bin, lamp posts |

Before any public release: obtain the source URLs and licenses, confirm
redistribution of derivative (re-cut, re-textured) geometry is permitted, and
check the vehicle packs for trademark exposure. Until then treat
`public/assets/props/` as internal-only.

## Procedural city shop-pack — **SHIPPED, UNLICENSED (release blocker)**

`_staging/asian-shop-pack-free-gameready/` was copied into
`public/assets/district/shop-pack/` for an earlier facade pass. The procedural
city no longer stamps those atlas pages; streets are labelled with original
Hangul neon instead. The files remain in the tree but are unused at runtime.

The colour bible is original to this project: `src/world/data/color-bible.js`
and `color-bible.html`.

## District dressing — **SHIPPED, UNLICENSED (release blocker)**

- `_source-assets/district/storefronts/` — Asian/Korean
  storefront strip used for the nine authored restaurant pickup rows. The pack
  contains visible real-world brands and bank/shop signage. Source URL, author
  identity, and redistribution license were not included.
- `_source-assets/district/retro-arcade/` — Final Fantasy VII / Sony
  PlayStation fan diorama used only as three small decorative retro-arcade
  displays. It contains recognizable copyrighted/trademarked subject matter.
  Source URL and redistribution license were not included.

`tools/build-district.mjs` writes derived runtime files to
`public/assets/district/`. Both packs are internal-only until their licenses and
brand/IP exposure are cleared; the FFVII display should be replaced before any
public or commercial release even if model redistribution is otherwise allowed.

## Expanse ground surfaces — **ORIGINAL, NO ASSET**

`src/world/expanse-surface-art.js` is the road, pavement and bare-land surface
pool for `?world=expanse2`, added in M6. It ships **no file at all**: the eight
maps (asphalt albedo/normal/roughness, paving albedo/normal/roughness, ground
normal/roughness) are fbm noise and arithmetic over typed arrays, generated in
the browser at load. Nothing is downloaded, nothing is decoded, and nothing
enters `public/`.

`tools/bench/expanse-surface-check.mjs` asserts this rather than trusting it:
the pool is built twice in a process with no filesystem and no GL context and
the two runs must be bit-identical. A map that started arriving from disk would
fail that check.

The road markings in `src/world/expanse-road-paint.js` are likewise geometry
generated from the street graph, coloured from this project's own colour bible
(`SURFACES.asphaltMark` / `SURFACES.asphaltCenter`). No decal sheet, no atlas.

The four noise primitives are imported from `src/world/proc/textures.js`, which
is also original to this project.

## Valley scenery

The valley pine, rock cluster, roadside shelter and shop-prop GLBs in
`public/assets/world/valley-*.glb` are original project models authored through
Blender, with the reproducible recipe `tools/blender/recipes/valley_scenery.py`.
The procedural bank reeds in `src/world/rural-valley-scenery.js` are original
project geometry. These scenery assets use solid materials and no external
textures. Their PNG previews ship in `tools/blender/previews/`.

## Optional Overdub visualizer

- `butterchurn` 2.6.7 by Jordan Berg and contributors, MIT license, implements
  the browser MilkDrop visualizer. Source: https://github.com/jberg/butterchurn
- `butterchurn-presets` 2.4.7, MIT package license. This prototype loads only
  `flexi - flow`, `Geiss - Liquid Beats`, or `Geiss - Aurora` at runtime; the
  preset titles retain their original creator credits. Source:
  https://www.npmjs.com/package/butterchurn-presets
- The continuous road projection geometry, color wash and landing ripple are original
  project code in `src/world/overdub-visuals.js`. No Winamp binary or bundled
  music was copied for this effect; it analyses the game's existing cassette.

## Generated district textures

- `public/assets/district/textures/seoul-facade-weathered.webp` — tileable
  weathered concrete/plaster façade surface generated for this project with
  OpenAI ImageGen on 2026-08-13; contains no logos or readable text.
- `public/assets/district/textures/seoul-windows-night.webp` — tileable dark
  glazing and varied illuminated-window surface generated for this project with
  OpenAI ImageGen on 2026-08-13; contains no logos or readable text.

These replace the visibly corrupted source diffuse image while retaining the
owner-supplied storefront geometry.

## Order food displays — **SHIPPED, UNLICENSED (release blocker)**

- `_source-assets/food/{jin-ramen_cup_noodle,ramen,dakggochi}.glb`
- `_source-assets/food/{luncheon_meat_fake_spam,roka_korean_sauce_in_army}.glb`
- `_source-assets/food/{gochujang_korea,ssamjang_korea}.glb`
- `_source-assets/food/{low_poly_soju_bottle__soda_bottle,packaged-rice}.glb`
- `_source-assets/food/{buldak-cup,samyang-cup,korean-cans}/` — OBJ/MTL/texture packs

`tools/build-food.mjs` copies or converts these into twelve on-demand GLBs in
`public/assets/food/`. The 31 MB bibimbap scan, 52 MB lollipop, and 77 MB Shin
Ramyun scan are deliberately excluded. The older real-brand Spam GLB is also no
longer built; the menu uses the smaller fictional luncheon-meat package.

Several retained packages still display real brands. Embedded generator
metadata and folder structure identify Sketchfab-style exports, but no source
URL, author statement, or redistribution license was included. Treat them as
internal-only and replace or license them before public distribution.

All items to be replaced or properly licensed before public release (see handoff.md §10).
