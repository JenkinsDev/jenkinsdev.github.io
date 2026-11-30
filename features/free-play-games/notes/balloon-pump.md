# Balloon Pump

Spec and as-built notes. Built 2026-11-30 in `static/fun/balloon-pump/`, following `.claude/skills/free-play-game/`. Status: live since 2026-11-30, switched on at the owner's request. Their answers to the open questions below are still wanted.

## Pitch

Hold to pump. Biggest balloon at the bell wins. Pump too far and it bursts.

## Rules

Two balloons side by side, one each. 1P against the computer (Easy / Medium / Hard / Impossible) or 2P on one screen. A match is first to 2, 3 or 5 rounds (3 by default).

Each round: a 3-second count, then 10 seconds of pumping.

- Hold PUMP and air goes in. Let go and the balloon slowly leaks, so a balloon has to be kept topped up.
- Both balloons burst at the same size. That size is new every round, somewhere between 60 and 100, and is never shown.
- At the bell the bigger balloon takes the round. Sizes within 0.05 of each other are a draw.
- Burst your balloon and the other player takes the round at once. Both bursting together is nobody's round.

### Reading the balloon

There is no meter. The first build drew stretch marks that counted up to the burst point; the owner said seeing the limit felt wrong (2026-11-30), so they were removed. Strain (size ÷ burst size) now shows only in the balloon:

- **Creaks.** From 60% strain a balloon creaks while it is being pumped, and the creaks come faster the tighter it is: about 3 a second at 80%, 8 at 90%, 14 at the point of bursting. Each creak is a squeak (higher when tighter) and a visible shudder. A balloon that is left alone is silent.
- **Trembling.** The skin trembles more as it tightens, whether pumped or not.
- **Paling.** The colour washes out and the light patch spreads.
- **Stiffness.** A tight balloon is harder to pump: by the point of bursting it grows at 30% of its slack rate. This also gives the last stretch enough time for the creaks to be heard.

A pole between the balloons has a tab at the top of each one, so it is plain which is bigger.

| Constant | Value | Meaning |
|---|---:|---|
| `START` | 10 | size of a fresh balloon |
| `PUMP` | 16 | size gained per second while held, slack |
| `STIFF` | 0.7 | share of that lost by the point of bursting |
| `LEAK` | 2.5 | size lost per second while released |
| `BURST_MIN`–`BURST_MAX` | 60–100 | range of the hidden burst size |
| `CREAK_FROM` | 0.6 | strain at which creaking starts |
| `CREAK_RATE` | 14 | creaks per second pumping at the point of bursting |
| `ROUND` | 10 s | pumping time |

## Controls

| | Touch / mouse | Keys |
|---|---|---|
| 1P | one wide PUMP pad | Space or A |
| 2P | two pads side by side, red left, blue right | A and L |

A phone held sideways puts the pads either side of the balloons. A phone held upright caps the scene's height and gives the rest to a bigger pad. Holds come from `FP.holds` (`shared/holds.js`) and are cleared when the tab is hidden, the window loses focus or the layout changes.

## The computer

It uses the same pump through the same input. Each round it picks a strain to aim for and holds the pump whenever its balloon is below that. It reads its own balloon's strain directly, which stands in for reading the creaks and the skin; the per-round error is how well it reads them.

| Level | Aims for | Off by up to | Doesn't stop at all | Bursts per round |
|---|---:|---:|---:|---:|
| Easy | 72% | ±8 | never | 0 |
| Medium | 84% | ±6 | 8% of rounds | 0.07 |
| Hard | 91% | ±5 | 5% of rounds | 0.05 |
| Impossible | 98.5% | 0 | never | 0 |

From simulation (200 matches each, first to 3, seats swapped): Medium beat Easy in 198, Hard beat Medium in 196, Impossible beat Hard in 200. Two Mediums split 109 to 91. Holding the whole time bursts every round and never beats Easy; neither does never pumping.

A simulated player who only listens (pumps until several creaks land within 0.6 s, heard a quarter of a second late, then tops up with short taps):

| Stops after | Strain when it stops | Beats Easy | Beats Medium | Beats Hard |
|---|---:|---:|---:|---:|
| 2 creaks | 86% | 100% | 25% | 0% |
| 3 creaks | 90% | 100% | 53% | 0% |
| 4 creaks | 92% | 100% | 76% | 2% |
| 5 creaks | 94% | 100% | 89% | 7% |

That model tops up badly (it slowly loses size), so a person should do better against Hard than it does. Whether Hard is fair is a question for the owner.

## Screens

- **Setup:** a live demo, then Players and First to side by side, Computer (1P), Controls, PLAY. In 1P the demo's blue balloon is pumped by the chosen level beside a cautious red one (Easy); in 2P both are pumped. Uses the shared `fp-lively` motion. Choices are saved.
- **Play:** each player's name and rounds won (one dot per round needed), seconds left, a banner (count, PUMP!, who burst, who took the round), the balloons, the pads.
- **Over:** who won, the score, REMATCH and SETUP. Nothing is saved between matches.

## Files

```
static/fun/balloon-pump/
  rules.js     BP: balloons, rounds, scoring, the computer
  render.js    BPRender: backdrop, pole, pumps, balloons
  game.js      setup, input, loop, sound, saving
  preview.js   hub scene "balloons": Hard against Medium
tests/free-play/balloon-pump.test.mjs   14 tests
```

## Not built (proposals)

- A solo mode with no opponent: biggest balloon you can keep to the bell, with a saved best.
- Different burst sizes for each balloon. Rejected for now: one player could be dealt a balloon that cannot win.

## Open questions for the owner

- Do the creaks, trembling and paling tell you enough, or does it feel like luck?
- Is 10 seconds the right length for a round?
- Is Hard fair? It aims for 91% strain.
