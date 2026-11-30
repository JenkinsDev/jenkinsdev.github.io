// Every game in static/fun/games.js meets the parts of the contract a script can check
// (shared files in order, icons, tune, tests, notes, README entry, file sizes, no network).
// The checks are in scripts/fun-check.mjs. Run: node --test tests/free-play/
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("every game passes scripts/fun-check.mjs", () => {
  const script = fileURLToPath(new URL("../../scripts/fun-check.mjs", import.meta.url));
  const run = spawnSync(process.execPath, [script], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr || run.stdout);
});
