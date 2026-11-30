// FREE PLAY contract check: the parts of the game contract a script can verify.
// The contract itself is in docs/free-play/README.md; the how-to is .claude/skills/free-play-game/.
//
//   node scripts/fun-check.mjs            check every game
//   node scripts/fun-check.mjs slot-cars  check one game (plus the shared wiring for it)
//
// Exit 0 = no errors (warnings may still print). Exit 1 = at least one error.
// Runs from the PostToolUse hook in .claude/settings.json and from tests/free-play/contract.test.mjs.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const root = new URL("../", import.meta.url).pathname;
const fun = join(root, "static/fun");
const read = (p) => readFileSync(join(root, p), "utf8");
const has = (p) => existsSync(join(root, p));
const lines = (p) => read(p).split("\n").length;

const SOFT = 300; // README: each production file under 300 lines
const HARD = 500; // README: 500 is the hard limit
// Files that were already over the hard limit when this check was written (2026-11-27).
// Don't add to this list: split the file instead. Remove an entry once its file is back under 500.
const OVERSIZE_DEBT = new Set(["static/fun/tug-of-war/render.js"]);

const errors = [];
const warnings = [];
const err = (slug, msg) => errors.push(`${slug}: ${msg}`);
const warn = (slug, msg) => warnings.push(`${slug}: ${msg}`);

const sandbox = {};
sandbox.window = sandbox;
vm.runInNewContext(read("static/fun/games.js"), sandbox);
const games = sandbox.FP_GAMES.filter((g) => !g.teaser);
const only = process.argv[2];
if (only && !games.some((g) => g.slug === only)) {
  console.error(`fun-check: "${only}" is not in static/fun/games.js`);
  process.exit(1);
}

const readme = read("docs/free-play/README.md");
const tracks = read("static/fun/shared/tracks.js");
const hubHtml = read("static/fun/index.html");
const scenes = read("static/fun/scenes.js");

