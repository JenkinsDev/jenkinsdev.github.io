# Slot Cars

Spec and as-built notes. Built 2026-11-27 in `static/fun/slot-cars/`, following `.claude/skills/free-play-game/`. Status: live since 2026-11-30. The owner played it, asked for fewer crashes and more drift, then said to deploy it "for now"; more tuning may follow.

## Pitch

Hold to go, let go before the bend. Too fast and your car flies off the track.

## Rules

Two cars race on a two-lane track, one lane each, for 3, 5 or 8 laps (5 by default). First across the line wins and the race stops there. 1P against the computer (Easy / Medium / Hard / Impossible) or 2P on one screen.

Each player has one control: hold GO. Held, the car accelerates. Released, it brakes. Three red lights count down for 3 seconds; the cars can't move until they go out.

Cars stay in their slot, so they never touch each other. What can go wrong is speed in a bend:

- Every bend has a safe speed, `sqrt(GRIP × radius)`. The lane on the inside of a bend has the smaller radius and the lower safe speed.
- Above it the car slides: the tail swings out, the tyres squeal and leave marks. The slide builds faster the further over the limit the car is, and settles when it's back under.
- A sliding car also loses speed (`SCRUB`), so one that is a little too fast slows back under the limit without the player doing anything. Added 2026-11-30 after the owner found it too easy to fly off.
- If the slide reaches full, the car flies off, spins across the grass and is put back where it left, stopped, 1.6 s later. The player's pad greys out meanwhile.

| Constant | Value | Meaning |
|---|---:|---|
| `VMAX` | 26 | top speed (units/s) |
| `ACCEL` | 34 | pull at a standstill, fading to 0 at top speed |
| `BRAKE` | 24 | slowing with GO released |
| `GRIP` | 26 | sideways acceleration the tyres hold |
| `SLIDE_RATE` | 1.5 | slide gained per second per unit over the limit |
| `SCRUB` | 14 | speed lost per second while sliding, at twice the grip or more |
| `RECOVER` | 1.8 | slide lost per second under the limit |
| `OFF_TIME` | 1.6 s | time off the track after a crash |

Slightly too fast, the car scrubs back under the limit by itself; flat out into a bend still throws it off in a fraction of a second.

**Drifting** (2026-11-30, after the owner asked for more of it): the slide was loosened so a car can be held 10–25% over the limit through a bend, tail out, without flying off. That is the fastest way round and the riskiest: about 30% over, it crashes. The tail angle is drawn from the square root of the slide, so a small slide already shows. The tail stays out while the slide settles on the straight after a bend (`car.side` remembers which way).

## Tracks

A track is data in `track.js`: a start point and a list of pieces, like a toy track set.

```js
{ straight: 12 }                 // length
{ straight: 8, bridge: true }    // passes over whatever it crosses
{ arc: 6, turn: 135 }            // radius, degrees; positive bends right
```

`SCTrack.build` walks the pieces, throws if the loop doesn't close, and samples a line for each lane with its own length and curvature.

Every track so far is a figure of eight made by `SCTrack.eight` from one loop: the road leaves the crossing, runs through the loop (bends adding up to 270° to the right) and comes back across itself on a bridge, and the second loop is the mirror image of the first. The mirror is what makes it fair. A lane is on the inside of one loop and the outside of the other, and since the loops are the same shape each lane gets the same lap. `eight` works out the straights into and out of the crossing so the loop closes.

To add a map, add `{ id, name, line, loop }` to `DEFS`. `line` is where the start line sits along the first straight. The tests check every track closes, has equal lanes, has a grid on a straight clear of the bridge, only meets itself at the bridge, and that the four levels stay in order with neither lane favoured.

| Track | Loop | Lane length | Easy / Medium / Hard / Impossible lap |
|---|---|---:|---|
| Figure 8 | two 135° bends (radius 6) with an 11-unit straight between | 133.7 | 12.1 / 10.7 / 8.9 / 7.9 s |
| Hairpin | long straight, 180° hairpin (radius 4.5), back down, a 45° kink left, a wide 135° bend | 167.9 | 15.2 / 13.3 / 11.2 / 10.0 s |
| Chicane | 135° bend, then left 60°, right 120°, left 60° with no straight between, 135° bend | 155.6 | 15.6 / 13.7 / 11.4 / 10.3 s |

