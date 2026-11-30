/*
 * Mirror Maze hub preview: the real rules and painter, with the Hard computer working through rooms.
 * Registers FP_SCENES.mirrors. The hub calls scene(ctx, ms) with a clock that restarts from 0.
 */
(function () {
  "use strict";
  const SIZE = [200, 150];
  const LOOP = 40000; // ms before it starts again
  let match, mem, random, clock, last;

  function reset() {
    let seed = 23;
    random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    // Two and three bounce rooms: enough going on to read at this size.
    match = MM.newMatch(999, random, (round, r) => MMRooms.make({ mirrors: 2 + (round % 2), decoys: 0 }, r));
    match.time = MM.COUNTDOWN; // no wait before the first room
    mem = [MM.newCpu("hard"), MM.newCpu("easy")];
    clock = 0;
    last = -1;
  }

  function scene(g, ms) {
    const t = (ms % LOOP) / 1000;
    if (!match || t < last) reset();
    while (clock < t) {
      const dt = Math.min(1 / 60, t - clock);
      mem.forEach((m, i) => MM.cpuPlay(match, i, m, dt, random));
      MM.step(match, dt, random);
      clock += dt;
    }
    last = t;
    MMRender.paint(g, match, 0, { t });
  }
  scene.reset = reset;

  window.FP_SCENES = window.FP_SCENES || {};
  window.FP_SCENE_SIZES = window.FP_SCENE_SIZES || {};
  window.FP_SCENE_STILLS = window.FP_SCENE_STILLS || {};
  window.FP_SCENES.mirrors = scene;
  window.FP_SCENE_SIZES.mirrors = SIZE;
  window.FP_SCENE_STILLS.mirrors = 4200;
})();
