// Mirror Maze: beam geometry, generated rooms, rounds and the computer levels.
// Run: node --test tests/free-play/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ctx = { Math, JSON, Error };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ["optics.js", "rooms.js", "rules.js"]) {
  vm.runInContext(readFileSync(new URL("../../static/fun/mirror-maze/" + f, import.meta.url), "utf8"), ctx);
}
const { MM, MMRooms, MMOptics: O } = ctx;
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const FRAME = 1 / 60;
const PLANS = [[1, 0], [1, 1], [2, 0], [2, 1], [3, 0], [3, 1]].map(([mirrors, decoys]) => ({ mirrors, decoys }));
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

/** A hand-built room: laser on the left firing right, one mirror in the middle, the robot below it. */
const simple = () => ({
  emitter: { x: 1, y: 3, a: 0 }, mirrors: [{ x: 8, y: 3 }], walls: [], target: { x: 8, y: 9 },
  path: [0], solve: [Math.PI / 4], start: [Math.PI / 2],
});
/** A match on a fixed room, already past the countdown. */
function playing(room = simple(), target = 3) {
  const m = MM.newMatch(target, rng(1), () => room);
  MM.step(m, MM.COUNTDOWN + 0.001);
  return m;
}
/** Play a whole match. A driver is a level name or a function (match, seat, dt). */
function play(drivers, target, seed) {
  const random = rng(seed);
  const m = MM.newMatch(target, random);
  const mem = drivers.map((d) => (typeof d === "string" ? MM.newCpu(d) : null));
  let draws = 0;
  for (let i = 0; i < 60 * 1500 && m.phase !== "over"; i++) {
    drivers.forEach((d, k) => (mem[k] ? MM.cpuPlay(m, k, mem[k], FRAME, random) : d(m, k, FRAME)));
    for (const e of MM.step(m, FRAME, random)) if (e.type === "round" && e.winner === null) draws += 1;
  }
  return { winner: m.winner, scores: m.scores, rounds: m.round, draws };
}
function winRate(a, b, n = 100) {
  let wins = 0;
  for (let s = 1; s <= n; s++) {
    const flip = s % 2 === 1;
    if (play(flip ? [b, a] : [a, b], 3, s * 7919).winner === (flip ? 1 : 0)) wins += 1;
  }
  return wins / n;
}

test("a mirror at 45° turns the beam a quarter turn, and angle in equals angle out at any angle", () => {
  const room = simple();
  const beam = O.trace(room, [Math.PI / 4]);
  assert.equal(beam.hits.length, 1);
  assert.ok(near(beam.hits[0].x, 8) && near(beam.hits[0].y, 3));
  assert.ok(beam.lit, "the beam goes straight down onto the robot");
  for (let a = 0.2; a < 3; a += 0.37) {
    const b = O.trace(room, [a]);
    const out = { x: b.points[2].x - b.points[1].x, y: b.points[2].y - b.points[1].y };
    const len = Math.hypot(out.x, out.y);
    const n = { x: -Math.sin(a), y: Math.cos(a) };
    // The beam arrives along (1, 0): its angle to the mirror's normal must match on the way out.
    assert.ok(near(Math.abs(n.x), Math.abs((out.x * n.x + out.y * n.y) / len), 1e-9), `mirror at ${a}`);
  }
});

test("walls stop the beam, an edge-on mirror lets it past, and a beam can bounce more than once", () => {
  const room = simple();
  room.walls.push({ x: 7, y: 5, w: 2, h: 0.6 });
  const stopped = O.trace(room, [Math.PI / 4]);
  assert.equal(stopped.lit, false);
  assert.ok(near(stopped.points[2].y, 5), "the beam ends on the top of the wall");
  const past = O.trace(simple(), [0]);
  assert.equal(past.hits.length, 0);
  assert.ok(near(past.points[1].x, O.W), "it carries on to the far wall");
  const two = { ...simple(), mirrors: [{ x: 8, y: 3 }, { x: 8, y: 9 }], target: { x: 13, y: 9 } };
  const beam = O.trace(two, [Math.PI / 4, Math.PI / 4]);
  assert.equal(beam.hits.map((h) => h.mirror).join(), "0,1");
  assert.ok(beam.lit);
});