Hairpin and Chicane were added 2026-11-30. A car under a bridge is hidden for a moment. A track that is not two mirrored loops (an oval, say) would need a lane-swap piece, which doesn't exist.

## Controls

| | Touch / mouse | Keys |
|---|---|---|
| 1P | one wide GO pad | Space or A (also W, ↑) |
| 2P | two pads side by side, red left, blue right | A and L |

A phone held sideways puts the pads either side of the track. Tall screens turn the track a quarter turn. Holds are cleared when the tab is hidden, the window loses focus or the layout changes.

## The computer

It drives the same car through the same input. If its slide passes 0.6 it stops pushing until the slide settles, which is what keeps Impossible on the road through Chicane's three joined bends. For its lane it knows the fastest safe speed at every point, allowing for braking distance (`SC.profile`), and holds GO whenever it is below its target.

| Level | Pace (share of safe speed) | Varies per bend | Brakes far too late | Lap | Crashes per 10 laps |
|---|---:|---:|---:|---:|---:|
| Easy | 0.70 | ±5% | never | 12.1 s | 0 |
| Medium | 0.82 | ±5% | 4% of bends | 10.7 s | 1.1 |
| Hard | 1.02 | ±3% | 2% of bends | 8.9 s | 0.6 |
| Impossible | 1.20 | none | never | 7.8 s | 0 |

From simulation: each level beat the one below in 100 of 100 five-lap races. A driver who reacts 0.2 s late and aims for 90% of the safe speed laps in 9.8 s without crashing, which beats Medium and loses to Hard. Holding GO the whole time crashes at every bend and loses to Easy.

A careless driver (0.3 s late, misjudging each bend by up to 10%) crashed at 18 bends in 10 laps before the scrub and at none after it. One aiming 35% over the limit crashes at 20 in 10 laps.

A pace over 1 means the driver drifts. Hard does on some bends; Impossible holds 20% over on every bend, which is close to the best the car can do (a driver with a 0.2 s delay tops out at about 25% over, also 7.8 s). No careless driver laps faster than Impossible.

## Screens

- **Setup** (redone 2026-11-30, `setup.js`): a live demo of the chosen track, three track cards with the track's outline, then Players and Laps side by side, Computer (1P), Controls, PLAY. In 1P the demo's blue car is the chosen computer level lapping at its real pace while the red car waits on the grid; in 2P both cars lap. Level chips carry one to four pips. The rows build in from the top, a choice pops, a new track fades in and PLAY breathes; with reduced motion none of that runs and the demo cars sit still. Wide screens put the demo left and the choices right; a phone on its side does the same and drops the lede, Controls and card pictures. Choices are saved.
- **Play:** each player's name and lap, the race clock, a banner (Get ready, GO!, laps, "flew off!"), the track, the pads.
- **Over:** who won, race time, each car's best lap, REMATCH and SETUP. Nothing is saved between races.

## Files

```
static/fun/slot-cars/
  track.js     SCTrack: track definitions, eight(), build(), at()
  rules.js     SC: cars, race, the computer
  render.js    SCRender: baked track layers, cars, start lights, tyre marks
  setup.js     SCSetup: the setup screen's choices and its live demo
  game.js      input, loop, sound, saving
  preview.js   hub scene "slots": Hard vs Medium on the real track
tests/free-play/slot-cars.test.mjs   20 tests
```

## Not built (proposals)

- A map that isn't two mirrored loops. An oval needs a lane-swap piece to be fair.
- A saved best lap per track.
- A false start penalty for holding GO before the lights go out. At the moment holding early does nothing.
- Hiding the top bar on phones during play, as Tug of War and Rocket Lander do.

## Open questions for the owner

- Is 9–12 s a lap the right pace, or should the cars be quicker?
- Is the slide forgiving enough now? (Owner, 2026-11-30: "a bit too easy to fly off"; speed scrub added, waiting on a replay.)
- The start line is just before the bridge, so the cars vanish under it a moment after GO. Move the line?
