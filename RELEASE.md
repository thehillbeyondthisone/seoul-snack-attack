# Seoul Delivery release checklist

## Current browser build

The browser build deploys to GitHub Pages from `main` through
`.github/workflows/deploy-pages.yml`. The site keeps its existing root entry;
Midnight Delivery is available at `midnight.html`, and the Mokpo study at
`mokpo-study.html`. The Windows Midnight package remains a separate build.

### December 2026 release validation

- Production build: `npm run build -- --configLoader runner` passes all six
  HTML entries. `npm run check` passes the core, Expanse and town suites.
- Midnight: 31 of 33 constituent checks pass when run independently. The
  remaining failures are `midnight-rest-check.mjs` (more than 1 mm of courier
  movement at pickup apron coordinate 0,0,13.15) and
  `midnight-tread-check.mjs` (expected launch skid visibility). These remain
  open validation issues; the combined `midnight:check` command is not green.
- The flour contact check now validates each emitted stroke against its tire
  contact when emitted, including independently skipped tire samples. Its
  single-wheel fixture starts with both tires supported.
- The legacy `npm run bench` remains 12/20 against its original handling
  envelope. All eight misses match commit `eae6ae6` exactly: static sag
  0.090355 m, ride frequency 1.445783 Hz, damping 0.552291, one settling
  overshoot, yaw overshoot 1.016598, power oversteer -3.569867 degrees,
  oblique wall spin 0.493448 rad/s and wall speed retention 0.958603.
  These inherited values are accepted for this deployment because this
  release preserves the established base handling; retuning it to satisfy
  the older target envelope would change driving behavior outside this
  publishing task. Performance, determinism and the 60-second soak pass.

Before a public or commercial release, replace or clear every item marked TBD
in `ATTRIBUTION.md`, especially the shipped prop packs, branded storefronts,
recognizable vehicle material, and the retro-arcade diorama.

## Build and verify

```text
npm.cmd run build
npm.cmd run check
npm.cmd run bench
```

The tiling and prop checks are hard gates. The physics bench is a tuning gate;
any accepted out-of-range metric must be documented with a reason before upload.

Test the production output with a local static server, then verify in a clean
browser session:

- no missing GLB, texture, JavaScript, or audio requests;
- first interaction enables audio and `M` toggles all audio;
- keyboard and standard gamepad controls work;
- a complete order persists cash, delivery count, and rating after reload;
- the settings menu opens on backtick / F3 / pad View and its developer rows are
  OFF on a clean profile — no performance overlay, no tuning tree on screen
  (`?debug=off` removes the tuning row entirely for a build handed outside the
  team; see the note above initDebug in src/main.js);
- HTTPS and relative asset paths work on the SiteGround URL.

## Car stereo tracks

Additional MP3s can be added to `public/audio/music/` using lowercase,
hyphenated filenames and listed in the soundtrack
array in `src/main.js`. Only the currently selected track is loaded by the
browser, so adding tracks increases SiteGround storage but does not increase
the initial download by the full size of every song. Keep MP3s around 128–192
kbps for a practical web mix; a five-minute track is commonly about 5–8 MB.

## SiteGround

Upload **only the files and directories inside `dist/`** into `public_html`.
Do not upload the `dist` directory as an extra nesting level. Do not upload
`src/`, `public/`, `node_modules/`, `_source-assets/`, `_staging/`, `tools/`, or
the repository itself. If the host does
not supply useful content types, add these rules to `.htaccess`:

```apache
AddType model/gltf-binary .glb
AddType application/octet-stream .bin
AddType audio/mpeg .mp3
```

Keep the portfolio URL unlisted while asset rights remain unresolved.

## Godot port handoff

The desktop-first Godot port should be a new project, not a line-by-line
translation. Rebuild the stable design around `Main`, `World`, `Van`,
`VehicleController`, `DeliveryManager`, `HUD`, `AudioManager`, `SaveService`,
and typed content resources. Preserve the delivery loop and food-condition
rules first; add multiple vehicles, upgrades, districts, traffic, and shift
structure only after the port reaches feature parity with this browser slice.
