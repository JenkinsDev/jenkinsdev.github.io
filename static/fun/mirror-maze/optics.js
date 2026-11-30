/*
 * Mirror Maze optics: where a laser beam goes in a room. Exposes window.MMOptics. No DOM.
 *
 * A room is 16 × 12 units with its origin at the top left:
 *   emitter  { x, y, a }            the laser; a = the direction it fires, in radians
 *   mirrors  [{ x, y }]             centre of each mirror; every mirror turns about its centre
 *   walls    [{ x, y, w, h }]       blocks that stop the beam
 *   target   { x, y }               centre of the thing to light
 * A mirror's angle is the direction of its face, so angles π apart are the same mirror.
 * Both faces reflect, and the beam leaves at the angle it arrived: angle in = angle out.
 */
(function () {
  "use strict";
  const Math = globalThis.Math;

  const W = 16;
  const H = 12;
  const MIRROR = 2.8; // length of a mirror
  const TARGET_R = 1; // radius of the target
  const MAX_BOUNCES = 8;
  const EPS = 1e-6;

  /** Wrap a mirror angle difference into (−π/2, π/2]. */
  function wrap(a) {
    a %= Math.PI;
    if (a > Math.PI / 2) a -= Math.PI;
    if (a <= -Math.PI / 2) a += Math.PI;
    return a;
  }
  /** Move mirror angle `a` towards `want` by at most `max`, the short way round. */
  function toward(a, want, max) {
    const d = wrap(want - a);
    return Math.abs(d) <= max ? a + d : a + Math.sign(d) * max;
  }

  /** Distance along the ray (o, d) to a box, or Infinity. Also used with t capped at 1 for a line segment. */
  function rayBox(ox, oy, dx, dy, b) {
    let t0 = EPS;
    let t1 = Infinity;
    for (const [o, d, lo, hi] of [[ox, dx, b.x, b.x + b.w], [oy, dy, b.y, b.y + b.h]]) {
      if (Math.abs(d) < 1e-12) { if (o < lo || o > hi) return Infinity; continue; }
      const a = (lo - o) / d;
      const c = (hi - o) / d;
      t0 = Math.max(t0, Math.min(a, c));
      t1 = Math.min(t1, Math.max(a, c));
    }
    return t0 <= t1 ? t0 : Infinity;
  }
  function rayCircle(ox, oy, dx, dy, c, r) {
    const fx = ox - c.x;
    const fy = oy - c.y;
    const b = fx * dx + fy * dy;
    const disc = b * b - (fx * fx + fy * fy - r * r);
    if (disc < 0) return Infinity;
    const t = -b - Math.sqrt(disc);
    return t > EPS ? t : Infinity;
  }
  function rayMirror(ox, oy, dx, dy, m, angle) {
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const cross = dx * uy - dy * ux;
    if (Math.abs(cross) < 1e-9) return Infinity; // edge on: the beam slips past
    const cx = m.x - ox;
    const cy = m.y - oy;
    const t = (cx * uy - cy * ux) / cross;
    const s = (cx * dy - cy * dx) / cross;
    return t > EPS && Math.abs(s) <= MIRROR / 2 ? t : Infinity;
  }
  /** Is the straight line from a to b stopped by any of these walls? */
  function blocked(a, b, walls) {
    return walls.some((w) => rayBox(a.x, a.y, b.x - a.x, b.y - a.y, w) <= 1);
  }

  /**
   * Follow the beam. Returns
   *   points  the corners of the beam's path, starting at the emitter
   *   hits    [{ mirror, x, y, dx, dy }] each mirror struck, in order, with the direction the beam arrived from
   *   lit     true if the beam ends on the target
   */
  function trace(room, angles) {
    let ox = room.emitter.x;
    let oy = room.emitter.y;
    let dx = Math.cos(room.emitter.a);
    let dy = Math.sin(room.emitter.a);
    let skip = -1;
    const points = [{ x: ox, y: oy }];
    const hits = [];
    for (let n = 0; n <= MAX_BOUNCES; n++) {
      // The room's own walls.
      let best = Math.min(dx > 0 ? (W - ox) / dx : dx < 0 ? -ox / dx : Infinity, dy > 0 ? (H - oy) / dy : dy < 0 ? -oy / dy : Infinity);
      let mirror = -1;
      let lit = false;
      for (const w of room.walls) best = Math.min(best, rayBox(ox, oy, dx, dy, w));
      const tt = rayCircle(ox, oy, dx, dy, room.target, TARGET_R);
      if (tt < best) { best = tt; lit = true; }
      room.mirrors.forEach((m, k) => {
        if (k === skip) return;
        const t = rayMirror(ox, oy, dx, dy, m, angles[k]);
        if (t < best) { best = t; mirror = k; lit = false; }
      });
      ox += dx * best;
      oy += dy * best;
      points.push({ x: ox, y: oy });
      if (mirror < 0) return { points, hits, lit };
      hits.push({ mirror, x: ox, y: oy, dx, dy });
      const nx = -Math.sin(angles[mirror]);
      const ny = Math.cos(angles[mirror]);
      const dot = dx * nx + dy * ny;
      dx -= 2 * dot * nx;
      dy -= 2 * dot * ny;
      skip = mirror;
    }
    return { points, hits, lit: false };
  }

  /** The mirror angle that sends a beam arriving along (dx, dy) at point p on to point q. */
  function aim(p, dx, dy, q) {
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const nx = (q.x - p.x) / len - dx;
    const ny = (q.y - p.y) / len - dy;
    return Math.atan2(ny, nx) + Math.PI / 2;
  }

  window.MMOptics = { W, H, MIRROR, TARGET_R, MAX_BOUNCES, wrap, toward, rayBox, blocked, trace, aim };
})();
