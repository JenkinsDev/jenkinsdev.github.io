/*
 * Mirror Maze rules: rounds, turning mirrors, charging the target, and the computer. Exposes window.MM. No DOM.
 * Needs optics.js (MMOptics) and rooms.js (MMRooms). Spec: features/free-play-games/notes/mirror-maze.md
 *
 * Each player has their own copy of the same room. Turn the mirrors so the laser bounces onto the
 * robot. Keep the beam on it for CHARGE seconds and the round is yours. Rooms need more bounces as
 * the match goes on.
 */
(function () {
  "use strict";
  const Math = globalThis.Math;
  const O = window.MMOptics;

  const TURN = 6; // fastest a mirror can turn, radians per second, for everyone
  const CHARGE = 0.6; // seconds of light the robot needs
  const DRAIN = 1; // charge lost per second while the beam is off it
  const ROUND = 45; // seconds before a room is called off
  const COUNTDOWN = 2; // seconds to look at a new room before the lasers come on
  const RESULT = 2.2; // seconds the round result stays up
  const SUB = 1 / 120; // physics step
  const WIN_CHOICES = [2, 3, 5]; // first to this many rounds
  const SHOWS = 0.4; // the computer turns a mirror to face the beam if it shows less than this share of its length

  // think: seconds before starting on each mirror. speed: how fast it turns one, radians per second.
  // miss: how far off its first try can be, radians. fix: seconds to notice a miss and try again.
  const LEVELS = {
    easy: { label: "Easy", think: 2.6, speed: 1.2, miss: 0.5, fix: 1.3 },
    medium: { label: "Medium", think: 1.6, speed: 2, miss: 0.3, fix: 0.9 },
    hard: { label: "Hard", think: 0.8, speed: 3, miss: 0.15, fix: 0.55 },
    impossible: { label: "Impossible", think: 0.25, speed: TURN, miss: 0, fix: 0 },
  };

  /** What kind of room each round gets: more bounces, then extra mirrors that are not needed. */
  function plan(round) {
    if (round <= 1) return { mirrors: 1, decoys: 1 };
    if (round === 2) return { mirrors: 2, decoys: 0 };
    if (round === 3) return { mirrors: 2, decoys: 1 };
    return { mirrors: 3, decoys: round >= 6 ? 1 : 0 };
  }

  function side(room) {
    const angles = room.start.slice();
    return { angles, want: angles.slice(), charge: 0, lit: false, beam: O.trace(room, angles) };
  }

  function deal(match, random) {
    match.round += 1;
    match.phase = "countdown";
    match.time = 0;
    match.clock = ROUND;
    match.room = match.rooms ? match.rooms(match.round, random) : window.MMRooms.make(plan(match.round), random);
    match.sides = [side(match.room), side(match.room)];
    match.roundWinner = null;
  }

  /** A match: first to `target` rounds. `rooms(round, random)` can supply the rooms (for tests and demos). */
  function newMatch(target, random = Math.random, rooms = null) {
    const match = { target, scores: [0, 0], round: 0, winner: null, rooms };
    deal(match, random);
    return match;
  }

  /** Ask for mirror `k` in player `i`'s room to face `angle`. It turns there at up to TURN. */
  function turn(match, i, k, angle) {
    if (match.phase === "play" && k >= 0 && k < match.room.mirrors.length) match.sides[i].want[k] = angle;
  }

  function endRound(match, winner, events) {
    match.roundWinner = winner;
    if (winner !== null) match.scores[winner] += 1;
    match.phase = "result";
    match.time = 0;
    events.push({ type: "round", winner });
  }

  function playStep(match, dt, events) {
    match.clock = Math.max(0, match.clock - dt);
    match.sides.forEach((s, i) => {
      let moved = false;
      s.angles.forEach((a, k) => {
        if (a === s.want[k]) return;
        s.angles[k] = O.toward(a, s.want[k], TURN * dt);
        if (O.wrap(s.angles[k] - s.want[k]) === 0) s.want[k] = s.angles[k];
        moved = true;
      });
      if (moved) s.beam = O.trace(match.room, s.angles);
      if (s.beam.lit && !s.lit) events.push({ type: "lit", who: i });
      s.lit = s.beam.lit;
      s.charge = s.lit ? Math.min(CHARGE, s.charge + dt) : Math.max(0, s.charge - DRAIN * dt);
    });
    const full = match.sides.map((s) => s.charge >= CHARGE);
    if (full[0] || full[1]) return endRound(match, full[0] && full[1] ? null : full[0] ? 0 : 1, events);
    if (match.clock > 0) return;
    events.push({ type: "timeout" });
    endRound(match, null, events);
  }

  /** Advance the match. Returns what happened: go, lit, timeout, round, next, match. */
  function step(match, dt, random = Math.random) {
    const events = [];
    let left = dt;
    while (left > 1e-9 && match.phase !== "over") {
      const h = Math.min(SUB, left);
      left -= h;
      match.time += h;
      if (match.phase === "countdown") {
        if (match.time >= COUNTDOWN) { match.phase = "play"; match.time = 0; events.push({ type: "go" }); }
      } else if (match.phase === "play") {
        playStep(match, h, events);
      } else if (match.time >= RESULT) {
        const won = match.scores.findIndex((s) => s >= match.target);
        if (won >= 0) { match.winner = won; match.phase = "over"; events.push({ type: "match", winner: won }); }
        else { deal(match, random); events.push({ type: "next", round: match.round }); }
      }
    }
    return events;
  }

  // ---------- the computer ----------
  function newCpu(level) { return { level: LEVELS[level] ? level : "medium", round: 0, stage: 0, wait: 0, tries: 0, off: 0, face: -1 }; }

  /** How far along the path the beam gets: the number of path mirrors it strikes in the right order. */
  function reached(room, beam) {
    let n = 0;
    while (n < room.path.length && beam.hits[n] && beam.hits[n].mirror === room.path[n]) n += 1;
    return n;
  }

  /**
   * Let the computer work on its room for `dt` seconds. It turns one mirror at a time, in path order,
   * through MM.turn like a player, and judges each try by where its beam ends up.
   */
  function cpuPlay(match, i, mem, dt, random = Math.random) {
    if (match.phase !== "play") return;
    const L = LEVELS[mem.level];
    const room = match.room;
    const s = match.sides[i];
    const fresh = (stage, wait) => { mem.stage = stage; mem.wait = wait * (0.7 + random() * 0.6); mem.tries = 0; mem.off = (random() * 2 - 1) * L.miss; mem.face = -1; };
    if (mem.round !== match.round) { mem.round = match.round; fresh(0, L.think); }
    if (s.lit) return;
    const got = reached(room, s.beam); // always at least 1: the laser points at the first mirror
    if (got > mem.stage + 1) fresh(got - 1, L.think); // the beam is on the next mirror: this one is done
    else if (got < mem.stage + 1) fresh(got - 1, L.fix); // the beam was lost further back
    if (mem.wait > 0) { mem.wait -= dt; return; }
    const k = room.path[mem.stage];
    const hit = s.beam.hits[mem.stage];
    const final = mem.stage === room.path.length - 1;
    const next = final ? room.target : room.mirrors[room.path[mem.stage + 1]];
    const creep = (m, want) => {
      const gap = O.wrap(want - s.angles[m]);
      if (Math.abs(gap) <= 0.004) return false;
      turn(match, i, m, s.angles[m] + Math.sign(gap) * Math.min(Math.abs(gap), L.speed * dt));
      return true;
    };
    // A mirror seen nearly edge on is too thin to hit: turn it to face the beam first, as a player would.
    if (!final) {
      const n = room.path[mem.stage + 1];
      const len = Math.hypot(next.x - hit.x, next.y - hit.y);
      const shows = Math.abs(((next.x - hit.x) * Math.sin(s.angles[n]) - (next.y - hit.y) * Math.cos(s.angles[n])) / len);
      if (shows < SHOWS) mem.face = n;
      if (mem.face === n) { if (creep(n, room.solve[n])) return; mem.face = -1; }
    }
    if (creep(k, O.aim(hit, hit.dx, hit.dy, next) + mem.off)) return;
    // In place and still not through: a miss. Look again and try closer.
    mem.tries += 1;
    mem.wait = L.fix * (0.7 + random() * 0.6);
    mem.off = mem.tries >= 4 ? 0 : (random() * 2 - 1) * L.miss * 0.45 ** mem.tries;
  }

  window.MM = {
    TURN, CHARGE, DRAIN, ROUND, COUNTDOWN, RESULT, SUB, WIN_CHOICES, LEVELS,
    plan, newMatch, turn, step, newCpu, cpuPlay, reached,
  };
})();
