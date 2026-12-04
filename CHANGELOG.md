# Changelog

This file is the upgrade guide for apps that vendor a copy of `assets/`.
`VERSION`, the first header line of every asset, `wonk.version`, and the
`--wonk-version` token always carry the same number; `npm test` fails when
they differ.

## 0.6.1 (2026-12-03)

Copy the complete `assets/` folder (two new files) and update the
consuming app's version pin. Nothing changes on screen without an edit
in the app. Every asset header now says 0.6.1.

- **Panels pack (new).** `wonk-panels.css` + `wonk-panels.js`
  (`window.wonkPanels`: `init`, `panels`). A `.wonk-panels` grid
  (`data-cols` 1, 2, 3, 4, or `row`) of `.wonk-panel` sections that roll
  up with a stagger, show a peek value while closed, and trade places when
  one is dragged onto another (whole header, no grips; touch holds 300ms;
  Alt+Arrow on a focused head). `data-closed="tile"` keeps a closed panel's
  cell and shows its headline number. `data-panels-key` saves order and
  open state to `localStorage`; every change fires `wonk:panels`.
  `data-wonk-panels-toggle` is one button that reads "Collapse all" or
  "Expand all". Under 760px every grid is one column. references/panels.md
  has the contract; `demo/panels.html` is the gallery.
- **Loads under jsdom.** No asset calls `window.matchMedia` or touches a
  canvas at load any more. With no `matchMedia` (jsdom, vitest), every
  media query reads as not matching. Apps can drop their `matchMedia`
  and `CSS` polyfills from unit tests that only load WONK. `wonk-motion.js`
  still needs `wonk-tokens.css` in the page (it reads durations at load,
  by design). `wonkField` now throws a named error when the page has no 2D
  canvas, at the first draw instead of at load.
- **One copy per page.** Every asset checks for its own global. A second
  copy warns that it "is already loaded" and that "this copy did nothing",
  and returns. The check is an own property of `window`, so an element
  with `id="wonk"` (or `id="wonkPanels"`, …) is not taken for a loaded copy.
  Before, a second `wonk.js` wired every delegated listener twice (row
  toggles flipped open and shut). A loader still should not add a second
  copy of a stylesheet: a late `wonk.css` overrides the app's own CSS.
- **Radio prefix.** `wonkRadio.mount(el, { prefix })` now wins over
  `data-prefix` when the bucket comes from `data-bucket`, as radio.md
  says. Before, the option was ignored there.
- **Docs.** The README drift-test example pins 0.6.1. code.md names the
  `data-wonk-code-skipped` marker a size-limited block gets.
- **Checks** (nothing to copy). `npm test` adds a jsdom load check (every
  asset, then each asset twice; new dev dependency `jsdom`), the `panels`
  suite, and panels selectors in the `gallery` smoke suite.

## 0.6.0 (2026-11-30)

Copy the complete `assets/` folder and update the consuming app's version pin.
The choices from design rounds 11-15 are now reusable. Two things change on
upgrade without any edit in the app: the knob looks different and is larger,
and `wonk-controls.js` now needs the 0.6.0 `wonk.js`.

- **Knob v2.** `wonk.knob` is now an arc dial: a 270 degree track, an accent
  arc for the value, and a tick at the default. The markup, events, handle
  and keyboard are unchanged. New: 160px of drag covers the range (it was
  100px), Shift drags at one tenth speed, double-click resets to
  `data-default` (else the starting value), the pointer glides (not under
  reduced motion), the number shows comma grouping, and the exact editor is a
  grouped text field. **Check layouts:** the dial is 76px (it was 56px) and
  the knob has a 96px minimum width. The unit is lower-case. A typed off-step
  value now snaps on commit; before, it was rejected.
- **`wonk.numberInput`.** The grouped number adapter moved into `wonk.js`.
  `wonkControls.numberInput` is the same function. Its error messages now
  start with `wonk.numberInput:`. `wonk-controls.js` throws on load when
  `wonk.numberInput` is missing: do not mix it with an older `wonk.js`.
- **Channel strip.** `.wonk-strip`, wired by `wonkControls.strip(el)` and
  `wonkControls.init`, is an upright fader with a 20-lamp meter. The meter
  shows the value, or a real reading through `handle.meter(fraction)`.
  `data-meter="shade"` (default) gets stronger toward the top;
  `data-meter="zones"` turns amber, then red, at `data-warn` and `data-err`.
  `.wonk-strips` lays a bank out. instruments.md § channel strip.
