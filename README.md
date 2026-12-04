# ak-web-design · WONK

AK's personal design skill. dark and paper themes, five poster pairs, calibrated
instrument controls, syntax highlighting, and data-tool layouts. lives in
`~/.agents/skills/ak-web-design`. this file is the full usage doc; `SKILL.md`
is the short version agents read first and links back here.

live demo: **[ak--47.github.io/ak-web-design](https://ak--47.github.io/ak-web-design/)**
(deploys from `main` via [.github/workflows/pages.yml](.github/workflows/pages.yml)).

## open a working example

start a new app from [`templates/app.html`](templates/app.html) ([install](#install),
step 3). it ships the responsive shell, theme toggle, drillable stats, a
records table, a chart, a 3D field with a time strip, state recipes, and the
radio dock.

visit the live demo above, or serve this directory locally and open
`/demo/index.html`.

```sh
npm run serve               # http://127.0.0.1:4748, prints every gallery URL
PORT=5000 npm run serve     # another port
npm test                    # every check suite, headless
```

| gallery | what works |
|---|---|
| [base components](demo/index.html) | typography, poster pairs, forms, charts, a 3D field as ridges beside columns on one time strip, code + json editor, overlays, decorative widgets, and one of each instrument with a bank of channel strips |
| [instruments](demo/instruments.html) | precision knobs, fader, channel strips with lamp meters, bounded window, segmented selector, stepper, lifecycle checks |
| [data workbench](demo/workbench.html) | source meters, draft query controls, applied filters, sorting, selection, JSON download, record inspector |
| [motion](demo/motion.html) | eight replayable state-change effects and browser checks |
| [radio](demo/radio.html) | shuffle player on a public GCS bucket, dock variant, browser checks |
| [field and time](demo/field.html) | a 3D field as ridges or columns, flat or raised, with a legend, a readout, a table fold, and a time strip that plays through days; time as depth with one ridge per day; browser checks |
| [panels](demo/panels.html) | dashboard panels that roll up, trade places by drag or Alt+Arrow, and keep their layout; a 2-column saved grid, a tile grid, a fixed stack; browser checks |
| [app template](templates/app.html) | the starter: shell, drawer, theme toggle, drillable stats, records table, chart, 3D field with a time strip, radio dock |
| [refined components](demo/refined.html) | saved dice palettes, grouped console fader, inline drills, compact records, shared motion, large symbol shuffle |
| [instrument studies](demo/studio.html) | the record of A/B rounds 11-15: knobs, fader banks, 3D fields, views of time, meter shades. the chosen designs ship in 0.6.0; these pages keep the alternatives |
| [layout studies](demo/review.html?chosen=1#workspace) | the chosen designs of A/B rounds 08-10: sectioned reading, core fields with advanced settings folded, stacked workspace. [compare.html](demo/compare.html?approved=1) keeps rounds 01-07 |

all examples use labeled local fixtures. the workbench does not execute SQL or
call a backend. every gallery and the template load the self-hosted fonts (`wonk-fonts.css`),
the no-flash theme snippet, and `wonk.theme.init()`, as the install recipe says. Prism (syntax highlighting), d3, and Observable Plot (charts) are
vendored locally, never a CDN. `npm run serve` prints one URL for each row
of this table.

## install

one recipe, one path convention: the app serves WONK's `assets/` folder at
`/wonk/`. no build step, no package dependency.

**1. copy** the folder into the app's static root:

```sh
cp -R ~/.agents/skills/ak-web-design/assets ./public/wonk
```

delete the packs the app does not use ([optional packs](#optional-packs)).
keep `fonts/` and each `vendor/` subfolder whole.

**2. link** in `<head>`: the no-flash snippet, then fonts, tokens,
components, behaviors. set the pair and class on the root:

```html
<html lang="en" class="wonk" data-pair="metathesis">
<head>
<script>try{var t=localStorage.getItem("wonk-theme");if(t==="paper"||(!t&&matchMedia("(prefers-color-scheme: light)").matches))document.documentElement.setAttribute("data-theme","paper")}catch(e){}</script>
<link rel="stylesheet" href="/wonk/wonk-fonts.css">
<link rel="stylesheet" href="/wonk/wonk-tokens.css">
<link rel="stylesheet" href="/wonk/wonk.css">
<script defer src="/wonk/wonk.js"></script>
</head>
```

- load order matters: tokens before components, components before
  behaviors. `wonk.js` reads `--ak-*` tokens at call time, not fonts.
- scripts load with `defer`. app code that calls `wonk.*` runs in a
  `DOMContentLoaded` listener or in a deferred file after `wonk.js`. an
  inline `<script>wonk.toast(…)</script>` in the body throws.
- `wonk-fonts.css` self-hosts Space Grotesk 400/500/700 and IBM Plex Mono
  400/500/600/700 (latin woff2, SIL OFL 1.1, `fonts/OFL.txt`). every face
  keeps a real system fallback (`system-ui`, `ui-monospace`).
- the no-flash snippet stays above the stylesheets, so a saved paper theme
  never flashes dark. its `catch` is there only because storage access
  throws in some sandboxed iframes.
- dark is the default. paper is `data-theme="paper"` on the root
  (`data-theme="light"` is an alias). call `wonk.theme.init()` once after
  `DOMContentLoaded`: it applies the saved theme, else paper when
  `prefers-color-scheme` is light, and from then on `wonk.setTheme()` and
  every `[data-wonk-theme-toggle]` button save the choice as `wonk-theme`.
  never ship a light mode that is plain white, both themes are real.
- help text needs `wonk.js`: it shows every `data-tip` and `.wonk-term`
  hint on hover, focus, and tap, and describes it to screen readers. never
  use native `title=` for help text. without JS, only `.wonk-tip[data-tip]`
  keeps a CSS-only fallback.

**3. start** from [`templates/app.html`](templates/app.html): copy it into
the app, replace every `../assets/` with `/wonk/`, replace the labeled
fixtures, and delete the sections the app does not need.

**4. pin and detect drift.** record the version the app vendors:
`wonk.version` in the console, the first line of every asset, and
[`VERSION`](VERSION) in the skill all carry it. then add a byte-equality
test, so the copy never falls behind the skill unnoticed. this generic
version runs with `node --test`; list the files the app vendored:

```js
// wonk-vendor.test.js: the vendored WONK files are copies, not forks.
import { readFileSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const SKILL = path.join(os.homedir(), ".agents/skills/ak-web-design/assets");
const LOCAL = path.resolve("public/wonk");
const FILES = ["wonk-fonts.css", "wonk-tokens.css", "wonk.css", "wonk.js"];

const PINNED = "0.6.1"; // the WONK version this app vendors

test("vendored WONK files match the skill",
  { skip: !existsSync(SKILL) && `no skill checkout at ${SKILL} (CI): drift not checked` },
  () => {
    for (const f of FILES) {
      const same = readFileSync(path.join(LOCAL, f)).equals(readFileSync(path.join(SKILL, f)));
      assert.ok(same, `${f} differs from the skill: re-copy it and read CHANGELOG.md`);
    }
  });

// the two checks below need no skill checkout, so they run in CI too
test("vendored WONK files carry the pinned version", () => {
  for (const f of FILES) {
    const head = readFileSync(path.join(LOCAL, f), "utf8").split("\n").slice(0, 2).join("\n");
    assert.ok(head.includes(`WONK v${PINNED} `), `${f} is not WONK v${PINNED}: re-copy assets/ and read CHANGELOG.md`);
  }
});

test("every url() in a vendored stylesheet exists", () => {
  for (const f of FILES.filter((name) => name.endsWith(".css"))) {
    const css = readFileSync(path.join(LOCAL, f), "utf8");
    for (const [, url] of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
      if (/^(data:|https?:|#)/.test(url)) continue;
      assert.ok(existsSync(path.join(LOCAL, path.dirname(f), url)), `${f} points at a missing ${url}`);
    }
  }
});
```

the byte check skips where the skill is absent (CI), so on its own it lets a
copy drift unseen. the version check fails in CI as soon as the pin and the
files disagree, and the `url()` check catches renamed font files (0.2 renamed
all of them). also check that every `/wonk/` path the app's pages link exists.

an app-local change belongs in the app's own css, loaded last. an
improvement belongs upstream in the skill. neither is an edit to the
vendored copy. [CHANGELOG.md](CHANGELOG.md) lists what each version changes.

**5. CSP.** WONK needs no third-party origin, except the radio:

```text
default-src 'self';
script-src 'self' 'sha256-tzsvA6zlvo5ACSUvkhZdp7yW/YdpVqA3rYwYZhP6Mss=';
style-src 'self' 'unsafe-inline';
img-src 'self' data:;
connect-src 'self' https://storage.googleapis.com;
media-src 'self' https://storage.googleapis.com
```

- the hash allows the no-flash snippet exactly as printed above. an edit to
  it changes the hash.
- move the app's own script, like the template's inline one, into a file.
- `style-src 'unsafe-inline'`: Plot writes inline styles.
- `img-src data:`: the template's favicon is a data URL.
- `connect-src` and `media-src` are for the radio only (GCS listing and
  streams). drop `https://storage.googleapis.com` when the app has no radio.

## optional packs

| pack | files | needs | reference |
|---|---|---|---|
| instruments | `wonk-controls.css`, `wonk-controls.js` | `wonk.css`, `wonk.js` | [instruments.md](references/instruments.md) |
| data tools | `wonk-data.css`, `wonk-data.js` | `wonk.css`, `wonk.js` | [data-tools.md](references/data-tools.md) |
| motion | `wonk-motion.css`, `wonk-motion.js` | `wonk-tokens.css` only | [motion.md](references/motion.md) |
| code + json editor | `wonk-code.css`, `wonk-code.js`, `assets/vendor/prism/*` | `wonk-tokens.css`, `wonk.css` | [code.md](references/code.md) |
| charts | `wonk-charts.js`, `assets/vendor/d3/*`, `assets/vendor/plot/*` | `wonk-tokens.css`, `wonk.css`; `wonk-data.js` for the sortable table view | [charts.md](references/charts.md) |
| field and time strip | `wonk-field.css`, `wonk-field.js` | `wonk.css`, `wonk.js`; the instruments pack for the Ridges / Columns and Flat / 3D switches; the data pack for the table recipe | [field.md](references/field.md) |
| panels | `wonk-panels.css`, `wonk-panels.js` | `wonk-tokens.css`, `wonk.css` (not `wonk.js`) | [panels.md](references/panels.md) |
| radio | `wonk-radio.css`, `wonk-radio.js` | `wonk-tokens.css`, `wonk.css` (not `wonk.js`) | [radio.md](references/radio.md) |
| fonts | `wonk-fonts.css`, `assets/fonts/*` | nothing; load it first | [install](#install) |

none of the packs add a package dependency, plain script/link tags. load a
pack's css after the base css, its js after the base js. the data pack's
`wonk-data.js` (`window.wonkData`) renders records tables and inline drill-downs
(with a legacy modal API); `demo/workbench.js` is example application logic on top of it, not
a reusable module. colors, radii, and motion durations stay in
`wonk-tokens.css`, read it before styling anything.

full load order with every pack (real apps drop what they don't use, css
before js within each pack, prism core before its grammar files, d3 before
Plot):

```html
<link rel="stylesheet" href="/wonk/wonk-fonts.css">
<link rel="stylesheet" href="/wonk/wonk-tokens.css">
<link rel="stylesheet" href="/wonk/wonk.css">
<link rel="stylesheet" href="/wonk/wonk-controls.css">
<link rel="stylesheet" href="/wonk/wonk-data.css">
<link rel="stylesheet" href="/wonk/wonk-motion.css">
<link rel="stylesheet" href="/wonk/wonk-code.css">
<link rel="stylesheet" href="/wonk/wonk-field.css">
<link rel="stylesheet" href="/wonk/wonk-panels.css">
<link rel="stylesheet" href="/wonk/wonk-radio.css">
<script defer src="/wonk/vendor/prism/prism-core.min.js"></script>
<script defer src="/wonk/vendor/prism/prism-markup.min.js"></script>
<script defer src="/wonk/vendor/prism/prism-css.min.js"></script>
<script defer src="/wonk/vendor/prism/prism-clike.min.js"></script>
<script defer src="/wonk/vendor/prism/prism-javascript.min.js"></script>
<script defer src="/wonk/vendor/prism/prism-json.min.js"></script>
<script defer src="/wonk/vendor/prism/prism-sql.min.js"></script>
<script defer src="/wonk/vendor/prism/prism-bash.min.js"></script>
<script defer src="/wonk/vendor/d3/d3.min.js"></script>
<script defer src="/wonk/vendor/plot/plot.umd.min.js"></script>
<script defer src="/wonk/wonk.js"></script>
<script defer src="/wonk/wonk-data.js"></script>
<script defer src="/wonk/wonk-controls.js"></script>
<script defer src="/wonk/wonk-motion.js"></script>
<script defer src="/wonk/wonk-code.js"></script>
<script defer src="/wonk/wonk-charts.js"></script>
<script defer src="/wonk/wonk-field.js"></script>
<script defer src="/wonk/wonk-panels.js"></script>
<script defer src="/wonk/wonk-radio.js"></script>
```

an unregistered grammar degrades to plain, visibly-flagged text instead of
failing quietly. each grammar file extends the previous one's registration,
so markup and clike must load before css and javascript.

## typography

| token | value | used for |
|---|---|---|
| `--ak-font-sans` | Space Grotesk, `system-ui` fallback | UI text, headings, nav, tabs |
| `--ak-font-mono` | IBM Plex Mono 400/500/600/700, `ui-monospace` fallback | data, code, numbers, labels |
| `--ak-text-xs` | 0.8rem (12.8px) | labels, badges, table headers |
| `--ak-text-sm` | 0.875rem (14px) | help text, small print, secondary numbers |
| `--ak-text-md` | 1rem | body |
| `--ak-track-label` | 0.06em, relative to the element's own font-size | `.wonk-label`, table headers, kv terms |
| `--ak-track-title` | 0.3rem | `.wonk-title` only |
| `--ak-track-btn` | 0.08rem | buttons |

rules:

- headings (`h1`-`h4`) are mixed-case Space Grotesk with tight tracking.
  navigation and tabs are mixed-case too, mono uppercase there reads as noise.
- uppercase + tracking belongs to labels and UI chrome, and to page titles.
  labels and chrome: `.wonk-label` (mono, weight 500, color ink-2, tracked
  `--ak-track-label`), buttons (`.wonk-btn`, tracked `--ak-track-btn`),
  badges, table headers, kv terms (`.wonk-kv dt`), the sidebar brand, and
  avatar monograms. page titles: `.wonk-title` (sans, tracked
  `--ak-track-title`). body text, headings, nav, and tabs stay mixed case.
  never uppercase prose. don't put the label and title treatments on the
  same element.
- numbers are always mono and tabular (`.wonk-num`, `font-variant-numeric:
  tabular-nums` where it applies).
- moving an older app onto this token set: see
  [migrating from jetbrains mono](#migrating-from-jetbrains-mono).

## color and pairs

dark is the default, ground `#0f1214`. paper is the light mode, warm bone
`#ece4d4` with ink text, the printed record to dark's stage. one poster pair
active at the root, never mixed across sections:

```html
<html data-pair="metathesis" class="wonk">
```

five presets exist: metathesis (default), glorpla, demogorgon, ancient,
flourish. Apps can also expose `<div data-wonk-palette></div>` for saved dice
palettes. The generator keeps dark/paper surfaces, validates accent contrast,
and uses existing validated chart sets. `wonk.palette.init()` restores the
selection; `wonk.palette.roll()` creates a fresh seed. Storage falls back from
local to session to in-memory state. See [pairs.md](references/pairs.md#saved-dice-palettes).
Never use a raw accent (`--ak-a1`, `--ak-a2`) as text, use the
`-text` variant instead, it is the one shifted to pass 4.5:1 on the ground.
choosing and tuning a pair, the semantic tokens, and the chart series: see
[references/pairs.md](references/pairs.md).

## geometry and motion

- 4px radius everywhere (`--ak-radius`), full circles for avatars and status
  dots (`--ak-radius-full`).
- 1px hairline borders (`--ak-hairline-w`), connective vertical hairlines
  between stacked blocks (`.wonk-stack`).
- the square-wave divider (`.wonk-divider`) separates sections, plain
  `.wonk-rule` when the wave would be noise within a section.
- motion is springy but purposeful: `--ak-ease`, durations 150/250/400ms
  (`--ak-t-fast`/`-med`/`-slow`).
- the irregular jitter (100-180ms bursts, then rest) is the signature. it
  lives ONLY on live/loading states (`data-wonk-live`, `.wonk-spectrum`,
  the scrolling `.wonk-divider--live`).
  everything else moves smoothly. honor `prefers-reduced-motion`, including
  changes during the session.
- eight explicit one-shot effects (panel enter/exit, value changed, row
  inserted, filter applied, progress complete, trace draw, confirm check)
  live in the motion pack: [references/motion.md](references/motion.md).

## components

| family | key classes | gallery section | reference |
|---|---|---|---|
| typography | `.wonk-title`, `.wonk-label`, `.wonk-num`, `<kbd>` | `#type` | components.md |
| layout | `.wonk-shell`, `.wonk-divider`, `.wonk-rule`, `.wonk-stack` | `#wonk-side` | components.md |
| buttons | `.wonk-btn` + `--primary`/`--danger`/`--quiet` | `#buttons` | components.md |
| forms | `.wonk-field`, `.wonk-input`, `.wonk-select`, `.wonk-textarea`, `.wonk-check`, `.wonk-toggle`, `.wonk-range` | `#forms` | components.md |
| navigation | `.wonk-crumbs`, `.wonk-pages`, `.wonk-avatar`, `.wonk-menu`, `.wonk-tabs` | `#nav`, `#tabs` | components.md |
| data display | `.wonk-card`, `.wonk-stat`, `button.wonk-stat`, `.wonk-value-link`, `.delta--good`/`--bad`/`--neutral`, `.wonk-badge`, `.wonk-table`, `.wonk-kv`, `.wonk-pre`, `.wonk-log`, `wonk.fmt` | `#cards`, `#table`, `#drill` | components.md |
| feedback | `.wonk-alert`, `.wonk-acc`, `.wonk-modal`, `data-tip`, `.wonk-term`, `.wonk-hint-btn`, `wonk.toast()`, `wonk.tip()` | `#overlays` | components.md |
| disclosure | `.wonk-fold`, `.wonk-card--fold`, `.wonk-row-toggle`, `.wonk-more`, `.wonk-fold-all`, `data-fold-key`, `wonk.foldAll()` | `#disclosure` | components.md, hierarchy.md |
| live/loading | `.wonk-dot--live`, `.wonk-spectrum`, `.wonk-skeleton`, `.wonk-divider--live`, `.wonk-empty` | `#live` | components.md |
| exotic | VU meter, precision knob, oscilloscope | `#exotic` | components.md |
| instruments | knob, fader, channel strip, bounded window, segmented selector, stepper | `#instruments`, `demo/instruments.html` | instruments.md |
| data tools | channel bank, toolbar, filters, records table and drill-down (`wonkData`), inspector, jobs | `demo/workbench.html`, `#drill` | data-tools.md |
| motion | eight one-shot effects | `demo/motion.html` | motion.md |
| code + json | syntax highlighting, JSON editor | `#code` | code.md |
| charts | Observable Plot theming, validated palettes | `#charts` | charts.md |
| field and time | `.wonk-field-plot`, `.wonk-time`, `.wonk-field-legend`, `.wonk-field-readout` | `#field`, `demo/field.html` | field.md |
| panels | `.wonk-panels`, `.wonk-panel`, `data-wonk-panels-toggle` | `#panels`, `demo/panels.html` | panels.md |
| radio | `.wonk-radio`, `.wonk-radio--dock`, `data-wonk-radio` | `demo/radio.html` | radio.md |

base JS API (`window.wonk`), full list in components.md:

| call | what it does |
|---|---|
| `wonk.init(scope?)` | wire all `data-wonk-*` + tabs + menus + reveal in injected DOM; idempotent per element |
| `wonk.toast(msg, kind?, ms?)` | show a toast (ok/warn/err/info) |
| `wonk.fmt.num/compact/money/pct/duration/date/delta` | format values as strings; unknown input returns `—` |
| `wonk.setPair(name)` / `wonk.setTheme("paper"\|"dark")` | switch pair / theme |

`wonk.init()` does not initialize any optional pack, each one wires itself.

## instruments and draft state

the hard rule: `input` previews a local value only, cheap, no backend call.
`change` fires once, on commit (release, enter, blur, radio selection, a
stepper click), and means the user finished setting this value, it commits
a draft, nothing more. `change` is never a license to run a query by
itself, gate any real backend call behind an explicit run/apply action
that reads the draft state these controls already hold. an invalid draft
(out of range, empty, crossed range) blocks the commit and stays on screen
exactly as typed, never silently clamped or reverted. never fabricate
activity: VU and scope helpers synthesize decorative data, use native
meters and progress elements for measured values. a channel strip's lamp
meter shows the strip's own value, or a real reading you pass to
`meter(fraction)`.

full config attributes, per-control `input`/`change` behavior, validation
rules, and lifecycle: [references/instruments.md](references/instruments.md).

## code highlighting and json editor

`assets/wonk-code.css` + `assets/wonk-code.js` add real syntax highlighting
for `.wonk-pre > code` blocks and a labeled JSON editor
(`.wonk-json-editor`). built on **Prism 1.29.0**, vendored locally under
`assets/vendor/prism/` (committed, so the app works offline) plus a
`LICENSE` file (MIT, Copyright Lea Verou). no custom tokenizer, every
highlight goes through `Prism.highlight()`.

| file | grammar(s) |
|---|---|
| `prism-core.min.js` | core engine, mandatory, load first |
| `prism-markup.min.js` | `markup` (`html`, `xml`, `svg`) |
| `prism-css.min.js` | `css`, needs markup loaded first |
| `prism-clike.min.js` | `clike`, base for `javascript` |
| `prism-javascript.min.js` | `javascript` (`js`), needs `clike` |
| `prism-json.min.js` | `json` (`webmanifest`) |
| `prism-sql.min.js` | `sql` |
| `prism-bash.min.js` | `bash` (`sh`, `shell`) |

markup contract:

```html
<pre class="wonk-pre"><code data-language="json">{"event": "purchase"}</code></pre>
```

`data-language` selects the grammar. `render(el, value, language)` defaults
`language` to `"json"` when omitted. `init()` does **not** apply that
default, it only wires elements matching `pre code[data-language]`, so a
block with no `data-language` attribute is invisible to `init()` and never
gets auto-highlighted, call `wonkCode.highlight(el, language)` on it
directly instead.

size limits, main-thread work: `Prism.highlight()` and
`JSON.parse`/`JSON.stringify` run synchronously, no worker. two independent
200,000-character bounds: `MAX_HIGHLIGHT_CHARS` gates `highlight()` (skips
tokenizing past it, shows plain safe text instead), `MAX_FORMAT_CHARS` gates
the editor's `format()`, checked against the raw draft **before**
`JSON.parse` runs, so an oversized paste never pays for a parse-and-
restringify either.

JSON round-trip caveats, `format()` uses plain `JSON.parse` +
`JSON.stringify(v, null, 2)`, not a format-preserving parse:

- **precision**: numbers beyond `Number.MAX_SAFE_INTEGER` (2^53-1) lose
  precision as a real double rounding, `9007199254740993` round-trips to
  `9007199254740992`. keep large IDs or monetary minor units as JSON
  **strings** if exact round-trip matters.
- **duplicate keys**: collapse to the last one, this is native `JSON.parse`
  behavior, not a bug in this pack.
- **caution, key order**: integer-like keys (`"0"`, `"1"`, `"42"`) get
  reordered ascending, ahead of every other key, regardless of where they
  appeared in the source, this is the JS object-key spec, not this pack.
  non-numeric keys keep their original insertion order. example:
  `{"b":1,"2":2,"a":3,"1":4}` formats to `{"1":4,"2":2,"b":1,"a":3}`. don't
  rely on ordering for numeric-looking keys in a plain object.

full JS API (`highlight`, `render`, `init`, `destroy`, `jsonEditor`,
`vendorReady`, and the frozen contract values), the editor markup contract,
and the browser checks: [references/code.md](references/code.md).

## framework lifecycle

in React, Vue, or Svelte, give an imperative widget (knob, fader, code
block, motion target) a dedicated DOM node the framework does not reconcile
internally. wire it after mount, tear it down before unmount:

```js
useEffect(() => {
  const panel = panelRef.current;
  wonkControls.init(panel);
  return () => wonkControls.destroy(panel);
}, []);
```

strict-mode remounts must not duplicate listeners, each pack's `init()` is
idempotent per element, calling it twice on the same node is safe.

- `wonk.init(scope)`: base behaviors (jitter, glyph morph, tabs, menus,
  secrets, reveals), idempotent per element: calling it again on the same
  subtree after a render wires only the elements it has not seen.
- `wonkControls.init(scope)` / `.destroy(scope)`: instruments.
- `wonkMotion.play(el, name)` / `.cancel(el)`: one-shot effects, cancel
  before removing the target, the app owns DOM removal and focus.
- `wonkCode.init(scope)` / `.destroy(scope)`: code blocks and JSON editors.

no pack is initialized by `wonk.init()`, wire each one you use. full
stack-specific wiring (Tailwind, shadcn/Radix, vanilla, no-build apps):
[references/adapters.md](references/adapters.md).

## galleries and section markers

`demo/index.html` is long by design, a full component catalog on one page.
every markup block is wrapped in a matching pair of one-line HTML comments,
`SECTION:name START` and `SECTION:name END`. `demo/catalog.js` uses the
same markers around its matching script blocks. work on one family without
reading the whole file:

```sh
grep -n "SECTION:instruments" demo/index.html demo/catalog.js
```

then read only between the START and END lines. section names, in document
order: chrome, hero, type, color, buttons, forms, badges, cards, table,
tabs, overlays, code, charts, field, live, nav, alerts, disclosure, panels, exotic,
empty, instruments, datatools, drill, motion, footer. `boot` is script-only. `drill`
keeps its script inline in its own section. `field` draws from the seeded
fixture in `demo/field-fixture.js`, shared with `demo/field.html`. before committing a change to either file, confirm the count
of `SECTION:` lines with the START word equals the count with the END word:

```sh
grep -c "SECTION:.* START" demo/index.html; grep -c "SECTION:.* END" demo/index.html
grep -c "SECTION:.* START" demo/catalog.js; grep -c "SECTION:.* END" demo/catalog.js
```

## validation

run `npm install` once, then run every check suite headless:

```sh
npm test                    # all suites
npm test -- controls        # one suite by name (list several to run several)
```

`npm test` serves the repo root, opens each suite's gallery in headless
Chromium, prints one `PASS`/`FAIL` line per check, and exits non-zero on
any failure or uncaught page error. the GitHub Pages deploy runs it first.
before the browser starts it runs three static checks and exits on a failure:
`version` (`VERSION` against every asset header), `emoji` (no emoji glyphs in
demo and template HTML), and `fonts` (every font file `wonk-fonts.css` names
exists, with its license).

| suite | page | global |
|---|---|---|
| `base` | `demo/index.html` | `wonkBaseChecks` |
| `code` | `demo/index.html` | `wonkCodeChecks` |
| `controls` | `demo/instruments.html` | `wonkControlsChecks` |
| `motion` | `demo/motion.html` | `wonkMotionChecks` |
| `radio` | `demo/radio.html` | `wonkRadioChecks` |
| `data` | `demo/index.html` | `wonkDataChecks` |
| `charts` | `demo/index.html` | `wonkChartsChecks`: the charts pack, then the gallery's own wiring: the field section (both fields, the shared time strip, switch and readout) and the channel strips |
| `gallery` | `demo/index.html` | smoke: both fields, the time strip, the legend, a lit strip lamp, the zones fader, the panels section, and the nav links to the field and the panels exist |
| `template` | `templates/app.html` | smoke: page loads with no errors and key selectors exist |
| `refined` | `demo/refined.html` | `wonkRefinedChecks`: palette contrast/persistence, grouped entry, inline drills, glyph lifecycle |
| `studies` | `demo/review.html` | `wonkStudyChecks`: selected reading, editing and workspace interactions |
| `study-baseline` | `demo/compare.html` | `wonkStudyChecks`: approved baseline contracts |
| `studio` | `demo/studio.html` | `wonkStudioChecks`: the study prototypes of rounds 11-15 (knobs, data scope, fader banks, meters, 3D field picking, time strip) |
| `panels` | `demo/panels.html` | `wonkPanelsChecks`: structure and aria, toggle and the all-panels button, swap, mouse and touch drag, Escape and cancel, Alt+Arrow, save and restore with stale ids, two grids, re-render, errors, unreadable storage, tile mode, columns |
| `field` | `demo/field.html` | `wonkFieldChecks`: option validation, picking in both modes, live mode switch, keyboard reading, flat and raised views, drag, legend repaint, time strip scrub and play, table recipe, lifecycle |

the console path still works: serve the repo, open the page, and run
`await wonkControlsChecks.run()` (or any global above); it returns
`{passed, failed, results}`.

separately check keyboard interaction, dark/paper readability, mobile overflow, and
actual OS reduced motion. these reference implementations still need
validation in the consuming app.

audit an existing app for drift:

```sh
grep -rEn "#[0-9a-fA-F]{3,8}" src/ | grep -v wonk-tokens.css   # colors outside tokens
grep -rn "border-radius" src/ | grep -Ev "4px|999px"           # off-contract radius
grep -rEn "bg-gray-|text-slate-|border-zinc-" src/             # tailwind default grays
```

self-audit before calling anything done:

- [ ] static colors live in `wonk-tokens.css`; generated colors come only from the validated palette API
- [ ] both themes screenshotted, nothing unreadable in either
- [ ] labels mono/uppercase/tracked, headings mixed-case, numbers tabular mono
- [ ] charts themed from chart tokens, legend and tooltip present
- [ ] one pair only, `-text` variants used for all colored text
- [ ] jitter only on live/loading, reduced motion respected
- [ ] exact entry, keyboard, pointer cancellation, disabled, invalid states tested
- [ ] draft changes never trigger expensive queries
- [ ] empty, unknown, stale, partial, and error states have distinct copy
- [ ] tables scroll locally on mobile, dialogs restore focus
- [ ] optional pack init/destroy tested, no duplicate event subscriptions
- [ ] at least one easter egg present, console shows the greeting

## migrating from jetbrains mono

`--ak-font-mono` changed from JetBrains Mono to IBM Plex Mono, and three
related tokens moved with it. update these in any app built against an
older WONK install:

| token | old | new |
|---|---|---|
| `--ak-font-mono` | `"JetBrains Mono"` (400/700) | `"IBM Plex Mono"` (400/500/600/700) |
| `--ak-text-xs` | `0.7rem` | `0.8rem` (12.8px) |
| `--ak-text-sm` | `0.8rem` | `0.875rem` (14px) |
| `--ak-track-label` | `0.2rem`, fixed | `0.06em`, relative to the element's own font-size |
| `.wonk-label` | color ink-3, weight 400 | color ink-2, weight 500 |

steps: swap the font link or self-hosted files for IBM Plex Mono 400/500/
600/700. no markup changes needed, components read the tokens, not a
literal font name. re-screenshot dark and paper, `--ak-track-label` is now
`em`-based so it scales with each element's own font-size and reads
slightly tighter on small labels than the old fixed rem value. drop any
app-local override that hardcoded `"JetBrains Mono"` or the old text-size
pixel values.

all galleries now request IBM Plex Mono. no code-section font override is needed.

## deeper reference

| file | covers |
|---|---|
| [references/cheatsheet.md](references/cheatsheet.md) | one row per component: the class, the JS call, the section to read |
| [references/pairs.md](references/pairs.md) | the five poster pairs, token roles, tuning rules |
| [references/components.md](references/components.md) | copy-paste markup for every base component, JS API |
| [references/hierarchy.md](references/hierarchy.md) | lead with the answer, detail behind a fold, plain copy |
| [references/instruments.md](references/instruments.md) | knob, fader, channel strip, bounded window, segmented selector, stepper |
| [references/data-tools.md](references/data-tools.md) | source channels, query state, filters, tables, selection, jobs |
| [references/motion.md](references/motion.md) | eight one-shot effects, cancellation, reduced motion |
| [references/code.md](references/code.md) | Prism vendoring, syntax highlighting, the JSON editor |
| [references/charts.md](references/charts.md) | Observable Plot theming, validated palettes |
| [references/field.md](references/field.md) | the 3D field (ridges, columns, flat), colour bands, the time strip |
| [references/radio.md](references/radio.md) | the shuffle player and its dock, hosting a catalog in a public bucket, the real-audio scope, album art |
| [references/adapters.md](references/adapters.md) | Tailwind, shadcn/Radix, vanilla wiring |
| [references/easter-eggs.md](references/easter-eggs.md) | hidden things, microcopy voice |
