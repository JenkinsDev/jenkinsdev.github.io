# Patterns the games share

How the existing games solve the problems every new game has. Each entry names the file to read. Slot Cars (`static/fun/slot-cars/`) was written against this list and is the cleanest reference; Tug of War and Rocket Lander have the most complete phone layouts.

When you change a pattern, change this file in the same edit. When a helper here gets its second user, move it into `shared/` and replace the entry with a pointer to the README.

## Structure

**Rules file with no DOM.** `rules.js` is an IIFE that ends with `window.<NS> = { … }` and touches nothing else on `window`. Tests load it into a `vm` context with only `Math` (`tests/free-play/slot-cars.test.mjs`, top of file). Anything random takes a `random = Math.random` argument so tests can pass a seeded generator.

**One `step(state, dt, inputs)` that returns events.** The rules advance the world and return what happened (`[{ type: "lap", car: 0 }, …]`). `game.js` turns events into sounds, banners and screen changes. Rules never play a sound or touch the page. See `SC.step` in `slot-cars/rules.js` and `sounds()` in `slot-cars/game.js`.

**Fixed physics substeps.** Inside `step`, advance in fixed slices (1/120 s) so the game plays the same at 30 fps on an old iPad as at 120 fps. `FP.loop` already caps `dt` at 0.05 s after a stall.

**Data in its own file.** Levels, maps and object tables are declarative and separate from the code that runs them: `slot-cars/track.js` (tracks as a list of pieces), `stack-it/objects.js`, `higher-or-lower/data/`. Adding a map should be adding data plus a test, not editing rules.

**Generated levels carry their own answer.** `mirror-maze/rooms.js` builds a room around a known solution, then replays that solution through the real rules before the room is used, and retries if it fails. Tests then check every promise over hundreds of seeds (solvable, nothing overlapping, no shortcut, enough margin for error). Take `random` as an argument so a seed reproduces a level.

**Render takes state, returns nothing.** `<NS>Render.paint(ctx, …)` draws one frame from the rules state. Static scenery is baked once into an offscreen canvas and re-baked on resize (`SCRender.scene`). The same painter draws the game and the hub preview.

## Page flow

**The game's name appears once.** The title screen has the logo, so `crt.css` hides the top bar's name while `html[data-showing="title"]`; it shows again on the play and over screens. Name the setup screen `title` to get this.

**The logo is a neon tube.** `<h1 class="logo fp-neon">NAME</h1>` and `Dosis:wght@300` in the fonts link; `FP.shell()` lights it. In `game.css` the `.logo` rule sets only `margin`, `font-size` and `line-height`: the font, colour and shadows belong to `.fp-neon` in `crt.css`, and the colour is the game's `--accent`. Size it big (up to about 5rem) and let it shrink with the height the other rows leave, e.g. `clamp(2.4rem, min(13vw, 10vh), 5rem)`, then check the tallest state of the screen (1P, so the Computer row shows). Leave about 28px each side on a phone or the bloom is cut off by the screen edge. A name with two colours sets `--tube` on each span, and a shape in the sign is an inline SVG outline with its own lit rules (`higher-or-lower/game.css`, `.tri`). A chosen control that isn't a `.chip` copies the lit chip's border and shadows (`slot-cars/game.css`, `.track-card`).

**Three screens.** `<section data-screen="title|play|over">`, switched with `FP.screens.go`. The title screen is the setup screen; the over screen has REMATCH (autofocus) and SETUP.

**Setup screen order.** Logo, one-line description, Players chips (1P / 2P), Computer chips (hidden in 2P), game options, Controls cards from `FP.controlCards`, PLAY. Controls are never described in the lede. Chips use `aria-pressed`; every change calls `FP.sfx.move()` and saves with `FP.store`.

**A setup screen can show the game.** Slot Cars runs the chosen track with the real rules and painter above the options, so picking a track or a computer level shows what it means (`slot-cars/setup.js`). Keep it honest: the demo uses the same drivers the game does. Motion is shared: put class `fp-lively` on the title section and `rise` with `style="--i:n"` on each row (`crt.css`). It is CSS only, off under reduced motion, and restarts by itself each time the screen is shown because the section goes from hidden to visible.

**Read saved settings after `FP.ready`,** validate each against the allowed values, then show the title screen (`slot-cars/game.js`, bottom).

**Names.** `["You", "Computer"]` in 1P, `["Player 1", "Player 2"]` in 2P. Player 1 is red `#ff3d3d`, player 2 is blue `#2c7bff`, in every game. Results read "You win!", "The computer wins", "Player 2 wins!".

**Banner plus live region.** A visible `#banner` and a hidden `role="status"` element get the same text, so the game is followable without seeing the canvas.

## Input

**Turning something with a finger: treat it as a dial.** `mirror-maze/input.js` turns a mirror by the change in the finger's angle round its centre, so nothing jumps when it is grabbed and dragging further out is finer. One finger holds one object (a map from pointer id), so two can be turned at once. Not yet reviewed by the owner.

**Held buttons: use `FP.holds`** (`shared/holds.js`; see `balloon-pump/game.js`). It keeps a set of pointer ids per pad plus the keys that are down, which is what makes two fingers at once work and stops a finger sliding off a pad from sticking, and it clears every hold when the tab is hidden, the window loses focus or the layout changes. Slot Cars and Rocket Lander still carry their own copies of this; move them over when you next touch them.