- **Field pack (new).** `wonk-field.css` + `wonk-field.js`:
  `wonkField.field` draws a value over two dimensions as ridges or columns on
  a 2D canvas, flat or raised, with drag to turn and keyboard cell reading;
  `wonkField.time` is a time strip with Play; `wonkField.legend` and
  `wonkField.bands` give the six colour bands. No library. The root class is
  `.wonk-field-plot`. field.md has the contract. The template has a field
  panel; it also loads the instruments pack for its two switches.
- **Fader feel.** The horizontal fader's fill is now a ramp: quiet at the low
  end, full accent at the high end. `data-fill="zones"` turns it amber at 70%
  and red at 90% (`--wonk-fader-warn`, `--wonk-fader-err`). The grip lines now
  run across the direction of travel, so the accent line marks the value.
  A held grip (fader and strip) widens that line and gets an accent border
  and a halo; the cursor is `grab` / `grabbing`. **This changes the look of
  every `.wonk-fader`** with no edit in the app.
- **Fader pixels.** The grip lines use whole-pixel stops over a solid base,
  so the track no longer shows through them, and they stop inside the grip's
  border. Firefox gets the same three-line grip. The track outline is an
  inset shadow, so the grip covers the track end at min and max. Outer sizes
  are unchanged (10px track, 26 x 34px grip).
- **Sharp scope.** `[data-wonk-scope]` sizes its canvas by
  `devicePixelRatio` and resizes only when its size changes.
- **Cleanup.** Duplicate `.wonk-knob` rules merged in `wonk.css`.
- **Galleries and checks** (nothing to copy). The main gallery has a field
  section and channel strips. Every gallery now loads `wonk-fonts.css`, the
  no-flash snippet, and `wonk.theme.init()`, so none calls a font CDN and a
  saved theme applies everywhere. `npm test` adds the `field` and `studio`
  suites, a `gallery` smoke suite, and a check that every file
  `wonk-fonts.css` names exists. `npm run serve` lists every page.

The six band colours of the field pack and the strip's `zones` are not
validated for colour-blind contrast; always pair them with text.

## 0.5.0 (2026-11-13)

Copy the complete `assets/` folder and update the consuming app's version pin.
Nothing existing changes behavior except the inline drill layout.

- **Inline drill width.** `wonkData.inline()` folds now use the full width of
  their host, and the table lines up with the host's left edge (the drill body
  drops the fold rail). Before, the `.wonk-fold > .body` 65ch reading cap squeezed the
  records table to about 590px and made it scroll sideways in a wide rack.
  Prose folds keep 65ch. Delete any app-local
  `.wonk-inline-drill > .body { max-width: none; }` override.
- **Rest glyph.** `data-glyph-rest` on a `data-wonk-glyph` keeps the markup
  glyph at rest and restores it on leave, blur, Escape, disabled, and reduced
  motion. Hover or keyboard focus cycles. `handle.setActive(bool)` cycles at
  `data-glyph-active-ms` (default 700) for "playing" or "working". Apps that
  forked the glyph engine for icons can delete the fork.
- **Icon glyphs.** `.wonk-icon-glyph` sets a fixed-width text glyph icon:
  `--ak-ink-2`, accent on hover, button color on danger and primary.
  components.md § icon glyphs lists text-safe glyphs and glyphs that draw as
  emoji. `npm test` fails on emoji glyphs in demo and template HTML.
- **Tight button tracking.** `--ak-track-btn-tight` (0.06em) and
  `.wonk-btn--tight` for dense mono button grids.
- **Density floor.** hierarchy.md: compact rows keep at least 10px vertical
  padding, and gutters stay at least `--ak-s4`, also in narrow surfaces.

## 0.4.0 (2026-10-30)

Copy the complete `assets/` folder and update the consuming app's version pin.
The design-study choices are now reusable APIs and styles.

- **Saved dice palettes.** `wonk.palette.init`, `generate`, `roll`, and
  `mount`, plus `data-wonk-palette`, provide the five presets and a generated
  accent pair. Seeds persist in local storage, then session storage, with an
  in-memory fallback. Dark/paper surfaces remain stable. Generated text and
  button colors pass contrast checks; chart slots retain one validated preset
  set. Repeated rolls emit `wonk:themechange` and repaint charts.
