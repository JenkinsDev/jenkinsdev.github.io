/*
 * Balloon Pump page: setup, input, the game loop, sound and saving.
 * Rules are in rules.js (BP), drawing in render.js (BPRender), held buttons in ../shared/holds.js.
 */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const store = FP.store("balloon-pump");
  const pads = [$("pad-0"), $("pad-1")];
  const LEVELS = Object.keys(BP.LEVELS);
  const HOW = "Hold PUMP to blow it up. It creaks and shakes before it bursts.";

  const state = {
    mode: "1p", level: "medium", target: 3,
    phase: "idle", // idle → play → done (a short pause on the last round) → over screen
    match: null, cpu: null, wait: 0, t: 0,
    demo: null, demoCpu: null,
    count: 0, lastPuff: [0, 0],
  };
  const names = () => (state.mode === "1p" ? ["You", "Computer"] : ["Player 1", "Player 2"]);
  const human = (i) => i === 0 || state.mode === "2p";

  FP.shell({ title: "Balloon Pump" });
  const holds = FP.holds({
    pads,
    keys: () => (state.mode === "1p" ? [[" ", "a"], []] : [["a"], ["l"]]),
    active: () => state.phase === "play",
  });

  // ---------- setup screen ----------
  function chips(id, key, items, parse = String) {
    const box = $(id);
    for (const [value, label, pips] of items) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = pips ? "chip level" : "chip";
      b.dataset.value = value;
      b.append(Object.assign(document.createElement("span"), { textContent: label }));
      if (pips) { // one more lit for each step up
        const row = Object.assign(document.createElement("span"), { className: "pips" });
        row.setAttribute("aria-hidden", "true");
        for (let i = 1; i <= 4; i++) row.append(Object.assign(document.createElement("span"), { className: i <= pips ? "pip on" : "pip" }));
        b.append(row);
      }
      box.append(b);
    }
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b || parse(b.dataset.value) === state[key]) return;
      state[key] = parse(b.dataset.value);
      store.set(key, state[key]);
      FP.sfx.move();
      syncSetup();
    });
  }
  chips("modes", "mode", [["1p", "1P"], ["2p", "2P"]]);
  chips("targets", "target", BP.WIN_CHOICES.map((n) => [n, String(n)]), Number);
  chips("levels", "level", LEVELS.map((l, n) => [l, BP.LEVELS[l].label, n + 1]));

  function syncSetup() {
    for (const [id, key] of [["modes", "mode"], ["targets", "target"], ["levels", "level"]]) {
      $(id).querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.value === String(state[key]))));
    }
    $("level-option").hidden = state.mode !== "1p";
    FP.controlCards($("control-cards"), state.mode === "1p"
      ? [{ who: "You", how: HOW, keys: [["Space"], ["A"]] }]
      : [{ who: "Player 1", how: HOW, keys: [["A"]] }, { who: "Player 2", how: HOW, keys: [["L"]] }]);
    // The demo: in 1P the blue balloon is pumped by the chosen level, beside a cautious red one.
    state.demo = BP.newMatch(999);
    state.demo.time = BP.COUNTDOWN - 0.6;
    state.demoCpu = state.mode === "1p" ? [BP.newCpu("easy"), BP.newCpu(state.level)] : [BP.newCpu("hard"), BP.newCpu("medium")];
  }
  function setup() {
    state.phase = "idle";
    state.match = null;
    syncSetup();
    FP.screens.go("title");
  }

  // ---------- layout ----------
  /** Match a canvas's pixels to its box: chunky, about 200 across the long side. */
  function fit(canvas) {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return false;
    const px = Math.max(1, Math.round(Math.max(box.width, box.height) / 200));
    const w = Math.round(box.width / px);
    const h = Math.round(box.height / px);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return true;
  }
  function layoutPads() {
    const two = state.mode === "2p";
    const showKeys = FP.layout.current.size !== "phone";
    $("strip").classList.toggle("solo", !two);
    pads[1].hidden = !two;
    pads[0].setAttribute("aria-label", two ? "Player 1: hold to pump" : "Hold to pump");
    pads[1].setAttribute("aria-label", "Player 2: hold to pump");
    $("key-0").textContent = showKeys ? (two ? "A" : "SPACE") : "";
    $("key-1").textContent = showKeys && two ? "L" : "";
  }
  FP.layout.on(layoutPads);

  // ---------- a match ----------
  function say(text) {
    $("banner").textContent = text;
    $("live").textContent = text;
  }
  function board() {
    const m = state.match;
    names().forEach((n, i) => {
      $("name-" + i).textContent = n;
      const box = $("wins-" + i);
      if (box.children.length !== m.target) box.replaceChildren(...Array.from({ length: m.target }, () => Object.assign(document.createElement("span"), { className: "win" })));
      [...box.children].forEach((el, k) => el.classList.toggle("on", k < m.scores[i]));
      box.setAttribute("aria-label", m.scores[i] + " of " + m.target + " rounds");
    });
    $("clock").textContent = String(Math.ceil(m.clock));
    $("clock").classList.toggle("late", m.phase === "pump" && m.clock <= 3);
    pads.forEach((pad, i) => {
      pad.classList.toggle("held", m.phase === "pump" && holds.held(i));
      pad.classList.toggle("out", m.balloons[i].popped);
    });
  }
  function start() {
    state.match = BP.newMatch(state.target);
    state.cpu = BP.newCpu(state.level);
    state.phase = "play";
    state.count = 0;
    holds.release();
    FP.screens.go("play");
    layoutPads();
    board();
    say("Round 1");
  }
  const roundLine = (winner) => {
    if (winner === null) return "Nobody wins the round";
    if (state.mode === "1p") return winner === 0 ? "You win the round" : "The computer wins the round";
    return names()[winner] + " wins the round";
  };
  function sounds(events) {
    const n = names();
    for (const e of events) {
      if (e.type === "go") { say("PUMP!"); FunSound.tone(1319, { duration: 0.4, type: "square", volume: 0.08 }); }
      if (e.type === "creak") { // rubber squeak: higher the tighter it is, and quieter for the computer's balloon
        const f = 500 + e.strain * 900 + Math.random() * 120;
        FunSound.tone(f, { duration: 0.07, type: "sawtooth", volume: human(e.who) ? 0.07 : 0.03, slideTo: f * 1.25 });
      }
      if (e.type === "pop") {
        say(state.mode === "1p" ? (e.who === 0 ? "Your balloon burst!" : "The computer's balloon burst!") : n[e.who] + "'s balloon burst!");
        FunSound.noise({ duration: 0.22, freq: 1400, q: 0.5, volume: 0.6 });
      }
      if (e.type === "bell") FunSound.ding();
      if (e.type === "round") {
        const popped = state.match.balloons.some((b) => b.popped);
        // After a burst the banner says who burst; the score pips show who took the round.
        if (!popped) say(roundLine(e.winner));
        if (e.winner !== null && (state.mode === "2p" || e.winner === 0)) FP.sfx.right(); else FP.sfx.wrong();
      }
      if (e.type === "next") { say("Round " + e.round); state.count = 0; }
      if (e.type === "match") finish(e.winner);
    }
  }
  function finish(winner) {
    state.phase = "done";
    state.wait = 0;
    holds.release();
    const line = state.mode === "1p" ? (winner === 0 ? "You win!" : "The computer wins") : names()[winner] + " wins!";
    say(line);
    $("result").textContent = line;
    $("final-score").textContent = state.match.scores[0] + " – " + state.match.scores[1];
  }
  /** The puff of each pump stroke, and the countdown ticks. */
  function noises() {
    const m = state.match;
    if (m.phase === "countdown") {
      const n = Math.min(3, Math.floor(m.time) + 1);
      if (n !== state.count) { state.count = n; say(String(4 - n)); FunSound.tone(659, { duration: 0.15, type: "square", volume: 0.07 }); }
    }
    if (m.phase !== "pump" || FP.reducedMotion) return;
    m.balloons.forEach((b, i) => {
      if (!human(i) || !b.held || state.t - state.lastPuff[i] < 0.14) return;
      FunSound.noise({ duration: 0.07, freq: 700 + b.size * 6, q: 1.2, volume: 0.1 });
      state.lastPuff[i] = state.t;
    });
  }

  $("play").addEventListener("click", () => { FP.sfx.start(); start(); });
  $("again").addEventListener("click", () => { FP.sfx.start(); start(); });
  $("change").addEventListener("click", setup);

  FP.loop((dt) => {
    state.t += dt;
    if (FP.screens.current === "title" && state.demo && !FP.reducedMotion) {
      BP.step(state.demo, dt, state.demoCpu.map((mem, i) => BP.cpuHeld(state.demo, i, mem)));
    }
    const m = state.match;
    if (!m || state.phase === "idle") return;
    if (state.phase === "done") {
      state.wait += dt;
      if (state.wait > (FP.reducedMotion ? 0.8 : 1.6)) { state.phase = "idle"; FP.screens.go("over"); }
      return;
    }
    const held = [holds.held(0), state.mode === "2p" ? holds.held(1) : BP.cpuHeld(m, 1, state.cpu)];
    sounds(BP.step(m, dt, held));
    noises();
    board();
  }, () => {
    const extras = { t: state.t, still: FP.reducedMotion };
    if (FP.screens.current === "title" && state.demo && fit($("demo-scene"))) BPRender.paint($("demo-scene").getContext("2d"), state.demo, extras);
    if (FP.screens.current === "play" && state.match && fit($("scene"))) BPRender.paint($("scene").getContext("2d"), state.match, extras);
  }).start();

  // For automated play tests (see .claude/skills/free-play-game/patterns.md): read-only.
  window.__balloonPump = { snapshot: () => ({ phase: state.phase, mode: state.mode, held: [holds.held(0), holds.held(1)], match: state.match }) };

  FP.ready.then(() => {
    const pick = (key, allowed) => (allowed.includes(store.get(key, state[key])) ? store.get(key, state[key]) : state[key]);
    state.mode = pick("mode", ["1p", "2p"]);
    state.level = pick("level", LEVELS);
    state.target = pick("target", BP.WIN_CHOICES);
    setup();
  });
})();
