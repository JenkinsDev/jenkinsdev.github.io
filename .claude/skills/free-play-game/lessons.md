# Lessons from each game

A dated log. Add entries; don't rewrite old ones. Each says what happened and what to do next time. When a lesson shows up for a second game, promote it to [patterns.md](patterns.md) or the README contract and leave a pointer here.

## What the owner wants (applies to every game)

- **Simple, physical, readable at a glance.** Games that survived: reaction, air hockey, stacking, throwing, mashing, landing. Games that were cut: a shared-marble maze and a piece-drafting puzzle, both turn-based tactics. (2026-11-06)
- **All ages, not toddler-styled.** The first version was pastel kid toys and was thrown away.
- **They judge by playing.** A spec they approved can still be cut after five minutes with the game. Get something playable early and show screenshots.
- **No filler and no invented features.** No fake credits, taglines, rank titles, top-10 tables, decorative glyphs. If nobody asked for it, propose it instead of building it. (Higher or Lower v1 had a top-10, initials and rank titles; all removed.)
- **One game at a time, reviewed.** Early work sprawled and was called "a mess".
- **Docs change with the code**, not afterwards.
- **(2026-11-30) A shared-engine change blanked every game.** To hide the repeated name I set `data-screen` on `<html>`. `FP.screens.go` hides every `[data-screen]` element except the one asked for, so the first screen change hid the whole page. It was deployed and the owner found it on a phone. My check had only looked at the title screen. After any change to `shared/`, open every game and go from setup into play before deploying; `fun-check` now refuses `data-screen` on the page itself.
- **Say the game's name once per screen.** Every setup screen showed it in the top bar and again as the logo; the owner called it out on 2026-11-30. Fixed in the engine for all games.

## Higher or Lower

- Questions must make sense at a glance and never be tricks. "Astronaut vs Earth" was rejected. Pairs are now 1.25×–10× apart and only compare like with like.
- A category where everyone knows the order is not a game. Temperature and loudness were dropped after the owner streaked 11.
- Layout: reserve space for the result so cards don't jump when it appears.

## Quick Draw

- No floating sprites, no bobbing: characters stand on the ground with a shadow. The tumbleweed was removed as filler.
- Art has to look made: hat band, neckerchief, readable shop signs. The first pass read as placeholder.
- In 1P the human gets one full-width button; the computer has no pad. Two pads only in 2P.
- A tap that lands just before the signal is a foul by timestamp, not by frame. Test input timing with timestamps.

## Air Puck

- Square rink corners trapped the puck, and it only showed in a two-minute computer-vs-computer run. Self-play the computer for minutes before shipping.
- A mallet pressing on the puck reports dozens of hits a second. Limit sounds to one per frame with a cooldown.
- Fixed physics substeps (1/120 s) keep the game the same at 30 fps on an old iPad.

## Stack It

- Fairness came from simulating thousands of drops in Node. Box2D squashes light things under heavy ones, so weights stay within 3:1, and nothing is perfectly round.
- 2P needed a clear "whose turn" banner. If a turn-based game can't say whose turn it is at a glance, it isn't done.

## Window Post

- Sliders for angle and power were replaced with drag-to-aim (pull back, let go) after the owner played it. Direct manipulation beats indirect controls.
- First pass from a delegated agent: a global `svg {}` rule broke `FP.icon`, sill numbers were unreadable, and code was packed onto 1,000-character lines. Review delegated work in the browser yourself. `fun-check` now warns on very long lines.

## TILT! and Borrowed Blocks (removed)

- TILT!: every move also moved the opponent's marble. That was the idea of the game and it's what confused people, so it was removed, not patched. A core rule that needs explaining twice is the wrong rule.
- Borrowed Blocks: correct and flat. Nothing physical happened.

## Tug of War

- 2P pads went from opposite halves to side by side on the same edge, like Quick Draw, after the owner played it on a phone. (2026-11-06)
- The phone layout needed its own pass: the rope has to stay horizontal, and the top bar gives way to back/sound buttons on the stage.
- `render.js` (615 lines) and `game.js` (418) are over the size limit. This is known debt, listed in `scripts/fun-check.mjs`. Don't copy the structure; split render code by layer.

