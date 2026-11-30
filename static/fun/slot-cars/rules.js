/*
 * Slot Cars rules: the cars, the race and the computer driver. Exposes window.SC. No DOM.
 * Tracks come from track.js (SCTrack). Spec: features/free-play-games/notes/slot-cars.md
 *
 * One input per car: is the trigger held? Held = accelerate, released = brake.
 * Take a bend too fast and the car slides; slide for too long and it leaves the track,
 * then is put back where it left, stopped, after OFF_TIME.
 */
(function () {
  "use strict";
  const Math = globalThis.Math;

  const VMAX = 26; // top speed on a long straight
  const ACCEL = 34; // pull at a standstill; fades to nothing at VMAX
  const BRAKE = 24; // slowing with the trigger released
  const GRIP = 26; // sideways acceleration the tyres hold (speed² ÷ bend radius)
  const SLIDE_RATE = 1.5; // how fast the slide builds per unit of grip exceeded
  const SCRUB = 14; // speed a sliding car loses per second, at twice the grip or more
  const RECOVER = 1.8; // how fast a slide settles once back under the limit
  const OFF_TIME = 1.6; // seconds off the track after a crash
  const GRID = 4; // the cars start this far behind the line
  const COUNTDOWN = 3; // seconds of red lights before the start
  const SUB = 1 / 120; // physics step
  const LAP_CHOICES = [3, 5, 8];
  const EASE = 0.6; // slide at which a computer driver stops pushing

  // pace: share of the safe speed the driver aims for; over 1 it drifts through the bends. jitter: how much that varies from bend to bend.
  // blunder: chance per bend of braking far too late. Every level drives the same car.
  const LEVELS = {
    easy: { label: "Easy", pace: 0.7, jitter: 0.05, blunder: 0 },
    medium: { label: "Medium", pace: 0.82, jitter: 0.05, blunder: 0.04 },
    hard: { label: "Hard", pace: 1.02, jitter: 0.03, blunder: 0.02 },
    impossible: { label: "Impossible", pace: 1.2, jitter: 0, blunder: 0 },
  };

  function newCar(lane) {
    return {
      lane, dist: -GRID, v: 0, slide: 0, side: 0, state: "drive", throttle: false,
      laps: 0, lapStart: 0, lastLap: null, bestLap: null, finish: null,
      offT: 0, off: null, crashes: 0,
    };
  }

  /** A race on a built track. Cars sit on the grid until the countdown ends. */
  function newRace(track, laps) {
    return { track, laps, time: 0, clock: 0, phase: "countdown", winner: null, cars: [newCar(0), newCar(1)] };
  }

  /** The fastest a car can go around a bend of this curvature without sliding. */
  const safeSpeed = (k) => (k === 0 ? VMAX : Math.min(VMAX, Math.sqrt(GRIP / Math.abs(k))));

  function crash(car, lane) {
    const p = window.SCTrack.at(lane, car.dist);
    // It leaves along the way it was going and spins outwards.
    car.off = { x: p.x, y: p.y, h: p.h, vx: Math.cos(p.h) * car.v, vy: Math.sin(p.h) * car.v, spin: (p.k >= 0 ? -1 : 1) * 9 };
    car.state = "off";
    car.offT = 0;
    car.v = 0;
    car.slide = 0;
    car.crashes += 1;
  }

  function stepCar(race, i, held, dt, events) {
    const car = race.cars[i];
    const lane = race.track.lanes[car.lane];
    car.throttle = held && car.state === "drive";
    if (car.state === "off") {
      car.offT += dt;
      const o = car.off;
      o.x += o.vx * dt; o.y += o.vy * dt; o.h += o.spin * dt;
      const drag = Math.exp(-2.8 * dt);
      o.vx *= drag; o.vy *= drag; o.spin *= drag;
      if (car.offT >= OFF_TIME) { car.state = "drive"; car.off = null; events.push({ type: "back", car: i }); }
      return;
    }
    if (held) car.v += ACCEL * (1 - car.v / VMAX) * dt;
    else car.v = Math.max(0, car.v - BRAKE * dt);
    car.dist += car.v * dt;

    const here = window.SCTrack.at(lane, car.dist);
    if (here.k) car.side = Math.sign(here.k); // which way the tail swings; kept while a slide settles on the straight
    const over = (car.v * car.v * Math.abs(here.k)) / GRIP - 1;
    if (over > 0) {
      // Sliding tyres scrub off speed, so a car that is a little too fast settles by itself.
      car.v = Math.max(0, car.v - SCRUB * Math.min(over, 1) * dt);
      car.slide += over * SLIDE_RATE * dt;
    } else car.slide = Math.max(0, car.slide - RECOVER * dt);
    if (car.slide >= 1) { crash(car, lane); events.push({ type: "crash", car: i }); return; }

    const laps = Math.floor(car.dist / lane.length);
    if (laps > car.laps) {
      car.laps = laps;
      car.lastLap = race.clock - car.lapStart;
      car.bestLap = car.bestLap === null ? car.lastLap : Math.min(car.bestLap, car.lastLap);
      car.lapStart = race.clock;
      events.push({ type: "lap", car: i, lap: laps, time: car.lastLap });
      if (laps >= race.laps && car.finish === null) car.finish = race.clock;
    }
  }

  /** Advance the race. held = [bool, bool]. Returns what happened: go, lap, crash, back, finish. */
  function step(race, dt, held) {
    const events = [];
    let left = dt;
    while (left > 1e-9 && race.phase !== "over") {
      const h = Math.min(SUB, left);
      left -= h;
      race.time += h;
      if (race.phase === "countdown") {
        if (race.time >= COUNTDOWN) { race.phase = "race"; events.push({ type: "go" }); }
        continue;
      }
      race.clock += h;
      stepCar(race, 0, !!held[0], h, events);
      stepCar(race, 1, !!held[1], h, events);
      const done = race.cars.map((c) => c.finish !== null);
      if (done[0] || done[1]) {
        // Both in the same step: whoever got further past the line was there first.
        const past = race.cars.map((c) => c.dist - race.laps * race.track.lanes[c.lane].length);
        race.winner = done[0] && done[1] ? (past[0] === past[1] ? null : past[0] > past[1] ? 0 : 1) : done[0] ? 0 : 1;
        race.phase = "over";
        events.push({ type: "finish", car: race.winner });
      }
    }
    return events;
  }

  // ---------- the computer ----------
  const profiles = new WeakMap();
  /** The fastest safe speed at each sample of a lane, allowing for the distance it takes to brake. */
  function profile(lane) {
    if (profiles.has(lane)) return profiles.get(lane);
    const pts = lane.pts;
    const n = pts.length;
    const v = pts.map((p) => safeSpeed(p.k));
    for (let pass = 0; pass < 2; pass++) { // twice round, so the wrap is right
      for (let i = n - 1; i >= 0; i--) {
        const next = v[(i + 1) % n];
        v[i] = Math.min(v[i], Math.sqrt(next * next + 2 * BRAKE * pts[i].ds));
      }
    }
    profiles.set(lane, v);
    return v;
  }

  function newCpu(level) { return { level: LEVELS[level] ? level : "medium", bias: 1, blunder: false, inBend: false }; }

  /** Should the computer hold the trigger right now? It sees only its own car and the track. */
  function cpuHeld(race, i, mem, random = Math.random) {
    if (race.phase !== "race") return false;
    const car = race.cars[i];
    if (car.state !== "drive") return false;
    const L = LEVELS[mem.level];
    const lane = race.track.lanes[car.lane];
    const here = window.SCTrack.at(lane, car.dist);
    // Leaving a bend, it decides how well it will judge the next one.
    const inBend = here.k !== 0;
    if (mem.inBend && !inBend) {
      mem.bias = 1 + (random() * 2 - 1) * L.jitter;
      mem.blunder = random() < L.blunder;
      if (mem.blunder) mem.bias = 1.45 / L.pace;
    }
    mem.inBend = inBend;
    // A drift that has gone on too long (bends with no straight between them) is eased back under the limit.
    const pace = car.slide > EASE && !mem.blunder ? Math.min(L.pace, 0.95) : L.pace * mem.bias;
    return car.v < profile(lane)[here.index] * pace;
  }

  window.SC = {
    VMAX, ACCEL, BRAKE, GRIP, SLIDE_RATE, SCRUB, RECOVER, OFF_TIME, GRID, COUNTDOWN, SUB, LAP_CHOICES, LEVELS,
    newRace, step, safeSpeed, profile, newCpu, cpuHeld,
  };
})();
