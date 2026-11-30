/*
 * Balloon Pump drawing. Exposes window.BPRender. No rules in here.
 *
 *   BPRender.paint(ctx, match, { t, still })   draw one frame; t = seconds, for the wobble and the pumps
 *
 * Everything is drawn in whole pixels on a small canvas that CSS scales up. Two balloons stand
 * side by side on a counter with a measuring pole between them; a tab on the pole marks the top
 * of each balloon, so it is plain which is bigger.
 */
(function () {
  "use strict";

  const COLORS = ["#ff3d3d", "#2c7bff"]; // player 1 red, player 2 blue, as in every FREE PLAY game
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, f) => { const x = hex(a), y = hex(b); return "rgb(" + x.map((v, i) => Math.round(v + (y[i] - v) * f)).join(",") + ")"; };

  /**
   * A filled ellipse made of pixel rows, so the edge stays crisp when scaled up.
   * taper > 0 narrows the lower half towards the bottom, which is what makes it a balloon.
   */
  function ellipse(g, cx, cy, rx, ry, color, taper = 0) {
    g.fillStyle = color;
    for (let y = Math.ceil(-ry); y <= ry; y++) {
      const f = y / ry;
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - f * f)) * (f > 0 ? 1 - taper * f * f : 1));
      if (half > 0) g.fillRect(Math.round(cx) - half, Math.round(cy) + y, half * 2, 1);
    }
  }

  function layout(w, h) {
    const floor = Math.round(h * 0.84); // top of the counter
    const top = Math.round(h * 0.05);
    const room = floor - top - Math.round(h * 0.07); // tallest a balloon can stand
    // A balloon of size 100 fills the room or its half of the width, whichever is smaller.
    const unit = Math.min(room / 2, w * 0.25) / 100; // drawn 0.88 as wide as tall, so this leaves a gap at the edge
    return { w, h, floor, top, unit, px: Math.max(1, Math.round(h / 110)), cols: [Math.round(w * 0.265), Math.round(w * 0.735)], pole: Math.round(w / 2) };
  }

  function backdrop(g, v) {
    g.fillStyle = "#1a1438";
    g.fillRect(0, 0, v.w, v.h);
    g.fillStyle = "#211a47"; // tent stripes
    const stripe = Math.max(6, Math.round(v.w / 14));
    for (let x = 0; x < v.w; x += stripe * 2) g.fillRect(x, 0, stripe, v.floor);
    // Bunting along the top: a string of small flags.
    const flag = Math.max(5, Math.round(v.w / 22));
    const hues = ["#ffd23f", "#ff3da0", "#4fd18b", "#00e5ff"];
    g.fillStyle = "#0e0b22";
    g.fillRect(0, v.px * 2, v.w, v.px);
    for (let x = Math.round(flag / 2), n = 0; x < v.w; x += Math.round(flag * 1.6), n++) {
      g.fillStyle = hues[n % hues.length];
      for (let row = 0; row < flag; row += v.px) g.fillRect(x + Math.round(row / 2), v.px * 3 + row, Math.max(1, flag - row), v.px);
    }
    g.fillStyle = "#5a4027"; // counter top
    g.fillRect(0, v.floor, v.w, v.px * 2);
    g.fillStyle = "#3b2a1c";
    g.fillRect(0, v.floor + v.px * 2, v.w, v.h - v.floor);
    g.fillStyle = "#2d2015"; // gaps between the planks
    const plank = Math.max(10, Math.round(v.w / 9));
    for (let x = plank; x < v.w; x += plank) g.fillRect(x, v.floor + v.px * 2, v.px, v.h - v.floor);
  }

  function pole(g, v, match) {
    g.fillStyle = "#0e0b22";
    g.fillRect(v.pole - v.px, v.top, v.px * 2, v.floor - v.top);
    g.fillStyle = "#6f6a94";
    for (let s = 10; s <= 100; s += 10) { // a tick for every 10 of size
      const y = Math.round(v.floor - v.px * 7 - s * v.unit * 2);
      if (y > v.top) g.fillRect(v.pole - v.px * (s % 50 ? 2 : 4), y, v.px * (s % 50 ? 4 : 8), v.px);
    }
    match.balloons.forEach((b, i) => {
      if (b.popped) return;
      const y = Math.round(v.floor - v.px * 7 - Math.max(v.px * 4, b.size * v.unit) * 2);
      const side = i ? 1 : -1;
      g.fillStyle = COLORS[i];
      g.fillRect(v.pole + side * v.px - (side < 0 ? v.px * 5 : 0), y - v.px, v.px * 5, v.px * 3);
      g.fillStyle = "rgba(255,255,255,0.16)"; // a faint line across to the balloon
      const from = Math.min(v.cols[i], v.pole + side * v.px * 6);
      g.fillRect(from, y, Math.abs(v.cols[i] - v.pole) - v.px * 6, 1);
    });
  }

  /** A floor pump beside the balloon: the handle rises and falls while it is being pumped. */
  function pump(g, v, i, held, t) {
    const p = v.px;
    const side = i ? 1 : -1; // pumps stand on the outside
    const x = v.cols[i] + side * Math.round(v.w * 0.19);
    const up = held ? Math.round((Math.sin(t * 20) * 0.5 + 0.5) * p * 5) : p * 5; // handle height
    g.fillStyle = "#0e0b22"; // hose along the counter to the nozzle
    g.fillRect(Math.min(x, v.cols[i]), v.floor - p * 2, Math.abs(x - v.cols[i]), p);
    g.fillRect(v.cols[i] - p * 2, v.floor - p * 6, p * 4, p * 6); // nozzle block
    g.fillStyle = "#8a86ad";
    g.fillRect(v.cols[i] - p, v.floor - p * 5, p * 2, p * 4);
    g.fillStyle = "#cfcbe8"; // rod and handle
    g.fillRect(x - Math.floor(p / 2), v.floor - p * 12 - up, p, p * 4 + up);
    g.fillStyle = COLORS[i];
    g.fillRect(x - p * 4, v.floor - p * 13 - up, p * 8, p * 2);
    g.fillStyle = "#0e0b22"; // barrel and foot
    g.fillRect(x - p * 2, v.floor - p * 11, p * 4, p * 11);
    g.fillRect(x - p * 5, v.floor - p, p * 10, p);
    g.fillStyle = "#6f6a94";
    g.fillRect(x - p, v.floor - p * 10, p * 2, p * 9);
  }

  function balloon(g, v, match, i, extras) {
    const b = match.balloons[i];
    const x = v.cols[i];
    const p = v.px;
    const base = v.floor - p * 7; // just above the nozzle
    const strain = window.BP.strain(match, i);
    const r = Math.max(p * 4, b.size * v.unit);
    // The tighter the skin, the more it trembles, and every creak makes it shudder.
    const tight = window.BP.tight(strain);
    const still = extras.still;
    const wob = still ? 0 : Math.sin(extras.t * (16 + tight * 22) + i * 2) * tight * tight * 0.035 + b.jolt * 0.07;
    const shake = still ? 0 : Math.round(Math.sin(extras.t * 90 + i) * b.jolt * p * 1.5);
    const rx = r * (0.88 + wob);
    const ry = r * (1 - wob * 0.7);
    const cx = x + shake;
    const cy = base - ry;
    // Stretched rubber goes pale and thin: the colour washes out and the light patch spreads.
    const skin = mix(COLORS[i], "#ffffff", 0.08 + tight * 0.42);
    const dark = mix(COLORS[i], "#000000", 0.45 - tight * 0.15);
    ellipse(g, cx + p, cy + p, rx, ry, "rgba(0,0,0,0.3)", 0.22);
    ellipse(g, cx, cy, rx, ry, dark, 0.22);
    ellipse(g, cx, cy, Math.max(1, rx - p), Math.max(1, ry - p), skin, 0.22);
    ellipse(g, cx + rx * 0.3, cy + ry * 0.2, Math.max(1, rx * 0.5), Math.max(1, ry * 0.55), mix(skin, "#000000", 0.16), 0.22); // shaded side
    const glow = 0.22 + tight * 0.16;
    ellipse(g, cx - rx * 0.34, cy - ry * 0.4, Math.max(1, rx * glow), Math.max(1, ry * glow * 0.75), "#ffffff");
    g.fillStyle = dark; // knot
    g.fillRect(x - p, base - p, p * 2, p);
    g.fillRect(x - p * 2, base, p * 4, p);
  }

  /** A burst balloon: scraps fly out, then a rag hangs on the pump. */
  function burst(g, v, match, i, extras) {
    const x = v.cols[i];
    const p = v.px;
    const base = v.floor - p * 7;
    const age = match.phase === "result" ? match.time : 9;
    g.fillStyle = COLORS[i];
    if (age < 0.6 && !extras.still) {
      const r = match.burst * v.unit;
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2 + i;
        const d = r * (0.4 + age * 2.4) * (0.7 + (k % 3) * 0.2);
        g.fillRect(Math.round(x + Math.cos(a) * d), Math.round(base - r + Math.sin(a) * d + age * age * v.h * 0.5), p * 2, p * 2);
      }
    }
    g.fillRect(x - p, base - p, p * 2, p * 2);
    g.fillRect(x + p, base, p * 2, p);
  }

  function paint(g, match, extras = {}) {
    const v = layout(g.canvas.width, g.canvas.height);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    backdrop(g, v);
    pole(g, v, match);
    match.balloons.forEach((b, i) => {
      pump(g, v, i, b.held && match.phase === "pump", extras.t || 0);
      if (b.popped) burst(g, v, match, i, extras); else balloon(g, v, match, i, extras);
    });
  }

  window.BPRender = { COLORS, paint, layout };
})();
