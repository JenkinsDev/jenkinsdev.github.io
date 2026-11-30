/*
 * Slot Cars tracks. Exposes window.SCTrack. No DOM.
 *
 * A track is a closed loop of pieces, like a toy track set:
 *   { straight: length, bridge?: true }     bridge = this piece passes over whatever it crosses
 *   { arc: radius, turn: degrees }          turn > 0 bends right, < 0 bends left
 * Screen coordinates: x right, y down, heading 0 = east, positive angles turn clockwise (the driver's right).
 * Units are metres on a toy scale; the cars are 3.4 long.
 *
 * build(def) walks the pieces, checks the loop closes, and returns the centre line plus one sampled
 * line per lane. Lane 0 runs to the right of the centre line, lane 1 to the left. Each lane has its own
 * length and curvature, so a lane on the inside of a bend is shorter and tighter there.
 *
 * To add a map: add a loop to DEFS (see eight()). build() throws if the pieces don't meet up. The tests
 * check that the lanes are the same length and the road only crosses itself at the bridge.
 */
(function () {
  "use strict";

  const STEP = 0.25; // distance between samples along the centre line
  const RAD = Math.PI / 180;

  const SPAN = 4; // half the length of a bridge deck
  const LEAVE = -45; // heading out of the crossing, in degrees

  /**
   * A figure-of-eight track from one loop. The road leaves the crossing, runs through `loop`
   * (bends adding up to 270° to the right) and comes back across itself on a bridge; the second
   * loop is the mirror image. Mirrored loops are what make the lanes fair: each lane is on the
   * inside of one loop and the outside of the other, and the two loops are the same shape.
   * The straights into and out of the crossing are worked out here so the loop closes.
   */
  function eight(def) {
    const end = walk(def.loop, 0, 0, LEAVE * RAD);
    const out = (end.y - end.x) * Math.SQRT1_2; // crossing to the first bend
    const back = (end.y + end.x) * Math.SQRT1_2; // last bend to the crossing
    if (out < SPAN || back < SPAN) throw new Error(`track "${def.id}": the loop comes back too close to the crossing`);
    const mirror = def.loop.map((p) => (p.arc === undefined ? p : { arc: p.arc, turn: -p.turn }));
    return {
      laneGap: 2.4, // between the two slots
      road: 6.4, // road width
      ...def,
      start: { x: -back * Math.SQRT1_2, y: back * Math.SQRT1_2, heading: LEAVE },
      pieces: [
        { straight: back + out }, ...def.loop,
        { straight: back - SPAN }, { straight: 2 * SPAN, bridge: true }, { straight: out - SPAN },
        ...mirror,
      ],
    };
  }

  // `line` is where the start line is, measured along the first straight (which passes under the bridge).
  const DEFS = [
    // Two 135° bends with a straight between them.
    { id: "figure-8", name: "Figure 8", line: 7, loop: [{ arc: 6, turn: 135 }, { straight: 11 }, { arc: 6, turn: 135 }] },
    // A long straight into a tight hairpin, back down, a kink left and a wide bend home.
    { id: "hairpin", name: "Hairpin", line: 21, loop: [{ arc: 4.5, turn: 180 }, { straight: 10 }, { arc: 7, turn: -45 }, { straight: 2 }, { arc: 7, turn: 135 }] },
    // The far side of each loop wiggles out and back: left, right, left.
    { id: "chicane", name: "Chicane", line: 7, loop: [{ arc: 5.5, turn: 135 }, { arc: 4.5, turn: -60 }, { arc: 4.5, turn: 120 }, { arc: 4.5, turn: -60 }, { arc: 5.5, turn: 135 }] },
  ].map(eight);

  /** Walk pieces from a pose. Calls visit(x, y, h, k, ds, piece) for each sample; returns the end pose. */
  function walk(pieces, x, y, h, visit) {
    for (const piece of pieces) {
      const isArc = piece.arc !== undefined;
      const k = isArc ? Math.sign(piece.turn) / piece.arc : 0;
      const length = isArc ? Math.abs(piece.turn) * RAD * piece.arc : piece.straight;
      const n = Math.max(1, Math.round(length / STEP));
      const ds = length / n;
      for (let i = 0; i < n; i++) {
        if (visit) visit(x, y, h, k, ds, piece);
        if (isArc) {
          // exact step along a circle, so long tracks don't drift
          const h2 = h + k * ds;
          x += (Math.sin(h2) - Math.sin(h)) / k;
          y -= (Math.cos(h2) - Math.cos(h)) / k;
          h = h2;
        } else {
          x += Math.cos(h) * ds;
          y += Math.sin(h) * ds;
        }
      }
    }
    return { x, y, h };
  }

  /** Evenly spaced centre samples: { x, y, h, k, ds, bridge }. Throws if the loop doesn't close. */
  function centreLine(def) {
    const out = [];
    const start = def.start.heading * RAD;
    const end = walk(def.pieces, def.start.x, def.start.y, start, (x, y, h, k, ds, piece) => out.push({ x, y, h, k, ds, bridge: !!piece.bridge }));
    const gap = Math.hypot(end.x - def.start.x, end.y - def.start.y);
    const turned = Math.abs(Math.sin((end.h - start) / 2));
    if (gap > 0.01 || turned > 0.001) throw new Error(`track "${def.id}" does not close (gap ${gap.toFixed(3)})`);
    return out;
  }

  /** One lane: samples offset sideways from the centre line, with their own distance and curvature. */
  function laneLine(centre, offset) {
    const pts = [];
    let s = 0;
    for (const c of centre) {
      const squeeze = 1 - c.k * offset; // < 1 on the inside of a bend
      pts.push({
        x: c.x - Math.sin(c.h) * offset,
        y: c.y + Math.cos(c.h) * offset,
        h: c.h, k: c.k / squeeze, s, ds: c.ds * squeeze, bridge: c.bridge,
      });
      s += c.ds * squeeze;
    }
    return { pts, length: s };
  }

  function build(def) {
    let centre = centreLine(def);
    // Rotate the samples so index 0 sits on the start line.
    const shift = Math.round((def.line || 0) / STEP);
    centre = centre.slice(shift).concat(centre.slice(0, shift));
    const lanes = [laneLine(centre, def.laneGap / 2), laneLine(centre, -def.laneGap / 2)];
    const pad = def.road / 2;
    const xs = centre.map((c) => c.x);
    const ys = centre.map((c) => c.y);
    return {
      id: def.id, name: def.name, road: def.road, laneGap: def.laneGap, centre, lanes,
      bounds: { x0: Math.min(...xs) - pad, y0: Math.min(...ys) - pad, x1: Math.max(...xs) + pad, y1: Math.max(...ys) + pad },
    };
  }

  /** Where a lane is at distance s (any number; it wraps): { x, y, h, k, bridge }. */
  function at(lane, s) {
    const pts = lane.pts;
    s = ((s % lane.length) + lane.length) % lane.length;
    let lo = 0;
    let hi = pts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (pts[mid].s <= s) lo = mid; else hi = mid - 1;
    }
    const a = pts[lo];
    const d = s - a.s;
    const h = a.h + a.k * d;
    // Straight-line step from the sample; samples are close enough that the error is under a pixel.
    return { x: a.x + Math.cos(a.h + a.k * d / 2) * d, y: a.y + Math.sin(a.h + a.k * d / 2) * d, h, k: a.k, bridge: a.bridge, index: lo };
  }

  const cache = new Map();
  /** A built track by id (built once). */
  function get(id) {
    const def = DEFS.find((d) => d.id === id) || DEFS[0];
    if (!cache.has(def.id)) cache.set(def.id, build(def));
    return cache.get(def.id);
  }

  window.SCTrack = { DEFS, STEP, eight, build, at, get, list: () => DEFS.map((d) => ({ id: d.id, name: d.name })) };
})();
