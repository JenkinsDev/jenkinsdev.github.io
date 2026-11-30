/*
 * Mirror Maze drawing. Exposes window.MMRender. No rules in here. Needs optics.js, scenery.js and robot.js.
 *
 *   MMRender.paint(ctx, match, i, { t, still, held, picked })   draw player i's room
 *       t = seconds (for flicker), still = no motion, held = mirrors being turned right now,
 *       picked = the mirror chosen with the keyboard, or -1
 *   MMRender.view(w, h)   { s, x, y, px }: pixels per room unit, the room's top-left corner in a
 *       w × h canvas, and the size of one drawn pixel
 *
 * Drawn on a small canvas that CSS scales up. The room is 4:3 and is centred in whatever box it is
 * given. The floor, walls, charging pad and laser housing come from scenery.js, which draws them
 * once per room; the beam, mirrors and robot are drawn here every frame.
 */
(function () {
  "use strict";
  const O = window.MMOptics;

  const COLORS = ["#ff3d3d", "#2c7bff"]; // player 1 red, player 2 blue, as in every FREE PLAY game
  const RGB = ["255,64,64", "56,136,255"];
  const CORE = ["#fff1ee", "#eef5ff"];
  const { view, disc, INK } = window.MMScenery;

  /** A straight run of square pixels from one point to another (canvas pixels). */
  function line(g, x0, y0, x1, y1, color, size = 1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    const half = Math.floor(size / 2);
    let err = dx - dy;
    g.fillStyle = color;
    for (let n = 0; n <= dx + dy; n++) {
      g.fillRect(x0 - half, y0 - half, size, size);
      if (x0 === x1 && y0 === y1) break;
      const e2 = err * 2;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 < dx) { err += dx; y0 += sy; }
    }
  }
  /** Dots round a circle, starting at the top and going clockwise. colorOf(n, count) picks each one's colour. */
  function dots(g, cx, cy, r, count, size, colorOf) {
    for (let n = 0; n < count; n++) {
      const a = -Math.PI / 2 + (n / count) * Math.PI * 2;
      const color = colorOf(n);
      if (!color) continue;
      g.fillStyle = color;
      g.fillRect(Math.round(cx + Math.cos(a) * r - size / 2), Math.round(cy + Math.sin(a) * r - size / 2), size, size);
    }
  }
  /** Light spilling from a point. */
  function pool(g, x, y, r, i, alpha) {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${RGB[i]},${alpha})`);
    grad.addColorStop(1, `rgba(${RGB[i]},0)`);
    g.globalCompositeOperation = "lighter";
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.globalCompositeOperation = "source-over";
  }

  // ---------- drawn every frame ----------
  function beam(g, v, room, side, i, extras) {
    const e = room.emitter;
    const pts = side.beam.points.map((q) => ({ x: v.x + q.x * v.s, y: v.y + q.y * v.s }));
    pts[0] = { x: v.x + (e.x + Math.cos(e.a) * 1.2) * v.s, y: v.y + (e.y + Math.sin(e.a) * 1.2) * v.s }; // it leaves from the muzzle
    const flick = extras.still ? 1 : 0.9 + 0.1 * Math.sin(extras.t * 40);
    g.save();
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    pts.forEach((q, n) => (n ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
    for (const [width, alpha] of [[v.px * 8, 0.09], [v.px * 5, 0.2], [v.px * 2.5, 0.55]]) {
      g.strokeStyle = `rgba(${RGB[i]},${alpha * flick})`;
      g.lineWidth = width;
      g.stroke();
    }
    g.restore();
    pool(g, pts[0].x, pts[0].y, v.s * 0.9, i, 0.5);
    for (let n = 1; n < pts.length; n++) pool(g, pts[n].x, pts[n].y, v.s * (n === pts.length - 1 ? 1.5 : 1), i, n === pts.length - 1 ? 0.6 * flick : 0.4);
    for (let n = 1; n < pts.length; n++) line(g, pts[n - 1].x, pts[n - 1].y, pts[n].x, pts[n].y, CORE[i], v.px);
    return pts;
  }
  /** Sparks where the beam stops on a wall. */
  function sparks(g, v, end, i, extras) {
    const p = v.px;
    const tick = extras.still ? 0 : Math.floor(extras.t * 18);
    g.fillStyle = "#ffffff";
    g.fillRect(Math.round(end.x) - p * 2, Math.round(end.y) - Math.floor(p / 2), p * 4, p);
    g.fillRect(Math.round(end.x) - Math.floor(p / 2), Math.round(end.y) - p * 2, p, p * 4);
    if (extras.still) return;
    for (let n = 0; n < 4; n++) {
      const a = ((tick * 7 + n * 5) % 16) * (Math.PI / 8);
      const far = v.s * (0.25 + ((tick + n * 3) % 4) * 0.12);
      g.fillStyle = n % 2 ? COLORS[i] : CORE[i];
      g.fillRect(Math.round(end.x + Math.cos(a) * far), Math.round(end.y + Math.sin(a) * far), p, p);
    }
  }
  /** Mirrors stand on a turntable: the ticks on its rim turn with the mirror. */
  function mirrors(g, v, room, side, i, extras) {
    const p = v.px;
    const half = (O.MIRROR / 2) * v.s;
    const base = v.s * 0.62;
    room.mirrors.forEach((m, k) => {
      const cx = v.x + m.x * v.s;
      const cy = v.y + m.y * v.s;
      const a = side.angles[k];
      const ux = Math.cos(a) * half;
      const uy = Math.sin(a) * half;
      const held = !!extras.held && extras.held.includes(k);
      disc(g, cx + p, cy + p * 2, base + p, "rgba(0,0,0,0.35)");
      disc(g, cx, cy, base + p, INK);
      disc(g, cx, cy, base, held ? "#3b4270" : "#2b3052");
      disc(g, cx, cy, base - p * 2, "#1c2040");
      for (let n = 0; n < 8; n++) { // ticks on the rim
        const t = a + (n * Math.PI) / 4;
        g.fillStyle = n % 4 === 0 ? "#c9d0f2" : "#4a5285";
        g.fillRect(Math.round(cx + Math.cos(t) * (base - p * 1.5) - p / 2), Math.round(cy + Math.sin(t) * (base - p * 1.5) - p / 2), p, p);
      }
      line(g, cx - ux + p, cy - uy + p * 2, cx + ux + p, cy + uy + p * 2, "rgba(0,0,0,0.35)", p * 3);
      line(g, cx - ux, cy - uy, cx + ux, cy + uy, INK, p * 3 + 2);
      line(g, cx - ux, cy - uy, cx + ux, cy + uy, "#8fa3cf", p * 3);
      line(g, cx - ux * 0.92, cy - uy * 0.92, cx + ux * 0.92, cy + uy * 0.92, "#f4f8ff", p);
      for (const end of [-1, 1]) { // end caps
        g.fillStyle = "#4a5285";
        g.fillRect(Math.round(cx + ux * end) - p * 2, Math.round(cy + uy * end) - p * 2, p * 4, p * 4);
        g.fillStyle = "#c9d0f2";
        g.fillRect(Math.round(cx + ux * end) - p, Math.round(cy + uy * end) - p, p * 2, p * 2);
      }
      g.fillStyle = INK; // the pivot
      g.fillRect(Math.round(cx) - p * 2, Math.round(cy) - p * 2, p * 4, p * 4);
      g.fillStyle = held ? COLORS[i] : "#e8f6ff";
      g.fillRect(Math.round(cx) - p, Math.round(cy) - p, p * 2, p * 2);
      if (held) dots(g, cx, cy, half + p * 3, Math.round(half * 1.6), p, () => COLORS[i]);
      else if (extras.picked === k) dots(g, cx, cy, half + p * 3, Math.round(half * 0.8), p, () => COLORS[i]);
    });
  }
  /** While a mirror is being turned, show the line the beam is measured from: angle in = angle out. */
  function normals(g, v, side, extras) {
    for (const hit of side.beam.hits) {
      if (!(extras.held && extras.held.includes(hit.mirror)) && extras.picked !== hit.mirror) continue;
      const nx = -Math.sin(side.angles[hit.mirror]);
      const ny = Math.cos(side.angles[hit.mirror]);
      g.fillStyle = "#e8f6ff";
      for (let d = -v.s * 1.6; d <= v.s * 1.6; d += v.px * 3) g.fillRect(Math.round(v.x + hit.x * v.s + nx * d), Math.round(v.y + hit.y * v.s + ny * d), v.px, v.px);
    }
  }

  function paint(g, match, i, extras = {}) {
    const w = g.canvas.width;
    const h = g.canvas.height;
    const v = view(w, h);
    const side = match.sides[i];
    const room = match.room;
    const o = { t: extras.t || 0, still: !!extras.still, held: extras.held, picked: extras.picked };
    const on = match.phase !== "countdown";
    const won = match.phase !== "play" && match.roundWinner === i;
    const full = side.charge / window.MM.CHARGE;
    const tx = v.x + room.target.x * v.s;
    const ty = v.y + room.target.y * v.s;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, w, h);
    g.drawImage(window.MMScenery.get(room, w, h), 0, 0);
    // The pad's rim fills as the robot charges.
    const rim = Math.max(16, Math.round(O.TARGET_R * v.s * 1.1));
    dots(g, tx, ty, O.TARGET_R * v.s - v.px, rim, v.px, (n) => (won || n < Math.round(full * rim) ? COLORS[i] : "#3b4270"));
    const e = room.emitter; // the lamp on the housing
    g.fillStyle = INK;
    g.fillRect(Math.round(v.x + e.x * v.s) - v.px * 2, Math.round(v.y + e.y * v.s) - v.px * 2, v.px * 4, v.px * 4);
    g.fillStyle = on ? COLORS[i] : "#3b4168";
    g.fillRect(Math.round(v.x + e.x * v.s) - v.px, Math.round(v.y + e.y * v.s) - v.px, v.px * 2, v.px * 2);
    g.save(); // light stays inside the room
    g.beginPath();
    g.rect(v.x, v.y, Math.round(O.W * v.s), Math.round(O.H * v.s));
    g.clip();
    const pts = on ? beam(g, v, room, side, i, o) : null;
    mirrors(g, v, room, side, i, o);
    if (pts) {
      for (let n = 1; n < pts.length - 1; n++) { // a glint where the beam meets each mirror
        g.fillStyle = "#ffffff";
        g.fillRect(Math.round(pts[n].x) - v.px, Math.round(pts[n].y) - v.px, v.px * 2, v.px * 2);
      }
      if (!side.beam.lit) sparks(g, v, pts[pts.length - 1], i, o);
      normals(g, v, side, o);
    }
    if (side.lit || won) pool(g, tx, ty, v.s * 1.9, i, won ? 0.45 : 0.3);
    g.restore();
    const q = Math.max(1, Math.round((v.s * O.TARGET_R * 2.3) / window.MMRobot.rows));
    window.MMRobot.draw(g, tx, ty - v.px, q, { color: COLORS[i], full, lit: side.lit, won, t: o.t, still: o.still });
  }

  window.MMRender = { COLORS, paint, view };
})();
