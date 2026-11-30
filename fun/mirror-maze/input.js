/*
 * Mirror Maze input: turning mirrors with a finger, the mouse or the keyboard. Exposes window.MMInput.
 * Needs engine.js (FP), rules.js (MM) and render.js (MMRender).
 *
 *   const input = MMInput({
 *     canvases: [canvas0, canvas1],     // one room each
 *     match: () => state.match,         // the match being played, or null
 *     human: (i) => true,               // is room i played by a person?
 *     keys: () => [{ prev, next, left, right }, …],   // lists of key names per player (lower case)
 *   });
 *   input.update(dt)   apply the keys that are held
 *   input.held(i)      mirrors in room i with a finger on them
 *   input.picked(i)    the mirror chosen with the keyboard, or -1 if the keyboard has not been used
 *   input.release()    let go of everything
 *
 * Dragging works like a dial: press on or near a mirror and move round its centre, and the mirror
 * turns by the same amount. Further out is finer. Each finger holds one mirror, so two mirrors can
 * be turned at once.
 */
(function () {
  "use strict";
  const GRAB = 2.4; // a press this close to a mirror's centre takes hold of it (room units)
  const DEAD = 0.3; // closer than this to the centre there is no direction to read
  const SLOW = 0.5; // keyboard turning speed for the first moments of a press, radians per second
  const FAST = 2.4; // and after that
  const RAMP = 0.3; // seconds before a held key speeds up

  window.MMInput = ({ canvases, match, human, keys }) => {
    const drags = new Map(); // pointer id → { i, k, last, total, base, round }
    const down = new Set();
    const picked = [-1, -1];
    const heldFor = [0, 0];
    const release = () => { drags.clear(); down.clear(); };
    const live = () => { const m = match(); return m && m.phase === "play" ? m : null; };

    function point(canvas, e) {
      const box = canvas.getBoundingClientRect();
      const v = window.MMRender.view(box.width, box.height);
      return { x: (e.clientX - box.left - v.x) / v.s, y: (e.clientY - box.top - v.y) / v.s };
    }
    function move(canvas, e) {
      const d = drags.get(e.pointerId);
      if (!d) return;
      const m = live();
      if (!m || m.round !== d.round) { drags.delete(e.pointerId); return; }
      const p = point(canvas, e);
      const c = m.room.mirrors[d.k];
      if (Math.hypot(p.x - c.x, p.y - c.y) < DEAD) { d.last = null; return; }
      const a = Math.atan2(p.y - c.y, p.x - c.x);
      if (d.last !== null) {
        d.total += Math.atan2(Math.sin(a - d.last), Math.cos(a - d.last));
        window.MM.turn(m, d.i, d.k, d.base + d.total);
      }
      d.last = a;
    }

    canvases.forEach((canvas, i) => {
      canvas.addEventListener("pointerdown", (e) => {
        const m = live();
        if (!m || !human(i)) return;
        e.preventDefault();
        const p = point(canvas, e);
        const taken = [...drags.values()].filter((d) => d.i === i).map((d) => d.k);
        let k = -1;
        let best = GRAB;
        m.room.mirrors.forEach((c, n) => {
          const far = Math.hypot(p.x - c.x, p.y - c.y);
          if (far < best && !taken.includes(n)) { best = far; k = n; }
        });
        if (k < 0) return;
        drags.set(e.pointerId, { i, k, last: null, total: 0, base: m.sides[i].angles[k], round: m.round });
        try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* the drag still works */ }
        move(canvas, e);
      });
      canvas.addEventListener("pointermove", (e) => move(canvas, e));
      const up = (e) => drags.delete(e.pointerId);
      canvas.addEventListener("pointerup", up);
      canvas.addEventListener("pointercancel", up);
      canvas.addEventListener("contextmenu", (e) => e.preventDefault()); // a long press must not open a menu
    });

    const name = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
    document.addEventListener("keydown", (e) => {
      const m = live();
      if (!m || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = name(e);
      keys().forEach((map, i) => {
        if (!map || !human(i)) return;
        const count = m.room.mirrors.length;
        const step = map.prev.includes(k) ? -1 : map.next.includes(k) ? 1 : 0;
        if (!step && !map.left.includes(k) && !map.right.includes(k)) return;
        e.preventDefault(); // arrows must not scroll and Space must not press a button
        if (picked[i] < 0) picked[i] = 0;
        else if (step && !e.repeat) picked[i] = (picked[i] % count + step + count) % count;
        if (!step) down.add(k);
      });
    });
    document.addEventListener("keyup", (e) => down.delete(name(e)));
    document.addEventListener("visibilitychange", release);
    addEventListener("blur", release);
    window.FP.layout.on(release);

    return {
      release,
      held: (i) => [...drags.values()].filter((d) => d.i === i).map((d) => d.k),
      picked: (i) => { const m = match(); return picked[i] < 0 || !m ? -1 : picked[i] % m.room.mirrors.length; },
      update(dt) {
        const m = live();
        if (!m) return;
        keys().forEach((map, i) => {
          if (!map || !human(i)) return;
          const dir = (map.right.some((k) => down.has(k)) ? 1 : 0) - (map.left.some((k) => down.has(k)) ? 1 : 0);
          if (!dir) { heldFor[i] = 0; return; }
          heldFor[i] += dt;
          const k = picked[i] % m.room.mirrors.length;
          window.MM.turn(m, i, k, m.sides[i].want[k] + dir * (heldFor[i] < RAMP ? SLOW : FAST) * dt);
        });
      },
    };
  };
})();
