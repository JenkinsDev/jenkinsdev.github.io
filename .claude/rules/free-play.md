---
paths:
  - "static/fun/**"
  - "tests/free-play/**"
  - "features/free-play-games/**"
  - "docs/free-play/**"
  - "scripts/fun-*.mjs"
---

# FREE PLAY arcade

These files are the FREE PLAY arcade (`/fun/` on the site). Before changing them:

- Load the `free-play-game` skill (`.claude/skills/free-play-game/SKILL.md`): process, file layout, patterns, lessons.
- `docs/free-play/README.md` is the reference for the engine API and the game contract.
- `features/free-play-games/TODO.md` is the live checklist.

Rules that are easy to break:

- No build step, no frameworks. Games use `shared/engine.js` (`FP`), `shared/crt.css` and `FunSound`.
- Rules and physics live in a DOM-free file with Node tests. Tune by simulation.
- Phone, tablet and desktop, both orientations. 1P vs the computer is always Easy / Medium / Hard / Impossible.
- No filler, no invented features, no text glyphs as icons, nothing that recreates an existing game.
- A new game stays `live: false` until the owner has played it.
- Docs and the skill change in the same change as the code.

Check your work: `node scripts/fun-check.mjs` and `node --test tests/free-play/`.
