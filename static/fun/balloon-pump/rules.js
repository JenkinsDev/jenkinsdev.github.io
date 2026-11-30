/*
 * Balloon Pump rules: the balloons, the rounds and the computer. Exposes window.BP. No DOM.
 * Spec: features/free-play-games/notes/balloon-pump.md
 *
 * One input per player: is the pump held? Held = air goes in. Released = the balloon slowly leaks.
 * Both balloons burst at the same size, which is different every round and never shown. There is
 * no meter. Strain (size ÷ burst size) shows in the balloon itself: the skin pales and trembles,
 * and while it is being pumped it creaks, more often the closer it is to bursting.
 * Biggest balloon at the bell wins the round. Burst yours and the other player wins it there and then.
 */
(function () {
  "use strict";
  const Math = globalThis.Math;

  const START = 10; // size of a fresh balloon
  const PUMP = 16; // size gained per second while held, on a slack balloon
  const STIFF = 0.7; // share of that lost by the point of bursting: a tight balloon is harder to pump
  const LEAK = 2.5; // size lost per second while released
  const FLOOR = 6; // a balloon never leaks flatter than this
  const BURST_MIN = 60; // the burst size is somewhere between these, new each round
  const BURST_MAX = 100;
  const CREAK_FROM = 0.6; // strain at which a balloon starts to creak as it is pumped
  const CREAK_RATE = 14; // creaks per second when pumping right at the point of bursting
  const JOLT_FADE = 5; // how fast the shudder from a creak dies away, per second
  const ROUND = 10; // seconds of pumping
  const COUNTDOWN = 3; // seconds before each round
  const RESULT = 2.4; // seconds the round result stays up
  const SUB = 1 / 120; // physics step
  const WIN_CHOICES = [2, 3, 5]; // first to this many rounds
  const TIE = 0.05; // sizes closer than this at the bell are a draw

  // aim: the strain the driver tries to hold. jitter: how far off that it is each round.
  // blunder: chance per round of not stopping at all. Everyone has the same pump.
  const LEVELS = {
    easy: { label: "Easy", aim: 0.72, jitter: 0.08, blunder: 0 },
    medium: { label: "Medium", aim: 0.84, jitter: 0.06, blunder: 0.08 },
    hard: { label: "Hard", aim: 0.91, jitter: 0.05, blunder: 0.05 },
    impossible: { label: "Impossible", aim: 0.985, jitter: 0, blunder: 0 },
  };

  const balloon = () => ({ size: START, popped: false, held: false, jolt: 0, creaks: 0 });

  function deal(match, random) {
    match.round += 1;
    match.phase = "countdown";
    match.time = 0;
    match.clock = ROUND;
    match.burst = BURST_MIN + random() * (BURST_MAX - BURST_MIN);
    match.balloons = [balloon(), balloon()];
    match.roundWinner = null;
  }

  /** A match: first to `target` rounds. */
  function newMatch(target, random = Math.random) {
    const match = { target, scores: [0, 0], round: 0, winner: null };
    deal(match, random);
    return match;
  }

  const strain = (match, i) => match.balloons[i].size / match.burst;
  /** 0 while the skin is slack, rising to 1 at the point of bursting. */
  const tight = (s) => Math.max(0, Math.min(1, (s - CREAK_FROM) / (1 - CREAK_FROM)));
  /** Creaks per second for a balloon being pumped at this strain. */
  const creakRate = (s) => CREAK_RATE * tight(s) ** 2;
  /** Size gained per second by pumping at this strain. */
  const pumpRate = (s) => PUMP * (1 - STIFF * tight(s));

  function endRound(match, winner, events) {
    match.roundWinner = winner;
    if (winner !== null) match.scores[winner] += 1;
    match.phase = "result";
    match.time = 0;
    events.push({ type: "round", winner });
  }

  function pumpStep(match, held, dt, events, random) {
    match.clock = Math.max(0, match.clock - dt);
    match.balloons.forEach((b, i) => {
      b.held = !!held[i];
      b.size = b.held ? b.size + pumpRate(b.size / match.burst) * dt : Math.max(FLOOR, b.size - LEAK * dt);
      if (b.size >= match.burst) { b.popped = true; events.push({ type: "pop", who: i }); return; }
      b.jolt = Math.max(0, b.jolt - JOLT_FADE * dt);
      const s = b.size / match.burst;
      if (b.held && random() < creakRate(s) * dt) {
        b.jolt = 1;
        b.creaks += 1;
        events.push({ type: "creak", who: i, strain: s });
      }
    });
    const [a, b] = match.balloons;
    if (a.popped || b.popped) return endRound(match, a.popped && b.popped ? null : a.popped ? 1 : 0, events);
    if (match.clock > 0) return;
    events.push({ type: "bell" });
    endRound(match, Math.abs(a.size - b.size) < TIE ? null : a.size > b.size ? 0 : 1, events);
  }

  /** Advance the match. held = [bool, bool]. Returns what happened: go, creak, pop, bell, round, next, match. */
  function step(match, dt, held, random = Math.random) {
    const events = [];
    let left = dt;
    while (left > 1e-9 && match.phase !== "over") {
      const h = Math.min(SUB, left);
      left -= h;
      match.time += h;
      if (match.phase === "countdown") {
        if (match.time >= COUNTDOWN) { match.phase = "pump"; match.time = 0; events.push({ type: "go" }); }
      } else if (match.phase === "pump") {
        pumpStep(match, held, h, events, random);
      } else if (match.time >= RESULT) {
        const won = match.scores.findIndex((s) => s >= match.target);
        if (won >= 0) { match.winner = won; match.phase = "over"; events.push({ type: "match", winner: won }); }
        else { deal(match, random); events.push({ type: "next", round: match.round }); }
      }
    }
    return events;
  }

  // ---------- the computer ----------
  function newCpu(level) { return { level: LEVELS[level] ? level : "medium", round: 0, aim: 0 }; }

  /** Should the computer hold its pump right now? It reads its own balloon's strain, as a player reads the skin and the creaks. */
  function cpuHeld(match, i, mem, random = Math.random) {
    if (match.phase !== "pump") return false;
    const L = LEVELS[mem.level];
    if (mem.round !== match.round) { // a new balloon: decide how far to push this one
      mem.round = match.round;
      mem.aim = random() < L.blunder ? 2 : L.aim + (random() * 2 - 1) * L.jitter;
    }
    return strain(match, i) < mem.aim;
  }

  window.BP = {
    START, PUMP, STIFF, LEAK, FLOOR, BURST_MIN, BURST_MAX, CREAK_FROM, CREAK_RATE, ROUND, COUNTDOWN, RESULT, SUB, WIN_CHOICES, TIE, LEVELS,
    newMatch, step, strain, tight, creakRate, pumpRate, newCpu, cpuHeld,
  };
})();
