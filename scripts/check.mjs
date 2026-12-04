// ============================================================
// scripts/check.mjs · headless runner for every WONK check suite
//
//   npm test                    all suites
//   npm test -- controls motion only the named suites
//
// Serves the repo root over http on 127.0.0.1 (random port), opens
// each suite's gallery page in headless Chromium, calls
// window[global].run() (which returns { passed, failed, results }),
// prints one line per check, and exits 1 on any failure.
// A smoke suite ({ smoke: true, selectors: [...] }, no global) loads its
// page, waits for DOMContentLoaded plus 1s, and passes when every
// selector matches an element and the page threw no error.
// Before any browser starts, checkVersion() compares VERSION with every
// asset header, wonk.version, and --wonk-version, and exits 1 on a mismatch.
// checkEmojiGlyphs() then fails on emoji-presentation glyphs in demo/ and
// templates/ HTML, and checkFonts() on a font file that wonk-fonts.css
// names but assets/fonts/ does not hold. checkJsdomLoad() then loads
// every asset under jsdom (no matchMedia, no CSS) and loads each twice.
// The static server lives in scripts/server.mjs (shared with npm run serve).
// Dependencies: playwright, jsdom.
// ============================================================
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { JSDOM, VirtualConsole } from "jsdom";
import { ROOT, resolvePath, startServer } from "./server.mjs";

// ---- suites: add one line per suite ----
const SUITES = [
  { name: "base",     page: "/demo/index.html",       global: "wonkBaseChecks" },
  { name: "code",     page: "/demo/index.html",       global: "wonkCodeChecks" },
  { name: "controls", page: "/demo/instruments.html", global: "wonkControlsChecks" },
  { name: "motion",   page: "/demo/motion.html",      global: "wonkMotionChecks" },
  { name: "radio",    page: "/demo/radio.html",       global: "wonkRadioChecks" },
  { name: "data",     page: "/demo/index.html",       global: "wonkDataChecks" },
  { name: "charts",   page: "/demo/index.html",       global: "wonkChartsChecks" },
  { name: "studies", page: "/demo/review.html", global: "wonkStudyChecks" },
  { name: "study-baseline", page: "/demo/compare.html", global: "wonkStudyChecks" },
  { name: "refined", page: "/demo/refined.html", global: "wonkRefinedChecks" },
  { name: "studio", page: "/demo/studio.html", global: "wonkStudioChecks" },
  { name: "field", page: "/demo/field.html", global: "wonkFieldChecks" },
  { name: "panels", page: "/demo/panels.html", global: "wonkPanelsChecks" },
  {
    name: "template", page: "/templates/app.html", smoke: true,
    selectors: [".wonk-shell", "button.wonk-stat", ".wonk-table", "[data-wonk-radio] .wonk-radio-scope", "#trend-chart > [role='img']", ".wonk-field-plot canvas"],
  },
  // the main gallery's 0.6.0 sections and the 0.6.1 panels rendered: both fields (one selector
  // each, a smoke selector only proves one match), the time strip, the
  // legend, a lit strip lamp, the zones fader, and the links to them.
  {
    name: "gallery", page: "/demo/index.html", smoke: true,
    selectors: [
      "#field #field-ridges.wonk-field-plot canvas",
      "#field #field-columns.wonk-field-plot canvas",
      "#field .wonk-time input[type='range']",
      "#field .wonk-field-legend-item",
      "#instruments .wonk-strips .wonk-strip-meter i.is-lit",
      "#instruments .wonk-fader[data-fill='zones'] input[type='range']",
      ".wonk-side a[href='#field']",
      ".wonk-side a[href='field.html']",
      "#panels .wonk-panels .wonk-panel-head .wonk-panel-mark",
      ".wonk-side a[href='#panels']",
      ".wonk-side a[href='panels.html']",
    ],
  },
];

const GLOBAL_TIMEOUT_MS = 15000;
const SMOKE_SETTLE_MS = 1000;
const VIEWPORT = { width: 1280, height: 900 };

