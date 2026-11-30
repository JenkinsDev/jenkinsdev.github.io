// Slot Cars: track building, car physics, race rules and the computer drivers.
// Run: node --test tests/free-play/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ctx = { Math };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ["track.js", "rules.js"]) vm.runInContext(readFileSync(new URL(`../../static/fun/slot-cars/${f}`, import.meta.url), "utf8"), ctx);
const { SC, SCTrack } = ctx;
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const FRAME = 1 / 60;

/** Race two drivers (a level name, or a function race → held) until someone wins. */
function race(track, laps, drivers, seed = 1) {
  const r = SC.newRace(track, laps);
  const random = rng(seed);
  const mem = drivers.map((d) => (typeof d === "string" ? SC.newCpu(d) : null));
  for (let i = 0; i < 60 * 900 && r.phase !== "over"; i++) {
    SC.step(r, FRAME, drivers.map((d, k) => (mem[k] ? SC.cpuHeld(r, k, mem[k], random) : d(r, k))));
  }
  return r;
}
/** Seconds per lap for one level driving alone in a lane, plus its crashes. */
function solo(track, level, lane, laps, seed) {
  const r = SC.newRace(track, laps + 1);
  const mem = SC.newCpu(level);
  const random = rng(seed);
  for (let i = 0; i < 60 * 900 && r.cars[lane].laps < laps; i++) {
    const held = [false, false];
    held[lane] = SC.cpuHeld(r, lane, mem, random);
    SC.step(r, FRAME, held);
  }
  return { lap: r.clock / laps, crashes: r.cars[lane].crashes, done: r.cars[lane].laps };
}

test("every track closes, and both lanes are the same length", () => {
  for (const def of SCTrack.DEFS) {
    const t = SCTrack.build(def); // throws if the pieces don't meet
    assert.ok(Math.abs(t.lanes[0].length - t.lanes[1].length) < 0.01, `${def.id}: lanes differ`);
    assert.ok(t.lanes[0].length > 60, `${def.id}: too short to race on`);
  }
});

test("a track whose pieces don't meet is rejected", () => {
  const open = { id: "open", laneGap: 2, road: 6, start: { x: 0, y: 0, heading: 0 }, pieces: [{ straight: 10 }, { arc: 5, turn: 90 }] };
  assert.throws(() => SCTrack.build(open), /does not close/);
});

test("the lane on the inside of a bend is tighter and shorter there", () => {
  const t = SCTrack.get("figure-8");
  const right = t.centre.findIndex((c) => c.k > 0);
  assert.ok(right > 0);
  assert.ok(Math.abs(t.lanes[0].pts[right].k) > Math.abs(t.lanes[1].pts[right].k), "lane 0 is inside a right-hand bend");
  assert.ok(t.lanes[0].pts[right].ds < t.lanes[1].pts[right].ds);
  const left = t.centre.findIndex((c) => c.k < 0);
  assert.ok(Math.abs(t.lanes[1].pts[left].k) > Math.abs(t.lanes[0].pts[left].k), "lane 1 is inside a left-hand bend");
});

test("SCTrack.at wraps and follows the lane without jumps", () => {
  const lane = SCTrack.get("figure-8").lanes[0];
  const a = SCTrack.at(lane, -1);
  const b = SCTrack.at(lane, lane.length - 1);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1e-9);
  let prev = SCTrack.at(lane, 0);
  for (let s = 0.1; s < lane.length + 0.2; s += 0.1) {
    const p = SCTrack.at(lane, s);
    assert.ok(Math.hypot(p.x - prev.x, p.y - prev.y) < 0.11, `jump at ${s.toFixed(1)}`);
    prev = p;
  }
});

const TRACKS = SCTrack.list().map((t) => SCTrack.get(t.id));

test("there are three tracks, each with one bridge and a start grid clear of it", () => {
  assert.equal(TRACKS.map((t) => t.id).join(), "figure-8,hairpin,chicane");
  for (const t of TRACKS) {
    const edges = t.centre.filter((c, i) => c.bridge && !t.centre[(i + t.centre.length - 1) % t.centre.length].bridge);
    assert.equal(edges.length, 1, t.id);
    const deck = t.centre.filter((c) => c.bridge);
    const mid = deck[deck.length >> 1]; // the crossing
    for (let s = -SC.GRID - 2; s <= 2; s += 0.5) {
      const p = SCTrack.at(t.lanes[0], s);
      assert.equal(p.bridge, false);
      if (s <= 0) assert.ok(Math.hypot(p.x - mid.x, p.y - mid.y) > t.road / 2 + 1.7, `${t.id}: the grid is under the bridge`);
    }
    for (let s = -SC.GRID - 2; s <= 0; s += 0.5) assert.equal(SCTrack.at(t.lanes[0], s).k, 0, `${t.id}: the grid is on a straight`);
  }
});

