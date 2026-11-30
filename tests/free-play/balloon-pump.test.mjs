// Balloon Pump: balloon physics, rounds, scoring and the computer levels.
// Run: node --test tests/free-play/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ctx = { Math };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync(new URL("../../static/fun/balloon-pump/rules.js", import.meta.url), "utf8"), ctx);
const { BP } = ctx;
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const FRAME = 1 / 60;

/** A match in its pumping phase with a known burst size. */
function pumping(burst = 80, target = 3) {
  const m = BP.newMatch(target, rng(5));
  BP.step(m, BP.COUNTDOWN + 0.001, [false, false]);
  m.burst = burst;
  return m;
}
/** Play a whole match. A driver is a level name or a function (match, seat) → held. */
function play(drivers, target, seed) {
  const random = rng(seed);
  const m = BP.newMatch(target, random);
  const mem = drivers.map((d) => (typeof d === "string" ? BP.newCpu(d) : null));
  const pops = [0, 0];
  let rounds = 0;
  for (let i = 0; i < 60 * 900 && m.phase !== "over"; i++) {
    const held = drivers.map((d, k) => (mem[k] ? BP.cpuHeld(m, k, mem[k], random) : d(m, k)));
    for (const e of BP.step(m, FRAME, held, random)) {
      if (e.type === "pop") pops[e.who] += 1;
      if (e.type === "round") rounds += 1;
    }
  }
  return { winner: m.winner, pops, rounds, scores: m.scores };
}
/** Share of `n` matches that `a` wins against `b`, swapping seats every match. */
function winRate(a, b, n = 100) {
  let wins = 0;
  for (let s = 1; s <= n; s++) {
    const flip = s % 2 === 1;
    const r = play(flip ? [b, a] : [a, b], 3, s * 7919);
    if (r.winner === (flip ? 1 : 0)) wins += 1;
  }
  return wins / n;
}
/**
 * A player who listens. Pumps until `need` creaks land within 0.6 s (heard `delay` late),
 * then keeps the balloon topped up with short taps.
 */
const listener = (need, delay = 0.25) => {
  let times = [];
  let heard = 0;
  let round = 0;
  let t = 0;
  let stopped = -1;
  return (m, i) => {
    if (m.round !== round) { round = m.round; times = []; heard = 0; t = 0; stopped = -1; }
    if (m.phase !== "pump") return false;
    t += FRAME;
    for (; heard < m.balloons[i].creaks; heard++) times.push(t + delay);
    if (stopped < 0) {
      if (times.filter((x) => x <= t && t - x < 0.6).length >= need) stopped = t;
      return stopped < 0;
    }
    return (t - stopped) % 0.55 > 0.45;
  };
};

test("nothing moves until the countdown ends", () => {
  const m = BP.newMatch(3, rng(1));
  let events = BP.step(m, BP.COUNTDOWN - 0.1, [true, true]);
  assert.equal(m.phase, "countdown");
  assert.equal(m.balloons[0].size, BP.START);
  assert.equal(events.length, 0);
  events = BP.step(m, 0.2, [true, true]);
  assert.equal(m.phase, "pump");
  assert.ok(events.some((e) => e.type === "go"));
  assert.ok(m.balloons[0].size > BP.START);
});

test("holding pumps, letting go leaks slowly, and a balloon never goes flat", () => {
  const m = pumping();
  BP.step(m, 1, [true, false]);
  assert.ok(Math.abs(m.balloons[0].size - (BP.START + BP.PUMP)) < 0.3, "a slack balloon gains PUMP a second");
  assert.ok(Math.abs(m.balloons[1].size - Math.max(BP.FLOOR, BP.START - BP.LEAK)) < 0.1);
  const big = m.balloons[0].size;
  BP.step(m, 1, [false, false]);
  assert.ok(Math.abs(big - m.balloons[0].size - BP.LEAK) < 0.1);
  BP.step(m, 5, [false, false]);
  assert.equal(m.balloons[1].size, BP.FLOOR);
  assert.ok(BP.LEAK < BP.PUMP / 4, "topping up has to be much quicker than leaking");
});

test("the burst size changes every round and stays inside its range", () => {
  const random = rng(9);
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    const m = BP.newMatch(3, random);
    assert.ok(m.burst >= BP.BURST_MIN && m.burst <= BP.BURST_MAX);
    seen.add(Math.round(m.burst));
  }
  assert.ok(seen.size > 25, `only ${seen.size} different burst sizes in 200 rounds`);
});

test("a balloon creaks only while it is pumped, and more often the tighter it gets", () => {
  assert.equal(BP.creakRate(BP.CREAK_FROM), 0);
  assert.ok(BP.creakRate(0.8) < BP.creakRate(0.9) && BP.creakRate(0.9) < BP.creakRate(1));
  const random = rng(3);
  const count = (from, to, held) => {
    let n = 0;
    for (let trial = 0; trial < 40; trial++) {
      const m = pumping(100);
      m.balloons[0].size = from * 100;
      for (let i = 0; i < 600 && m.phase === "pump" && BP.strain(m, 0) < to; i++) {
        n += BP.step(m, FRAME, [held, false], random).filter((e) => e.type === "creak" && e.who === 0).length;
        if (!held && i > 30) break;
      }
    }
    return n / 40;
  };
  assert.equal(count(0.2, 0.55, true), 0, "a slack balloon is silent");
  assert.equal(count(0.9, 0.99, false), 0, "a balloon left alone is silent");
  const low = count(0.6, 0.8, true);
  const high = count(0.8, 0.98, true);
  assert.ok(high > low * 3 && high >= 5, `creaks from 0.6 to 0.8: ${low.toFixed(1)}; from 0.8 to 0.98: ${high.toFixed(1)}`);
});

