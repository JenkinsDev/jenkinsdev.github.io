/*
 * FP.holds: "is each player holding their button?" for games with a held control.
 *
 *   const holds = FP.holds({
 *     pads: [padEl0, padEl1],            // one touch pad per player (real <button>s)
 *     keys: () => [["a", " "], ["l"]],   // keys per player right now (lower case; " " is Space)
 *     active: () => state.phase === "play",  // presses outside this are ignored
 *   });
 *   holds.held(0)    true while player 1 has a finger on their pad or a key down
 *   holds.release()  forget every hold
 *
 * A hold is a set of pointer ids per pad, so two fingers at once work and a finger that slides
 * off a pad doesn't stick. Holds are dropped when the tab is hidden, the window loses focus or
 * the layout changes: without that a held control is still on when the player comes back.
 * Load after engine.js.
 */
(function () {
  "use strict";

  window.FP.holds = ({ pads, keys, active }) => {
    const touches = pads.map(() => new Set());
    const down = new Set();
    const release = () => { touches.forEach((t) => t.clear()); down.clear(); };

    pads.forEach((pad, i) => {
      pad.addEventListener("pointerdown", (e) => {
        if (!active()) return;
        e.preventDefault();
        touches[i].add(e.pointerId);
        try { pad.setPointerCapture(e.pointerId); } catch (_) { /* the hold still works */ }
      });
      const up = (e) => touches[i].delete(e.pointerId);
      pad.addEventListener("pointerup", up);
      pad.addEventListener("pointercancel", up);
      pad.addEventListener("contextmenu", (e) => e.preventDefault()); // a long press must not open a menu
    });

    const name = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
    document.addEventListener("keydown", (e) => {
      if (!active() || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = name(e);
      if (!keys().some((mine) => mine.includes(k))) return;
      e.preventDefault(); // Space must not scroll or press the focused button
      down.add(k);
    });
    document.addEventListener("keyup", (e) => down.delete(name(e)));
    document.addEventListener("visibilitychange", release);
    addEventListener("blur", release);
    window.FP.layout.on(release);

    return {
      held: (i) => touches[i].size > 0 || (keys()[i] || []).some((k) => down.has(k)),
      release,
    };
  };
})();
