# Mechanics to play and test

This is a launch index for the working mechanics, not a record of passed player
tests. The game currently spreads them across isolated comparisons. Start with
any place that interests you; there is no required sequence.

Open **Quick Start.cmd** and keep its server window open. The links below use
the launcher's usual `localhost:5273`; use the port printed by your server if
different. In the main game, backtick → **Locations → Studio & review** opens
the named prototypes. Mokpo and River Market also have their own launchers.

## Mokpo: independent activities and freely chosen deliveries

Open **Mokpo.cmd** or [Mokpo neighborhood](http://localhost:5273/mokpo-study.html).

The activity batch is playable. Native checks and browser smoke checks pass;
physical-controller feel and fun remain for your playtest. Try:

- Choose music with **P** or the cassette button. All 12 tapes are ready in
  Mokpo. Try Play/Pause, Previous/Next and Mute. The song continues while the
  deck freezes driving and any delivery timer; Escape closes only the deck.
  Close it, drive, leave the truck and explore with the same song playing.
- Water either shop planter with E / Xbox X. Move away during a pour, return,
  finish one and leave the other. Finished plants retain their session state.
- Grab and throw a crate with H / D-pad down toward the alley target. Retrieve
  it or leave; a local reset must preserve your position, other activities and
  any carried order.
- Walk the short harbor-view route without jumping. Turn back halfway, arrive
  from either end and revisit after the first discovery.
- Start a relaxed delivery without moving the truck to a new position. Collect
  and deliver at the authored doors with E / X after exiting with F / B.
- Choose an explicit timed run, then **Continue relaxed** while carrying it.
  Food and destination should remain, and timing should not restart midway.
- Choose **Keep-level delivery**, or open
  [the tray test directly](http://localhost:5273/mokpo-study.html?delivery=level).
  Collect the Open Soondae Tasting Tray and compare smooth driving with sharp
  steering or rough shoulder crossings. Extra supported-road lean above about
  9° and airtime beyond 0.25 s damage it. Watch the intact percentage; park,
  leave the truck and explore without further loss. Finish even at zero, then
  choose a fresh tray to reset its condition.
- Switch freely between walking, driving, each activity and a carried order.
  Enter the truck while holding a toy; it must release safely. Try pausing and
  an occupied toy-reset area. One E / X press must activate only one prompt.

All activity progress is session-only. There is no activity economy, checklist
or delivery prerequisite. See [the activity design](ON-FOOT-ACTIVITIES-PLAN.md).

For the three new equipment toys, choose **Try courier gear** or open
[Mokpo courier gear](http://localhost:5273/mokpo-study.html?gear=playground).
**1/2/3** select tray/umbrella/tow reel; **I / D-pad right** cycles on foot;
**J / LT** uses or holds the item; **L / LB** recalls/releases. Try a tray
bounce followed by an umbrella glide, then attach/reel the crate, clip the line
to the rear hitch and drive. Switch equipment with the tray and truck line
deployed, pause mid-flight/tow, and recover without cancelling a delivery.
All three work during jobs; their review spawn is between jobs only.
[Guide, previews and native checks](COURIER-GEAR.md).

## Snack Street: physical courier, stunt delivery and Overdub

Choose **Quick Start [1]** or [Snack Street + Overdub](http://localhost:5273/?world=pilot&building=stunt-block&gameplay=stunt&intro=off&time=dusk).

| Mechanic | Ordinary play to try |
| --- | --- |
| Native driving and camera | Accelerate, brake/reverse, handbrake a turn, strike a movable prop and recover with R / Y. C / right-stick click toggles the pocha cockpit; V / D-pad up changes chase height. |
| On-foot delivery | E / X accepts the fixed order. F / B exits; walk within 2 m of Patchwork Pocha's door, collect with E / X, drive to Cloud Dumpling, exit and deliver. The clock starts at collection. |
| Courier movement | Walk, sprint with Shift / RB and jump with Space / A. Enter a nearby stopped truck with F / B. |
| Physical mischief | G / RT shoves. H / D-pad down grabs or throws. Q / LT dives; Space / A recovers. Try carrying around a wall, releasing on vehicle entry and F / B bailout while moving. |
| Style rewards | During a delivery, earn a controlled drift, ramp landing and courier recovery; inspect the result's base pay, time tip and style breakdown. |
| Overdub | K / Menu spends one charge for 30 unpaused seconds. Earn a new style award during it, deliver and inspect the extra reward/refilled charge. Compare Full / Gentle / Off while keeping the same actions. |
| Reactive presentation | In Full, inspect the music-driven road, rear-tire drift wake, skyline ribbon and landing response in chase/cockpit views; open and close the tape deck during an activation. |

For untimed physical play, open [On-foot courier playground](http://localhost:5273/?world=pilot&building=stunt-block&gameplay=stunt&foot=playground&intro=off&time=dusk).
Try the shove, target throw and dive/impact/recovery discoveries; **Reset
playground** restores the complete arrangement. Mischief points are session-only.

Stunt saves and handling are separate from regular Seoul. The
[Overdub review route](http://localhost:5273/?world=pilot&building=stunt-block&gameplay=stunt&intro=off&overdub=review&time=dusk)
contains scripted inspection/recording tools, which do not substitute for an
ordinary drive. [Stunt controls](README.md#stunt-delivery-prototype) ·
[On-foot playground](ON-FOOT-PLAYGROUND.md) · [Overdub](REACTIVE-CITY-POWERUP-PLAN.md).

## Seoul City: food condition, pay, saves and unlocks

Choose **Quick Start [2]** or [Seoul City](http://localhost:5273/?world=expanse2&intro=off).

| Mechanic | Ordinary play to try |
| --- | --- |
| Regular orders/navigation | Accept an offer with E / X; follow the objective, minimap route and destination marker. Settle the vehicle in the pickup/drop-off zone for the dwell interaction. M opens the city map. This differs from the stunt prototype's on-foot door handoff. |
| Food display and condition | Observe the ordered food at pickup and above the truck. Compare soup through hard turns, fragile food under acceleration/impact and melting food over time. Hot/fast dishes have shorter time allowances. |
| Payout and overtime | Compare a smooth delivery with an impact or long detour. Watch discrete deductions and finish after the clock reaches zero; late orders remain deliverable. |
| Day and tape progression | Each successful delivery advances morning → afternoon → dusk → night; four begin a new day. Days 1–4 award tapes at 4/8/12/16 deliveries. Reload to check cash, ratings and earned tapes. |
| Truck graphics collectible | After one completed delivery, accept the next order and collect the spray can beside pickup by driving or walking into it. The Night Shift appearance persists through reloads and vehicle swaps; an uncollected can returns at later accepted pickups. |
| Garage | Settings → Garage swaps between the pocha truck and original van. Both currently cost zero and are owned by default; there is no playable paid vehicle-upgrade progression. The van has no cockpit interior. |
| Music and pause | P opens the cassette deck and pauses gameplay while music continues. Choose an unlocked tape; try previous/next, pause and mute, then close the deck. Settings, garage and map also pause gameplay. |
| Weather and accessibility | In backtick tuning, compare dry/wet grip and day/night visibility. Hold T / LB for English. Try the same regular loop with a controller or touch controls; Settings exposes touch and graphics preferences. |

[Three-shop delivery review](http://localhost:5273/?world=pilot&building=street-assembly&intro=off&props=off)
is the smaller authored-shop comparison. Regular saves/progression are distinct
from stunt saves; do not reset an existing save just to test an unlock.

## Harbor: route choices, bowling, jump and cat courtyard

Open [Harbor route playground](http://localhost:5273/?world=harbor&harbor=routes&gameplay=stunt&intro=off&time=day&rain=off).

- Deliver among the three shops via the broad coast, Terrace climb and tighter
  Market cut. Compare route choice, braking, parking and on-foot door access.
- Follow gold **JUMP / AIR MAIL** arrows by the lower workshop at 35–45 km/h.
  Compare a clean landing with the cream **COAST** bypass; a delivery landing
  can earn the existing stunt bonus.
- Open [Harbor Crate Club](http://localhost:5273/?world=harbor&harbor=routes&gameplay=stunt&foot=playground&intro=off&time=day&rain=off)
  for the nearby clocked-out start. H / D-pad down grabs/throws a wooden crate
  at six fish crates. Two throws make a rack; E / X at the reset stand reracks.
  Scores and best are session-only; bowling is available between deliveries.
- Open [Cat's Cut courtyard](http://localhost:5273/?world=harbor&harbor=routes&gameplay=stunt&foot=courtyard&intro=off&time=day&rain=off).
  Follow fish tiles through either pedestrian gate, walk/sprint the entire
  route and greet Chairman Mackerel with E / X between jobs. The toast window
  is scenery, not another delivery shop. Try the gates' truck exclusion.

[Harbor overview](HARBOR-LOCALE.md) · [Bowling](HARBOR-BOWLING.md) ·
[Loading jump](HARBOR-LOADING-RAMP.md) · [Courtyard](HARBOR-COURTYARD.md).

## River Market: handling, knockable props and Terrace Air

Open **River Market.cmd** or [the valley study](http://localhost:5273/geodata-study.html).

- **Drive circuit** explores the 7.23 km river/hill loop; **Road & handling
  controls** compares Rural truck / Previous setup, dry/wet grip and the
  suspension course. Try both lap directions and shop-court entry/exit.
- **Start delivery** runs River Market → Hill Village. Park, exit with F / B,
  collect at the door with E / X, drive either direction and deliver on foot.
  This separate session-only job keeps its eight-minute collection-start timer.
- **Visit physics area** places you beside ten cones and two bins. Strike them
  with the truck, leave debris near access and try **Reset cones & bins** with
  clear and occupied home areas. Resets are free-drive-only.
- **Try terrace jump** opens Terrace Air. Approach at 35–45 km/h, land, brake
  to a clean stop, back into the turning bay and drive the return track.
  **Retry run** preserves the session best. An active delivery disables jump
  scoring and review warps.

[Valley study](GEODATA-DRIVING-STUDY.md) · [Prop area](RIVER-MARKET-PHYSICS.md) ·
[Terrace Air](RIVER-MARKET-TERRACE.md).

## The Drain: surface jump, underwater driving and return

Choose **Quick Start [3]** or [The Drain / Abyss](http://localhost:5273/?world=expanse2&dive=ramp&intro=off&time=night).

Drive off the launch ramp, experience the whirlpool/descent and explore the
abyss. Shift / RB dives; Space / A rises. C switches cab/chase view. Approach
fish schools and explore the landmarks, then rise through the pale opening to
return to the surface. The ramp cues **Dive** music; its first successful
playback unlocks that cassette. Selecting another tape overrides the cue.

## What remains open

Existing prototypes still need ordinary keyboard/controller play, subjective fun/art review and
sustained performance review. Touch support exists for the main driving,
walking and underwater loop; full stunt-action touch parity is not established.
Automated or scripted driving does not establish these player-facing results.

Keep-level food is now playable: the new Open Soondae Tasting Tray appears in
Patchwork Pocha and regular Sindang menus, and Mokpo offers the direct test
above. Its untimed Mokpo version has no passive decay; regular orders retain
their usual timer, condition decay and payouts. Customer/kitchen request notes
are flavor text; they introduce no extra tasks, rewards or interior access.

[Unlockable ability ideas](UNLOCKABLES-BRAINSTORM.md) explore early physical
gadgets/light magic and later surreal powers. The spring tray, umbrella and
tow reel now have immediately available Mokpo prototypes. The other six items
and all permanent unlock/progression rules remain proposals.

Moving traffic remains tabled in [the traffic reference](docs/plans/traffic-reference.md).
Overdub courier echoes wait for acceptance of the combined road/wake/sky scene.
Full jointed ragdolls and NPC reactions remain later design choices, not
working mechanics promised by this index. Mokpo's new relaxed timing does not
change the main game's economy or the other prototypes' existing gates.