**Taps are counted on `pointerdown`,** once per press, with the pointer owned by the pad it landed on (`tug-of-war/rules.js`, `down` / `up`).

**Clear every hold** on `visibilitychange`, window `blur` and layout change. Otherwise a held thruster or throttle is still on when the player comes back.

**Keys.** One-shot actions go through `FP.input.keys`. Held actions need your own `keydown` / `keyup` pair (FP.input.keys ignores repeats and has no key-up). Call `preventDefault` only for keys the game uses, and only while playing, so Space doesn't press the focused button or scroll. 2P splits the keyboard A / L. Show key caps on pads only when `FP.layout.current.size !== "phone"`.

**Pads.** Real `<button>`s, at least 48 px, `touch-action: none`, `user-select: none`, and a `contextmenu` handler that prevents the long-press menu. In 1P the human gets one wide pad and the computer has none. In 2P the pads sit side by side on the same edge (the owner moved Tug of War to this after trying opposite edges).

## Layout

**Style from `html[data-layout]` and `[data-orient]`,** set by `FP.layout`. Don't sniff the user agent.

**The play screen is a grid that fills the viewport** (`height: calc(100dvh - bar)`), with the canvas in the `minmax(0, 1fr)` row and `overflow: hidden` on the body while playing. Nothing scrolls during a game. Lock scrolling only while the play screen is showing (`body:has(.playing:not([hidden]))`), never for the whole page: setup and result screens have to scroll on a small phone.

**Size the canvas from its box,** with a `ResizeObserver` on the stage, and rebuild baked layers when the size changes. For a pixel look, give the canvas fewer backing pixels than CSS pixels and set `image-rendering: pixelated` (`resize()` in `slot-cars/game.js` aims for about 420 across the long side).

**Turn the world, not the page, for portrait.** A wide playfield is drawn rotated a quarter turn on tall screens (`SCRender.fit`). Check that controls still make sense after the turn.

**Phone on its side is the tightest case** (about 844×390). Put the pads either side of the playfield and let the banner overlay it (`slot-cars/game.css`, the `max-height: 520px` block). Tug of War and Rocket Lander go further and move back/sound onto the stage; that is a candidate for the engine (see below).

## The computer

**Four levels, one car.** Easy / Medium / Hard / Impossible differ in judgement and consistency, never in physics: same top speed, same grip, same tap-rate cap. The computer acts through the same function a human's input does and sees only what a player can see.

**Levels are a table of numbers** (`SC.LEVELS`, `TW.LEVELS`): pace or rate, jitter, chance of a mistake. Impossible has no jitter and no mistakes; it is the best the rules allow, not a cheat.

**Memory lives in a small object** passed in each call (`SC.newCpu`, `TW.newCpu`), so tests and previews can run many computers at once.

## Simulate before you tune

Write a throwaway Node script that loads the rules and runs hundreds of matches. It answers in seconds what an afternoon of guessing won't:

- Does each level beat the one below it, from either side or lane?
- Is either side favoured? (Slot Cars: Impossible laps within 1% in both lanes.)
- Does the dumbest strategy lose? (Flooring it everywhere must be slower than Easy.)
- Can a player with a 0.2 s reaction delay play cleanly? Model the human as a controller that acts on what it saw 0.2 s ago.
- Can a careless one get by? Add 0.3 s of delay and 10% of misjudgement. Slot Cars was tuned without this and the owner found it too punishing.
- Does forgiveness open a shortcut? Check the sloppy driver is never faster than Impossible.
- Does a two-minute computer-vs-computer run stall or get stuck? (This is how Air Puck's corner trap was found.)

Then keep the answers as tests, with the numbers in the failure message.

## Hub preview

`preview.js` registers `FP_SCENES.<key>`, `FP_SCENE_SIZES.<key>` and `FP_SCENE_STILLS.<key>`. The scene function gets `(ctx, ms)` with a clock that restarts from 0, advances the real rules to that time with computer players, and calls the real painter. `scene.reset` discards the simulation. The still time must already show a readable frame, because touch devices and reduced motion only ever see that one.

## Sound

Only `FunSound` and `FP.sfx`. Repeating sounds (engines, thrusters, hits) are rate-limited to one every 70–110 ms and skipped under reduced motion. Square and sawtooth tones stay at volume 0.1 or below. The tune is original, in `shared/tracks.js`, at least 20 s per loop.

## Test hook

Each game with real-time play exposes a read-only `window.__<game>.snapshot()` (`window.__slotCars`, `window.__rocketLander`). A Playwright script can then drive the game like a person would, by watching state and pressing keys, and can assert that holds clear and screens change.

## Candidates for the engine (used once or twice, not yet shared)

- Chip rows built from a list, with saving (`choices()` in `slot-cars/setup.js`; every game hand-rolls this).
- The setup demo loop (`slot-cars/setup.js`, `balloon-pump/game.js`): each game steps and paints its own; only the motion is shared so far.
- Level chips with pips (`slot-cars/setup.js`, `balloon-pump/game.js`, both with their own CSS).
- Back and sound buttons on the stage for phone play (`tug-of-war`, `rocket-lander`).
- Seeded random generator (copied into several tests and previews).
- Glow drawn with additive blending and the pixel-row `disc` (`mirror-maze/render.js`, `scenery.js`; Balloon Pump has its own scanline ellipse).
