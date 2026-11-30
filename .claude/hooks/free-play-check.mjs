// PostToolUse hook (Edit | Write): after a file under static/fun/ changes, run the FREE PLAY contract
// check for that game and hand any errors back to Claude. Silent when everything passes.
// The checks themselves live in scripts/fun-check.mjs.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

let input = {};
try { input = JSON.parse(readFileSync(0, "utf8")); } catch { process.exit(0); }
const file = (input.tool_input && input.tool_input.file_path) || "";
const at = file.indexOf("/static/fun/");
if (at < 0) process.exit(0);

const root = file.slice(0, at);
const first = file.slice(at + "/static/fun/".length).split("/");
// A file inside a game folder checks that game; a shared or hub file checks them all.
const slug = first.length > 1 && !["shared", "vendor"].includes(first[0]) ? first[0] : null;

const run = (args) => spawnSync("node", [`${root}/scripts/fun-check.mjs`, ...args], { encoding: "utf8" });
let result = run(slug ? [slug] : []);
// A game that isn't in games.js yet is still being built: nothing to check.
if (slug && /is not in static\/fun\/games\.js/.test(result.stderr)) process.exit(0);
if (result.status === 0) process.exit(0);

const errors = result.stderr.split("\n").filter((l) => l.startsWith("error")).join("\n");
console.error(`FREE PLAY contract check failed (scripts/fun-check.mjs${slug ? " " + slug : ""}):\n${errors}\n` +
  "Fix these before finishing. The contract is in docs/free-play/README.md; the how-to is .claude/skills/free-play-game/SKILL.md.");
process.exit(2);
