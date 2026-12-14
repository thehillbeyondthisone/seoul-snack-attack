# Midnight Delivery on Windows

**Private offline build.** Double-click [Play Midnight.cmd](Play%20Midnight.cmd)
in the checkout or extract `_work/Midnight-Delivery.zip` and open
`Midnight-Delivery/Midnight.exe`. The extracted game needs a WebGL 2 browser,
Windows with .NET Framework 4.x and a Korean system font. It runs without
Node.js, npm, installation, administrator access or a network connection.

The console opens [the game](http://127.0.0.1:5364/midnight.html) in the
default browser. Keep the console open while playing. Type **O** and press
**Enter** there to reopen a closed game tab. Launching the same build
twice offers the same shortcut. To stop, close the browser tab and press
Enter on an empty line in the first console. For manual browser selection, run
`Midnight.exe --no-browser` and use the same address. If port 5364 is busy,
with an unrelated process or a different build, the launcher explains
the conflict and leaves that process alone.

Your browser holds progress under `snack-attack-midnight-v1` and the tape
selection under the Midnight prefix. Use the same browser profile and
`127.0.0.1:5364` across builds. A Vite tab, a different port, a different
hostname or private browsing has separate storage. Clearing site data
removes local progress. If another tab replaces the save, the first tab
pauses and offers to download its old shift before reloading. The game
also compares the saved bytes before a write or a restore.

## Rebuilding the package

Close the game tabs, console and ZIP first so Windows can replace the files. From
a Windows checkout with project dependencies installed, run

```powershell
npm run midnight:release
```

The checkout launcher builds the package the first time it is missing.
Run the command again after editing the game. The packager needs the
Windows .NET Framework C# compiler and Windows tar. Both run locally.

- [The packager](tools/midnight-release.mjs) asks Vite for a production
  bundle of `midnight.html` in memory. It embeds that program and a
  [list of game assets](tools/midnight/assets.mjs) into an unsigned
  executable. It leaves `dist/` alone.
- [The server](tools/midnight-server.cs) binds IPv4 loopback. It supports
  GET, HEAD and single byte ranges for seeking. It reads only resources
  embedded in the executable. The game has no server-side save file.
- [The check](tools/midnight/check-server.mjs) opens the new executable
  on a temporary loopback port without opening a browser. It verifies each
  file byte for byte, MIME types, range requests, HEAD, rejected requests,
  and clean shutdown. Packaging verifies the ZIP file list and compares the
  archived executable against the original SHA-256 before replacing output.
  `node tools/midnight-release.mjs --check-server` exercises this pipeline with
  a placeholder page. It also tests concurrent launch, manual operation,
  reopening with a simulated browser and rollback when the ZIP or EXE is
  locked. This option never installs a package.
- The output includes `PLAY.txt`, `CREDITS.txt`, the adapted map database,
  its notice, and `SHA256SUMS.txt` for the extracted files. The build prints
  a separate ZIP digest. Updates stage the side files and archive, roll
  back on error and replace the executable last. Compare the digest with
  `Get-FileHash -LiteralPath _work/Midnight-Delivery.zip`.

The optional [browser smoke test](tools/midnight/check-browser.mjs) uses
installed Chrome and Playwright. Run `node tools/midnight/check-browser.mjs`
after packaging. Set `PLAYWRIGHT_MODULE` to the Playwright module directory
if it is installed outside the project. The test opens the packaged game
on a temporary loopback port, checks scene bounds, gets out of the truck
and plays each MP3 in a disposable profile. Screenshots and a short timing
sample go to `_work/midnight-package-qa/`. This sample cannot establish
sustained performance or physical device support.
Add `--case` to exercise Case 404 with keyboard actions and check the
saved result after reload. The test places the courier beside each activity.
Use `npm run midnight:verify` for the packaged campaign check. It adds a
continuous delivery using a simulated driver on the live road in Korean.
It finishes the concert, pauses and resumes, verifies that automatic replay
leaves the manual score intact, and continues the save after a reload.

`npm run midnight:verify:full` checks the Windows bundle with an empty
browser profile in each language. It drives the whole 30-stamp book twice
using simulated controls and in-game checkpoints. Allow time for both
real-time journeys before rebuilding the executable.

Run `node tools/bench/midnight-pad-browser.mjs` for an emulated controller
journey in Chrome. It starts a local Vite server by default. Set
`SNACK_TEST_URL=http://127.0.0.1:5364` to use the running Windows build.
Some browsers require a click or key press to enable sound even after a
gamepad starts the shift. This check tests the Shift key fallback too.

For changes to the kimchi jar, use `npm run blender -- midnight-kimchi`.
The [headless recipe](tools/blender/recipes/midnight_kimchi.py) exports a
grounded body and a tilted `lid` pivot. The
[required preview](tools/blender/previews/midnight-kimchi.png) is rendered
after export so no studio equipment enters the game. The GLB ships in
`public/midnight/` and is independent of the regular order food catalog.

The other required Midnight exports are
[Bori](tools/blender/previews/midnight-courier.png), the
[shop hosts](tools/blender/previews/midnight-hosts.png),
[Gimbap on Tour](tools/blender/previews/midnight-roll.png), the
[roadside trio](tools/blender/previews/midnight-band.png), the
[bungeoppang](tools/blender/previews/midnight-bream.png) and the
[magpie and tiger](tools/blender/previews/midnight-tiger.png). Rebuild these with
`npm run blender -- midnight-courier`, `npm run blender -- midnight-hosts`,
`npm run blender -- midnight-roll`, `npm run blender -- midnight-band`,
`npm run blender -- midnight-bream` or
`npm run blender -- midnight-tiger`. The tiger's mouth pivot is the origin.
Run `node tools/bench/midnight-hosts-browser.mjs` to check their sightlines,
waves, reduced motion and handoffs in WebGL. The check places Bori at each
door and captures screenshots in `_work/midnight-hosts/`.

The western detour uses [Salt Sauna](tools/blender/previews/midnight-sauna.png)
and the [baked egg](tools/blender/previews/midnight-egg.png). Rebuild with
`npm run blender -- midnight-sauna` and `npm run blender -- midnight-egg`.
`npm run midnight:sauna` checks the drive, collisions, courtyard, reward
and replay. `npm run midnight:cheese` checks the stretched cheese,
two loaded circuits and the bell controls in both languages.

Rebuild the [Last Octobus](tools/blender/previews/midnight-octobus.png)
with `npm run blender -- midnight-octobus`. `npm run midnight:check` includes
route, clearance, boarding and wake checks. `npm run midnight:bus` checks
the signs and route displays, orders on board, photo mode, a Korean touch
trip and controller travel in both languages. The controller runs walk
from the shop to the first stop. The shorter cargo test positions the
courier at a stop after collecting supper at the counter.

## Content and rights audit

This inventory concerns the private Midnight ZIP. The full site has its
own [release checklist](RELEASE.md) and [provenance log](ATTRIBUTION.md).
The source and browser build are included in the GitHub Pages release.
The Windows ZIP remains a separate offline package; no store submission is
part of this release.

| Included material | Evidence and remaining review |
| --- | --- |
| Mokpo streets, terrain and buildings | [Map notice](public/data/mokpo-study.NOTICE.txt). OSM and Overture source-derived records under ODbL 1.0, Qian Shi et al. under CC BY 4.0, modified Copernicus terrain under its own terms. Map records and credits ship with the ZIP. Review the notices and source offer before public distribution. |
| Original models | Project Blender recipes for Patchwork Pocha, Moon Hotteok, both animated shop hosts, the gimbap rival, percussion trio, bungeoppang, tiger and magpie, Salt Sauna, baked egg, Last Octobus, cab interior, hippo, four foods, onggi, bowling kit, courier and courier gear. Check the owner's source reference for the dashboard hippo before an external release. |
| Truck exterior | Quaternius, “Sushi Truck”, CC0 1.0 as recorded in [Attribution](ATTRIBUTION.md). |
| Cassette | Owner-confirmed project use. Obtain the underlying redistribution terms before an external release. |
| Twelve MP3s | [Playlist](src/game/data/soundtrack.js) and the packaged credit list identify recordings. Repository records do not establish public distribution rights for each recording and composition. Confirm them or replace the tracks before release. |
| Runtime dependencies | The credits include MIT notices for Three.js, three-mesh-bvh, the meshoptimizer decoder and the Vite runtime. |

The game uses four project-made snack models from `public/assets/food/`.
The twelve inherited food models, legacy street props, city/district
storefronts, arcade diorama, shop pack, van, other game pages and source
asset folders are outside the package. Review any new music or art placed
in `public/midnight/` before rebuilding.

## Quality gates

### Silver Hairtail Market · 13 December 2026

The private ZIP contains 56,558,122 bytes. Its SHA-256 is
`81e34cda1659c7d317c9c1484202a081e0686b6e98eb69f035ac14720d79df88`.
The release check compares all 45 embedded files and checks the ZIP.
Run `npm run midnight:galchi` for the market fixtures. To exercise the
market in the installed EXE, use
`node tools/bench/midnight-galchi-browser.mjs --packed`. These checks
cover the market separately from the earlier full-journal runs below.

### Windows snapshot · 12 December 2026

The private Route 08 ZIP contains 56,548,404 bytes. Its SHA-256 is
`27ade829ccf2efda3ddcfbcf0fb9d0b8cb0547899b887dfcc57330cf786b51df`.
The launcher served all 45 embedded files byte for byte. All six checksums
in the extracted package matched.

| Fresh profile in packaged game | Stamps after Continue | Singers | Manual karaoke | Express | Tray |
| --- | --- | --- | --- | --- | --- |
| English | 30/30 | 6/6 | 20/20 · 2,725 points | 102.08 s | 100% |
| 한국어 | 30/30 | 6/6 | 20/20 · 2,725 points | 102.08 s | 100% |

Both runs used the moon rabbit’s double jump after reloading. The first
parallel run timed out when the Korean test driver missed the crate.
With a second approach on foot in the test driver, Korean passed on the
same executable. The standard command runs one profile at a time.

The short repeated scene check exercised wet and dry driving, walking,
photo mode, the map, karaoke and cached shadows. Warm samples ran at about
60 fps on an RTX 4060 in headless Chrome. Controller and touch inputs were
simulated. This check does not measure physical input latency, motor feel,
speaker quality or performance on other hardware.

### Reproducing the checks

Run `npm run midnight:check` and `npm run midnight:drive` for the actual
Mokpo truck, grade, food and activities. The latter tests both directions
and both dry and wet handling with real wheel contacts. The browser campaign
drives from the shop, calls the choir, delivers, pauses mid-song and reloads
the concert result. It uses player controls without setting a saved state
or moving the truck to its destination. The shorter activity tests use site
fixtures so they can check the interaction at each location.

`npm run midnight:browser` covers the campaign, controller and touchscreen
emulation, settings, photo export, weather, sound and the moon rabbit.
`npm run midnight:streets` checks the four signed bends from both directions,
the percussion trio, neighbors, cockpit, backup transfer, chart interaction,
controller menus, rear view, camera preferences, cargo, milk followers,
feeding the tiger and HUD fit in both languages across six viewport sizes.
`npm run midnight:journeys` exercises journal clues, map pins, on-foot
activities, every order, the full circuit and a Gimbap race. Allow several
minutes for these real-time drives. A simulated controller can verify
effects sent to its motors. It cannot establish how vibration feels.

`npm run midnight:ghost` drives a full lap, reloads and races the local
recording. Both directions use their own browser keys under
`snack-attack-midnight-tape-v1-`. The twelve-sample-per-second target is
bounded to six minutes. Only the best clock time moves with a shift backup.
`npm run midnight:sprint` checks a Gimbap win and loss. `npm run midnight:shore`
checks both approaches from a coastal road fixture, all five rescue spots,
the return to singer 2, tire and foot wakes, and the pop reward.
The backup accepts v1 saves predating the shoal and tiger records.

`npm run midnight:complete` plays the entire 30-stamp journal from a fresh
profile in English and again in Korean. It uses keyboard, mouse and simulated
pad input, including Continue at shop checkpoints, with no position fixtures
or state edits. Budget about 12 minutes per language on a 60 Hz desktop.
The Windows check runs both languages in separate browser profiles.
To repeat one use `npm run midnight:verify:full -- --ko` or `--en`.
The screenshots live in `_work/midnight-full-book` and its `ko` subdirectory.
`npm run midnight:soak` repeats real browser transitions and checks stationary
shadow reuse, memory, scene resources and frame times. The soak enters the
concert directly. `npm run midnight:audio` checks the final live mix under
stress and decodes the twelve stereo tapes. At the default music setting
the measured cassette trims bring each track to −15 LUFS before the user
volume control. Quiet tapes get less boost near maximum volume. The concert
keeps separate backing and bell levels. Headless browser checks may
simulate document visibility when the browser does not emit native events.

The separate `npm run bench` command measures the original van on synthetic
surfaces. On 12 December 2026 it met 12 of 20 targets. Static sag, ride
frequency, damping, settling overshoots, yaw overshoot, power oversteer,
oblique wall spin and wall speed retention were outside its tuning ranges.
That benchmark constructs the default vehicle and a van rig directly. It
doesn't load the Midnight pocha profile. The van targets and shared vehicle
physics remain as found. Keep those eight items open for the original game’s
release review.
