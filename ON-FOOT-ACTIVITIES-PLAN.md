# On foot activities for free roaming

Design plan · 2026-10-24 · The first Mokpo comparison is now playable. See
[implementation, launch and checks](MOKPO-PLAYABLE.md#independent-activities).
This document preserves the design intent and remaining play questions.

Walking, driving, helping, playing with objects and making deliveries should
all be valid ways to spend a session. Deliveries provide an optional purpose;
they do not unlock the neighborhood or justify every other activity. The
player can change their mind at any moment.

Build a small comparison, then play it before deciding the bigger progression
loop. Balance means each choice gets room to be enjoyable and easy to leave.
It does not mean prescribing an equal time split or making players alternate
between work and recreation.

## First playable activities

Offer three small places with different moods. They are alternatives, with no
required order. Durations below are design estimates, never countdowns.

| Activity | What the player does | Immediate result | Candidate placement |
| --- | --- | --- | --- |
| Water the shop pots | Press E/X beside either of two planters. A brief pour changes the plant/soil appearance; movement interrupts it. Each pot takes one simple interaction. | A visible improvement and a small thank-you. Roughly 15–30 seconds for both, with either one sufficient to leave satisfied. | Outer display pocket beside the harbor shop, separated from its delivery door and parking approach. |
| Alley toss | Use the existing grab/throw actions to toss an empty crate onto one forgiving ground target. Retrieve it, improvise, or walk away. | The target reacts to an actual landing. Roughly 10–45 seconds for a try; repeated play stays available. | A contained side pocket near a safe stopping place, with a backstop and clear retrieval space. |
| Find the harbor view | Walk a short, readable route to a quiet resting spot and inspect a neighborhood detail if desired. | A new view and a subtle acknowledgement on first arrival. No waiting requirement. The walk can take about 30–90 seconds, or become a longer wander. | A proposed 20–35 m pedestrian pocket beside the upper court, subject to terrain and access review. |

Watering deliberately provides an option without aiming, carrying, throwing or
precision movement. Do not add a watering-can fetch, consumable supply, inventory
slot or button sequence. One tap starts a short pour with a pleasant visual/sound
response; never lock movement to finish its animation. Show no "0/2" counter.
The toy supplies physical experimentation; the lookout
supplies a reason to explore without completing a chore.

The lookout needs a continuous walkable surface, room to turn around, and a
return route. Allow entry from either end, stopping halfway, and enjoying the
space without earning its discovery acknowledgement. It must work without jumping.
Treat its placement as authored
game space, preserve detected building footprints, and retain the rejected
school-cut boundary. A real neighborhood reference does not establish a public
right of way through an unmapped gap.

## Freedom to stop or switch

- Make all three available from the initial roaming state, before any delivery.
  They remain available while carrying an order. No clock-out requirement,
  completed-job prerequisite, opening schedule or activity queue.
- Walking away or entering the truck ends participation immediately. Movement
  interrupts a pour; a pending throw can settle without holding the player.
  Physical vehicle-entry and recovery rules still apply, but activities add
  no exit modal, failure screen or commitment period.
- Keep each watered pot's completed state for the session. Leaving halfway
  through the pair preserves the first pot. Plants do not dry out to summon
  the player back, and no resident becomes disappointed by an unfinished favor.
- Keep the toss repeatable after a successful landing. Reset only its owned
  props when the player asks or when safe cleanup is needed. Never reset the
  courier, truck, another activity, or an active delivery to rerack a toy.
- Retain discovery for the session, but leave the view and walk enjoyable on
  return. Do not turn it into a collectible checklist or pay the player to wait.

Held toy props must release safely when entering the truck. Their cleanup must
check the courier, vehicle and other objects before returning them home. A lost
crate cannot strand an activity or obstruct a delivery entrance. Keep toy props
separate from the carried food and order state.

## Delivery timing that supports free choice

The current Mokpo delivery starts a 240-second countdown at collection. Simply
enabling side activities while that clock runs would still pressure the player
to ignore them.

For this comparison, propose **relaxed delivery as the default**, with a
destination and completion acknowledgement but no deadline, late penalty,
food-decay meter or constantly visible elapsed time. Starting one should retain
the current truck position rather than respawning the player. A delivery can
remain unfinished while the player explores; it does not reserve an activity.

Retain the existing timed drive as an explicit **timed run** option. Its clock
continues during detours, because timing was the chosen challenge. Offer one
immediate **Continue relaxed** action: end eligibility for a timed result, preserve the
food and destination, and continue as a relaxed delivery. Do not automatically
pause a clock by approaching an activity or allow timing to restart midway
through the same run. A fresh timed attempt starts at a new collection. The
transition needs no failure message, confirmation modal or restart.

This is a proposed Mokpo change. Preserve the main game's saves, payouts, day
advancement and unlocks, and the valley's existing delivery defaults. Do not
attach the new activities to those economies before the play comparison.

## Keep the neighborhood readable

Use the objects and environment to invite attention: a planter and small sign,
a worn throwing target, an inviting path and view. Show only the nearest
relevant interaction prompt, based on facing, reach and clear line of sight.
Place interaction anchors far enough from the food doors that both prompts
are not eligible together. One E/X press must reach exactly one interaction.

Use one brief acknowledgement when something happens. Keep the delivery
destination small while roaming, and let the player focus it when wanted.
No standing activity checklist, competing beacons, completion percentage,
reminder notifications or compulsory introduction tour.

For the first test, the rewards are the changed scene, physical response and
discovery itself. Do not add cash, XP, upgrades, streaks, daily chores or a shared
score. A local toss best can be considered after playing if it adds enjoyment;
it must not make watering or quiet exploration feel like inferior ways to play.
Low pressure alone is not enough: an activity still needs an enjoyable action
and a result the player can understand.

## Build the smallest comparison

1. **Establish shared activity behavior.** Give activities stable ids and
   independent session state. Bind anchors to existing lot/prop records,
   arbitrate prompts, and support interruption, safe cleanup and pause. Add
   the relaxed/timed distinction locally in Mokpo, with shared delivery defaults
   preserved. Use an explicit timing policy; the current delivery constructor
   requires a positive finite duration, so infinity is not an untimed mode.
2. **Add the three small pockets.** Budget two planters, one throwing target,
   at most two throwable bodies, and one short pedestrian route. Reuse existing
   art for the comparison. A new close-up model still requires its PNG preview.
   Avoid a larger map pass, NPC schedules, dialogue trees, shops with inventories
   or full bowling rounds at this stage.
3. **Verify access and switching, then play.** Check native walking, prop
   handling, every activity-to-vehicle transition, and the full delivery journey.
   Stop expanding the activity set until actual play identifies what is missing.

Existing implementation references:

| Reference | Reuse and boundary |
| --- | --- |
| `src/character/controller.js`, `src/physics/prop-world.js` | Native movement and prop actions. Mokpo currently has no prop facade or PropWorld, and grab/throw/shove are gated by the stunt profile. Add the smallest explicit on-foot capability needed; do not enable moving vehicle bails or unrelated stunt behavior just to obtain throwing. |
| `src/game/courier-mischief.js` | Actual throw/landing detection. Keep the first toy free of its global discovery-points presentation. |
| `src/game/courtyard-discovery.js` | Recognition of real on-foot traversal, excluding vehicle proximity and teleports. |
| `src/game/harbor-bowling.js` | Ownership of a small prop set and isolated reracks. Its full round rules and active-order gate are not the new activity design. |
| `src/game/valley-delivery.js`, `src/dev/mokpo-study.js` | Existing door interactions, order state and Mokpo UI. Add independent activity dispatch rather than overwriting the same prompt every frame. |

Older harbor and valley prototypes retain their current gates. The new Mokpo
activities must not copy their restrictions on participation during deliveries.
Use the native Three.js/BVH controller and one global static BVH; movable toys
stay outside static collision. Protect road support, truck turning space,
parking, entry capsules and delivery-door line of sight.

## Decide the larger loop by playing

Offer a short unstructured session, roughly 10–15 minutes if useful. Do not
assign an activity sequence, require all three completions, or ask the player
to divide their time evenly. Walking or driving around without completing
anything is a valid session.

Observe what the player notices, chooses, abandons, and returns to. Then ask:

- Did you ever want to do something else but feel obligated to finish first?
- Which action or place made you want to return without a reward being offered?
- Was anything confusing, tedious, too demanding or difficult to leave?
- Did you want another delivery, another toy, a quieter activity, or more space
  to explore?

The technical acceptance checks include starting all three before any delivery;
using them with an order carried; changing activities with partial progress;
safe held-prop vehicle entry; occupied reset areas; pause/resume; exactly one
consumer per interaction press; the original dry/wet driving laps; and a complete
native pickup/drive/park/walk/delivery journey. Check keyboard, controller and
touch prompts, including equivalent access to grab/throw. Automated passes
establish function and access; the play session establishes balance and appeal.

If an activity is ignored, first distinguish poor visibility from an unappealing
action. If it feels compulsory, remove pressure. If it feels bland, improve the
action or consequence before adding rewards or more task types. Only then decide
whether the bigger loop needs progression, more social life, longer projects,
or simply more places to enjoy the same actions.