// ---- version stamp: runs before the browser starts ----
// VERSION must match the "WONK vX.Y.Z" stamp in the first header line
// of every top-level asset, wonk.version in wonk.js, and
// --wonk-version in wonk-tokens.css. Vendored files are not stamped.
function checkVersion() {
  const version = fs.readFileSync(path.join(ROOT, "VERSION"), "utf8").trim();
  const bad = [];
  const assetsDir = path.join(ROOT, "assets");
  const assets = fs.readdirSync(assetsDir).filter((f) => /\.(css|js)$/.test(f)).sort();
  for (const f of assets) {
    const src = fs.readFileSync(path.join(assetsDir, f), "utf8");
    const head = src.split("\n").slice(0, 2).join("\n");
    const m = /WONK v(\d+\.\d+\.\d+)/.exec(head);
    if (!m) bad.push(`assets/${f}: no "WONK v${version}" in its first header line`);
    else if (m[1] !== version) bad.push(`assets/${f}: header says v${m[1]}`);
    if (f === "wonk.js") {
      const v = /version: "([^"]*)"/.exec(src);
      if (!v || v[1] !== version) bad.push(`assets/wonk.js: wonk.version is ${v ? `"${v[1]}"` : "missing"}`);
    }
    if (f === "wonk-tokens.css") {
      const v = /--wonk-version:\s*"([^"]*)"/.exec(src);
      if (!v || v[1] !== version) bad.push(`assets/wonk-tokens.css: --wonk-version is ${v ? `"${v[1]}"` : "missing"}`);
    }
  }
  for (const line of bad) console.log(`FAIL version › ${line} (VERSION is ${version})`);
  if (bad.length) process.exit(1);
  console.log(`PASS version › VERSION ${version} matches ${assets.length} asset headers, wonk.version, and --wonk-version`);
}
checkVersion();