test("aim gives the angle that sends a beam where it is asked to", () => {
  const room = simple();
  for (const target of [{ x: 8, y: 9 }, { x: 3, y: 8 }, { x: 13, y: 1 }, { x: 2, y: 2 }]) {
    room.target = target;
    assert.ok(O.trace(room, [O.aim(room.mirrors[0], 1, 0, target)]).lit, JSON.stringify(target));
  }
});

test("every generated room has the layout it was asked for and its answer works", () => {
  const random = rng(11);
  for (const plan of PLANS) {
    for (let n = 0; n < 150; n++) {
      const room = MMRooms.make(plan, random);
      const tag = JSON.stringify(plan) + " #" + n;
      assert.equal(room.mirrors.length, plan.mirrors + plan.decoys, tag);
      assert.equal(room.path.length, plan.mirrors, tag);
      const answer = O.trace(room, room.solve);
      assert.ok(answer.lit, tag + ": the answer lights the robot");
      assert.equal(answer.hits.map((h) => h.mirror).join(), room.path.join(), tag + ": by the planned path");
      assert.equal(O.trace(room, room.start).lit, false, tag + ": it does not start solved");
      for (const p of [...room.mirrors, room.target]) {
        assert.ok(p.x >= MMRooms.EDGE - 1e-9 && p.x <= O.W - MMRooms.EDGE + 1e-9 && p.y >= MMRooms.EDGE - 1e-9 && p.y <= O.H - MMRooms.EDGE + 1e-9, tag + ": inside the room");
      }
      room.mirrors.forEach((a, i) => {
        assert.ok(Math.hypot(a.x - room.target.x, a.y - room.target.y) >= MMRooms.APART - 1e-9, tag + ": mirror clear of the robot");
        room.mirrors.forEach((b, j) => { if (j > i) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= MMRooms.APART - 1e-9, tag + ": mirrors apart"); });
      });
    }
  }
});

test("rooms differ from one to the next, and the laser is not always on the same side", () => {
  const random = rng(3);
  const seen = new Set();
  const sides = new Set();
  for (let n = 0; n < 100; n++) {
    const room = MMRooms.make({ mirrors: 2, decoys: 1 }, random);
    seen.add(room.mirrors.map((m) => m.x.toFixed(1) + "," + m.y.toFixed(1)).join(" "));
    sides.add(room.emitter.x < O.W / 2 ? "left" : "right");
  }
  assert.equal(seen.size, 100);
  assert.equal(sides.size, 2);
});

test("a room that asks for more bounces cannot be solved with fewer", () => {
  const random = rng(5);
  for (const plan of [{ mirrors: 2, decoys: 0 }, { mirrors: 3, decoys: 0 }]) {
    for (let n = 0; n < 60; n++) {
      const room = MMRooms.make(plan, random);
      // Sweep the first mirror on its own with every other mirror edge on to it, so only one bounce is possible.
      const first = room.path[0];
      let shortcut = false;
      for (let a = 0; a < Math.PI && !shortcut; a += 0.004) {
        const angles = room.mirrors.map((m, k) => (k === first ? a : Math.atan2(m.y - room.mirrors[first].y, m.x - room.mirrors[first].x)));
        const beam = O.trace(room, angles);
        shortcut = beam.lit && beam.hits.length === 1;
      }
      assert.equal(shortcut, false, JSON.stringify(plan) + " #" + n + " can be solved with one mirror");
    }
  }
});

