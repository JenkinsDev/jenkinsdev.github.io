/*
 * Mirror Maze rooms: builds a room that can be solved. Exposes window.MMRooms. No DOM.
 * Needs optics.js (MMOptics).
 *
 *   MMRooms.make({ mirrors: 2, decoys: 1 }, random) → room
 *
 * A room is built around a path: laser → mirror → … → mirror → target. Walls are then put across
 * every straight line that would skip a mirror, so the room needs as many bounces as it was asked
 * for. Decoy mirrors are extra ones that are not on the path. The room carries its answer:
 *   path   the mirrors the beam must strike, in order
 *   solve  the angle of each mirror in one solution (decoys keep their starting angle)
 *   start  the angle each mirror starts at
 */
(function () {
  "use strict";
  const Math = globalThis.Math;
  const O = window.MMOptics;

  const EDGE = 1.9; // mirrors and the target keep this far from the room's walls
  const APART = 3.6; // least distance between two mirrors, or a mirror and the target
  const LEG = [3.6, 7.5]; // length of each leg of the path
  const BEND = [(60 * Math.PI) / 180, (150 * Math.PI) / 180]; // how far the beam turns at a mirror
  const CLEAR = 1.75; // nothing that turns may sit this close to a leg it is not part of
  const WALL = 0.6; // thickness of a wall
  const WALL_GAP = O.MIRROR / 2 + 0.35; // walls stay this far from a mirror's centre

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  /** Distance from point p to the segment a–b. */
  function toSegment(p, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
  }
  /** Distance from point p to a box (0 inside it). */
  const toBox = (p, b) => Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.y - p.y, 0, p.y - b.y - b.h));
  const grow = (b, m) => ({ x: b.x - m, y: b.y - m, w: b.w + m * 2, h: b.h + m * 2 });
  /** Angle the beam turns through at `at`, coming from `from` and leaving for `to`. */
  function bend(from, at, to) {
    const a = Math.atan2(at.y - from.y, at.x - from.x);
    const b = Math.atan2(to.y - at.y, to.x - at.x);
    return Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
  }

  /** Lay out the path: nodes[0] is the laser, the last is the target, the rest are mirrors. */
  function path(count, random) {
    const nodes = [{ x: 0.9, y: 2.5 + random() * (O.H - 5) }];
    for (let i = 1; i <= count + 1; i++) {
      let placed = null;
      for (let tries = 0; tries < 80 && !placed; tries++) {
        const p = { x: EDGE + random() * (O.W - EDGE * 2), y: EDGE + random() * (O.H - EDGE * 2) };
        const prev = nodes[i - 1];
        const len = dist(p, prev);
        if (len < LEG[0] || len > LEG[1]) continue;
        if (nodes.some((n) => dist(n, p) < APART)) continue;
        if (i > 1) {
          const turn = bend(nodes[i - 2], prev, p);
          if (turn < BEND[0] || turn > BEND[1]) continue;
        }
        // The new leg must stay clear of earlier nodes, and earlier legs clear of the new node.
        if (nodes.slice(0, i - 1).some((n) => toSegment(n, prev, p) < CLEAR)) continue;
        if (nodes.slice(0, i - 1).some((n, k) => toSegment(p, n, nodes[k + 1]) < CLEAR)) continue;
        placed = p;
      }
      if (!placed) return null;
      nodes.push(placed);
    }
    return nodes;
  }

  /** Can a beam leaving anywhere on mirror `a` reach anywhere on `b` in a straight line? */
  function sees(a, b, reach, walls) {
    const len = dist(a, b) || 1;
    const px = -(b.y - a.y) / len;
    const py = (b.x - a.x) / len;
    for (const s of [-1, 0, 1]) {
      for (const e of [-1, 0, 1]) {
        const from = { x: a.x + px * s * (O.MIRROR / 2) * 0.85, y: a.y + py * s * (O.MIRROR / 2) * 0.85 };
        const to = { x: b.x + px * e * reach, y: b.y + py * e * reach };
        if (!O.blocked(from, to, walls)) return true;
      }
    }
    return false;
  }

  /** Put a wall across the line from a to b without touching the path. Returns the wall or null. */
  function wallBetween(a, b, reach, nodes, walls, random) {
    const upright = Math.abs(b.x - a.x) > Math.abs(b.y - a.y); // a wall across a mostly sideways line stands upright
    for (let tries = 0; tries < 40; tries++) {
      const t = 0.3 + random() * 0.4;
      const len = 3.4 + random() * 1.6;
      const slide = (random() - 0.5) * 1.2;
      const cx = a.x + (b.x - a.x) * t + (upright ? 0 : slide);
      const cy = a.y + (b.y - a.y) * t + (upright ? slide : 0);
      const wall = upright ? { x: cx - WALL / 2, y: cy - len / 2, w: WALL, h: len } : { x: cx - len / 2, y: cy - WALL / 2, w: len, h: WALL };
      if (wall.x < 0.3 || wall.y < 0.3 || wall.x + wall.w > O.W - 0.3 || wall.y + wall.h > O.H - 0.3) continue;
      const fat = grow(wall, 0.75);
      if (nodes.some((n, k) => k < nodes.length - 1 && O.blocked(n, nodes[k + 1], [fat]))) continue;
      if (nodes.some((n, k) => toBox(n, wall) < (k === nodes.length - 1 ? O.TARGET_R + 0.4 : WALL_GAP))) continue;
      if (walls.some((w) => toBox({ x: cx, y: cy }, grow(w, 0.6)) === 0)) continue;
      if (sees(a, b, reach, [...walls, wall])) continue;
      return wall;
    }
    return null;
  }

  function attempt(plan, random) {
    const nodes = path(plan.mirrors, random);
    if (!nodes) return null;
    const last = nodes.length - 1;
    const walls = [];
    // Block every line that would skip a mirror: mirror i straight to anything past mirror i + 1.
    for (let i = 1; i < last; i++) {
      for (let j = i + 2; j <= last; j++) {
        const reach = j === last ? O.TARGET_R : (O.MIRROR / 2) * 0.85;
        if (!sees(nodes[i], nodes[j], reach, walls)) continue;
        const wall = wallBetween(nodes[i], nodes[j], reach, nodes, walls, random);
        if (!wall) return null;
        walls.push(wall);
      }
    }
    const mirrors = nodes.slice(1, last).map((n) => ({ x: n.x, y: n.y, onPath: true }));
    for (let d = 0; d < plan.decoys; d++) {
      let placed = null;
      for (let tries = 0; tries < 80 && !placed; tries++) {
        const p = { x: EDGE + random() * (O.W - EDGE * 2), y: EDGE + random() * (O.H - EDGE * 2) };
        if (nodes.some((n) => dist(n, p) < APART) || mirrors.some((m) => dist(m, p) < APART)) continue;
        if (nodes.some((n, k) => k < last && toSegment(p, n, nodes[k + 1]) < CLEAR)) continue;
        if (walls.some((w) => toBox(p, w) < WALL_GAP)) continue;
        placed = p;
      }
      if (!placed) return null;
      mirrors.push({ x: placed.x, y: placed.y, onPath: false });
    }
    return { nodes, walls, mirrors };
  }

  /** Flip a layout left-to-right and/or top-to-bottom, so the laser is not always on the left. */
  function flip(layout, fx, fy) {
    const pt = (p) => { if (fx) p.x = O.W - p.x; if (fy) p.y = O.H - p.y; };
    layout.nodes.forEach(pt);
    layout.mirrors.forEach(pt);
    for (const w of layout.walls) { if (fx) w.x = O.W - w.x - w.w; if (fy) w.y = O.H - w.y - w.h; }
  }

  function finish(layout, random) {
    const { nodes, walls } = layout;
    const last = nodes.length - 1;
    const order = layout.mirrors.slice().sort((a, b) => a.x - b.x || a.y - b.y); // left to right, for the keyboard
    const mirrors = order.map((m) => ({ x: m.x, y: m.y }));
    const at = (n) => order.findIndex((m) => m.x === n.x && m.y === n.y);
    const route = nodes.slice(1, last).map(at);
    const emitter = { x: nodes[0].x, y: nodes[0].y, a: Math.atan2(nodes[1].y - nodes[0].y, nodes[1].x - nodes[0].x) };
    const start = mirrors.map(() => random() * Math.PI);
    const solve = start.slice();
    route.forEach((k, i) => {
      const from = nodes[i];
      const here = nodes[i + 1];
      const len = dist(from, here);
      solve[k] = O.aim(here, (here.x - from.x) / len, (here.y - from.y) / len, nodes[i + 2]);
      // Start well away from the answer.
      while (Math.abs(O.wrap(start[k] - solve[k])) < 0.45) start[k] = random() * Math.PI;
    });
    const room = { emitter, mirrors, walls, target: { x: nodes[last].x, y: nodes[last].y }, path: route, solve, start };
    const answer = O.trace(room, solve);
    if (!answer.lit || answer.hits.map((h) => h.mirror).join() !== route.join()) return null;
    return O.trace(room, start).lit ? null : room;
  }

  /** Build a room needing `plan.mirrors` bounces, with `plan.decoys` extra mirrors. */
  function make(plan, random = Math.random) {
    for (let tries = 0; tries < 2000; tries++) {
      const layout = attempt(plan, random);
      if (!layout) continue;
      flip(layout, random() < 0.5, random() < 0.5);
      const room = finish(layout, random);
      if (room) return room;
    }
    throw new Error("could not build a room for " + JSON.stringify(plan));
  }

  window.MMRooms = { make, EDGE, APART, LEG, BEND };
})();