- (2026-11-30) The mobile layout locked scrolling on the whole page, so on a small phone the setup screen was cut off with no way to reach PLAY. The owner found it. The lock now applies only while the match screen is showing.

## Rocket Lander

- Mobile 2P needed score and timer per seat; a shared top bar is unreadable when one player's half is rotated.
- Held controls must be cleared on layout change and when the tab returns, or a thruster stays stuck on.
- Rotate buttons use text glyphs (◀ ▶), which the icon rule forbids. Don't copy them; draw pixel SVGs.

## Slot Cars

- (2026-11-27) Built against this skill. Went live 2026-11-30 after two rounds of owner feedback, below.
- A track is a list of pieces and the builder refuses a loop that doesn't close. That check caught nothing by luck: the figure 8's geometry was worked out on paper first. For the next map, sketch it, then let `SCTrack.build` and the "lanes are the same length" test confirm it.
- In a figure 8 each lane is inside on one loop and outside on the other, so the lanes come out equal. An oval won't; don't ship one without a lane swap.
- The first version put the start grid on the end of a bend, because the straight before the bridge was too short. A test for "the grid is on a straight and clear of the bridge" found it. When geometry has to satisfy a rule, write the rule as a test.
- The slide meter gives grace before a crash: about a second when slightly too fast, a tenth of one when flat out. With it, a simulated driver reacting 0.2 s late laps cleanly at 90% of the safe speed. Whether it is forgiving enough for young children is a question only the owner's kids can answer.
- The always-hold strategy must lose to Easy, or the game has no reason to let go. It crashes at every bend and takes 14.6 s a lap against Easy's 12.1 s.
- A screenshot taken straight after a click caught two chips mid-transition and looked like a bug. Read `aria-pressed`, or wait 300 ms, before believing a screenshot of a state change.
- The contract check flagged the missing notes file and README row before the game was called done, which is what it is for.
- (2026-11-30) Owner after playing: "decent overall" but too easy to fly off. The simulated human used for tuning (0.2 s late, exactly 90% pace, no misjudgement) was too kind: one that is 0.3 s late and up to 10% out crashed at 18 bends in 10 laps. Model a careless player as well as a careful one before calling difficulty tuned.
- Making the slide meter slower fixed the crashes but let a sloppy driver lap as fast as Impossible by sliding through every bend. Making a sliding car lose speed (`SC.SCRUB`) fixed both: small mistakes settle by themselves, and sliding is never the fast way round. A test holds both.
- (2026-11-30) Owner, next round: "it'd be nice if you could drift slightly more". Loosened the slide (`SLIDE_RATE` 1.5, `SCRUB` 14, `RECOVER` 1.8) and drew the tail angle from the square root of the slide so small slides show. Holding a drift is now the fastest line, so Impossible had to learn it (pace 1.2) to stay the best the rules allow, and the computer's blunder had to get bigger (1.45× the limit) to still end in a crash. When a rule change opens a faster way to play, re-check that the top level uses it.
- (2026-11-30) Two more maps. Lanes of equal length are not enough for a fair track: each lane must get the same bends, which a figure of eight only gives when its two loops are mirror images. `SCTrack.eight` builds tracks that way. Prototype shapes in a script that draws them before touching the game; three of the first six candidates didn't close or overlapped themselves.
- Chicane joins three bends with no straight, so a drift never gets to settle and Impossible flew off at every one. The fix was in the driver, not the track: computer drivers ease off when their slide passes 0.6. Run every level on every new track; the tests now do.
- (2026-11-30) Owner asked for the setup screen to be animated and "more gamified", with "clean is key". Built: a live demo of the chosen track, track cards, pips on the level chips, short entrance motion. Not yet reviewed by them.

## Balloon Pump

- (2026-11-30) First build drew stretch marks on the balloon, one for each 10% of strain. I added them because I was worried the burst point would feel like luck. The owner saw it mid-build: "the vision is there, but implementation isn't", and seeing the limit felt wrong. A hidden limit shown as a countable meter stops being hidden. The tells now come from the thing itself: creaks, trembling, paling, and getting harder to pump.
- "A cap" could have meant four different things. I asked one question with options instead of guessing, and the answer was not the one I would have picked.
- Creaks only worked as a tell once the balloon also got harder to pump when tight. At a constant pump rate the last 40% of strain went by in under two seconds, with about seven creaks in total: nothing to read. When a tell is too brief to read, slow the approach down before making the tell louder.
- A simulated player that reads a tell has to model what a person does after stopping, too. The first listener model resumed pumping as soon as it went quiet and burst every round, which said nothing about the game.

