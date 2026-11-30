/*
 * Mirror Maze scenery: the parts of a room that never change during a round. Exposes window.MMScenery.
 * Drawing only. Needs optics.js.
 *
 *   MMScenery.get(room, w, h)   a canvas with the floor, walls, charging pad and laser housing drawn
 *                               for a w × h canvas; built once per room and size, then kept
 *   MMScenery.view(w, h)        { s, x, y, px }: pixels per room unit, the room's top-left corner,
 *                               and the size of one drawn pixel
 *   MMScenery.disc(ctx, cx, cy, r, color)   a filled circle made of pixel rows
 */
(function () {
  "use strict";
  const O = window.MMOptics;

  const INK = "#07080f";
  const FRAME = 0.4; // thickness of the room's own walls, in room units
  const TILES = ["#12152a", "#141831", "#11142a", "#151933"];
  const baked = new WeakMap(); // room → { key, canvas }

  function view(w, h) {
    const s = Math.min(w / (O.W + FRAME * 2), h / (O.H + FRAME * 2));
    return { s, x: Math.round((w - O.W * s) / 2), y: Math.round((h - O.H * s) / 2), px: Math.max(1, Math.round(s / 12)) };
  }

  /** A filled circle made of pixel rows, so its edge stays crisp when scaled up. */
  function disc(g, cx, cy, r, color) {
    g.fillStyle = color;
    for (let y = Math.ceil(-r); y <= r; y++) {
      const half = Math.round(Math.sqrt(Math.max(0, r * r - y * y)));
      if (half > 0) g.fillRect(Math.round(cx) - half, Math.round(cy) + y, half * 2, 1);
    }
  }
  function floor(g, v) {
    const X = (u) => Math.round(v.x + u * v.s);
    const Y = (u) => Math.round(v.y + u * v.s);
    const p = v.px;
    const f = Math.max(2, Math.round(FRAME * v.s));
    const w = X(O.W) - X(0);
    const h = Y(O.H) - Y(0);
    g.fillStyle = INK; // the room's own walls, lit from the top left
    g.fillRect(X(0) - f - p, Y(0) - f - p, w + (f + p) * 2, h + (f + p) * 2);
    g.fillStyle = "#2b3052";
    g.fillRect(X(0) - f, Y(0) - f, w + f * 2, h + f * 2);
    g.fillStyle = "#4a5285";
    g.fillRect(X(0) - f, Y(0) - f, w + f * 2, p);
    g.fillRect(X(0) - f, Y(0) - f, p, h + f * 2);
    g.fillStyle = "#1a1d36";
    g.fillRect(X(0) - f, Y(O.H) + f - p, w + f * 2, p);
    g.fillRect(X(O.W) + f - p, Y(0) - f, p, h + f * 2);
    g.fillStyle = INK;
    g.fillRect(X(0) - p, Y(0) - p, w + p * 2, h + p * 2);
    for (let x = 0; x < O.W; x += 2) { // floor plates, two units square, each a slightly different steel
      for (let y = 0; y < O.H; y += 2) {
        g.fillStyle = TILES[(x * 7 + y * 13 + ((x * y) % 5)) % TILES.length];
        g.fillRect(X(x), Y(y), X(x + 2) - X(x), Y(y + 2) - Y(y));
        g.fillStyle = "#0a0b16"; // the gap between plates
        g.fillRect(X(x + 2) - 1, Y(y), 1, Y(y + 2) - Y(y));
        g.fillRect(X(x), Y(y + 2) - 1, X(x + 2) - X(x), 1);
        g.fillStyle = "#1f2444"; // a rivet in the corner
        g.fillRect(X(x) + p, Y(y) + p, p, p);
      }
    }
    g.fillStyle = "rgba(0,0,0,0.38)"; // the walls' shadow on the floor
    g.fillRect(X(0), Y(0), w, p * 2);
    g.fillRect(X(0), Y(0), p * 2, h);
  }
  function walls(g, v, room) {
    const p = v.px;
    for (const wall of room.walls) {
      const x = Math.round(v.x + wall.x * v.s);
      const y = Math.round(v.y + wall.y * v.s);
      const w = Math.round(wall.w * v.s);
      const h = Math.round(wall.h * v.s);
      g.fillStyle = "rgba(0,0,0,0.42)";
      g.fillRect(x + p * 2, y + p * 2, w, h);
      g.fillStyle = INK;
      g.fillRect(x - p, y - p, w + p * 2, h + p * 2);
      g.fillStyle = "#3b4270";
      g.fillRect(x, y, w, h);
      g.fillStyle = "#6670aa"; // top and left edges catch the light
      g.fillRect(x, y, w, p);
      g.fillRect(x, y, p, h);
      g.fillStyle = "#22264a";
      g.fillRect(x, y + h - p, w, p);
      g.fillRect(x + w - p, y, p, h);
      g.fillStyle = "#8891c9"; // a bolt at each end
      const tall = h > w;
      g.fillRect(x + (tall ? Math.floor(w / 2) - Math.floor(p / 2) : p * 2), y + (tall ? p * 2 : Math.floor(h / 2) - Math.floor(p / 2)), p, p);
      g.fillRect(x + (tall ? Math.floor(w / 2) - Math.floor(p / 2) : w - p * 3), y + (tall ? h - p * 3 : Math.floor(h / 2) - Math.floor(p / 2)), p, p);
    }
  }
  /** The pad the robot stands on. Its rim is the edge of what the beam has to hit. */
  function pad(g, v, room) {
    const cx = v.x + room.target.x * v.s;
    const cy = v.y + room.target.y * v.s;
    const r = O.TARGET_R * v.s;
    disc(g, cx, cy, r + v.px, INK);
    disc(g, cx, cy, r, "#1b1f3c");
    disc(g, cx, cy, r - v.px * 2, "#252b52");
    disc(g, cx, cy, r - v.px * 3, "#171a33");
  }
  /** The laser: a housing and a barrel pointing the way it fires. */
  function housing(g, v, room) {
    const e = room.emitter;
    const u = v.s;
    const box = (color, x0, y0, x1, y1) => { g.fillStyle = color; g.fillRect(x0 * u, y0 * u, (x1 - x0) * u, (y1 - y0) * u); };
    disc(g, v.x + e.x * u + v.px * 2, v.y + e.y * u + v.px * 2, u * 0.6, "rgba(0,0,0,0.4)");
    g.save();
    g.translate(Math.round(v.x + e.x * u), Math.round(v.y + e.y * u));
    g.rotate(e.a);
    box(INK, -0.7, -0.58, 0.62, 0.58);
    box(INK, 0.5, -0.32, 1.28, 0.32);
    box("#5a6296", -0.62, -0.5, 0.54, 0.5);
    box("#8891c9", -0.62, -0.5, 0.54, -0.32);
    box("#3b4168", -0.62, 0.32, 0.54, 0.5);
    box("#2b3052", -0.5, -0.2, -0.42, 0.2); // cooling slots
    box("#2b3052", -0.36, -0.2, -0.28, 0.2);
    box("#8891c9", 0.54, -0.24, 1.2, 0.24);
    box("#aab2dc", 0.54, -0.24, 1.2, -0.12);
    box("#3b4168", 0.74, -0.24, 0.86, 0.24);
    box("#c9d0f2", 1.08, -0.28, 1.2, 0.28);
    g.restore();
  }
  function get(room, w, h) {
    const key = w + "x" + h;
    const kept = baked.get(room);
    if (kept && kept.key === key) return kept.canvas;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d");
    g.imageSmoothingEnabled = false;
    const v = view(w, h);
    floor(g, v);
    walls(g, v, room);
    pad(g, v, room);
    housing(g, v, room);
    baked.set(room, { key, canvas });
    return canvas;
  }

  window.MMScenery = { get, view, disc, INK };
})();
