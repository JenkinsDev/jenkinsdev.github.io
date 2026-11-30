// Stop hook: if arcade code changed in the working tree but none of the arcade docs did, say so
// before the turn ends. It speaks once per set of changed files, so it never loops or nags.
//   code: static/fun/, tests/free-play/, scripts/fun-*.mjs
//   docs: docs/free-play/, features/free-play-games/, .claude/skills/free-play-game/
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

let input = {};
try { input = JSON.parse(readFileSync(0, "utf8")); } catch { /* run with defaults */ }
if (input.stop_hook_active) process.exit(0);

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const git = spawnSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: root, encoding: "utf8" });
if (git.status !== 0) process.exit(0);

const changed = git.stdout.split("\n").filter(Boolean).map((l) => l.slice(3).replace(/^"|"$/g, "").split(" -> ").pop());
const isCode = (p) => (p.startsWith("static/fun/") && /\.(js|css|html)$/.test(p)) || p.startsWith("tests/free-play/") || /^scripts\/fun-.*\.mjs$/.test(p);
const isDocs = (p) => p.startsWith("docs/free-play/") || p.startsWith("features/free-play-games/") || p.startsWith(".claude/skills/free-play-game/");
const code = changed.filter(isCode).sort();
if (!code.length || changed.some(isDocs)) process.exit(0);

// Remember what we last spoke about, inside .git so it is never committed.
const memo = join(root, ".git", "free-play-docs-reminder");
const key = code.join("\n");
if (existsSync(memo) && readFileSync(memo, "utf8") === key) process.exit(0);
try { writeFileSync(memo, key); } catch { /* not a normal checkout: still remind */ }

console.error(
  `FREE PLAY code changed (${code.length} file${code.length === 1 ? "" : "s"}, e.g. ${code[0]}) but no arcade docs did.\n` +
  "If the change affects how a game plays, how games are built, or taught you something, update the matching doc now:\n" +
  "  docs/free-play/README.md                      what exists, the engine API, the contract\n" +
  "  features/free-play-games/TODO.md              the checklist\n" +
  "  features/free-play-games/notes/<slug>.md      that game's spec and as-built notes\n" +
  "  .claude/skills/free-play-game/patterns.md     how games are built\n" +
  "  .claude/skills/free-play-game/lessons.md      what went wrong and what the owner said\n" +
  "If none of them needs to change (a typo, a refactor with no behaviour change), say so in one line and finish."
);
process.exit(2);
