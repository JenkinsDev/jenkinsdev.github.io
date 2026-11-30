---
name: free-play-game
description: Build or change a game in the FREE PLAY arcade (static/fun/, served at /fun/). Use when adding a new game, adding a map/level/mode to an existing one, touching shared/engine.js or the hub, or reviewing arcade code. Covers the process, the file layout, the patterns the existing games share, and the lessons learned from each one.
---

# Building a FREE PLAY game

FREE PLAY is a set of original browser games in `static/fun/`, plain HTML/CSS/JS with no build step, played mostly on an iPad and on phones. This skill is how to add to it without repeating old mistakes.

Three files, each with one job:

| File | Holds | Read it when |
|---|---|---|
| `SKILL.md` (this) | The process and the checklist | Always, first |
| [patterns.md](patterns.md) | How the existing games solve the common problems, with the file to copy from | Before writing code |
| [lessons.md](lessons.md) | What went wrong on each game and what the owner said about it | Before writing a spec, and again before asking for review |

The reference for the engine API, the game contract, design tokens, sound and music is `docs/free-play/README.md`. It is not repeated here. If the two disagree, the README wins and this skill needs fixing.

## Before you start

1. Read `docs/free-play/README.md` (contract, engine, writing and design rules).
2. Read `features/free-play-games/TODO.md` (the live checklist) and the notes for the game closest to the one you're building in `features/free-play-games/notes/`.
3. Read [lessons.md](lessons.md). Most of it is about what the owner rejected and why.
4. Run `node scripts/fun-check.mjs` and `node --test tests/free-play/` so you know the starting state.

## Process

One game at a time: **spec → build → owner review → live**.

1. **Spec.** Write `features/free-play-games/notes/<slug>.md`: pitch, rules with the actual numbers, controls per device, the four computer levels, what the tests must prove, hub entry, open questions. Keep it to what was asked for. New modes, scoreboards and unlocks are proposals for the owner, not things to build.
2. **Rules first.** Write the DOM-free rules file and its tests together. Tune numbers by simulating matches in Node, not by guessing (see patterns.md, "Simulate before you tune").
3. **Page.** `index.html`, `game.css`, `render.js`, `game.js`. Then `preview.js` for the hub.
4. **Wire it in.** Everything in the checklist below.
5. **Verify.** Tests, `fun-check`, then play it in a browser at phone, tablet and desktop sizes. A game that passes its tests can still be unplayable.
6. **Review.** Registry entry stays `live: false` until the owner has played it. They judge by playing, and they react well to screenshots.
7. **Docs.** Update the README, the TODO, the game's notes, and this skill (see "Keeping this current").

## Files in a game folder

```
static/fun/<slug>/
  index.html     three screens: title (setup), play, over
  game.css       layout for phone / tablet / desktop, both orientations
  rules.js       window.<NS>: rules, physics, the computer. No DOM, no FP, no window APIs except the export
  render.js      window.<NS>Render.paint(ctx, state, view): drawing only, no rules
  game.js        FP wiring: setup chips, input, the loop, sound, saving
  preview.js     registers the hub scene; runs the real rules and painter with computer players
  favicon.svg, apple-touch-icon.png (180×180)
tests/free-play/<slug>.test.mjs
features/free-play-games/notes/<slug>.md
```

Split a file before it reaches 300 lines (data tables and level definitions go in their own file, as `slot-cars/track.js` and `stack-it/objects.js` do). 500 is the hard limit and `fun-check` fails on it.

## Wiring checklist (outside the game folder)

`node scripts/fun-check.mjs <slug>` checks every line marked ✓.

- [ ] ✓ `static/fun/games.js`: registry entry (`live: false` until reviewed), an accent colour no other game uses
- [ ] ✓ `static/fun/index.html`: load `rules.js`, `render.js`, `preview.js` (and any data file) before `hub.js`
- [ ] ✓ `static/fun/shared/tracks.js`: an original tune under `T["<slug>"]`
- [ ] `tests/free-play/music.test.mjs`: add the slug to the "tune for each built game" list
- [ ] ✓ `tests/free-play/<slug>.test.mjs`
- [ ] ✓ `features/free-play-games/notes/<slug>.md`
- [ ] ✓ `docs/free-play/README.md`: the Games table, a description bullet, the tracks list
- [ ] `features/free-play-games/TODO.md`: what was built and what's waiting on the owner
- [ ] `node scripts/fun-version.mjs` before a commit that deploys

## Verify

```bash
node scripts/fun-check.mjs            # contract (also runs from a hook after edits in static/fun/)
node --test tests/free-play/          # rules, computer levels, music, contract
cd static && python3 -m http.server 8750   # http://localhost:8750/fun/<slug>/
```

In the browser, with a forced reload (scripts are cached hard):

- [ ] Setup, play and over screens fit without scrolling at 390×844, 844×390, 820×1180, 1180×820 and 1440×900
- [ ] 1P against each of the four levels reaches the over screen; so does 2P
- [ ] Touch: two fingers at once in 2P, each on its own pad; nothing scrolls or zooms while playing
- [ ] Keyboard: every action has a key; key caps are hidden on phones
- [ ] Rotate or resize mid-game: score and state survive
- [ ] Switch tabs and come back: nothing is stuck held, nothing fired while away
- [ ] Reduced motion: still playable, nothing essential was an animation
- [ ] No console errors, and the hub preview shows the real game
- [ ] After any change under `shared/`: open every game and go from setup into play, not just the game you were working on

## Hooks in this repo

Defined in `.claude/settings.json`, scripts in `.claude/hooks/`:

- **After an edit under `static/fun/`** (`free-play-check.mjs`): runs `fun-check` for that game and reports errors straight back, so a broken contract is caught at the edit and not at review.
- **Before finishing a turn** (`free-play-docs.mjs`): if arcade code changed in the working tree and none of the docs did (README, TODO, notes, this skill), it says so once. Docs that lag the code are how the earlier attempts turned into "a mess".

## Keeping this current

This skill is only useful while it matches the code. Treat it like code:

- **Same change, same commit.** When a pattern changes, edit patterns.md in the change that changed it.
- **Add a lesson when you learn one.** Anything the owner rejects, any bug found only by playing, any tuning result from a simulation: one dated entry in lessons.md under the game, with what happened and what to do next time. Don't rewrite old entries; add a new one if the conclusion changed.
- **Promote, don't pile up.** When the same lesson appears for a second game, move it into patterns.md (or the README's contract) and leave a one-line pointer.
- **Move helpers to the engine on the second use.** The README's rule: a helper moves into `shared/` once two games need it. patterns.md lists the current candidates; when you promote one, delete its entry there and document the API in the README.
- **Automate what can be checked.** If a rule can be verified by a script, add it to `scripts/fun-check.mjs` and mark it ✓ above, so the rule no longer depends on someone reading this.
- **Delete what's wrong.** If a file, function or rule named here no longer exists, fix or remove the reference in the same sitting.
