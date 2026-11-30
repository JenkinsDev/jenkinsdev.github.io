/*
 * Slot Cars drawing. Exposes window.SCRender. No rules in here.
 *
 *   const scene = SCRender.scene(track, w, h)   bake the track for a w×h canvas (rotated a quarter turn when h > w)
 *   SCRender.paint(ctx, scene, race, { still })  draw one frame
 *   SCRender.mark(scene, car, race)             leave tyre marks where a car is sliding
 *
 * The track is baked once into two layers: `base` (grass, trees, road) and `deck` (the bridge).
 * Each frame draws base, the cars under the bridge, deck, then the cars on it.
 */
(function () {
  "use strict";

  const COLORS = ["#ff3d3d", "#2c7bff"]; // player 1 red, player 2 blue, as in every FREE PLAY game
  const CAR_LEN = 3.4;
  const MARGIN = 1.6; // world units of grass kept around the track

  // Top-down car, nose to the right. k tyre, s spoiler, b body, w roof, g glass, B bonnet stripe, l lamp.
  const CAR = [
    "..kkk.....kkk...",
    ".sbbbbbbbbbbbb..",
    "ssbbbwggbbbbbbl.",
    "ssbbwwggbBBBbbbl",
    "ssbbwwggbBBBbbbb",
    "ssbbwwggbBBBbbbl",
    "ssbbbwggbbbbbbl.",
    ".sbbbbbbbbbbbb..",
    "..kkk.....kkk...",
  ];
  const shade = (hex, f) => "#" + [1, 3, 5].map((i) => Math.round(Math.min(255, parseInt(hex.slice(i, i + 2), 16) * f)).toString(16).padStart(2, "0")).join("");
  const sprites = COLORS.map((c) => {
    const pal = { k: "#0c0d12", s: shade(c, 0.55), b: c, w: "#f4f1e6", g: "#16233f", B: shade(c, 1.35), l: "#ffe38a" };
    const cv = document.createElement("canvas");
    cv.width = CAR[0].length;
    cv.height = CAR.length;
    const g = cv.getContext("2d");
    CAR.forEach((row, y) => [...row].forEach((ch, x) => { if (pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); } }));
    return cv;
  });

  const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  /** Fit the track into w×h. Tall canvases get the track turned a quarter turn. */
  function fit(track, w, h) {
    const b = track.bounds;
    const bw = b.x1 - b.x0 + MARGIN * 2;
    const bh = b.y1 - b.y0 + MARGIN * 2;
    const turned = h > w;
    const scale = turned ? Math.min(w / bh, h / bw) : Math.min(w / bw, h / bh);
    const cx = (b.x0 + b.x1) / 2;
    const cy = (b.y0 + b.y1) / 2;
    // screen = matrix × world
    const m = turned ? [0, scale, -scale, 0, w / 2 + scale * cy, h / 2 - scale * cx] : [scale, 0, 0, scale, w / 2 - scale * cx, h / 2 - scale * cy];
    return { scale, turned, m, rot: turned ? Math.PI / 2 : 0 };
  }
  const toScreen = (view, x, y) => ({ x: view.m[0] * x + view.m[2] * y + view.m[4], y: view.m[1] * x + view.m[3] * y + view.m[5] });

  /** Add to the current path every run of points that passes `keep`. */
  function trace(g, pts, keep) {
    const n = pts.length;
    let open = false;
    for (let i = 0; i <= n; i++) {
      const p = pts[i % n];
      if (keep(p)) {
        if (open) g.lineTo(p.x, p.y); else { g.moveTo(p.x, p.y); open = true; }
        // carry one point past the end of the run so joins meet
      } else if (open) { g.lineTo(p.x, p.y); open = false; }
    }
  }
  function stroke(g, pts, keep, width, color, dash) {
    g.beginPath();
    trace(g, pts, keep);
    g.lineWidth = width;
    g.strokeStyle = color;
    g.setLineDash(dash || []);
    g.stroke();
    g.setLineDash([]);
  }

  function layer(w, h) {
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");
    g.imageSmoothingEnabled = false;
    return [cv, g];
  }

  function grass(g, view, w, h, track) {
    g.fillStyle = "#17452b";
    g.fillRect(0, 0, w, h);
    // Mown stripes in world space, so they turn with the track.
    g.save();
    g.setTransform(...view.m);
    g.fillStyle = "#1b4f31";
    const b = track.bounds;
    for (let x = Math.floor(b.x0 / 6) * 6 - 12; x < b.x1 + 12; x += 6) g.fillRect(x, b.y0 - 40, 3, b.y1 - b.y0 + 80);
    g.restore();
    // Speckle, one screen pixel at a time.
    const r = rng(7);
    for (let i = 0; i < (w * h) / 60; i++) {
      g.fillStyle = r() < 0.5 ? "#226039" : "#123a23";
      g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1, 1);
    }
  }

  function trees(g, view, track, keepClear) {
    const r = rng(99);
    const b = track.bounds;
    const clear = track.road / 2 + 2.4;
    const size = Math.max(3, Math.round(view.scale * 1.3));
    for (let i = 0; i < 46; i++) {
      const x = b.x0 - 1 + r() * (b.x1 - b.x0 + 2);
      const y = b.y0 - 1 + r() * (b.y1 - b.y0 + 2);
      if (track.centre.some((c) => Math.hypot(c.x - x, c.y - y) < clear)) continue;
      if (keepClear.some((k) => Math.hypot(k.x - x, k.y - y) < 4)) continue;
      const p = toScreen(view, x, y);
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      g.fillStyle = "rgba(0,0,0,0.3)";
      g.fillRect(px - size + 2, py - size + 3, size * 2, size * 2 - 1);
      g.fillStyle = "#0f3a22";
      g.fillRect(px - size, py - size + 1, size * 2, size * 2 - 2);
      g.fillRect(px - size + 1, py - size, size * 2 - 2, size * 2);
      g.fillStyle = "#2a7a45";
      g.fillRect(px - size + 1, py - size + 1, size, size);
      g.fillStyle = "#47a35f";
      g.fillRect(px - size + 2, py - size + 2, Math.max(1, size - 2), Math.max(1, size - 2));
    }
  }

  function road(g, track, keep, deck) {
    const c = track.centre;
    const bend = (p) => keep(p) && p.k !== 0;
    g.lineCap = "butt";
    g.lineJoin = "round";
    if (deck) stroke(g, c, keep, track.road + 1.5, "#9aa4b8"); // bridge walls
    else {
      stroke(g, c, bend, track.road + 1.5, "#f1ede2"); // kerbs on the bends: white with red blocks
      stroke(g, c, bend, track.road + 1.5, "#e0453a", [1.2, 1.2]);
    }
    stroke(g, c, keep, track.road + 0.45, "#d5dbe8");
    stroke(g, c, keep, track.road, deck ? "#3a3f4d" : "#2b2f3a");
    track.lanes.forEach((lane, i) => {
      stroke(g, lane.pts, keep, 0.55, shade(COLORS[i], 0.5)); // each slot carries its player's colour
      stroke(g, lane.pts, keep, 0.16, "#0b0c11");
    });
  }

  function startLine(g, track) {
    const s = track.centre[0];
    g.save();
    g.translate(s.x, s.y);
    g.rotate(s.h);
    const half = track.road / 2;
    const cell = track.road / 8;
    for (let row = 0; row < 8; row++) for (let col = 0; col < 2; col++) {
      g.fillStyle = (row + col) % 2 ? "#f4f1e6" : "#0c0d12";
      g.fillRect(col * cell - cell, -half + row * cell, cell + 0.02, cell + 0.02);
    }
    g.restore();
  }

  /** Where the start lights stand: beside the road at the line. */
  function lightPost(track) {
    const s = track.centre[0];
    const d = track.road / 2 + 2.2;
    return { x: s.x - Math.sin(s.h) * d, y: s.y + Math.cos(s.h) * d };
  }

  function scene(track, w, h) {
    const view = fit(track, w, h);
    const [base, g] = layer(w, h);
    const post = lightPost(track);
    grass(g, view, w, h, track);
    trees(g, view, track, [post]);
    g.setTransform(...view.m);
    road(g, track, () => true, false);
    startLine(g, track);
    // The bridge's shadow falls on the road beneath it.
    g.translate(0.5, 0.6);
    stroke(g, track.centre, (p) => p.bridge, track.road + 2.2, "rgba(0,0,0,0.35)");
    const [deck, d] = layer(w, h);
    d.setTransform(...view.m);
    road(d, track, (p) => p.bridge, true);
    return { track, w, h, view, base, deck, post, markCtx: [g, d] };
  }

  /** Is any part of this car on the bridge? */
  const onDeck = (track, car) => {
    const lane = track.lanes[car.lane];
    return [-2, 0, 2].some((d) => window.SCTrack.at(lane, car.dist + d).bridge);
  };

  function mark(sc, car, race) {
    if (car.state !== "drive" || car.slide < 0.2) return;
    const p = window.SCTrack.at(race.track.lanes[car.lane], car.dist - 1.2);
    const g = sc.markCtx[onDeck(race.track, car) ? 1 : 0];
    g.setTransform(...sc.view.m);
    g.fillStyle = "rgba(8,8,12,0.28)";
    for (const side of [-0.75, 0.75]) g.fillRect(p.x - Math.sin(p.h) * side - 0.15, p.y + Math.cos(p.h) * side - 0.15, 0.3, 0.3);
  }

  function drawCar(g, sc, i, x, y, heading) {
    const p = toScreen(sc.view, x, y);
    const len = CAR_LEN * sc.view.scale;
    const wide = (len * CAR.length) / CAR[0].length;
    g.save();
    g.translate(Math.round(p.x), Math.round(p.y));
    g.rotate(heading + sc.view.rot);
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.fillRect(-len / 2 + 1, -wide / 2 + 2, len, wide);
    g.drawImage(sprites[i], -len / 2, -wide / 2, len, wide);
    g.restore();
  }

  function lights(g, sc, race) {
    const p = toScreen(sc.view, sc.post.x, sc.post.y);
    const u = Math.max(2, Math.round(sc.view.scale * 0.55)); // one lamp
    const x = Math.round(p.x - u * 2.5);
    const y = Math.round(p.y - u);
    g.fillStyle = "#0c0d12";
    g.fillRect(x - 1, y - 1, u * 5 + 2, u * 2 + 2);
    const go = race.phase !== "countdown";
    const lit = go ? 3 : Math.min(3, Math.floor(race.time / (window.SC.COUNTDOWN / 3)) + 1);
    for (let k = 0; k < 3; k++) {
      const on = go ? race.clock < 1.2 : k < lit;
      g.fillStyle = on ? (go ? "#37e27d" : "#ff3d3d") : "#2a2d38";
      g.fillRect(x + u * 0.5 + k * u * 1.5, y + u * 0.5, u, u);
    }
  }

  function paint(g, sc, race, extras = {}) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    g.drawImage(sc.base, 0, 0);
    const pose = race.cars.map((car, i) => {
      if (car.state === "off") return { i, off: true, x: car.off.x, y: car.off.y, h: car.off.h, deck: true };
      const p = window.SCTrack.at(race.track.lanes[car.lane], car.dist);
      // A sliding car swings its tail out.
      const swing = extras.still ? 0 : car.side * Math.sqrt(car.slide) * 0.7;
      return { i, x: p.x, y: p.y, h: p.h + swing, deck: onDeck(race.track, car) };
    });
    pose.filter((c) => !c.deck).forEach((c) => drawCar(g, sc, c.i, c.x, c.y, c.h));
    g.drawImage(sc.deck, 0, 0);
    pose.filter((c) => c.deck).forEach((c) => drawCar(g, sc, c.i, c.x, c.y, c.h));
    lights(g, sc, race);
  }

  window.SCRender = { COLORS, scene, paint, mark, fit, toScreen };
})();
