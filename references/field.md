# WONK field and time strip

a field is a grid of rows by columns drawn in 3D on a 2D canvas: height is
the value, colour is one of six bands. a time strip is a scrubber with a
Play button that moves the field through time. no library, no WebGL.
`wonk-field.js` (`window.wonkField`, frozen: `field`, `time`, `legend`,
`bands`) is the contract. `demo/field.html` is the living gallery, open it,
don't just read this.

## load order

```html
<link rel="stylesheet" href="/wonk/wonk-fonts.css">
<link rel="stylesheet" href="/wonk/wonk-tokens.css">
<link rel="stylesheet" href="/wonk/wonk.css">
<link rel="stylesheet" href="/wonk/wonk-field.css">
<script defer src="/wonk/wonk.js"></script>
<script defer src="/wonk/wonk-field.js"></script>
```

paths assume WONK's `assets/` is served at `/wonk/` (see [README § install](../README.md#install)).

- `wonk-field.js` needs `wonk.js`: the field's default callout format is
  `wonk.fmt.compact`. without it `wonkField.field()` throws an Error that
  names the script tag.
- the Ridges / Columns and Flat / 3D switches in the examples are
  `.wonk-segmented` from the instruments pack (`wonk-controls.css`,
  `wonk-controls.js`). the field itself does not need that pack.