test("the road only meets itself at the bridge", () => {
  for (const t of TRACKS) {
    const c = t.centre;
    const deck = c.filter((p) => p.bridge);
    const mid = deck[deck.length >> 1];
    const far = (p) => Math.hypot(p.x - mid.x, p.y - mid.y) > 10;
    const apart = 80; // samples; nearer than this along the road is the same stretch
    let nearest = Infinity;
    for (let i = 0; i < c.length; i += 2) {
      if (!far(c[i])) continue;
      for (let j = i + apart; j < c.length; j += 2) {
        if (c.length - j + i < apart || !far(c[j])) continue;
        nearest = Math.min(nearest, Math.hypot(c[i].x - c[j].x, c[i].y - c[j].y));
      }
    }
    assert.ok(nearest > t.road + 1.5, `${t.id}: two stretches are ${nearest.toFixed(1)} apart, kerb to kerb needs ${t.road + 1.5}`);
  }
});

test("a loop that comes back on top of the crossing is rejected", () => {
  assert.throws(() => SCTrack.eight({ id: "tight", name: "Tight", loop: [{ arc: 2, turn: 270 }] }), /too close to the crossing/);
});

test("cars stay on the grid until the countdown ends", () => {
  const r = SC.newRace(SCTrack.get("figure-8"), 3);
  let events = SC.step(r, SC.COUNTDOWN - 0.1, [true, true]);
  assert.equal(r.phase, "countdown");
  assert.equal(r.cars[0].dist, -SC.GRID);
  assert.equal(events.length, 0);
  events = SC.step(r, 0.2, [true, true]);
  assert.equal(r.phase, "race");
  assert.ok(events.some((e) => e.type === "go"));
  assert.ok(r.cars[0].dist > -SC.GRID);
});

test("holding accelerates up to top speed; letting go brakes to a stop", () => {
  const r = SC.newRace(SCTrack.get("figure-8"), 3);
  r.phase = "race";
  SC.step(r, 0.3, [true, false]);
  const v = r.cars[0].v;
  assert.ok(v > 5 && v < SC.VMAX);
  assert.equal(r.cars[1].v, 0);
  SC.step(r, 2, [false, false]);
  assert.equal(r.cars[0].v, 0);
});

test("holding the trigger through a bend throws the car off, and it returns stopped", () => {
  const r = SC.newRace(SCTrack.get("figure-8"), 3);
  r.phase = "race";
  let crashed = null;
  for (let i = 0; i < 600 && !crashed; i++) crashed = SC.step(r, FRAME, [true, false]).find((e) => e.type === "crash");
  assert.ok(crashed, "never crashed");
  const car = r.cars[0];
  assert.equal(car.state, "off");
  assert.equal(car.v, 0);
  const where = car.dist;
  let back = false;
  for (let i = 0; i < 60 * (SC.OFF_TIME + 0.2); i++) back = back || SC.step(r, FRAME, [true, false]).some((e) => e.type === "back");
  assert.ok(back);
  assert.equal(car.state, "drive");
  assert.ok(car.dist >= where && car.dist < where + 6, "it goes back where it left");
});

test("a short slide recovers; only a long one crashes", () => {
  const t = SCTrack.get("figure-8");
  const lane = t.lanes[0];
  const bend = lane.pts.find((p) => p.k !== 0);
  const r = SC.newRace(t, 3);
  r.phase = "race";
  const car = r.cars[0];
  car.dist = bend.s + 0.5;
  car.v = SC.safeSpeed(bend.k) * 1.15;
  SC.step(r, 0.1, [true, false]);
  assert.equal(car.state, "drive");
  assert.ok(car.slide > 0 && car.slide < 1);
  SC.step(r, 1.5, [false, false]);
  assert.equal(car.slide, 0);
});

test("flooring it everywhere is slower than Easy, on every track", () => {
  for (const t of TRACKS) {
    const r = race(t, 3, [() => true, "easy"]);
    assert.equal(r.winner, 1, t.id);
    assert.ok(r.cars[0].crashes >= 3, t.id);
  }
});

test("first across the line after the chosen laps wins, and the race stops", () => {
  for (const laps of SC.LAP_CHOICES) {
    const r = race(SCTrack.get("figure-8"), laps, ["hard", "easy"], 5);
    assert.equal(r.phase, "over");
    assert.equal(r.winner, 0);
    assert.equal(r.cars[0].laps, laps);
    assert.ok(r.cars[1].laps < laps);
    const before = r.cars[0].dist;
    SC.step(r, 1, [true, true]);
    assert.equal(r.cars[0].dist, before);
  }
});

test("lap times are recorded per car", () => {
  const r = race(SCTrack.get("figure-8"), 3, ["impossible", "easy"]);
  const car = r.cars[0];
  assert.ok(car.bestLap > 5 && car.bestLap < 12, `best lap ${car.bestLap}`);
  assert.ok(car.lastLap >= car.bestLap);
});