test("the last mirror has room for error: at least 5° of it lights the robot", () => {
  const random = rng(17);
  for (const plan of PLANS) {
    for (let n = 0; n < 80; n++) {
      const room = MMRooms.make(plan, random);
      const k = room.path[room.path.length - 1];
      let span = 0;
      for (const dir of [1, -1]) {
        for (let d = 0.002; d < 0.4; d += 0.002) {
          const angles = room.solve.slice();
          angles[k] += d * dir;
          if (!O.trace(room, angles).lit) break;
          span += 0.002;
        }
      }
      assert.ok(span >= (5 * Math.PI) / 180, `${JSON.stringify(plan)} #${n}: only ${((span * 180) / Math.PI).toFixed(1)}°`);
    }
  }
});

test("rooms get harder through a match: one bounce, then two, then three", () => {
  assert.equal(MM.plan(1).mirrors, 1);
  assert.equal(MM.plan(2).mirrors, 2);
  assert.equal(MM.plan(3).mirrors, 2);
  for (let r = 4; r < 12; r++) assert.equal(MM.plan(r).mirrors, 3);
  for (let r = 1; r < 12; r++) assert.ok(MM.plan(r).mirrors + MM.plan(r).decoys <= 4, "never more than four mirrors to pick from");
});

test("nothing turns until the countdown ends, and both players get the same room", () => {
  const m = MM.newMatch(3, rng(2));
  assert.equal(m.phase, "countdown");
  assert.equal(m.sides[0].angles.join(), m.sides[1].angles.join());
  MM.turn(m, 0, 0, 1);
  MM.step(m, MM.COUNTDOWN - 0.1);
  assert.equal(m.sides[0].angles.join(), m.room.start.join());
  const events = MM.step(m, 0.2);
  assert.ok(events.some((e) => e.type === "go"));
  assert.equal(m.phase, "play");
});

test("a mirror turns towards where it is asked at a limited speed, the short way round", () => {
  const m = playing();
  const from = m.sides[0].angles[0];
  MM.turn(m, 0, 0, from + 1);
  MM.step(m, 0.1);
  assert.ok(near(m.sides[0].angles[0], from + MM.TURN * 0.1, 0.06), "it moves at TURN, not all at once");
  MM.step(m, 1);
  assert.ok(near(O.wrap(m.sides[0].angles[0] - (from + 1)), 0));
  MM.turn(m, 0, 0, m.sides[0].angles[0] + Math.PI - 0.2); // nearly half a turn on is a short step back
  MM.step(m, 0.01);
  assert.ok(m.sides[0].angles[0] < from + 1, "it goes back, not all the way round");
  assert.equal(m.sides[1].angles[0], m.room.start[0], "the other room is untouched");
});

test("the robot charges while the beam is on it, loses charge when it is not, and a full charge wins the round", () => {
  const m = playing();
  MM.turn(m, 0, 0, Math.PI / 4);
  let lit = 0;
  for (let i = 0; i < 30 && !m.sides[0].lit; i++) lit += MM.step(m, FRAME).filter((e) => e.type === "lit" && e.who === 0).length;
  assert.equal(lit, 1);
  MM.step(m, MM.CHARGE / 2);
  const half = m.sides[0].charge;
  assert.ok(half > MM.CHARGE * 0.4 && half < MM.CHARGE);
  MM.turn(m, 0, 0, Math.PI / 2);
  MM.step(m, 0.3);
  assert.ok(m.sides[0].charge < half, "it drains with the beam off");
  assert.equal(m.phase, "play");
  MM.turn(m, 0, 0, Math.PI / 4);
  const events = MM.step(m, 1.5);
  assert.ok(events.some((e) => e.type === "round" && e.winner === 0));
  assert.equal(m.scores.join(), "1,0");
  assert.equal(m.phase, "result");
});

test("sweeping the beam across the robot does not charge it", () => {
  const spinner = (m, i, dt) => m.room.mirrors.forEach((_, k) => MM.turn(m, i, k, m.sides[i].angles[k] + 3 * dt));
  assert.equal(winRate(spinner, "easy", 30), 0);
});