- the [table recipe](#table-recipe) needs `wonk-data.css` and `wonk-data.js`.
- every colour is an `--ak-*` token read at draw time. the pack adds no hex
  value. CSP: `script-src 'self'` is enough, the pack writes no `<style>`.

## when to reach for a field

use a field when the reader needs two things about every cell of a grid at
once: how much (height) and how bad (colour). services by hour, owners by
weekday, regions by product. the grid needs a natural order on both axes.

| the question | use |
|---|---|
| one number | a stat tile (`.wonk-stat`), not a field |
| one series over time | a line chart: [charts.md](charts.md) |
| exact values the reader will compare digit by digit | a table: [data-tools.md](data-tools.md#table-module) |
| the shape of each row, and where rows peak | field, `mode: "ridge"` |
| single cells, compared block to block | field, `mode: "columns"` |
| only the band of each cell, no volume | field, flat (`rise: 0`) |

- **ridges** (the default): one smooth trace per row, like a scope. best
  for rows with a shape, such as a daily rhythm. far rows stay visible
  behind near ones.
- **columns**: one block per cell. best when cells are separate things.
  tall near columns hide far ones, so let the reader turn the field.
  columns can also mark an earlier value on each block (`ghost`).
- **flat**: the same grid seen from above, a band map. it shows the colour
  of every cell with nothing hidden, and no volume. offer Flat and 3D as a
  switch: flat answers "where is the rate high", raised answers "how many
  events did that rate hit".

keep both forms behind a Ridges / Columns switch when the reader's question
can change. `setMode()` switches live and keeps the data, the view, and the
reading.

a field is not for precise reading by eye. always pair it with the
[readout](#readout-and-answer-line) and, when the numbers matter, the
[table recipe](#table-recipe).

## height is one honest scale

- the projection is orthographic: no perspective. equal values draw at
  equal heights anywhere on the field, near or far.
- `max` is the value drawn at full height. pick it once for everything the
  field will ever show (all days of a playback, all series of a switch), so
  a column never grows because the scale changed.
- height starts at zero. values below zero are invalid and throw.
- a value above `max` draws above the fitted box and can leave the canvas.
- the Height the reader sees can be scaled with `view({ scale })`, from
  0.25 to 1.5. it scales every cell alike.
- never fabricate values. a field with no data yet shows flat tiles in the
  lowest band; show a `.wonk-state` instead when the data is missing.

## the field: `wonkField.field(el, options)`

```html
<div id="volume"></div>
<p class="wonk-field-readout" id="volume-readout" aria-live="polite"></p>
```

```js
const field = wonkField.field(document.querySelector("#volume"), {
  label: "Events per hour by service on 2026-10-09. Height is volume, colour is error rate. Arrow keys read one cell.",
  cols: 24,
  rows: services.length,
  max: maxEventsPerHour,                 // the value drawn at full height
  rowDepth: 1.6,
  colLabel: (c) => `${String(c).padStart(2, "0")}:00`,
  rowLabel: (r) => services[r],
  colTicks: [0, 6, 12, 18],
  rowTicks: services.map((_, r) => r),
  onPick(cell, source) {                 // cell is { row, col } or null
    readout.textContent = cell ? describe(cell) : "Move over the chart, or focus it and use the arrow keys, to read one cell.";
  },
});
field.set({ value, band });              // rows * cols each, index = row * cols + col
```

`el` is an empty block element. the field owns it: it adds the class
`.wonk-field-plot`, replaces the children with one `<canvas>`, and fills
the element's height. the class is `.wonk-field-plot`, not `.wonk-field`:
`.wonk-field` is the base form field. set the height with
`--wonk-field-height` on the element or an ancestor (default
`clamp(340px, 33vw, 540px)`).

row 0 is the far row, the last row is nearest the reader. put the tall rows
at the back.

| option | what it does |
|---|---|
| `label` | required. the canvas `aria-label`. say what height and colour mean, and that arrow keys read a cell |
| `cols`, `rows` | required. whole numbers of 1 or more |
| `max` | required. a finite number above 0, the value drawn at full height |
| `colLabel(c)`, `rowLabel(r)` | required. the text for a column and a row, in ticks and in the callout |
| `mode` | `"ridge"` (default) or `"columns"` |
| `rowDepth` | how deep one row is, in column widths. default 1. 1.6 separates 8 ridges; 0.6 packs 60 |
| `dim` | `true` draws every ridge thin and unfilled except the selected one. for many rows. default `false` |
| `colTicks`, `rowTicks` | the column and row indexes that get a label. default `[]`. row labels that would overlap are skipped |
| `format(value)` | the value text in the callout. default `wonk.fmt.compact` |
| `peakLabel` | label the highest cell while the field is raised. default `true` |
| `onPick(cell, source)` | the reader's cell changed. `cell` is `{ row, col }` or `null`. `source` is `"pointer"`, `"keyboard"`, or `"api"` |
| `onView(view)` | the reader dragged the field. `view` is `{ yaw, pitch, rise, scale }` |

an unknown option, a missing required option, or a value of the wrong type
throws a `TypeError` or `RangeError` that starts with `wonkField.field:`.
nothing changes when a call throws.

the controller (frozen):

| member | what it does |
|---|---|
| `set({ value, band, ghost? }, { animate })` | new data. each list holds `rows * cols` items. `value`: finite, 0 or more. `band`: whole numbers 0 to 5. `ghost`: an earlier value per cell, drawn on columns only. `animate: true` glides to the new values in under a second; the default applies them at once |
| `view({ yaw, pitch, rise, scale }, { immediate })` | any subset. `yaw` -70 to 70 and `pitch` 20 to 90, in degrees. `rise` 0 (flat) to 1 (raised). `scale` 0.25 to 1.5. values outside are clamped. the view glides unless `immediate: true` |
| `mode`, `setMode("ridge" \| "columns")` | read the form; switch it live. data, view, cursor, and selection stay |
| `cursor({ row, col } \| null)` | mark a cell and call `onPick` with source `"api"`, or clear it |
| `select(row \| null)` | light one ridge and its row label. for [time as depth](#playback-or-time-as-depth) |
| `pick(x, y)` | the cell at a canvas point in CSS px, or `null` |
| `cellPoint(row, col)` | `[x, y]`, the canvas point of a cell's top. throws while the field has no size |
| `state` | `{ mode, target, shown, cursor, selected, peak }`. `target` is the view asked for, `shown` the view on screen. `peak` is `null` before the first `set()` |
| `canvas` | the `<canvas>` element |
| `destroy()` | see [lifecycle](#lifecycle) |

the default view is `{ yaw: -28, pitch: 38, rise: 1, scale: 1 }`.

### flat and raised

```js
const FLAT = { rise: 0, yaw: 0, pitch: 90 };
const RAISED = { rise: 1, yaw: -28, pitch: 38 };
look.addEventListener("change", (e) => field.view(e.target.value === "flat" ? FLAT : RAISED));
form.addEventListener("change", (e) => field.setMode(e.target.value));
```

`look` and `form` are `.wonk-segmented` fieldsets ([instruments.md](instruments.md#segmented-selector-wonk-segmented)).
flat shows the tiles in both modes. a drag turns the field only while it is
raised. to return to the angle the reader left, keep the last `onView`
value and pass it back with `rise: 1` (`demo/field.js` does this).

### gestures

| input | what it does |
|---|---|
| pointer move | reads the cell under the pointer. ridges: the nearest point within 18px. columns and flat: the tile or block under the pointer |
| pointer leaves | clears a reading the pointer made |
| drag | turns the field: 0.35 degrees per px across (yaw), 0.3 degrees per px down (pitch). raised only |
| tap or click | reads the cell at that point |
| arrow keys | move the reading one cell. the first key starts at the highest cell |
| Home, End | first and last column of the row |
| Escape | clears the reading |

on touch screens a vertical swipe scrolls the page (`touch-action: pan-y`);
a sideways drag turns the field.

### readout and answer line

the canvas callout shows a compact value. the app owns the exact words:

- an **answer line** above the field, computed from the data: "Fri
  2026-10-09: 390,629 events". full quantities use `wonk.fmt.num`.
- a **readout** under it, `p.wonk-field-readout` with `aria-live="polite"`,
  written in `onPick`. give it a resting text that says how to read a cell.
  write every number in full: "query / 16:00 / 6,610 events / 13.6% errors
  / 900 failed".

## colour bands and the legend

```html
<div id="volume-legend"></div>
```

```js
wonkField.legend(document.querySelector("#volume-legend"), {
  title: "Error rate",
  labels: ["<1%", "1-2%", "2-4%", "4-8%", "8-16%", "16%+"],
});
```

- a band is a whole number 0 to 5. the app decides the edges and turns each
  cell's measure into a band; the field only draws it.
- the ramp, low to high: two quiet steps of `--ak-a1`, `--ak-a1`,
  `--ak-warn`, a mix of warn and err, `--ak-err`. it follows the pair and
  the theme. `--ak-err` stays the hottest colour on screen, so use bands
  for a measure where high is bad, or at least notable.
- `wonkField.bands()` returns the six colours for the current theme, for an
  app that draws its own key.
- `legend(el, { title, labels })` needs exactly six labels, lowest band
  first. it adds `.wonk-field-legend`, builds the swatches with DOM APIs,
  repaints on theme, pair, and palette changes, and returns `{ destroy() }`.
- always show the legend. colour is never the only signal: the readout and
  the table carry the number behind each band.
- the band colours are not machine-validated for colour-blind separation
  the way the chart series are. in `ancient` the accent and the error
  colour sit close. do not make a decision depend on telling two bands
  apart by eye.

## the time strip: `wonkField.time(el, options)`

```html
<div id="volume-time"></div>
```

```js
const strip = wonkField.time(document.querySelector("#volume-time"), {
  label: "Day shown, from the last 60 days",
  count: 60,                               // steps
  totals,                                  // 60 numbers, the trace
  index: 59,                               // start step, default the last
  valueText: (i) => dayLabel(i),           // "Fri 2026-10-09"
  major: [{ index: 0, text: "Sep 01" }, { index: 30, text: "Oct 01" }],
  minor: mondays,                          // faint ticks
  onTime(t, { index, settled }) {
    field.set(sampleAt(t));                // cheap and local, every frame
    if (settled) loadDetails(index);       // expensive work only at rest
  },
});
```

the strip adds `.wonk-time` to `el` and builds a Play button
(`button.wonk-btn.wonk-time-play`) and a strip holding a hidden canvas and
a native `input[type=range]`. the range is invisible and sits over the
drawing, so keyboard, screen readers, and touch use the platform control.
set the height with `--wonk-time-height` (default 68px).

| option | what it does |
|---|---|
| `label` | required. the range's `aria-label` |
| `count` | required. the number of steps, 2 or more |
| `totals` | required. `count` numbers, 0 or more: the trace under the playhead |
| `valueText(i)` | required. the words for step `i`, the range's `aria-valuetext` |
| `index` | the start step. default `count - 1` |
| `speed` | steps per second while playing. default 4 |
| `major` | `[{ index, text }]`: a strong tick with text under it, such as month starts |
| `minor` | step indexes that get a faint tick, such as Mondays |
| `onTime(t, { index, settled })` | time moved. `t` is a fractional step, `index` is `t` rounded, `settled` is true when the strip rests on a whole step |

| member | what it does |
|---|---|
| `index` | the whole step the strip rests on, or glides to |
| `t` | the fractional step on screen |
| `playing` | true while Play runs |
| `speed` | read or set steps per second. a value that is not a finite number above 0 throws |
| `set(index)` | glide to a whole step. stops playback. a fraction or an index out of range throws |
| `play()`, `pause()` | what the button does |
| `range`, `playButton` | the two elements |
| `destroy()` | see [lifecycle](#lifecycle) |

behaviour:

- a scrub glides `t` to a whole step, so a view at rest always shows one
  real step, never a blend.
- Play moves `t` at `speed` steps per second and stops on the last step.
  Play on the last step starts again from the first. a scrub, `set()`, or
  Pause stops playback; Pause then glides to the nearest whole step.
- the button's text is Play or Pause, and it carries `aria-pressed`.
- `onTime` first runs inside `wonkField.time()`, before it returns. draw
  the first state there. do not read the controller in that call, use the
  arguments.
- `onTime` runs on every frame while time moves. keep it to local drawing:
  `field.set()` and an answer line. start a query, rebuild a table, or
  write to an `aria-live` region only when `settled` is true. this is the
  [draft-state rule](instruments.md#the-hard-rule-change-commits-a-draft-it-never-runs-a-query)
  for time.
- between whole steps the app decides what to draw. the demo fixture
  (`demo/field-fixture.js`) blends the two neighbouring days linearly. words and numbers on the page always
  come from a whole step.

## playback or time as depth

two ways to put time on a field. AK prefers playback; both ship.

| | playback | time as depth |
|---|---|---|
| what it is | one field for one step; the strip plays through the steps | one ridge per step, the oldest at the back; the strip lights one |
| keeps | the full split (services by hour) | every step visible at once |
| gives up | seeing two steps at once | one dimension: the rows become time |
| wire it | `onTime: (t) => field.set(sampleAt(t))` | `onTime: (t, { index }) => field.select(index)` |
| field options | either mode | `mode: "ridge"`, `dim: true`, `rowDepth` near 0.6, `rowTicks` on week starts |

use playback when the reader asks "what did this day look like". use time
as depth when the reader asks "when did the shape change". on columns,
playback can also mark the value from an earlier step on each block: pass
it as `ghost`. a thin outline above a column means the earlier value was
higher, a notch on the column means it was lower.

## keyboard and accessibility

- the field canvas is a tab stop with `role="img"` and the `label`. it
  shows a focus ring. arrow keys, Home, End, and Escape read cells and call
  `onPick`; the app's `aria-live` readout speaks them.
- a screen reader in browse mode may not pass arrow keys to the canvas. the
  [table recipe](#table-recipe) is the complete path to the numbers. ship
  it whenever the values must be readable, as for a chart
  ([charts.md](charts.md)).
- the time strip is a native range: arrow keys step by one, Home and End
  jump to the ends, and `aria-valuetext` names the step in words. its focus
  ring draws around the strip.
- reduced motion: the view, the data, and a scrub apply at once, with no
  glide. Play moves one whole step every 700ms.
- no status by colour alone: bands always come with the legend, the
  readout, and the numbers.
- no hover-only content: everything the pointer reads, the keyboard reads.
- a field redraws by itself when its size, the theme, the pair, or a
  generated palette changes. do not redraw by hand.

## table recipe

the pack has no built-in table. put a `wonkData.table` in a fold under the
field. place the table host directly in the `<details>`, not in `.body`:
`.wonk-fold > .body` caps prose at 65ch.

```html
<details class="wonk-fold" id="volume-fold">
  <summary>Read this day as a table</summary>
  <div id="volume-table"></div>
</details>
```

```js
let table = null;
function syncTable() {
  if (!fold.open) return;                              // build only when opened
  if (table) { table.setRows(rowsFor(day)); return; }
  table = wonkData.table(document.querySelector("#volume-table"), {
    caption: "Events by service and hour for the day on the time strip",
    captionHidden: true,
    columns: [
      { key: "service", label: "Service" },
      { key: "hour", label: "Hour / UTC" },
      { key: "events", label: "Events", type: "num", total: true },
      { key: "rate", label: "Error rate", type: "pct", format: { digits: 1 } },
    ],
    rows: rowsFor(day),                                // each row keeps its { row, col }
    sort: { key: "events", dir: "desc" },
    limit: 12,
    onRowAction: (row) => field.cursor({ row: row.row, col: row.col }),
    actionLabel: (row) => `${row.service} at ${row.hour}: mark on the chart`,
  });
}
fold.addEventListener("toggle", syncTable);
// in onTime: if (settled) syncTable();
```

the row action marks the same cell on the field, so the table and the
field stay one reading.

## lifecycle

```js
const field = wonkField.field(el, options);
field.destroy();   // before the node goes away
```

- `field()`, `time()`, and `legend()` each own their element. calling one
  again on the same element destroys the first instance, then builds the
  new one. strict-mode remounts do not duplicate listeners.
- `destroy()` cancels animation frames and timers, disconnects the resize
  observer, removes every listener, empties the element, and removes the
  class the pack added. a second `destroy()` does nothing.
- after `destroy()`, every other method throws.
- all instances share one theme observer on `<html>` (`data-theme`,
  `data-pair`, inline `style`) and one `wonk:themechange` listener. the
  last `destroy()` removes both.
- in React, Vue, or Svelte: give each of the three a node the framework
  does not render into, build after mount, destroy before unmount.
- pause a playing strip when its view is hidden (a tab, a route): `strip.pause()`.

## selectors, for automated checks

| part | selector | state lives on |
|---|---|---|
| field | `.wonk-field-plot > canvas[role="img"]` | `controller.state`, `controller.mode`; label in `aria-label` |
| readout | `.wonk-field-readout[aria-live]` | text content, written by the app |
| legend | `.wonk-field-legend`, `.wonk-field-legend-title`, `.wonk-field-legend-item > i` | swatch colour in the `i` element's inline `background` |
| time strip | `.wonk-time` | `controller.index`, `.t`, `.playing` |
| play button | `.wonk-time-play` | `aria-pressed`, text Play or Pause |
| time range | `input.wonk-time-range` | native `value`, `aria-valuetext` |

to test a pick without pixel math: `field.pick(...field.cellPoint(row, col))`
returns that cell when nothing nearer covers it. synthetic `PointerEvent`s
need `pointerId: 1` and `button: 0`, since the field captures the pointer.

browser checks: `npm test -- field` (`demo/field-checks.js`,
`window.wonkFieldChecks`).