## Mirror Maze

- (2026-11-30) Two batches of "educational" ideas were turned down before this one. The first were quizzes with a theme on top; the second were closer but still read as lessons. What landed was a toy with real physics in it. For this owner, educational means the rule of the world is true, not that there are questions.
- The owner saw the first art pass on the local server before I had shown it to them: a checkerboard floor, thin lines for mirrors, a square for the laser. "The graphics could use some serious work." The local server is live while I work, so there is no private draft. Do the art pass before starting the server, or at least before wiring up the page.
- What made the difference in the second pass: light. The beam is drawn with `globalCompositeOperation = "lighter"` (wide soft strokes, then a crisp core) with a pool of light at every point it touches, and the scenery is dark enough for that to show. Things that can be turned stand on something that looks turnable.
- Additive strokes must be one path, stroked once per width. Drawing a thick line as overlapping squares adds up unevenly and blows out.
- A mirror seen nearly edge on cannot be hit. The first computer player aimed at such a mirror for ever, and even Impossible timed out on 4% of three-bounce rooms. It now turns the next mirror to face the beam first. The generator avoids the worst of it by keeping the turn at every mirror above 60°. If a target can present zero width, both the generator and the computer need to know.
- On a short landscape screen the banner is taken out of the grid and floats. The grid then had one row fewer than its template and the rooms landed in an `auto` row with no height. When an item is positioned out of a grid, restate the grid's rows.
- Rooms are generated, so "is it solvable" is a test over hundreds of seeds, and "does it need this many bounces" is a second test that sweeps the first mirror alone. Generated content needs a test for each promise the generator makes.

## The hub

- (2026-11-30) Owner asked for FREE PLAY "more like a neon sign" and a "more fun" background, liked the first pass while watching it live, then asked for the cards to match ("Game titles should be neon too I think? I'm not sure. Let's just make this amazing"). What made it read as neon and not as glowing text: tubes of even width with round ends, a near-white core, and an unlit glass colour underneath. A neon web font with stroke and shadows (Tilt Neon) looked like fat glowing text; hand-drawn SVG tube paths won for the big sign, and a light monoline face (Dosis 300) won for the small names.
- Thirteen lit frames at once was a wall of glowing boxes on a phone, so the card frame lights only for the card under the pointer or with focus. Give neon a job where possible: a lit name means playable, an unlit one means not yet.
- The carpet's first pass was too loud near the sign and a three-peak zigzag read as a letter W when a card cropped it. Look at decorative shapes cropped, not just whole.
- Three agents worked on the hub at once without collisions because each owned named files or named rules, and each had its own headless-browser screenshot script. The shared Playwright MCP browser can't be used by two agents at a time.

## Setup screens

- (2026-11-30) Owner: "Bring neon to the game setup screens. Loving the neon". Built once in `shared/` (`.fp-neon`, `FP.neon()`, lit chips) and fitted to one game first, then to the other nine by three agents with three or four game folders each. Building the shared piece and one reference fitting before fanning out meant no agent needed to touch `shared/`.
- A narrower typeface changes what fits. Dosis let every two-line name go back to one line on phones, and made orphaned words in the description under it obvious (`text-wrap: balance` fixed those).
- A font size in `vw`/`vh` that passes the five test sizes can still scroll at real browser sizes (toolbars showing, 1180×705). Size the name from the height the other rows leave, and sweep many window sizes against the previous commit, not just five.
- Found while fitting, already there before: Higher or Lower, Quick Draw, Air Puck and Stack It have no short-landscape layout, so their setup screens scroll on a phone held sideways (PLAY is reachable by scrolling). Tug of War and Rocket Lander had the same problem and got a two-column short layout in this change.
- Higher or Lower's ▲ ▼ text glyphs became inline SVG tube triangles. Text glyphs in a logo were against the icon rule all along.