- **Console faders and grouped entry.** Faders use an 8px track and 24 x 32px
  grip. `data-grouped` enables comma-separated exact entry. The new
  `wonkControls.numberInput` adapter supports standalone quantities; use its
  numeric `value`, not the formatted string. Faders add `draftValue`.
  Existing non-grouped number fields retain their contract.
- **Inline records.** `wonkData.inline(host, opts)` owns one fold per host.
  Declarative drill triggers inside a section or rack open inline by default.
  Factories can supply a dedicated `target`. Direct `drill()` without a target
  retains its modal behavior for compatibility; `presentation: "modal"`
  explicitly opts a declarative trigger back in. New record workflows use inline.
- **Motion.** Panel entrance is 6px over 250ms. Value-change feedback lasts
  800ms with a held peak and slow fade, without scaling text. The new required
  `--ak-t-feedback` token and script budget ship together. Copy tokens, CSS,
  and JS together; custom isolated test documents must include this token.
- **Glyphs.** The base pack includes 561 symbols with nonrepeating shuffle
  cycles, 200ms hover cadence, finite click/keyboard bursts, and a disposable
  handle. `.wonk-glyph` is unframed. `data-glyph-idle="0"` disables idle
  cycling; the legacy 1500ms idle default remains available.
- **Compositions.** Compact table rows, `.wonk-reading`, `.wonk-advanced`,
  and the stacked `.wonk-workspace` family encode the approved defaults.
  Application-specific validation, filtering, and save logic remain in the app.

Start with `demo/refined.html` for the shipped APIs. The design comparisons
remain available as reference material. No new package or external service is
required. Generated-palette restoration occurs during base initialization;
the existing no-flash snippet still restores only dark/paper.

Release review also covered external theme-switcher repainting, numeric
precision and comma-boundary editing, native reset validity, reduced-motion
glyph starts, and inline focus/replacement safety. Inline subtitles remain
visible, and the workbench clears an inspector when its record leaves the
applied result. Invalid motion names reject without interrupting a valid effect.

## 0.3.0 (2026-09-24)

Upgrading from 0.2: copy the whole `assets/` folder again, bump the pinned
version in the drift test, then check these:

- **Element defaults weigh less.** `.wonk h1`-`h4`, `.wonk p`, and
  `.wonk small` became `:where(.wonk) …` (specificity 0,0,1, like links in
  0.2). Any class on those elements now wins, so a class that used to lose
  applies: `p.wonk-help` shows the muted help color, `p.wonk-help--error`
  turns red, and `h2.wonk-sr` gets its -1px margin. An app element rule
  loaded after `wonk.css` wins too. Tailwind apps: read the new cascade
  section in `references/adapters.md`.
- **Compact numbers round the standard Intl way.** `wonk.fmt.compact(n)` and
  `wonk.fmt.money(n, { compact: true })` without `digits` print `$971K` (was
  `$971.1K`), `$46K` (was `$45.6K`), `$1.2M`, `$12M`. `digits: 1` gives the
  old output.
- **CSV date columns write what the table shows.** `wonkData.toCSV` and
  Download CSV write a `date` column as `YYYY-MM-DD`, or
  `YYYY-MM-DD HH:MM UTC` with `format: { time: true }`, not an ISO timestamp.
  A text column for dates is no longer needed. The formula guard now also
  catches `=`, `+`, `-`, or `@` after leading whitespace, and a leading LF.
- **Hints.** A mouse click that focuses a checkbox or button no longer opens
  a box that stays until blur; keyboard focus still shows one, and screen
  readers get the description either way. The box goes above or beside its
  target when below would cover another control. Escape is cancelled only
  when the box shows the focused element's hint: a hover hint closes and the
  same Escape reaches the app's dialog or editor. wonk.js no longer adds a
  `tabindex` inside `aria-hidden` content (it adds one once `aria-hidden`
  comes off), or to a `.wonk-term` with no hint of its own inside a
  control's `<label>`: the `data-tip-focus="off"` added for those cases can
  go (it still works).
- **`<button class="wonk-card wonk-stat">` keeps the card** (padding,
  border, fill, `--accent`, `--flat`). App rules that rebuilt the card can go.