test("a tight balloon is harder to pump", () => {
  assert.equal(BP.pumpRate(0.3), BP.PUMP);
  assert.ok(BP.pumpRate(0.99) < BP.PUMP * 0.4);
  assert.ok(BP.pumpRate(0.99) > BP.LEAK * 1.5, "it can still be topped up at the very edge");
});

test("a balloon bursts at the burst size and the other player takes the round at once", () => {
  const m = pumping(40);
  let events = [];
  for (let i = 0; i < 600 && m.phase === "pump"; i++) events = events.concat(BP.step(m, FRAME, [true, false]));
  assert.ok(events.some((e) => e.type === "pop" && e.who === 0));
  assert.equal(m.balloons[0].popped, true);
  assert.equal(m.phase, "result");
  assert.equal(m.roundWinner, 1);
  assert.equal(m.scores.join(), "0,1");
  assert.ok(m.clock > 0, "the round ended before the bell");
});

test("two balloons bursting together is nobody's round", () => {
  const m = pumping(40);
  for (let i = 0; i < 600 && m.phase === "pump"; i++) BP.step(m, FRAME, [true, true]);
  assert.equal(m.roundWinner, null);
  assert.equal(m.scores.join(), "0,0");
});

test("at the bell the bigger balloon wins, and equal sizes are a draw", () => {
  const m = pumping(100);
  let rang = false;
  for (let i = 0; i < 60 * 12 && m.phase === "pump"; i++) {
    const held = [m.balloons[0].size < 50, m.balloons[1].size < 30];
    rang = BP.step(m, FRAME, held).some((e) => e.type === "bell") || rang;
  }
  assert.ok(rang);
  assert.equal(m.roundWinner, 0);
  assert.equal(m.scores.join(), "1,0");
  const even = pumping(100);
  for (let i = 0; i < 60 * 12 && even.phase === "pump"; i++) BP.step(even, FRAME, [false, false]);
  assert.equal(even.roundWinner, null);
});

test("the match goes to the first to reach the chosen number of rounds, then stops", () => {
  for (const target of BP.WIN_CHOICES) {
    const r = play(["hard", "easy"], target, 3);
    assert.equal(r.winner, 0);
    assert.equal(r.scores[0], target);
    assert.ok(r.scores[1] < target);
  }
  const m = BP.newMatch(2, rng(2));
  const mem = [BP.newCpu("hard"), BP.newCpu("easy")];
  const random = rng(4);
  let nexts = 0;
  for (let i = 0; i < 60 * 300 && m.phase !== "over"; i++) {
    nexts += BP.step(m, FRAME, [BP.cpuHeld(m, 0, mem[0], random), BP.cpuHeld(m, 1, mem[1], random)], random).filter((e) => e.type === "next").length;
  }
  assert.equal(m.phase, "over");
  assert.equal(nexts, m.round - 1, "every round after the first is announced");
  const before = JSON.stringify(m);
  BP.step(m, 5, [true, true]);
  assert.equal(JSON.stringify(m), before);
});

test("each computer level beats the one below it", () => {
  const levels = ["easy", "medium", "hard", "impossible"];
  for (let k = 0; k < 3; k++) {
    const rate = winRate(levels[k + 1], levels[k]);
    assert.ok(rate > 0.9, `${levels[k + 1]} beat ${levels[k]} in only ${Math.round(rate * 100)}% of matches`);
  }
});

test("neither seat is favoured", () => {
  let first = 0;
  for (let s = 1; s <= 300; s++) if (play(["medium", "medium"], 3, s * 104729).winner === 0) first += 1;
  assert.ok(first > 120 && first < 180, `seat 1 won ${first} of 300 mirror matches`);
});

test("Easy and Impossible never burst; Medium and Hard sometimes do", () => {
  const pops = (level) => {
    let n = 0;
    for (let s = 1; s <= 60; s++) n += play([level, "easy"], 3, s * 31).pops[0];
    return n;
  };
  assert.equal(pops("easy"), 0);
  assert.equal(pops("impossible"), 0);
  assert.ok(pops("medium") > 0);
  assert.ok(pops("hard") > 0);
});

test("holding all the way and never pumping both lose to Easy", () => {
  assert.equal(winRate(() => true, "easy", 40), 0);
  assert.equal(winRate(() => false, "easy", 40), 0);
});

test("a player who listens for the creaks beats Easy, can beat Medium, and rarely bursts", () => {
  assert.ok(winRate(listener(2), "easy") > 0.95, "a cautious listener beats Easy");
  const bold = winRate(listener(5), "medium");
  assert.ok(bold > 0.7, `a bold listener beat Medium in ${Math.round(bold * 100)}%`);
  let pops = 0;
  let rounds = 0;
  for (let s = 1; s <= 60; s++) { const r = play([listener(3), "easy"], 3, s * 53); pops += r.pops[0]; rounds += r.rounds; }
  assert.ok(pops / rounds < 0.03, `a careful listener burst in ${pops} of ${rounds} rounds`);
  assert.ok(winRate(listener(5), "impossible") < 0.1);
});
