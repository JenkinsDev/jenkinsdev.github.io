// Hub backdrop (the arcade carpet): the pattern's rules, and that it stays on the hub.
// Run: node --test tests/free-play/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const fun = new URL("../../static/fun/", import.meta.url);
const ctx = { Math };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync(new URL("backdrop.js", fun), "utf8"), ctx);
const { SEED, CELL, COLORS, KINDS, cell, marksIn } = ctx.FPBackdrop;

// A patch of carpet far bigger than any screen, on both sides of the origin.
const SPAN = 30;
const cells = [];
for (let cy = -SPAN; cy < SPAN; cy++) for (let cx = -SPAN; cx < SPAN; cx++) cells.push({ cx, cy, marks: cell(SEED, cx, cy) });
const shapeOf = (c) => c.marks.find((m) => m.kind !== "speck");
const shapes = cells.map(shapeOf).filter(Boolean);
const at = new Map(cells.map((c) => [`${c.cx} ${c.cy}`, c]));
const text = (value) => JSON.stringify(value);

test("the same seed always gives the same carpet, and another seed gives another", () => {
  assert.equal(text(marksIn(SEED, -300, -100, 500, 400)), text(marksIn(SEED, -300, -100, 500, 400)));
  assert.notEqual(text(marksIn(SEED, 0, 0, 240, 240)), text(marksIn(SEED + 1, 0, 0, 240, 240)));
});

test("a cell holds the same marks whichever part of the carpet is asked for", () => {
  // The page redraws a different rectangle after every resize; the pattern must not move or reshuffle.
  const wide = marksIn(SEED, -7 * CELL, 2 * CELL, 9 * CELL, 40 * CELL);
  const narrow = marksIn(SEED, -2 * CELL + 5, 10 * CELL + 3, 3 * CELL - 1, 12 * CELL + 1);
  const inside = (m) => m.cx >= -2 && m.cx < 3 && m.cy >= 10 && m.cy <= 12;
  assert.ok(narrow.length > 5);
  assert.ok(narrow.every(inside), "only the cells that overlap the rectangle are returned");
  assert.equal(text(narrow), text(wide.filter(inside)));
});

test("every mark stays at least one pixel inside its own cell, and its box fits its pixels", () => {
  for (const { cx, cy, marks } of cells) {
    for (const m of marks) {
      const xs = m.pixels.map((p) => p[0]), ys = m.pixels.map((p) => p[1]);
      const where = `${m.kind} in cell ${cx},${cy}`;
      assert.ok(Math.min(...xs) >= cx * CELL + 1 && Math.max(...xs) <= (cx + 1) * CELL - 2, where);
      assert.ok(Math.min(...ys) >= cy * CELL + 1 && Math.max(...ys) <= (cy + 1) * CELL - 2, where);
      const x = Math.min(...xs), y = Math.min(...ys);
      assert.equal(text(m.box), text({ x, y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1 }));
      assert.equal(new Set(m.pixels.map(String)).size, m.pixels.length, `${where} lists a pixel twice`);
    }
  }
});

test("no two marks touch, even counting the one-pixel glow around each", () => {
  const owner = new Map();
  let id = 0;
  for (const { marks } of cells) {
    for (const m of marks) {
      id++;
      for (const [x, y] of m.pixels) {
        for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const key = `${x + dx} ${y + dy}`;
          assert.ok(!owner.has(key) || owner.get(key) === id, `${m.kind} in cell ${m.cx},${m.cy} touches another mark at ${key}`);
          owner.set(key, id);
        }
      }
    }
  }
});

test("cells side by side never hold the same kind of shape or the same colour", () => {
  let pairs = 0;
  for (const c of cells) {
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const a = shapeOf(c), other = at.get(`${c.cx + dx} ${c.cy + dy}`), b = other && shapeOf(other);
      if (!a || !b) continue;
      pairs++;
      assert.notEqual(a.kind, b.kind, `two ${a.kind}s side by side at ${c.cx},${c.cy}`);
      assert.notEqual(a.color, b.color, `two ${a.color} shapes side by side at ${c.cx},${c.cy}`);
    }
  }
  assert.ok(pairs > 1000);
});

test("the carpet is sparse and varied: every kind and colour is used, none takes over", () => {
  const filled = shapes.length / cells.length;
  assert.ok(filled > 0.55 && filled < 0.72, `${(filled * 100).toFixed(0)}% of cells hold a shape`);
  for (const [name, options] of [["kind", KINDS], ["color", COLORS]]) {
    for (const option of options) {
      const share = shapes.filter((m) => m[name] === option).length / shapes.length;
      const fair = 1 / options.length;
      assert.ok(share > 0.5 * fair && share < 1.6 * fair, `${option}: ${(share * 100).toFixed(1)}% of shapes`);
    }
  }
  for (const m of shapes) assert.ok(m.level >= 0.55 && m.level <= 1);
  assert.ok(cells.every((c) => c.marks.length <= 3 && c.marks.filter((m) => m.kind !== "speck").length <= 1));
});

test("it is not a repeating stamp: no shift lines the pattern up with itself", () => {
  // A tiled pattern matches itself exactly when shifted by one tile. Here the best any shift manages
  // has to stay near what chance gives.
  const stamp = (c) => text(c.marks.map((m) => [m.kind, m.color, m.box.x - c.cx * CELL, m.box.y - c.cy * CELL, m.pixels.length]));
  const stamps = new Map(cells.map((c) => [`${c.cx} ${c.cy}`, stamp(c)]));
  let worst = 0;
  for (let dy = 0; dy <= 20; dy++) {
    for (let dx = dy ? -20 : 1; dx <= 20; dx++) {
      let same = 0, both = 0;
      for (const c of cells) {
        const other = stamps.get(`${c.cx + dx} ${c.cy + dy}`);
        if (other === undefined) continue;
        both++;
        if (other === stamps.get(`${c.cx} ${c.cy}`)) same++;
      }
      worst = Math.max(worst, same / both);
    }
  }
  assert.ok(worst < 0.05, `one shift matches ${(worst * 100).toFixed(0)}% of cells`);
});

test("the carpet is the hub's alone, and its stylesheet only restyles the page background", () => {
  const hub = readFileSync(new URL("index.html", fun), "utf8");
  assert.ok(hub.indexOf("backdrop.css") > hub.indexOf("hub.css"), "backdrop.css must load after hub.css");
  assert.match(hub, /<script defer src="backdrop\.js/);
  for (const dir of readdirSync(fun, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    for (const file of readdirSync(new URL(`${dir.name}/`, fun)).filter((f) => /\.(html|css|js)$/.test(f))) {
      const source = readFileSync(new URL(`${dir.name}/${file}`, fun), "utf8");
      assert.ok(!/backdrop\.(css|js)|FPBackdrop/.test(source), `${dir.name}/${file} uses the hub backdrop`);
    }
  }
  const css = readFileSync(new URL("backdrop.css", fun), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const selector of selectors.split(",").map((s) => s.trim())) {
      if (selector.startsWith(".carpet")) continue;
      assert.ok(selector === "html", `backdrop.css styles "${selector}"`);
      assert.match(body.trim(), /^background(-[a-z]+)?:[^;]*;?$/, `"${selector}" may only have its background changed`);
    }
  }
});
