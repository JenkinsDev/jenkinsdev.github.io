/*
 * Slot Cars page: input, the game loop, sound and saving.
 * Rules are in rules.js (SC), tracks in track.js (SCTrack), drawing in render.js (SCRender),
 * the setup screen and its demo in setup.js (SCSetup).
 */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const store = FP.store("slot-cars");
  const canvas = $("scene");
  const ctx = canvas.getContext("2d");
  const pads = [$("pad-0"), $("pad-1")];
  const LEVELS = Object.keys(SC.LEVELS);
  const KEYS_1P = [" ", "ArrowUp", "a", "w"];
  const KEYS_2P = [["a"], ["l"]];

  const state = {
    mode: "1p", level: "medium", track: SCTrack.list()[0].id, laps: 5,
    phase: "idle", // idle → race → done (a short pause on the finish) → over screen
    race: null, scene: null, cpu: null, wait: 0,
    touches: [new Set(), new Set()], keys: new Set(),
    lit: 0, lastEngine: [0, 0], lastSkid: 0,
  };
  const names = () => (state.mode === "1p" ? ["You", "Computer"] : ["Player 1", "Player 2"]);
  const human = (i) => i === 0 || state.mode === "2p";

  FP.shell({ title: "Slot Cars" });

  // ---------- setup screen (setup.js) ----------
  SCSetup.init(state, store);

  function setup() {
    state.phase = "idle";
    state.race = null;
    SCSetup.sync();
    FP.screens.go("title");
  }

  // ---------- input: is each player holding GO? ----------
  function release() {
    state.touches.forEach((t) => t.clear());
    state.keys.clear();
  }
  const held = (i) => {
    if (state.touches[i].size) return true;
    const keys = state.mode === "1p" ? (i === 0 ? KEYS_1P : []) : KEYS_2P[i];
    return keys.some((k) => state.keys.has(k));
  };
  pads.forEach((pad, i) => {
    pad.addEventListener("pointerdown", (e) => {
      if (state.phase !== "race") return;
      e.preventDefault();
      state.touches[i].add(e.pointerId);
      try { pad.setPointerCapture(e.pointerId); } catch (_) { /* the hold still works */ }
    });
    const up = (e) => state.touches[i].delete(e.pointerId);
    pad.addEventListener("pointerup", up);
    pad.addEventListener("pointercancel", up);
    pad.addEventListener("contextmenu", (e) => e.preventDefault()); // a long press must not open a menu
  });
  const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
  document.addEventListener("keydown", (e) => {
    if (state.phase !== "race" || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = keyName(e);
    if (![...KEYS_1P, "l"].includes(k)) return;
    e.preventDefault(); // Space and the arrows must not scroll or press the focused button
    state.keys.add(k);
  });
  document.addEventListener("keyup", (e) => state.keys.delete(keyName(e)));
  // A finger or key held while the tab is hidden or the screen turns would otherwise stay "down".
  document.addEventListener("visibilitychange", release);
  addEventListener("blur", release);

  // ---------- layout ----------
  function resize() {
    const box = $("stage").getBoundingClientRect();
    if (!box.width || !box.height) return;
    // Chunky pixels: about 420 across the long side, whatever the screen.
    const px = Math.max(1, Math.round(Math.max(box.width, box.height) / 420));
    const w = Math.round(box.width / px);
    const h = Math.round(box.height / px);
    if (state.scene && canvas.width === w && canvas.height === h) return;
    canvas.width = w;
    canvas.height = h;
    state.scene = SCRender.scene(SCTrack.get(state.track), w, h);
  }
  new ResizeObserver(resize).observe($("stage"));
  FP.layout.on(() => { release(); resize(); layoutPads(); });

  function layoutPads() {
    const two = state.mode === "2p";
    const showKeys = FP.layout.current.size !== "phone";
    $("strip").classList.toggle("solo", !two);
    pads[1].hidden = !two;
    pads[0].setAttribute("aria-label", two ? "Player 1: hold to go" : "Hold to go");
    pads[1].setAttribute("aria-label", "Player 2: hold to go");
    $("key-0").textContent = showKeys ? (two ? "A" : "SPACE") : "";
    $("key-1").textContent = showKeys && two ? "L" : "";
  }

  // ---------- a race ----------
  function say(text) {
    $("banner").textContent = text;
    $("live").textContent = text;
  }
  function board() {
    const r = state.race;
    names().forEach((n, i) => {
      $("name-" + i).textContent = n;
      $("lap-" + i).textContent = String(Math.min(r.laps, r.cars[i].laps + 1));
      $("of-" + i).textContent = String(r.laps);
    });
    $("clock").textContent = r.clock.toFixed(1);
    pads.forEach((pad, i) => {
      pad.classList.toggle("held", state.phase === "race" && held(i));
      pad.classList.toggle("out", r.cars[i].state === "off");
    });
  }
  function start() {
    state.race = SC.newRace(SCTrack.get(state.track), state.laps);
    state.cpu = SC.newCpu(state.level);
    state.phase = "race";
    state.lit = 0;
    state.scene = null; // fresh tarmac: last race's tyre marks go
    release();
    FP.screens.go("play");
    canvas.setAttribute("aria-label", "Two slot cars racing on the " + SCTrack.get(state.track).name + " track");
    layoutPads();
    resize();
    board();
    say("Get ready");
  }
  function sounds(events) {
    const n = names();
    for (const e of events) {
      if (e.type === "go") { say("GO!"); FunSound.tone(1319, { duration: 0.5, type: "square", volume: 0.08 }); }
      if (e.type === "crash") {
        say(n[e.car] + " flew off!");
        FunSound.noise({ duration: 0.3, freq: 500, q: 0.6, volume: 0.5 });
        FunSound.boing();
      }
      if (e.type === "lap") {
        const left = state.race.laps - e.lap;
        if (human(e.car)) FunSound.tone(880, { duration: 0.12, type: "square", volume: 0.06 });
        if (left === 1) say(n[e.car] + ": final lap");
        else if (left > 1) say(n[e.car] + ": lap " + (e.lap + 1));
      }
      if (e.type === "finish") finish(e.car);
    }
  }
  function finish(winner) {
    const n = names();
    state.phase = "done";
    state.wait = 0;
    release();
    const youWon = winner === 0 && state.mode === "1p";
    const line = winner === null ? "A dead heat!" : youWon ? "You win!" : state.mode === "1p" ? "The computer wins" : n[winner] + " wins!";
    say(line);
    if (state.mode === "1p" && winner === 1) FP.sfx.wrong(); else FP.sfx.right();
    $("result").textContent = line;
    const best = state.race.cars.map((c, i) => n[i] + " " + (c.bestLap === null ? "no lap" : c.bestLap.toFixed(2) + " s"));
    $("times").textContent = "Race time " + state.race.clock.toFixed(1) + " s\nBest lap: " + best.join(", ");
  }
  function engineNoise(now) {
    if (FP.reducedMotion) return;
    state.race.cars.forEach((car, i) => {
      if (!human(i) || car.state !== "drive") return;
      if (car.throttle && now - state.lastEngine[i] > 0.09) {
        FunSound.tone(55 + car.v * 5 + i * 9, { duration: 0.08, type: "sawtooth", volume: 0.03 });
        state.lastEngine[i] = now;
      }
      if (car.slide > 0.3 && now - state.lastSkid > 0.11) {
        FunSound.noise({ duration: 0.09, freq: 2600, q: 4, volume: 0.12 });
        state.lastSkid = now;
      }
    });
  }

  $("play").addEventListener("click", () => { FP.sfx.start(); start(); });
  $("again").addEventListener("click", () => { FP.sfx.start(); start(); });
  $("change").addEventListener("click", setup);

  FP.loop((dt) => {
    const r = state.race;
    if (FP.screens.current === "title") SCSetup.tick(dt);
    if (!r || state.phase === "idle") return;
    if (state.phase === "done") {
      state.wait += dt;
      if (state.wait > (FP.reducedMotion ? 0.8 : 2)) { state.phase = "idle"; FP.screens.go("over"); }
      return;
    }
    const inputs = [held(0), state.mode === "2p" ? held(1) : SC.cpuHeld(r, 1, state.cpu)];
    sounds(SC.step(r, dt, inputs));
    if (r.phase === "countdown") {
      const lit = Math.min(3, Math.floor(r.time / (SC.COUNTDOWN / 3)) + 1);
      if (lit !== state.lit) { state.lit = lit; FunSound.tone(659, { duration: 0.15, type: "square", volume: 0.07 }); }
    }
    if (r.clock > 1.5 && $("banner").textContent === "GO!") say("");
    if (state.scene) r.cars.forEach((car) => SCRender.mark(state.scene, car, r));
    engineNoise(r.time);
    board();
  }, () => {
    if (FP.screens.current === "title") SCSetup.paint();
    if (!state.race || !state.scene || FP.screens.current !== "play") return;
    SCRender.paint(ctx, state.scene, state.race, { still: FP.reducedMotion });
  }).start();

  // For automated play tests (see .claude/skills/free-play-game/patterns.md): read-only.
  window.__slotCars = { snapshot: () => ({ phase: state.phase, mode: state.mode, held: [held(0), held(1)], race: state.race }) };

  FP.ready.then(() => {
    const pick = (key, allowed) => (allowed.includes(store.get(key, state[key])) ? store.get(key, state[key]) : state[key]);
    state.mode = pick("mode", ["1p", "2p"]);
    state.level = pick("level", LEVELS);
    state.laps = pick("laps", SC.LAP_CHOICES);
    state.track = pick("track", SCTrack.list().map((t) => t.id));
    setup();
  });
})();
