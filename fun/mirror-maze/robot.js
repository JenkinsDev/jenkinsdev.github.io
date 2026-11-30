/*
 * Mirror Maze robot: the thing the laser has to charge. Exposes window.MMRobot. Drawing only.
 *
 *   MMRobot.draw(ctx, cx, cy, q, { color, full, lit, won, t, still })
 *       cx, cy = centre in canvas pixels, q = canvas pixels per sprite pixel,
 *       full = charge from 0 to 1, lit = the beam is on it, won = it has just been charged
 *
 * Asleep its visor is dark and its eyes are shut. As it charges the visor fills from the bottom
 * and the cells on its chest light one by one. Charged, it smiles and hops.
 */
(function () {
  "use strict";

  // 15 wide. H h D: shell light, mid, dark. s visor. e eye. m mouth. E ear. t n: antenna tip and stalk.
  // L B b: body light, mid, dark. g: chest cell. a A: arm, hand. f F: foot dark, light.
  const SPRITE = [
    ".......t.......",
    ".......n.......",
    "...HHHHHHHHH...",
    "..HhhhhhhhhhD..",
    ".EHsssssssssDE.",
    ".EHseessseesDE.",
    ".EHseessseesDE.",
    ".EHsssssssssDE.",
    ".EHsssmmmsssDE.",
    "..HsssssssssD..",
    "..hDDDDDDDDDD..",
    "...LBBBBBBBb...",
    ".a.LBgggggBb.a.",
    ".a.LBBBBBBBb.a.",
    ".A..bbbbbbb..A.",
    "...ff.....ff...",
    "..Fff....Fff...",
  ];
  const W = SPRITE[0].length;
  const H = SPRITE.length;
  const FLAT = { H: "#c3caea", h: "#949cc8", D: "#5f668f", E: "#5f668f", n: "#949cc8", L: "#aab2dc", B: "#7a82b0", b: "#565d87", a: "#949cc8", A: "#c3caea", f: "#3b4168", F: "#5f668f" };
  const VISOR = "#090a14";

  function draw(g, cx, cy, q, o) {
    const hop = o.won && !o.still ? Math.round(Math.abs(Math.sin(o.t * 9)) * 2) * q : 0;
    const left = Math.round(cx - (W * q) / 2);
    const top = Math.round(cy - (H * q) / 2) - hop;
    const awake = o.full > 0 || o.won;
    const fillFrom = o.won ? 0 : 10 - Math.round(o.full * 6); // visor rows 4 to 9 fill from the bottom
    const cells = o.won ? 5 : Math.round(o.full * 5);
    g.fillStyle = "rgba(0,0,0,0.4)"; // shadow on the pad; it stays put when the robot hops
    g.fillRect(left + q * 2, Math.round(cy + (H * q) / 2), q * 11, q);
    SPRITE.forEach((row, y) => {
      let cell = 0;
      for (let x = 0; x < W; x++) {
        const c = row[x];
        if (c === ".") continue;
        let color = FLAT[c];
        if (c === "t") color = o.won ? "#ffd23f" : o.lit ? o.color : "#5f668f";
        if (c === "s") color = y >= fillFrom ? o.color : VISOR;
        if (c === "m") color = o.won ? "#ffffff" : y >= fillFrom ? o.color : VISOR;
        if (c === "e") {
          // Shut eyes are one dim row; open eyes are two bright ones.
          if (awake) color = "#ffffff";
          else color = y === 6 ? "#5f668f" : VISOR;
        }
        if (c === "g") { color = cell < cells ? "#ffd23f" : "#2b3052"; cell += 1; }
        g.fillStyle = color;
        g.fillRect(left + x * q, top + y * q, q, q);
      }
    });
    if (o.won) { // arms up
      g.fillStyle = FLAT.a;
      g.fillRect(left + q, top + 10 * q, q, q * 2);
      g.fillRect(left + 13 * q, top + 10 * q, q, q * 2);
      g.fillStyle = FLAT.A;
      g.fillRect(left + q, top + 9 * q, q, q);
      g.fillRect(left + 13 * q, top + 9 * q, q, q);
    }
  }

  window.MMRobot = { draw, rows: H };
})();
