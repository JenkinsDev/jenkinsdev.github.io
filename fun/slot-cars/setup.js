/*
 * Slot Cars setup screen. Exposes window.SCSetup.
 *
 *   SCSetup.init(state, store)   build the choices; `state` is game.js's { mode, level, track, laps }
 *   SCSetup.sync()               show the current choices and restart the demo
 *   SCSetup.tick(dt), .paint()   run and draw the demo; game.js calls these from its loop on the title screen
 *
 * The demo is the chosen track with the real rules and painter. In 1P the blue car is the chosen
 * computer level, lapping at its real pace while the red car waits on the grid. In 2P both cars lap.
 */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const HOW = "Hold GO to speed up. Let go to brake.";
  const THUMB = [84, 52]; // backing pixels of a track card's picture
  let state, store, race, cpus, scene;

  function button(className, value) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = className;
    b.dataset.value = value;
    return b;
  }
  function span(className, text) {
    const s = document.createElement("span");
    s.className = className;
    if (text) s.textContent = text;
    return s;
  }

  /** One choice per button in `box`; picking one saves it under `key`. */
  function choices(box, key, parse = String) {
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b || parse(b.dataset.value) === state[key]) return;
      state[key] = parse(b.dataset.value);
      store.set(key, state[key]);
      FP.sfx.move();
      sync();
    });
  }

  /** The track's outline, drawn small: road, bridge deck and start line. */
  function thumb(track) {
    const cv = document.createElement("canvas");
    [cv.width, cv.height] = THUMB;
    const g = cv.getContext("2d");
    const view = SCRender.fit(track, ...THUMB);
    g.setTransform(...view.m);
    g.lineJoin = "round";
    const line = (keep, width, color) => {
      g.beginPath();
      let open = false;
      for (let i = 0; i <= track.centre.length; i++) {
        const p = track.centre[i % track.centre.length];
        if (!keep(p)) { open = false; continue; }
        if (open) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y);
        open = true;
      }
      g.lineWidth = width;
      g.strokeStyle = color;
      g.stroke();
    };
    line(() => true, track.road + 1.6, "#8f9ab3");
    line(() => true, track.road - 1.4, "#232733");
    line((p) => p.bridge, track.road + 1.6, "#e8f6ff");
    line((p) => p.bridge, track.road - 1.4, "#3d4354");
    return cv;
  }

  function init(gameState, gameStore) {
    state = gameState;
    store = gameStore;
    Object.keys(SC.LEVELS).forEach((id, n) => {
      const b = button("chip level", id);
      const pips = span("pips"); // one more lit for each step up
      pips.setAttribute("aria-hidden", "true");
      for (let i = 0; i < 4; i++) pips.append(span(i <= n ? "pip on" : "pip"));
      b.append(span("", SC.LEVELS[id].label), pips);
      $("levels").append(b);
    });
    for (const n of SC.LAP_CHOICES) $("laps").append(Object.assign(button("chip", n), { textContent: String(n) }));
    for (const t of SCTrack.list()) {
      const b = button("track-card", t.id);
      b.append(thumb(SCTrack.get(t.id)), span("track-name", t.name));
      $("tracks").append(b);
    }
    choices($("modes"), "mode");
    choices($("levels"), "level");
    choices($("laps"), "laps", Number);
    choices($("tracks"), "track");
  }

  function sync() {
    for (const [id, key] of [["modes", "mode"], ["levels", "level"], ["tracks", "track"], ["laps", "laps"]]) {
      $(id).querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.value === String(state[key]))));
    }
    $("level-option").hidden = state.mode !== "1p";
    FP.controlCards($("control-cards"), state.mode === "1p"
      ? [{ who: "You", how: HOW, keys: [["Space"], ["A"]] }]
      : [{ who: "Player 1", how: HOW, keys: [["A"]] }, { who: "Player 2", how: HOW, keys: [["L"]] }]);
    restart();
  }

  // ---------- the demo ----------
  function restart() {
    const track = SCTrack.get(state.track);
    const changed = !race || race.track !== track;
    race = SC.newRace(track, 999);
    race.phase = "race"; // no countdown
    race.clock = 2; // lights already out
    if (state.mode === "1p") cpus = [null, SC.newCpu(state.level)];
    else {
      cpus = [SC.newCpu("hard"), SC.newCpu("medium")];
      race.cars[0].dist = track.lanes[0].length * 0.4; // apart, so both are in view straight away
    }
    $("demo-name").textContent = track.name;
    if (changed) {
      scene = null;
      // Restart the fade so a new track doesn't just pop in.
      $("demo").classList.remove("swap");
      void $("demo").offsetWidth;
      $("demo").classList.add("swap");
    }
  }

  function tick(dt) {
    if (!race || FP.reducedMotion) return; // reduced motion: the cars wait on the grid
    SC.step(race, dt, cpus.map((mem, i) => (mem ? SC.cpuHeld(race, i, mem) : false)));
  }

  function paint() {
    const canvas = $("demo-scene");
    const box = canvas.getBoundingClientRect();
    if (!race || !box.width || !box.height) return;
    const px = Math.max(1, Math.round(Math.max(box.width, box.height) / 340)); // chunky, like the game
    const w = Math.round(box.width / px);
    const h = Math.round(box.height / px);
    if (!scene || scene.w !== w || scene.h !== h) {
      canvas.width = w;
      canvas.height = h;
      scene = SCRender.scene(race.track, w, h);
    }
    SCRender.paint(canvas.getContext("2d"), scene, race, { still: FP.reducedMotion });
  }

  window.SCSetup = { init, sync, tick, paint };
})();