// ---- emoji glyphs: runs before the browser starts ----
// A code point with default emoji presentation draws as a color emoji on
// macOS. In demo/ and templates/ HTML, fail on any such code point, and on
// any Emoji-property code point inside a .wonk-icon-glyph (those flip to
// emoji in some fonts). U+FE0E after the code point forces text and passes.
function checkEmojiGlyphs() {
  const files = [
    ...fs.readdirSync(path.join(ROOT, "demo")).filter((f) => f.endsWith(".html")).map((f) => `demo/${f}`),
    ...fs.readdirSync(path.join(ROOT, "templates")).filter((f) => f.endsWith(".html")).map((f) => `templates/${f}`),
  ];
  const bad = [];
  const hex = (ch) => `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`;
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), "utf8");
    for (const m of src.matchAll(/\p{Emoji_Presentation}(?!\uFE0E)/gu)) bad.push(`${f}: ${m[0]} ${hex(m[0])} has default emoji presentation`);
    for (const m of src.matchAll(/class="[^"]*\bwonk-icon-glyph\b[^"]*"[^>]*>([^<]*)</g)) {
      for (const e of m[1].matchAll(/(?![#*0-9])\p{Emoji}(?!\uFE0E)/gu)) bad.push(`${f}: ${e[0]} ${hex(e[0])} in a .wonk-icon-glyph can render as emoji`);
    }
  }
  for (const line of bad) console.log(`FAIL emoji › ${line}`);
  if (bad.length) process.exit(1);
  console.log(`PASS emoji › no emoji-presentation glyphs in ${files.length} demo and template pages`);
}
checkEmojiGlyphs();

// ---- fonts pack: runs before the browser starts ----
// wonk-fonts.css has no behavior to drive in a browser. Its contract is
// that every file it names exists next to it, with the license.
function checkFonts() {
  const assetsDir = path.join(ROOT, "assets");
  const css = fs.readFileSync(path.join(assetsDir, "wonk-fonts.css"), "utf8");
  const urls = [...css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((m) => m[1]);
  const bad = urls.filter((url) => !fs.existsSync(path.join(assetsDir, url))).map((url) => `assets/wonk-fonts.css names a missing file: ${url}`);
  if (!urls.length) bad.push("assets/wonk-fonts.css names no font file");
  if (!fs.existsSync(path.join(assetsDir, "fonts", "OFL.txt"))) bad.push("assets/fonts/OFL.txt (the font license) is missing");
  for (const line of bad) console.log(`FAIL fonts › ${line}`);
  if (bad.length) process.exit(1);
  console.log(`PASS fonts › ${urls.length} font files named in wonk-fonts.css exist, with OFL.txt`);
}
checkFonts();

// ---- jsdom load: runs before the browser starts ----
// Consumers unit-test apps under jsdom, which has no matchMedia and no CSS
// namespace. Every top-level asset must load there without a polyfill
// (tokens in the page and packs after wonk.js, as the install recipe
// says). A second copy
// of a file on one page must warn and do nothing: before 0.6.1 it wired
// every delegated listener twice.
async function checkJsdomLoad() {
  const assetsDir = path.join(ROOT, "assets");
  const read = (f) => fs.readFileSync(path.join(assetsDir, f), "utf8");
  const files = fs.readdirSync(assetsDir).filter((f) => f.endsWith(".js")).sort();
  const bad = [];
  const globalOf = (f) => /window\.(wonk[A-Za-z]*) = /.exec(read(f))?.[1];
  // an element whose id is a WONK global ("wonk", "wonkPanels") shows up
  // on window by named access: it must not pass for a loaded copy
  const decoys = files.map((f) => `<div id="${globalOf(f)}"></div>`).join("");
  function makeWindow(body = decoys) {
    const virtualConsole = new VirtualConsole();
    const warns = [];
    const errors = [];
    virtualConsole.on("warn", (...args) => warns.push(args.join(" ")));
    virtualConsole.on("jsdomError", (err) => errors.push(err.message));
    const tokens = read("wonk-tokens.css").replaceAll("</", "<\\/");
    const dom = new JSDOM(`<!doctype html><html class="wonk"><head><style>${tokens}</style></head><body>${body}</body></html>`, { runScripts: "outside-only", url: "http://127.0.0.1/", virtualConsole });
    delete dom.window.matchMedia;
    delete dom.window.CSS;
    return { window: dom.window, warns, errors };
  }
  for (const f of files) {
    const { window, errors } = makeWindow();
    try {
      if (f !== "wonk.js") window.eval(read("wonk.js"));
      window.eval(read(f));
    } catch (err) {
      bad.push(`assets/${f} throws at load under jsdom: ${err.message}`);
      continue;
    }
    // auto-wiring runs at DOMContentLoaded: let it run, then read the errors
    if (window.document.readyState === "loading") await new Promise((r) => window.document.addEventListener("DOMContentLoaded", r));
    await new Promise((r) => setTimeout(r, 10));
    for (const msg of errors) bad.push(`assets/${f} reported an error under jsdom: ${msg}`);
    const name = globalOf(f);
    if (!name || !Object.hasOwn(window, name) || window[name] instanceof window.Node) bad.push(`assets/${f}: window.${name} is not the module after load (an element with id="${name}" passed for a loaded copy?)`);
  }
  for (const f of files) {
    if (bad.some((line) => line.startsWith(`assets/${f} `))) continue;
    const { window, warns } = makeWindow();
    if (f !== "wonk.js") window.eval(read("wonk.js"));
    window.eval(read(f));
    const name = globalOf(f);
    const first = name && window[name];
    const before = warns.length;
    window.eval(read(f));
    if (!name || window[name] !== first) bad.push(`assets/${f}: a second copy replaced window.${name}`);
    if (!warns.slice(before).some((w) => w.includes("already loaded"))) bad.push(`assets/${f}: a second copy did not warn "already loaded"`);
  }
  // wonk-panels: a bad grid at load must not stop the good grids or the API
  {
    const grid = (id, cols) => `<div class="wonk-panels" id="${id}" data-cols="${cols}"><section class="wonk-panel" data-panel-id="a"><button type="button" class="wonk-panel-head">A</button><div class="wonk-panel-body"><p>x</p></div></section></div>`;
    const { window, errors } = makeWindow(grid("bad", "5") + grid("good", "2"));
    window.eval(read("wonk-panels.js"));
    if (window.document.readyState === "loading") await new Promise((r) => window.document.addEventListener("DOMContentLoaded", r));
    if (!window.wonkPanels) bad.push("assets/wonk-panels.js: a bad grid at load left window.wonkPanels undefined");
    if (!window.document.querySelector("#good .wonk-panel-mark")) bad.push("assets/wonk-panels.js: a bad grid at load stopped a later good grid from being enhanced");
    const surfaced = () => errors.some((m) => m.includes("data-cols"));
    if (!surfaced()) {
      // the auto-init reports a bad grid as an uncaught error on a timer
      await new Promise((r) => setTimeout(r, 20));
      if (!surfaced()) bad.push("assets/wonk-panels.js: a bad grid at load was not reported");
    }
  }
  for (const line of bad) console.log(`FAIL jsdom › ${line}`);
  if (bad.length) process.exit(1);
  console.log(`PASS jsdom › ${files.length} assets load under jsdom with no matchMedia or CSS, and a second copy warns and does nothing`);
}
await checkJsdomLoad();

// ---- suite selection ----
const filter = process.argv.slice(2);
const unknown = filter.filter((n) => !SUITES.some((s) => s.name === n));
if (unknown.length) {
  console.error(`unknown suite(s): ${unknown.join(", ")}. known: ${SUITES.map((s) => s.name).join(", ")}`);
  process.exit(1);
}
const selected = filter.length ? SUITES.filter((s) => filter.includes(s.name)) : SUITES;

// ---- run one suite ----
async function runSuite(browser, base, suite) {
  const out = { passed: 0, failed: 0, ran: false };
  const page = await browser.newPage({ viewport: VIEWPORT });
  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(err));
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (text.startsWith("Uncaught")) pageErrors.push(new Error(text));
    else console.warn(`WARN ${suite.name} › console.error — ${text}`);
  });
  try {
    if (suite.smoke) {
      await page.goto(base + suite.page, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(SMOKE_SETTLE_MS);
      out.ran = true;
      for (const sel of suite.selectors) {
        const count = await page.locator(sel).count();
        console.log(`${count ? "PASS" : "FAIL"} ${suite.name} › selector ${sel} — ${count ? `${count} found` : "no element matches"}`);
        if (count) out.passed++;
        else out.failed++;
      }
      return out;
    }
    await page.goto(base + suite.page);
    try {
      await page.waitForFunction((g) => !!window[g], suite.global, { timeout: GLOBAL_TIMEOUT_MS });
    } catch (err) {
      console.log(`FAIL ${suite.name} › window.${suite.global} did not appear within ${GLOBAL_TIMEOUT_MS / 1000}s — ${err.message.split("\n")[0]}`);
      return out;
    }
    const summary = await page.evaluate((g) => window[g].run(), suite.global);
    if (!summary || !Array.isArray(summary.results)) {
      console.log(`FAIL ${suite.name} › run() did not return { passed, failed, results } — got ${JSON.stringify(summary)}`);
      return out;
    }
    out.ran = true;
    for (const r of summary.results) {
      console.log(`${r.pass ? "PASS" : "FAIL"} ${suite.name} › ${r.name} — ${r.message}`);
      if (r.pass) out.passed++;
      else out.failed++;
    }
  } finally {
    for (const err of pageErrors) {
      console.log(`FAIL ${suite.name} › uncaught page error — ${err.message}`);
      out.failed++;
    }
    await page.close();
  }
  return out;
}

// ---- main ----
let passed = 0;
let failed = 0;
const couldNotRun = [];
const server = await startServer();
let browser;
try {
  const base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({
    headless: true,
    args: ["--autoplay-policy=no-user-gesture-required"],
  });
  for (const suite of selected) {
    const pageFile = resolvePath(suite.page);
    if (!pageFile || !fs.existsSync(pageFile)) {
      console.log(`FAIL ${suite.name} › page not found: ${suite.page}`);
      failed++;
      continue;
    }
    let r;
    try {
      r = await runSuite(browser, base, suite);
    } catch (err) {
      console.log(`FAIL ${suite.name} › could not run — ${err.message}`);
      couldNotRun.push(suite.name);
      continue;
    }
    passed += r.passed;
    failed += r.failed;
    if (!r.ran) couldNotRun.push(suite.name);
  }
} finally {
  if (browser) await browser.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}

console.log(`${passed} passed, ${failed} failed`);
if (couldNotRun.length) console.log(`could not run: ${couldNotRun.join(", ")}`);
if (failed > 0 || couldNotRun.length) process.exitCode = 1;
