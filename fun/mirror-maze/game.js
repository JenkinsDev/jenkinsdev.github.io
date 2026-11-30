/*
 * Mirror Maze page: setup, the game loop, sound and saving.
 * Rules are in rules.js (MM), drawing in render.js (MMRender), dragging and keys in input.js (MMInput).
 */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const store = FP.store("mirror-maze");
  const canvases = [$("room-0"), $("room-1")];
  const LEVELS = Object.keys(MM.LEVELS);
  const DRAG = "Drag a mirror to turn it.";
  const WASD = { prev: ["a"], next: ["d"], left: ["w"], right: ["s"] };
  const ARROWS = { prev: ["ArrowLeft"], next: ["ArrowRight"], left: ["ArrowUp"], right: ["ArrowDown"] };
  const BOTH = Object.fromEntries(Object.keys(WASD).map((k) => [k, [...WASD[k], ...ARROWS[k]]]));

  const state = {
    mode: "1p", level: "medium", target: 3,
    phase: "idle", // idle → play → done (a short pause on the last round) → over screen
    match: null, cpu: null, wait: 0, t: 0,
    demo: null, demoCpu: null,
    lastTick: 0, turned: [0, 0],
  };
  const names = () => (state.mode === "1p" ? ["You", "Computer"] : ["Player 1", "Player 2"]);
  const human = (i) => i === 0 || state.mode === "2p";

  FP.shell({ title: "Mirror Maze" });
  const input = MMInput({
    canvases,
    match: () => (state.phase === "play" ? state.match : null),
    human,
    keys: () => (state.mode === "1p" ? [BOTH, null] : [WASD, ARROWS]),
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
  chips("targets", "target", MM.WIN_CHOICES.map((n) => [n, String(n)]), Number);
  chips("levels", "level", LEVELS.map((l, n) => [l, MM.LEVELS[l].label, n + 1]));

  function controlCards() {
    const keyed = FP.layout.current.size !== "phone"; // phones have no keys to explain
    const how = (keys) => (keyed ? DRAG + " Keys: " + keys : DRAG);
    FP.controlCards($("control-cards"), state.mode === "1p"
      ? [{ who: "You", how: how("A and D pick a mirror, W and S turn it. The arrow keys work too."), keys: [["A", "D", "W", "S"]] }]
      : [{ who: "Player 1", how: how("A and D pick a mirror, W and S turn it."), keys: [["A", "D", "W", "S"]] },
        { who: "Player 2", how: how("left and right pick a mirror, up and down turn it."), keys: [["←", "→", "↑", "↓"]] }]);
  }
  function syncSetup() {
    for (const [id, key] of [["modes", "mode"], ["targets", "target"], ["levels", "level"]]) {
      $(id).querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.value === String(state[key]))));
    }
    $("level-option").hidden = state.mode !== "1p";
    controlCards();
    // The demo: the chosen computer level working through rooms (Medium when two people are playing).
    const level = state.mode === "1p" ? state.level : "medium";
    state.demo = MM.newMatch(999, Math.random, (round, random) => MMRooms.make(MM.plan(1 + ((round - 1) % 4)), random));
    state.demo.time = MM.COUNTDOWN - 0.6;
    state.demoCpu = [MM.newCpu(level), MM.newCpu("easy")];
  }
  function setup() {
    state.phase = "idle";
    state.match = null;
    syncSetup();
    FP.screens.go("title");
  }

  // ---------- layout ----------
  /** Match a canvas's pixels to its box: chunky, about 380 across the long side. */
  function fit(canvas) {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return false;
    const px = Math.max(1, Math.round(Math.max(box.width, box.height) / 380));
    const w = Math.round(box.width / px);
    const h = Math.round(box.height / px);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return true;
  }
  FP.layout.on(() => { if (FP.screens.current === "title") controlCards(); });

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
    $("clock").classList.toggle("late", m.phase === "play" && m.clock <= 10);
  }
  function start() {
    state.match = MM.newMatch(state.target);
    state.cpu = MM.newCpu(state.level);
    state.phase = "play";
    input.release();
    $("rooms").classList.toggle("solo", state.mode === "1p");
    canvases[0].setAttribute("aria-label", (state.mode === "1p" ? "Your" : "Player 1's") + " room: a laser, mirrors and a robot");
    canvases[1].setAttribute("aria-label", (state.mode === "1p" ? "The computer's" : "Player 2's") + " room: a laser, mirrors and a robot");
    FP.screens.go("play");
    board();
    say("Round 1");
  }
  const roundLine = (winner) => {
    if (winner === null) return "Nobody wins the round";
    if (state.mode === "1p") return winner === 0 ? "You win the round" : "The computer wins the round";
    return names()[winner] + " wins the round";
  };
  function sounds(events) {
    for (const e of events) {
      if (e.type === "go") { say("Lasers on"); FunSound.tone(1319, { duration: 0.4, type: "square", volume: 0.08 }); }
      if (e.type === "lit") FunSound.tone(human(e.who) ? 880 : 587, { duration: 0.18, type: "triangle", volume: human(e.who) ? 0.12 : 0.05, slideTo: human(e.who) ? 1760 : 880 });
      if (e.type === "timeout") say("Out of time");
      if (e.type === "round") {
        if (e.winner !== null || state.match.clock > 0) say(roundLine(e.winner));
        if (e.winner !== null && (state.mode === "2p" || e.winner === 0)) FP.sfx.right(); else FP.sfx.wrong();
      }
      if (e.type === "next") { say("Round " + e.round); input.release(); }
      if (e.type === "match") finish(e.winner);
    }
  }
  function finish(winner) {
    state.phase = "done";
    state.wait = 0;
    input.release();
    const line = state.mode === "1p" ? (winner === 0 ? "You win!" : "The computer wins") : names()[winner] + " wins!";
    say(line);
    $("result").textContent = line;
    $("final-score").textContent = state.match.scores[0] + " – " + state.match.scores[1];
  }
  /** A soft click as a player's mirrors turn. */
  function clicks() {
    const m = state.match;
    if (m.phase !== "play" || FP.reducedMotion) return;
    m.sides.forEach((s, i) => {
      const sum = s.angles.reduce((a, b) => a + b, 0);
      if (!human(i) || Math.abs(sum - state.turned[i]) < 0.12) return;
      state.turned[i] = sum;
      if (state.t - state.lastTick < 0.07) return;
      state.lastTick = state.t;
      FunSound.tone(1500 + i * 300, { duration: 0.02, type: "square", volume: 0.03 });
    });
  }

  $("play").addEventListener("click", () => { FP.sfx.start(); start(); });
  $("again").addEventListener("click", () => { FP.sfx.start(); start(); });
  $("change").addEventListener("click", setup);

  FP.loop((dt) => {
    state.t += dt;
    if (FP.screens.current === "title" && state.demo && !FP.reducedMotion) {
      state.demoCpu.forEach((mem, i) => MM.cpuPlay(state.demo, i, mem, dt));
      MM.step(state.demo, dt);
    }
    const m = state.match;
    if (!m || state.phase === "idle") return;
    if (state.phase === "done") {
      state.wait += dt;
      if (state.wait > (FP.reducedMotion ? 0.8 : 1.6)) { state.phase = "idle"; FP.screens.go("over"); }
      return;
    }
    input.update(dt);
    if (state.mode === "1p") MM.cpuPlay(m, 1, state.cpu, dt);
    sounds(MM.step(m, dt));
    clicks();
    board();
  }, () => {
    const extras = { t: state.t, still: FP.reducedMotion };
    if (FP.screens.current === "title" && state.demo && fit($("demo-scene"))) MMRender.paint($("demo-scene").getContext("2d"), state.demo, 0, extras);
    if (FP.screens.current !== "play" || !state.match) return;
    canvases.forEach((canvas, i) => {
      if (fit(canvas)) MMRender.paint(canvas.getContext("2d"), state.match, i, { ...extras, held: input.held(i), picked: human(i) ? input.picked(i) : -1 });
    });
  }).start();

  // For automated play tests (see .claude/skills/free-play-game/patterns.md): read-only.
  window.__mirrorMaze = { snapshot: () => ({ phase: state.phase, mode: state.mode, held: [input.held(0), input.held(1)], picked: [input.picked(0), input.picked(1)], match: state.match }) };

  FP.ready.then(() => {
    const pick = (key, allowed) => (allowed.includes(store.get(key, state[key])) ? store.get(key, state[key]) : state[key]);
    state.mode = pick("mode", ["1p", "2p"]);
    state.level = pick("level", LEVELS);
    state.target = pick("target", MM.WIN_CHOICES);
    setup();
  });
})();