test("each computer level is faster than the one below, in either lane, on every track", () => {
  for (const t of TRACKS) for (const lane of [0, 1]) {
    const laps = ["easy", "medium", "hard", "impossible"].map((level) => {
      let total = 0;
      for (let seed = 1; seed <= 6; seed++) total += solo(t, level, lane, 10, seed * 7919).lap;
      return total / 6;
    });
    assert.ok(laps[0] > laps[1] && laps[1] > laps[2] && laps[2] > laps[3], `${t.id} lane ${lane}: ${laps.map((n) => n.toFixed(2))}`);
  }
});

test("neither lane is faster: Impossible laps within 1% in both, on every track", () => {
  for (const t of TRACKS) {
    const a = solo(t, "impossible", 0, 10, 3).lap;
    const b = solo(t, "impossible", 1, 10, 3).lap;
    assert.ok(Math.abs(a - b) / a < 0.01, `${t.id}: ${a.toFixed(3)} vs ${b.toFixed(3)}`);
  }
});

test("Easy and Impossible never crash; Medium and Hard sometimes do", () => {
  for (const t of TRACKS) {
    const crashes = (level) => [1, 2, 3, 4, 5, 6].reduce((n, seed) => n + solo(t, level, seed % 2, 20, seed * 104729).crashes, 0);
    assert.equal(crashes("easy"), 0, t.id);
    assert.equal(crashes("impossible"), 0, t.id);
    assert.ok(crashes("medium") > 0, t.id);
    assert.ok(crashes("hard") > 0, t.id);
  }
});

test("the computer drives the same car: never above top speed, never moving while off the track", () => {
  const t = SCTrack.get("figure-8");
  const r = SC.newRace(t, 99);
  const mem = [SC.newCpu("impossible"), SC.newCpu("medium")];
  const random = rng(11);
  for (let i = 0; i < 60 * 120; i++) {
    const before = r.cars.map((c) => ({ dist: c.dist, off: c.state === "off" }));
    SC.step(r, FRAME, [SC.cpuHeld(r, 0, mem[0], random), SC.cpuHeld(r, 1, mem[1], random)]);
    r.cars.forEach((c, k) => {
      assert.ok(c.v <= SC.VMAX);
      if (before[k].off && c.state === "off") assert.equal(c.dist, before[k].dist);
    });
  }
  assert.ok(r.cars[0].laps > 10, "two minutes of racing without stalling");
});

test("a driver with human reactions can lap cleanly, and beat Medium", () => {
  const t = SCTrack.get("figure-8");
  // Decides from what it saw 0.2 s ago and aims for 90% of the safe speed.
  const human = () => {
    const seen = [];
    return (r, i) => {
      const car = r.cars[i];
      const lane = r.track.lanes[car.lane];
      seen.push(r.phase === "race" && car.state === "drive" && car.v < SC.profile(lane)[SCTrack.at(lane, car.dist).index] * 0.9);
      return seen.length > 12 ? seen.shift() : false;
    };
  };
  const r = race(t, 5, [human(), "medium"], 21);
  assert.equal(r.cars[0].crashes, 0);
  assert.equal(r.winner, 0);
});

test("a careless driver mostly stays on, and sliding is never the fast way round", () => {
  const t = SCTrack.get("figure-8");
  // Reacts after `delay` seconds and misjudges each bend by up to `jitter`.
  const driver = (delay, pace, jitter, random) => {
    const seen = [];
    let bias = 1;
    let inBend = false;
    return (r) => {
      const car = r.cars[0];
      const lane = r.track.lanes[0];
      const here = SCTrack.at(lane, car.dist);
      if (inBend && here.k === 0) bias = 1 + (random() * 2 - 1) * jitter;
      inBend = here.k !== 0;
      seen.push(car.state === "drive" && car.v < SC.profile(lane)[here.index] * pace * bias);
      return seen.length > Math.round(delay * 60) ? seen.shift() : false;
    };
  };
  const laps = (d) => {
    const r = SC.newRace(t, 21);
    r.phase = "race";
    for (let i = 0; i < 60 * 900 && r.cars[0].laps < 20; i++) SC.step(r, FRAME, [d(r), false]);
    return { lap: r.clock / 20, crashes: r.cars[0].crashes };
  };
  const loose = laps(driver(0.3, 0.95, 0.1, rng(7)));
  assert.ok(loose.crashes <= 1, `0.3 s late and 10% out: ${loose.crashes} crashes in 20 laps`);
  const wild = laps(driver(0.3, 1.35, 0, rng(7)));
  assert.ok(wild.crashes >= 20, `aiming 35% over the limit: only ${wild.crashes} crashes in 20 laps`);
  const best = solo(t, "impossible", 0, 10, 1).lap;
  assert.ok(loose.lap > best && wild.lap > best, `sliding beat Impossible: ${loose.lap.toFixed(2)}, ${wild.lap.toFixed(2)} vs ${best.toFixed(2)}`);
});