for (const g of games) {
  if (only && g.slug !== only) continue;
  const slug = g.slug;
  const dir = `static/fun/${slug}`;
  if (!has(`${dir}/index.html`)) { err(slug, `no ${dir}/index.html`); continue; }
  const html = read(`${dir}/index.html`);
  const files = readdirSync(join(root, dir)).filter((f) => /\.(js|css|html)$/.test(f));
  const js = files.filter((f) => f.endsWith(".js"));
  const allJs = js.map((f) => read(`${dir}/${f}`)).join("\n");

  // Shared files, in order, before the game's own scripts.
  const order = ["../shared/crt.css", "../shared/sound.js", "../shared/engine.js"].map((f) => html.indexOf(f));
  if (order.some((i) => i < 0)) err(slug, "index.html must load ../shared/crt.css, ../shared/sound.js and ../shared/engine.js");
  else if (order[0] > order[1] || order[1] > order[2]) err(slug, "index.html must load crt.css, then sound.js, then engine.js");
  for (const f of js) {
    if (f === "preview.js") continue; // the hub loads this one
    const at = html.indexOf(`"${f}`);
    if (at < 0) warn(slug, `${f} is not loaded by index.html`);
    else if (at < order[2]) err(slug, `${f} loads before ../shared/engine.js`);
  }
  if (!/FP\.shell\(/.test(allJs)) err(slug, "no FP.shell() call: every game needs the standard top bar");
  // The setup screen's name is a neon tube: class fp-neon on the logo, and the tube's typeface loaded.
  if (!/<h1 class="[^"]*\bfp-neon\b[^"]*"/.test(html)) err(slug, 'the setup logo needs class "fp-neon" (<h1 class="logo fp-neon">)');
  if (!/fonts\.googleapis\.com[^"]*family=Dosis:wght@300/.test(html)) err(slug, "the fonts link must include Dosis:wght@300 for the neon logo");
  if (!/FP\.ready/.test(allJs)) warn(slug, "no FP.ready: saved settings must be read after FP.ready");
  for (const icon of ["favicon.svg", "apple-touch-icon.png"]) if (!has(`${dir}/${icon}`)) err(slug, `missing ${icon}`);
  if (!/<title>[^<]+ · FREE PLAY<\/title>/.test(html)) warn(slug, 'the <title> should read "<Name> · FREE PLAY"');

  // Kid-safe: no network, no storage or audio outside the engine.
  if (/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket\(/.test(allJs)) err(slug, "network call in game code (kid-safe rule: none)");
  if (/\blocalStorage\b|\bsessionStorage\b|indexedDB\.open/.test(allJs)) err(slug, "use FP.store, not localStorage / IndexedDB directly");
  if (/new (webkit)?AudioContext/.test(allJs)) err(slug, "use FunSound / FP.sfx, not your own AudioContext");
  const links = (html.match(/(?:src|href)="(https?:)?\/\/[^"]+"/g) || []).filter((l) => !l.includes("fonts.googleapis.com") && !l.includes("fonts.gstatic.com"));
  if (links.length) err(slug, `external link in index.html: ${links.join(", ")}`);

  // 1P vs the computer uses the same four levels everywhere.
  if (Array.isArray(g.players) && !["easy", "medium", "hard", "impossible"].every((l) => new RegExp(`\\b${l}\\b`, "i").test(allJs)))
    err(slug, "a 1P/2P game needs the four computer levels: easy, medium, hard, impossible");

  // File sizes.
  for (const f of files) {
    const path = `${dir}/${f}`;
    const n = lines(path);
    if (n > HARD && !OVERSIZE_DEBT.has(path)) err(slug, `${f} is ${n} lines (hard limit ${HARD}): split it`);
    else if (n > SOFT) warn(slug, `${f} is ${n} lines (aim for under ${SOFT})`);
    const longest = Math.max(...read(path).split("\n").map((l) => l.length));
    if (f.endsWith(".js") && longest > 400) warn(slug, `${f} has a ${longest}-character line: break it up so it can be reviewed`);
  }

  // Everything a game needs outside its own folder.
  if (!has(`tests/free-play/${slug}.test.mjs`)) err(slug, `no tests/free-play/${slug}.test.mjs`);
  if (!has(`features/free-play-games/notes/${slug}.md`)) err(slug, `no spec in features/free-play-games/notes/${slug}.md`);
  if (!new RegExp(`T(\\.${slug.replace(/-/g, "\\-")}\\b|\\["${slug}"\\])\\s*=`).test(tracks)) err(slug, "no tune in static/fun/shared/tracks.js");
  if (!readme.includes(`\`static/fun/${slug}/\``)) err(slug, "not in the Games table in docs/free-play/README.md");
  const sceneKey = new RegExp(`FP_SCENES(\\.${g.scene}\\b|\\[['"]${g.scene}['"]\\])\\s*=|^\\s{4}${g.scene}\\(`, "m");
  const preview = has(`${dir}/preview.js`) ? read(`${dir}/preview.js`) : "";
  if (!sceneKey.test(scenes) && !sceneKey.test(preview)) err(slug, `hub scene "${g.scene}" is not defined in scenes.js or ${slug}/preview.js`);
  if (preview && !hubHtml.includes(`${slug}/preview.js`)) err(slug, "the hub (static/fun/index.html) does not load preview.js");
  if (!/^#[0-9a-f]{6}$/i.test(g.color)) err(slug, "color must be a 6-digit hex");
  if (!Array.isArray(g.stats) || g.stats.length !== 5 || g.stats.some((n) => n < 0 || n > 5)) err(slug, "stats must be five numbers from 0 to 5");
}

// A game folder with no registry entry is either unfinished or should be archived.
if (!only) {
  const known = new Set([...sandbox.FP_GAMES.map((g) => g.slug), "shared", "vendor"]);
  for (const d of readdirSync(fun, { withFileTypes: true })) if (d.isDirectory() && !known.has(d.name)) warn(d.name, "folder under static/fun/ with no entry in games.js");
}

for (const w of warnings) console.log(`warning  ${w}`);
// FP.screens.go hides every [data-screen] element that isn't the one asked for. Putting that
// attribute on <html> or <body> blanks the whole page on the first screen change (it happened once).
if (/(documentElement|body)\.dataset\.screen\s*=/.test(read("static/fun/shared/engine.js"))) err("shared", "engine.js sets data-screen on the page itself; use another attribute");
for (const g of games) {
  if (/<(html|body|main)[^>]*\bdata-screen=/.test(read(`static/fun/${g.slug}/index.html`))) err(g.slug, "data-screen belongs on the screen sections only, not on html, body or main");
}

for (const e of errors) console.error(`error    ${e}`);
console.log(`fun-check: ${only || games.length + " games"}, ${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
