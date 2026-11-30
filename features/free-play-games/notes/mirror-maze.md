# Mirror Maze

Spec and as-built notes. Built 2026-11-30 in `static/fun/mirror-maze/`, following `.claude/skills/free-play-game/`. Status: live since 2026-11-30, switched on at the owner's request ("release mirror maze"). Their answers to the open questions below are still wanted.

The owner picked it from a list of ideas ("Let's do the lazer one. That's fun.") and asked that the rooms be procedurally generated. Partway through they saw the first art pass and said "the graphics could use some serious work"; the drawing was redone (see Art).

## Pitch

Turn the mirrors to bounce your laser onto the robot. First to charge it wins the round.

What it teaches: light leaves a mirror at the angle it arrived. Nothing on screen says so in words. While a mirror is held, a dotted line shows the line the two angles are measured from.

## Rules

Each player has their own copy of the same room: a laser fixed in place, some mirrors on pivots, walls, and a robot on a charging pad. 1P against the computer (Easy / Medium / Hard / Impossible) or 2P on one screen. A match is first to 2, 3 or 5 rounds (3 by default).

Each round: 2 seconds to look at the room, then the lasers come on.

- Turn mirrors to steer the beam. Both faces of a mirror reflect. Walls stop the beam.
- The robot charges while the beam is on its pad and loses charge at the same rate while it is off. 0.6 seconds of charge wins the round, so sweeping the beam across it does nothing.
- Both robots charged in the same instant is nobody's round. So is running out of time (45 seconds).
- Rooms get harder through a match: round 1 needs one bounce (with one spare mirror in the room), rounds 2 and 3 need two, round 4 onward needs three. From round 6 there is a spare mirror again.

| Constant | Value | Meaning |
|---|---:|---|
| room | 16 × 12 | units |
| `MIRROR` | 2.8 | length of a mirror |
| `TARGET_R` | 1 | radius of the charging pad |
| `TURN` | 6 rad/s | fastest a mirror can turn, for everyone |
| `CHARGE` | 0.6 s | light the robot needs |
| `DRAIN` | 1 | charge lost per second with the beam off |
| `ROUND` | 45 s | time limit for a room |
| `COUNTDOWN` | 2 s | look at the room before the lasers come on |

## Rooms are generated

`rooms.js` builds every room from a seedable random source. Nothing is hand-drawn.

1. Lay out a path: laser, then each mirror, then the robot. Each leg is 3.6 to 7.5 units long, the beam turns between 60° and 150° at each mirror (a shallower turn would need the mirror nearly edge on, which is too thin to hit), and everything is at least 3.6 apart.
2. Put a wall across every straight line that would skip a mirror, without touching the path. If a wall will not fit, start again.
3. Add the spare mirrors away from the path.
4. Flip the layout left-to-right and top-to-bottom at random, so the laser is not always on the left.
5. Work out one answer, give every mirror a random starting angle well away from it, then trace the answer with the real beam code. A room is only used if its answer lights the robot by the planned path and it does not start solved.

300 rooms of the hardest kind take under a second to build. Tests check 900 rooms: the answer works, nothing overlaps, a two- or three-bounce room cannot be done with one, and the last mirror always has at least 5° of angle that lights the robot (measured: 7.3° at worst).

## Controls

| | Touch / mouse | Keys |
|---|---|---|
| 1P | drag a mirror | A / D pick a mirror, W / S turn it; arrows too |
| 2P | each player drags in their own room | Player 1: A / D and W / S. Player 2: arrows |

Dragging works like a dial (`input.js`): press on or near a mirror and move round its centre, and the mirror turns by the same amount. Further from the centre is finer. Each finger holds one mirror, so two can be turned at once. A held key turns slowly for the first 0.3 s, then faster. Everything is let go when the tab is hidden, the window loses focus or the layout changes.

Layout: the two rooms sit side by side on a wide screen and one above the other on a tall one. Against the computer your room gets most of the space and the computer's is smaller, there to watch.

## The computer

