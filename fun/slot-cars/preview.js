/*
 * Slot Cars hub preview: the real track, rules and painter, with two computer drivers.
 * Registers FP_SCENES.slots. The hub calls scene(ctx, ms) with a clock that restarts from 0.
 */
(function () {
  "use strict";
  const SIZE = [240, 150];
  const LOOP = 40000; // ms before the race starts again
  let race, mem, random, clock, last, baked;

  function reset() {
    let seed = 43;
    random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    race = SC.newRace(SCTrack.get("figure-8"), 99);
    race.phase = "race"; // no countdown in a preview
    race.clock = 2; // lights already out
    // Start the cars apart, mid-lap, so the first frame already looks like a race.
    race.cars[0].dist = 30;
    race.cars[1].dist = 22;
    mem = [SC.newCpu("hard"), SC.newCpu("medium")];
    clock = 0;
    last = -1;
    baked = null; // new tarmac, no tyre marks
  }

  function scene(g, ms) {
    const t = (ms % LOOP) / 1000;
    if (!race || t < last) reset();
    const w = g.canvas.width;
    const h = g.canvas.height;
    if (!baked || baked.w !== w || baked.h !== h) baked = SCRender.scene(race.track, w, h);
    while (clock < t) {
      const dt = Math.min(1 / 60, t - clock);
      SC.step(race, dt, [SC.cpuHeld(race, 0, mem[0], random), SC.cpuHeld(race, 1, mem[1], random)]);
      race.cars.forEach((car) => SCRender.mark(baked, car, race));
      clock += dt;
    }
    last = t;
    SCRender.paint(g, baked, race);
  }
  scene.reset = reset;

  window.FP_SCENES = window.FP_SCENES || {};
  window.FP_SCENE_SIZES = window.FP_SCENE_SIZES || {};
  window.FP_SCENE_STILLS = window.FP_SCENE_STILLS || {};
  window.FP_SCENES.slots = scene;
  window.FP_SCENE_SIZES.slots = SIZE;
  window.FP_SCENE_STILLS.slots = 1500;
})();
