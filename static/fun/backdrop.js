// FREE PLAY hub backdrop: an arcade carpet behind the game cards.
//
// The carpet is an endless grid of cells. What a cell holds comes from a hash of (seed, cell), so the
// pattern never repeats (there is no tile, so no seam), never reshuffles between loads, and is the same
// whichever part of it is drawn. Everything above "On the page" is DOM-free; tests/free-play/backdrop.test.mjs
// runs it in Node.
(function () {
  "use strict";
  const SEED = 1987;
  const CELL = 24; // carpet pixels per cell; a carpet pixel is 3 or 4 CSS px on the page
  const EMPTY = 0.36; // share of cells with no shape, so the grid doesn't show
  const COLORS = ["#ff3da0", "#00e5ff", "#ffd23f", "#37e27d", "#ff7a1a"]; // --pink --cyan --sun --green --orange

  /** A number in [0, 1) from the seed, a cell and a counter. */
  function hash(seed, x, y, n) {
    let h = seed ^ Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(n, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  /** One cell's own run of random numbers: r() is in [0, 1), r.int(lo, hi) is a whole number, ends included. */
  function dice(seed, cx, cy) {
    let n = 0;
    const r = () => hash(seed, cx, cy, n++);
    r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
    return r;
  }

  // Each shape returns its pixels as [x, y] pairs, from (0, 0), lying on its side. cell() turns it.
  const extent = (pixels, axis) => Math.max(...pixels.map((p) => p[axis])) + 1;
  function wave(heights, thick, length) {
    const px = [];
    for (let x = 0; x < length; x++) {
      for (let t = 0; t < thick; t++) px.push([x, heights[x % heights.length] + t]);
    }
    return px;
  }
  function ring(size, thick, keep) {
    const mid = (size - 1) / 2, outer = (size / 2) ** 2, inner = (size / 2 - thick) ** 2, px = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = (x - mid) ** 2 + (y - mid) ** 2;
        if (d <= outer && d > inner && keep(x, y, mid)) px.push([x, y]);
      }
    }
    return px;
  }
  const SHAPES = {
    squiggle: (r) => wave([0, 0, 1, 2, 3, 3, 2, 1], 2, r.int(10, 16)),
    zigzag: (r) => wave([0, 1, 2, 1], 2, r.int(4, 5) * 4 + 1), // small teeth and plenty of them, so it never reads as a W
    ring: (r) => ring(r.int(6, 11), r() < 0.4 ? 2 : 1, () => true),
    arc: (r) => ring(r.int(10, 13), 2, (x, y, mid) => y < mid),
    triangle(r) {
      const half = r.int(3, 5), solid = r() < 0.4, px = [];
      for (let y = 0; y <= half; y++) {
        for (let x = half - y; x <= half + y; x++) {
          if (solid || y === half || x === half - y || x === half + y) px.push([x, y]);
        }
      }
      return px;
    },
    diamond(r) {
      const half = r.int(3, 5), px = r() < 0.5 ? [[half, half]] : [];
      for (let y = 0; y <= 2 * half; y++) {
        const reach = half - Math.abs(y - half);
        px.push([half - reach, y]);
        if (reach) px.push([half + reach, y]);
      }
      return px;
    },
    bars(r) {
      const length = r.int(5, 8), px = [];
      for (let bar = 0; bar < 3; bar++) {
        for (let x = 0; x < length; x++) px.push([bar * 2 + x, bar * 4], [bar * 2 + x, bar * 4 + 1]);
      }
      return px;
    },
    slashes(r) {
      const length = r.int(4, 6), px = [];
      for (let slash = 0; slash < 3; slash++) {
        for (let k = 0; k < length; k++) px.push([slash * 4 + k, length - 1 - k], [slash * 4 + k + 1, length - 1 - k]);
      }
      return px;
    },
    dots(r) {
      const count = r.int(3, 5), step = r() < 0.5 ? 2 : 0, px = [];
      for (let dot = 0; dot < count; dot++) {
        const x = dot * 4, y = (dot % 2) * step;
        px.push([x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]);
      }
      return px;
    },
  };
  const KINDS = Object.keys(SHAPES);

  /**
   * Which of `count` options a cell gets. Cells on the black squares of a checkerboard choose freely; the
   * others take the first option none of their four neighbours chose. So two cells side by side never
   * share a kind or a colour, which is what stops the carpet clumping into runs of the same thing.
   */
  function choose(seed, cx, cy, salt, count) {
    const free = (x, y) => Math.floor(hash(seed, x, y, salt) * count);
    let pick = free(cx, cy);
    if (((cx + cy) & 1) === 0) return pick;
    const taken = [free(cx - 1, cy), free(cx + 1, cy), free(cx, cy - 1), free(cx, cy + 1)];
    while (taken.includes(pick)) pick = (pick + 1) % count;
    return pick;
  }

  /**
   * The marks in one cell: at most one shape, plus up to two single-pixel specks.
   * A mark is { kind, color, level, cx, cy, box, pixels }. box is { x, y, w, h } and pixels are [x, y]
   * pairs, both in carpet pixels; level (0.55 to 1) is how brightly it is drawn. Every pixel stays at
   * least one pixel inside its cell, so marks in different cells can never touch, glow included.
   */
  function cell(seed, cx, cy) {
    const r = dice(seed, cx, cy), marks = [];
    const add = (kind, salt, x, y, pixels) => {
      const box = { x: cx * CELL + x, y: cy * CELL + y, w: extent(pixels, 0), h: extent(pixels, 1) };
      marks.push({
        kind, color: COLORS[choose(seed, cx, cy, salt, COLORS.length)], level: 0.55 + 0.45 * r(), cx, cy, box,
        pixels: pixels.map((p) => [box.x + p[0], box.y + p[1]]),
      });
      return { x, y, w: box.w, h: box.h };
    };
    const taken = [];
    if (r() >= EMPTY) {
      const kind = KINDS[choose(seed, cx, cy, 101, KINDS.length)];
      const flat = SHAPES[kind](r), turn = r.int(0, 3), tall = extent(flat, 1) - 1;
      const turned = flat.map(([x, y]) => {
        const fy = turn & 2 ? tall - y : y; // bit 2 flips it, bit 1 stands it on end
        return turn & 1 ? [fy, x] : [x, fy];
      });
      taken.push(add(kind, 102, r.int(1, CELL - 1 - extent(turned, 0)), r.int(1, CELL - 1 - extent(turned, 1)), turned));
    }
    for (let i = 0; i < 2; i++) {
      const x = r.int(1, CELL - 2), y = r.int(1, CELL - 2), wanted = r() < 0.55;
      const near = (b) => x >= b.x - 2 && x < b.x + b.w + 2 && y >= b.y - 2 && y < b.y + b.h + 2;
      if (wanted && !taken.some(near)) taken.push(add("speck", 103 + i, x, y, [[0, 0]]));
    }
    return marks;
  }

  /** Every mark in the cells that overlap the rectangle x0 <= x < x1, y0 <= y < y1 (carpet pixels). */
  function marksIn(seed, x0, y0, x1, y1) {
    const marks = [];
    for (let cy = Math.floor(y0 / CELL); cy * CELL < y1; cy++) {
      for (let cx = Math.floor(x0 / CELL); cx * CELL < x1; cx++) marks.push(...cell(seed, cx, cy));
    }
    return marks;
  }

  window.FPBackdrop = { SEED, CELL, COLORS, KINDS, cell, marksIn };
  if (typeof document === "undefined") return;

  // On the page. The carpet is one small canvas (one canvas pixel per carpet pixel) scaled up with crisp
  // pixels. It is as tall as the page and scrolls with it like any other content, so nothing is drawn
  // per frame and the pattern never moves under the text on the cards. It is redrawn only when the page
  // changes size. The motion is three "lamps": small canvases that each fade one shape up and down.
  const BASE = 0.42; // how strongly a shape is drawn at full level, away from the sign
  const GLOW = 0.24; // the one-pixel halo, as a share of its shape
  const SIGN_LIGHT = 0.25; // extra brightness at the very top of the page, where the sign hangs
  const SIGN_REACH = 420; // CSS px over which that falls to about a third
  const QUIET = 0.3; // how much of a shape is left right behind the sign and the footer link
  const QUIET_EDGE = 90; // CSS px from those to where shapes are back at full strength
  const LAMP_MS = 3200;
  const rgb = Object.fromEntries(COLORS.map((c) => [c, [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))]));
  const el = (tag, cls) => Object.assign(document.createElement(tag), { className: cls });

  const root = el("div", "carpet");
  root.setAttribute("aria-hidden", "true");
  const floor = root.appendChild(el("canvas", "carpet-floor"));
  const lamps = [0, 1, 2].map(() => {
    const canvas = root.appendChild(el("canvas", "carpet-lamp"));
    canvas.width = canvas.height = CELL;
    return { canvas, timer: 0, fade: null };
  });
  document.body.prepend(root);

  const phone = matchMedia("(max-width: 759px)"); // the same breakpoint as hub.css
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let scale = 4, left = 0, laid = "", hush = [];

  /** Where a mark is on the page, in CSS px from the carpet's top-left corner. */
  const place = (m) => ({
    left: (m.box.x - left) * scale, right: (m.box.x + m.box.w - left) * scale,
    top: m.box.y * scale, bottom: (m.box.y + m.box.h) * scale,
  });
  /** The same for elements. `inner` measures what a block holds, not the full-width block itself. */
  function places(selector, inner) {
    const origin = root.getBoundingClientRect();
    return [...document.querySelectorAll(selector)].map((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = (inner ? range : node).getBoundingClientRect(), x = origin.left, y = origin.top;
      return { left: r.left - x, right: r.right - x, top: r.top - y, bottom: r.bottom - y };
    });
  }
  const middle = (p) => [(p.left + p.right) / 2, (p.top + p.bottom) / 2];
  /** 1 on open carpet, falling to QUIET behind the sign and the footer link, so no shape crosses them. */
  function quiet(m) {
    const [x, y] = middle(place(m));
    const gap = (b) => Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom));
    return QUIET + (1 - QUIET) * Math.min(1, ...hush.map((b) => gap(b) / QUIET_EDGE));
  }

  /** Draw marks into a canvas whose top-left pixel is carpet pixel (x0, y0). */
  function paint(canvas, marks, x0, y0, strength) {
    const ctx = canvas.getContext("2d"), { width, height } = canvas;
    const img = ctx.createImageData(width, height);
    const put = (x, y, color, alpha) => {
      const i = ((y - y0) * width + (x - x0)) * 4;
      if (x < x0 || y < y0 || x >= x0 + width || y >= y0 + height || img.data[i + 3] >= alpha) return;
      img.data.set(color, i);
      img.data[i + 3] = alpha;
    };
    for (const m of marks) {
      const alpha = 255 * strength(m), halo = m.kind === "speck" ? [] : [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [x, y] of m.pixels) {
        put(x, y, rgb[m.color], alpha);
        for (const [dx, dy] of halo) put(x + dx, y + dy, rgb[m.color], alpha * GLOW);
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function lay() {
    const width = document.documentElement.clientWidth;
    const height = Math.ceil(document.body.getBoundingClientRect().height);
    const next = phone.matches ? 3 : 4, boxes = [...places("h1", true), ...places("footer a")];
    const key = [width, height, next, ...boxes.flatMap(Object.values)].map(Math.round).join(" ");
    if (laid === key || !width || !height) return;
    laid = key;
    scale = next;
    hush = boxes;
    floor.width = Math.ceil(width / scale);
    floor.height = Math.ceil(height / scale);
    left = -Math.floor(floor.width / 2); // the pattern is pinned to the middle of the page, like the cards
    root.style.height = `${height}px`;
    floor.style.width = `${floor.width * scale}px`;
    floor.style.height = `${floor.height * scale}px`;
    const light = (m) => 1 + SIGN_LIGHT * Math.exp((-m.box.y * scale) / SIGN_REACH);
    const marks = marksIn(SEED, left, 0, left + floor.width, floor.height);
    paint(floor, marks, left, 0, (m) => BASE * m.level * light(m) * quiet(m));
    for (const lamp of lamps) lamp.canvas.style.width = lamp.canvas.style.height = `${CELL * scale}px`;
    restart();
  }

  // Lamps. Which shape lights next is seeded too, so every visit plays the same sequence.
  let turn = SEED;
  const random = () => (turn = (turn * 16807) % 2147483647) / 2147483647;
  const recent = []; // the last few cells lit, so the same shape doesn't light twice in a row

  /** A shape to light: whole, on screen, out in the open (not behind a card, the sign or the footer link). */
  function pickMark() {
    const top = -root.getBoundingClientRect().top, bottom = Math.min(top + innerHeight, root.clientHeight);
    const cards = places(".row");
    const behind = ([x, y]) => cards.some((c) => x > c.left && x < c.right && y > c.top && y < c.bottom);
    const pool = marksIn(SEED, left, top / scale, left + floor.width, bottom / scale).filter((m) => {
      const p = place(m);
      return m.kind !== "speck" && p.top >= top && p.bottom <= bottom && p.left >= 0 && p.right <= root.clientWidth
        && quiet(m) === 1 && !behind(middle(p)) && !recent.includes(`${m.cx} ${m.cy}`);
    });
    return pool.length ? pool[Math.floor(random() * pool.length)] : null;
  }
  function glow(lamp) {
    const m = pickMark();
    if (m) {
      if (recent.push(`${m.cx} ${m.cy}`) > 6) recent.shift();
      paint(lamp.canvas, [m], m.cx * CELL, m.cy * CELL, () => 1);
      lamp.canvas.style.transform = `translate(${(m.cx * CELL - left) * scale}px, ${m.cy * CELL * scale}px)`;
      const frames = [{ opacity: 0 }, { opacity: 0.7, offset: 0.35 }, { opacity: 0 }];
      lamp.fade = lamp.canvas.animate(frames, { duration: LAMP_MS, easing: "ease-in-out" });
    }
    lamp.timer = setTimeout(glow, LAMP_MS + 600 + random() * 3000, lamp);
  }
  /** Stop every lamp, then start them again unless motion is off or nobody is looking. */
  function restart() {
    for (const lamp of lamps) {
      clearTimeout(lamp.timer);
      if (lamp.fade) lamp.fade.cancel();
      lamp.fade = null;
    }
    recent.length = 0;
    if (still.matches || document.hidden || !floor.animate) return;
    lamps.forEach((lamp, i) => { lamp.timer = setTimeout(glow, 900 + i * 1300, lamp); });
  }

  let queued = 0;
  const relay = () => { queued = queued || requestAnimationFrame(() => { queued = 0; lay(); }); };
  if (window.ResizeObserver) new ResizeObserver(relay).observe(document.body);
  for (const type of ["resize", "load"]) addEventListener(type, relay);
  if (document.fonts) document.fonts.ready.then(relay);
  document.addEventListener("visibilitychange", restart);
  still.addEventListener("change", restart);
  lay();
})();