test("both robots charged in the same instant is nobody's round, and so is running out of time", () => {
  const m = playing();
  MM.turn(m, 0, 0, Math.PI / 4);
  MM.turn(m, 1, 0, Math.PI / 4);
  MM.step(m, 2);
  assert.equal(m.roundWinner, null);
  assert.equal(m.scores.join(), "0,0");
  const slow = playing();
  const events = MM.step(slow, MM.ROUND + 0.1);
  assert.ok(events.some((e) => e.type === "timeout"));
  assert.equal(slow.roundWinner, null);
  assert.equal(slow.phase, "result");
});

test("the match goes to the first to reach the chosen number of rounds, then stops", () => {
  for (const target of MM.WIN_CHOICES) {
    const r = play(["hard", "easy"], target, 3);
    assert.equal(r.winner, 0);
    assert.equal(r.scores[0], target);
    assert.ok(r.scores[1] < target);
  }
  const random = rng(4);
  const m = MM.newMatch(2, random);
  const mem = [MM.newCpu("hard"), MM.newCpu("easy")];
  let nexts = 0;
  for (let i = 0; i < 60 * 300 && m.phase !== "over"; i++) {
    mem.forEach((c, k) => MM.cpuPlay(m, k, c, FRAME, random));
    nexts += MM.step(m, FRAME, random).filter((e) => e.type === "next").length;
  }
  assert.equal(m.phase, "over");
  assert.equal(nexts, m.round - 1, "every round after the first is announced");
  const scores = m.scores.join();
  MM.step(m, 5, random);
  assert.equal(m.phase, "over");
  assert.equal(m.scores.join(), scores);
});

test("each computer level beats the one below it", () => {
  const levels = ["easy", "medium", "hard", "impossible"];
  for (let k = 0; k < 3; k++) {
    const rate = winRate(levels[k + 1], levels[k], 80);
    assert.ok(rate > 0.9, `${levels[k + 1]} beat ${levels[k]} in only ${Math.round(rate * 100)}% of matches`);
  }
});

test("neither seat is favoured", () => {
  let first = 0;
  for (let s = 1; s <= 200; s++) if (play(["medium", "medium"], 3, s * 104729).winner === 0) first += 1;
  assert.ok(first > 75 && first < 125, `seat 1 won ${first} of 200 mirror matches`);
});

test("every level can solve every kind of room inside the time limit, and Impossible never fails", () => {
  for (const level of Object.keys(MM.LEVELS)) {
    for (const plan of PLANS) {
      let failed = 0;
      for (let s = 1; s <= 40; s++) {
        const random = rng(s * 613);
        const m = MM.newMatch(9, random, () => MMRooms.make(plan, random));
        const mem = MM.newCpu(level);
        MM.step(m, MM.COUNTDOWN + 0.001, random);
        while (m.phase === "play") { MM.cpuPlay(m, 0, mem, FRAME, random); MM.step(m, FRAME, random); }
        if (m.roundWinner !== 0) failed += 1;
      }
      const allowed = level === "easy" ? 6 : 0; // Easy is slow enough to run out of time on some three-bounce rooms
      assert.ok(failed <= allowed, `${level} failed ${failed} of 40 rooms with ${JSON.stringify(plan)}`);
    }
  }
});

test("the computer only asks for turns its level allows", () => {
  const random = rng(8);
  for (const level of Object.keys(MM.LEVELS)) {
    const m = MM.newMatch(9, random, () => MMRooms.make({ mirrors: 3, decoys: 1 }, random));
    const mem = MM.newCpu(level);
    MM.step(m, MM.COUNTDOWN + 0.001, random);
    for (let i = 0; i < 60 * 20 && m.phase === "play"; i++) {
      const before = m.sides[0].angles.slice();
      MM.cpuPlay(m, 0, mem, FRAME, random);
      MM.step(m, FRAME, random);
      const moved = m.sides[0].angles.filter((a, k) => Math.abs(a - before[k]) > 1e-9);
      assert.ok(moved.length <= 1, level + " turns one mirror at a time");
      m.sides[0].angles.forEach((a, k) => assert.ok(Math.abs(a - before[k]) <= MM.LEVELS[level].speed * FRAME + 1e-6, level + " turned too fast"));
    }
  }
});
