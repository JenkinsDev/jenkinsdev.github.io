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
 * To add a map: add a def to DEFS. build() throws if the pieces don't meet up. Lanes should be the same
 * length (the tests check); a track with unequal lanes needs a lane swap or it favours one player.
 */
(function () {
  "use strict";

  const STEP = 0.25; // distance between samples along the centre line
  const RAD = Math.PI / 180;

  // The figure 8: two straights crossing at right angles, each loop closed by two 135° bends
  // with a short straight between them. One straight bridges over the other.
  const R = 6; // bend radius
  const M = 11; // far straight of each loop
  const HALF = Math.SQRT2 * (M / 2 + R * Math.SQRT1_2); // crossing to the start of a bend
  const SPAN = 4; // half the length of the bridge deck

  const DEFS = [
    {
      id: "figure-8",
      name: "Figure 8",
      laneGap: 2.4, // between the two slots
      road: 6.4, // road width
      start: { x: -HALF * Math.SQRT1_2, y: HALF * Math.SQRT1_2, heading: -45 },
      line: 7, // where the start line is, measured along the first piece
      pieces: [
        { straight: 2 * HALF },
        { arc: R, turn: 135 },
        { straight: M },
        { arc: R, turn: 135 },
        { straight: HALF - SPAN },
        { straight: 2 * SPAN, bridge: true },
        { straight: HALF - SPAN },
        { arc: R, turn: -135 },
        { straight: M },
        { arc: R, turn: -135 },
      ],
    },
  ];

  /** Walk the pieces and return evenly spaced centre samples: { x, y, h, k, bridge }. */
  function centreLine(def) {
    const out = [];
    let x = def.start.x;
    let y = def.start.y;
    let h = def.start.heading * RAD;
    for (const piece of def.pieces) {
      const isArc = piece.arc !== undefined;
      const k = isArc ? Math.sign(piece.turn) / piece.arc : 0;
      const length = isArc ? Math.abs(piece.turn) * RAD * piece.arc : piece.straight;
      const n = Math.max(1, Math.round(length / STEP));
      const ds = length / n;
      for (let i = 0; i < n; i++) {
        out.push({ x, y, h, k, ds, bridge: !!piece.bridge });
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
    const gap = Math.hypot(x - def.start.x, y - def.start.y);
    const turned = Math.abs(Math.sin((h - def.start.heading * RAD) / 2));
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

  window.SCTrack = { DEFS, STEP, build, at, get, list: () => DEFS.map((d) => ({ id: d.id, name: d.name })) };
})();