It turns its mirrors through the same call a player's input uses (`MM.turn`), one mirror at a time in path order, and judges each try by where its own beam ends up. If the next mirror is nearly edge on to the beam it turns that one to face it first, as a player would.

| Level | Thinks before each mirror | Turns at | First try off by up to | Notices a miss after |
|---|---:|---:|---:|---:|
| Easy | 2.6 s | 1.2 rad/s | 29° | 1.3 s |
| Medium | 1.6 s | 2 rad/s | 17° | 0.9 s |
| Hard | 0.8 s | 3 rad/s | 9° | 0.55 s |
| Impossible | 0.25 s | 6 rad/s | 0 | — |

Each miss is followed by a closer try (the error shrinks to 45% each time). Impossible is not quite the best the rules allow: it pauses a quarter of a second per mirror so there is something to watch.

Median seconds to solve a room alone (200 rooms each):

| Bounces | Easy | Medium | Hard | Impossible |
|---|---:|---:|---:|---:|
| 1 | 4.7 | 2.9 | 1.7 | 1.0 |
| 2 | 10.9 | 6.2 | 3.2 | 1.4 |
| 3 | 20.7 | 10.7 | 5.1 | 1.9 |

In 200 matches each (first to 3, seats swapped) every level beat the one below it 200 times. Two Mediums split 103 to 97. Easy runs out of time on about 3% of three-bounce rooms. A driver that just spins every mirror never beats Easy.

There is no simulated human for this game: the time a person takes is mostly reading the room, which the rules cannot model. Whether Hard is beatable is a question for the owner.

## Art

First pass: a purple checkerboard, thin mirrors, a plain square for the laser. The owner saw it and asked for serious work. Second pass:

- The beam is drawn with additive light: a wide soft glow, a bright core, and a pool of light at the muzzle, at every bounce and where it lands. Sparks fly where it stops on a wall. Light is clipped to the room.
- Mirrors stand on turntables whose rim ticks turn with them, with end caps and a pivot that lights in the player's colour while held.
- The laser is a housing with cooling slots and a barrel, drawn at the angle it fires.
- Floor plates in slightly different steels with rivets; walls with a lit edge, a shaded edge, bolts and a cast shadow.
- The robot (`robot.js`, 15 × 17) sleeps with its visor dark. As it charges the visor fills, the cells on its chest light, and the pad's rim fills. Charged, it smiles, raises its arms and hops.

`scenery.js` draws the unchanging parts once per room and canvas size; `render.js` draws the rest each frame.

## Screens

- **Setup:** a live demo (the chosen computer level working through rooms; Medium when 2P is picked), Players and First to side by side, Computer (1P), Controls, PLAY. Uses the shared `fp-lively` motion. Choices are saved.
- **Play:** names and rounds won, seconds left, a banner (round number, "Lasers on", who took the round, "Out of time"), the two rooms.
- **Over:** who won, the score, REMATCH and SETUP.

## Files

```
static/fun/mirror-maze/
  optics.js    MMOptics: the beam (trace), mirror angles, aim
  rooms.js     MMRooms: the room generator
  rules.js     MM: rounds, turning, charging, the computer
  scenery.js   MMScenery: floor, walls, pad, laser housing (drawn once per room)
  robot.js     MMRobot: the robot sprite
  render.js    MMRender: beam, mirrors, light
  input.js     MMInput: dragging and keys
  game.js      setup, loop, sound, saving
  preview.js   hub scene "mirrors": the Hard computer on two- and three-bounce rooms
tests/free-play/mirror-maze.test.mjs   18 tests
```

## Not built (proposals)

These were in the pitch the owner chose from, and are not in this build:

- Prisms that split the beam, with two robots to light.
- Glass blocks that bend the beam.
- A solo mode against the clock.

## Open questions for the owner

- Does dragging a mirror like a dial feel right, or should the mirror swing to point at your finger?
- Is the art there now?
- Is Hard beatable? It clears a three-bounce room in about 5 seconds.
- Are three bounces enough at the top, or should later rounds go to four?
- Should a tap on a mirror do anything (a small fixed turn)?
