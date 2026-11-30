/*
 * Balloon Pump hub preview: the real rules and painter, with two computer players.
 * Registers FP_SCENES.balloons. The hub calls scene(ctx, ms) with a clock that restarts from 0.
 */
(function () {
  "use strict";
  const SIZE = [240, 150];
  const LOOP = 40000; // ms before the match starts again
  let match, mem, random, clock, last;

  function reset() {
    let seed = 11;
    random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    match = BP.newMatch(999, random);
    match.time = BP.COUNTDOWN; // no countdown before the first round
    mem = [BP.newCpu("hard"), BP.newCpu("medium")];
    clock = 0;
    last = -1;
  }

  function scene(g, ms) {
    const t = (ms % LOOP) / 1000;
    if (!match || t < last) reset();
    while (clock < t) {
      const dt = Math.min(1 / 60, t - clock);
      BP.step(match, dt, [BP.cpuHeld(match, 0, mem[0], random), BP.cpuHeld(match, 1, mem[1], random)], random);
      clock += dt;
    }
    last = t;
    BPRender.paint(g, match, { t });
  }
  scene.reset = reset;

  window.FP_SCENES = window.FP_SCENES || {};
  window.FP_SCENE_SIZES = window.FP_SCENE_SIZES || {};
  window.FP_SCENE_STILLS = window.FP_SCENE_STILLS || {};
  window.FP_SCENES.balloons = scene;
  window.FP_SCENE_SIZES.balloons = SIZE;
  window.FP_SCENE_STILLS.balloons = 3500;
})();