- **Small fixes.** `.wonk-kv` stacks each term over its value under 640px,
  and its value column no longer overflows. The fold card's `+` stays top
  right on a wrapped summary. A table header with a hint gets the dotted
  term underline. `wonk.js` loads in a window with no `CSS` object (jsdom,
  vitest): a test stand-in for `CSS.supports` can go.
- **New:** `wonk:fold` (row toggles and keyed `<details>`),
  `wonk.foldAll(root, open, { nested: false })`, `wonk:tabchange`;
  `wonkData.table` `detail` may return a function (built when the row first
  opens), `rowClick`, `actionLabel`, and the `wonk-data:render` event;
  `wonkData.drill` `note`.
- **Docs:** the Tailwind `tok()` helper for opacity modifiers and where
  `wonk.css` goes in the cascade, apps with their own theme switcher,
  where a hint may go, the segmented control's `set()` for controlled
  frameworks, and drift checks that run in CI (README § install, step 4).

## 0.2.0 (2026-09-24)

Upgrading from 0.1 (no version stamp). Copy the whole `assets/` folder
again, then check these:

- **Paper token values changed.** Paper `--ak-ink-3`, `--ak-ok`, `--ak-warn`,
  some `--ak-err`, and some `--ak-a1` values are darker, so text passes
  4.5:1. Several now sit at exactly 4.50:1. An app that overrides these
  tokens must re-check contrast.
- **`data-theme="light"` is an alias of paper.** Same selectors, same values.
- **`setTheme` and `setPair` throw on unknown names.** A typo used to fail
  silently. `wonk.theme.init()` persists the theme as `wonk-theme`, and
  the no-flash snippet in README § install applies it before first paint.
- **Hints: `.wonk-tip` became `data-tip`.** Put `data-tip="…"` (alias
  `data-hint`) on any element. `wonk.js` shows it on hover, focus, and tap,
  and describes it to screen readers. Old `.wonk-tip` markup still works.
  Replace native `title=` help text with `data-tip`.
- **wonk.js shows every `data-hint` too.** An app with its own `data-hint`
  tooltip handler shows two boxes: remove the handler. Never use `data-tip`
  or `data-hint` as a lookup key for app code; wonk.js shows its value.
- **wonk.js owns the `.wonk-tabs` arrow keys.** Remove an app's arrow-key
  handler on tabs, or each key press moves two tabs.
- **`button.wonk-stat` resets card chrome.** In 0.2,
  `<button class="wonk-card wonk-stat">` has no card padding or border
  (fixed in 0.3.0).
- **`wonk.init(scope)` is idempotent.** Call it again after each render;
  it wires only elements it has not seen.
- **Link rules no longer reach components.** `.wonk a` became a
  zero-specificity rule, and the hover underline applies only to links
  without a `wonk-*` class. An `a.wonk-btn` now has its full border and
  the button's ink color (it used to lose its bottom border and turn
  `--ak-a1-text`). An app CSS rule on plain `a` now wins over WONK's.
- **`.wonk-select` draws its own caret**, inset from the right edge
  (`appearance: none`, extra right padding). Multiple and sized selects keep
  the native list box.
- **Check suites return `{passed, failed, results}`.**
  `wonkControlsChecks.run()` used to return a bare array.
- **New in the base:** `.wonk-term` + `wonk.glossary()`, `wonk.tip()`,
  the disclosure family (`.wonk-fold`, `.wonk-card--fold`,
  `.wonk-row-toggle`, `.wonk-more`, `wonk.foldAll()`), `wonk.fmt`,
  `.delta--good`/`--bad`/`--neutral`, `button.wonk-stat`,
  `.wonk-value-link`, the `.wonk-shell` mobile drawer,
  `[data-wonk-theme-toggle]`, `.wonk-divider--live` (the scrolling square
  wave, live/loading only), `.wonk-main`/`.wonk-section`/`.wonk-row`/
  `.wonk-grid`/`.wonk-sr`, and `wonk.version`.
- **New packs:** data (`wonk-data.js`: `wonkData.table`, `wonkData.drill`),
  charts (`wonk-charts.js` with vendored d3 7.9.0 and Plot 0.6.17), radio
  (`wonk-radio.css`, `wonk-radio.js`, with album art read from each mp3's ID3 tag), and fonts (`wonk-fonts.css` with
  `fonts/`, so apps stop loading Google Fonts).
- **New starter:** `templates/app.html`.
