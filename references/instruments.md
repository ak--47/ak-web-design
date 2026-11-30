# WONK instrument controls

precision inputs for data tools: knobs, faders, bounded windows, segmented
selectors, steppers. built on `wonk.css` + `wonk.js`, not a replacement for
them. this file is the contract. `demo/instruments.html` is the living
gallery, open it, don't just read this.

## load order

```html
<link rel="stylesheet" href="../assets/wonk-tokens.css">
<link rel="stylesheet" href="../assets/wonk.css">
<link rel="stylesheet" href="../assets/wonk-controls.css">
<script src="../assets/wonk.js"></script>
<script src="../assets/wonk-controls.js"></script>
```

`wonk-controls.js` needs `window.wonk` to exist already and throws on load
without it: it takes `numberInput` from `wonk.js` and calls `wonk.knob()`
directly on any `[data-wonk-knob]` inside injected DOM. the knob itself
needs only `wonk.js` and `wonk.css`.

## when to reach for an instrument

use one when the value is continuous or stepped, has hard bounds, and the
exact number matters as much as the gesture: a threshold, a lookback
window, a sample rate, a page size. use `.wonk-select` or `.wonk-input`
for discrete labels with no numeric meaning, unless a mode switch should
look like one, then use the segmented selector (still just native
radios). no audio jargon: "sample rate", not "drive"; "confidence
threshold", not "wet/dry". the exotic look is the point, the naming is
not.

## the hard rule: change commits a draft, it never runs a query

these controls hold local, cheap-to-render state, none of them should
trigger an expensive backend call on their own. `input` fires while a
gesture is in progress, wire it to local, free updates only (the knob's
exact-entry editor does not emit a public `input` while you type, only
once you commit a valid value). `change` fires once, on commit (release,
enter, blur, radio selection, a stepper click), and means the user
finished setting this value, it commits a draft, nothing more. the bounded
window's `change` fires only once both ends are valid, ordered, and pass
their own native constraints, still just a draft commit.

`change` is never a license to run a query by itself. gate any real
backend call behind an explicit action, a "run query" or "apply filter"
button, even if that button just reads the draft state these controls
already hold. disable the trigger while the call is in flight so mashing
it can't fire the same query twice.

## knob (`assets/wonk.js` + `assets/wonk.css`)

same markup as before, same `data-wonk-knob` attribute. the dial is a 76px
svg: a 270 degree track, an accent arc filled up to the value, a tick
outside the arc at the default, a body, and an ink pointer. the knob is at
least 96px wide, so a row of knobs holds still while the numbers change
length; it was 56px before, check tight toolbars when you upgrade.

```html
<div data-wonk-knob data-label="alert threshold"
     data-min="0" data-max="25000" data-step="500" data-value="14000"
     data-default="10000" data-unit="events">
</div>
```

| attribute | meaning | default |
|---|---|---|
| `data-min` / `data-max` | numeric bounds | `0` / `100` |
| `data-value` | initial value, snapped to nearest step | midpoint |
| `data-default` | value a double-click returns to, snapped and clamped like `data-value`; the tick marks it | the initial value |
| `data-step` | increment for keys, drag, exact entry | `1` |
| `data-unit` | short unit after the number (`ms`, `%`, `rows`) | none |
| `data-label` | accessible label and visible caption | none |
| `disabled` | standard attribute, ignores input, dims 45% | off |

config is validated, not guessed: `wonk.knob(el)` throws if min/max aren't
both finite with min less than max, if step isn't finite and greater than
0, or if value or default isn't finite (an empty `data-default` throws
too). wiring is automatic on load and idempotent, calling `wonk.knob(el)`
again returns the existing handle.

```js
const handle = wonk.knob(document.querySelector('[data-wonk-knob]'));
handle.value;              // current number
handle.set(0.65);          // programmatic update, fires "input" only
handle.set(0.65, { commit: true }); // also fires "change"
handle.set(NaN);           // throws, never silently no-ops on bad input
handle.disabled = true;    // toggle at runtime
handle.destroy();          // remove all listeners, clears el.wonkKnob
```

gestures:

| gesture | result |
|---|---|
| drag up or down | 160px covers the full range, up increases. `input` each time the value changes, `change` on release |
| hold shift while dragging | 1/10 speed for fine steps. press or release it mid-drag, the value does not jump |
| double-click the dial | back to the default, `input` then `change`. nothing fires if the value is already there |
| arrow keys | one step. pageup/pagedown ten steps, home/end jump to min/max. `input` then `change` |
| click the number, or focus it and press enter or space | opens the exact editor |

`pointerup` fires `change` when the drag changed the value; a press with
no change fires nothing. `pointercancel` (touch scroll takeover, alt-tab)
settles the gesture the same way but deliberately does not fire `change`,
the gesture never resolved, only `input` already fired.

the number shows comma grouping with the step's decimals (`25,000`,
`0.80`), and so does `aria-valuetext`. `aria-valuenow`, `handle.value`,
and `detail.value` stay plain numbers. the number and the aria values
update at once; only the pointer and the arc glide to the value (an
exponential approach, about 55ms), and under `prefers-reduced-motion` they
do not glide at all. `destroy()` cancels a glide, a held drag, and an open
editor, and commits none of them.

the exact editor is a grouped text field wired by `wonk.numberInput` (see
[grouped exact entry](#grouped-exact-entry-and-console-geometry)): type
`16500` and it reads `16,500` as you go. typing there does not emit the
knob's own `input` or `change`, only committing does. enter commits,
escape cancels, blur commits. a typed off-step value snaps to the nearest
step on commit. an invalid draft (out of range, malformed, or empty since
the field is required) blocks the commit and shows the browser's own
validation message instead of closing the editor, it does not stop you
from typing it, only from committing it.

`handle.value` and `set(v)` are always snapped and clamped to
`[min, max]`. the exact-entry editor is the exception, an open invalid
draft stays on screen exactly as typed, never clamped or reverted, so the
validation message stays meaningful.

copy recipe: `data-label="event sampling rate"` `data-unit="%"`, a
sampling fraction is a percentage of events kept. `Hz` is still correct
for a genuinely periodic value like a polling interval, pick the unit that
matches what the number means.

## fader (`assets/wonk-controls.css` + `.js`)

a native range input, styled `.wonk-range`, kept in sync with an exact
numeric input. reach for this first if a knob feels like overkill for a
straightforward linear value.

```html
<fieldset class="wonk-fader" data-min="0" data-max="500" data-step="10" data-value="120">
  <legend class="wonk-label">p95 latency alert · ms</legend>
  <div class="wonk-fader-row">
    <input type="range" class="wonk-range">
    <input type="number" class="wonk-fader-exact">
    <span class="wonk-fader-unit">ms</span>
  </div>
</fieldset>
```

`wonkControls.fader(el)` returns `{ value, draftValue, valid, set(v), destroy() }`.
bounds resolve from `data-*`, then native `min`/`max`/`step` attributes,
then a 0/100/1 default; an unset or empty native attribute never produces
`NaN`. dragging live-updates the number. typing an exact value and
pressing enter (which blurs), or blurring directly, pushes the value to
the range and fires the range's own `input` and `change` exactly once.
both inputs get an `aria-label` derived from the legend unless you set one
yourself.

an out-of-range or malformed number in the exact input is never silently
reverted or clamped: type `9999` against `max="500"`, leave it empty, or
type letters, the text stays exactly as typed, native `:invalid` styling
applies, nothing commits until you fix it (check `handle.valid` or
`checkValidity()`). `set(v)` is different, it always snaps and clamps `v`,
calling `set()` asserts a value rather than drafting one. disable with
`<fieldset disabled>`, both inputs go inert for free.

### Grouped exact entry and console geometry

The fader uses a 10px track, a 26 x 34px rectangular grip, and a 44px input
area. The three lines on the grip run across the direction of travel. The
accent line in the middle is the index: it marks the value. While the grip is
held the index doubles in width and the grip gets an accent border and a halo.
The cursor is `grab`, then `grabbing`.

The fill is a ramp fixed to the track and uncovered up to the value: quiet at
the low end, full accent at the high end. Add `data-fill="zones"` when the high
end means trouble (a quota, a budget, a rate limit): the fill turns amber at
70% and the error colour at 90% of the track. Move the stops with
`--wonk-fader-warn` and `--wonk-fader-err` on the fieldset. Say the state in
words too; colour alone is not a status.

```html
<fieldset class="wonk-fader" data-fill="zones" style="--wonk-fader-warn: 60%" ...>
```

Keep its number field next to the range. Add `data-grouped` to opt into
automatic comma grouping while preserving the numeric API:

```html
<fieldset class="wonk-fader" data-grouped data-min="0" data-max="30000"
          data-step="1000" data-value="20000">
  <legend class="wonk-label">Record threshold</legend>
  <div class="wonk-fader-row">
    <input type="range" class="wonk-range">
    <input type="text" class="wonk-fader-exact">
  </div>
</fieldset>
```

`25000` displays as `25,000`. `value` is the committed numeric draft;
`draftValue` reads the exact editor before blur. `valid` includes the grouped
editor's validation. Use `valid` plus the form's `reportValidity()` before
Apply, then `set(draftValue)` to snap to the configured step. No input or change
event executes a backend request. Legacy number inputs without `data-grouped`
keep their numeric-input behavior.

For a standalone quantity field, call
`wonk.numberInput(input, { min, max, step })`. It lives in `wonk.js`, so it
works without this pack; `wonkControls.numberInput` is the same function
under its older name. The knob's exact editor uses it too. It returns
`{ value, valid, set(number), destroy() }`, preserves decimal fractions, accepts
negative values within bounds, supports arrows/PageUp/PageDown, and formats
with en-US comma grouping. Invalid pasted grouping, empty required values, and
out-of-range drafts remain visible. It converts the input to text with a
spinbutton role because native number inputs cannot display commas. Call
`destroy()` before removal; it restores the original input type and role.
Use this for quantities, not IDs, dates, or raw serialized data.

Pass bounds explicitly: the adapter does not read native `min`, `max`, or
`step` attributes. Defaults are plus/minus `Number.MAX_SAFE_INTEGER` and a
keyboard step of 1. Typed off-step values are valid; only faders snap on commit.
The adapter retains JavaScript Number precision when formatting and uses decimal
step arithmetic, without imposing a 12-decimal or 14-significant-digit cap.
Values beyond the safe-integer magnitude are rejected. It is not an arbitrary-
precision decimal store; use strings or a decimal library for that contract.
Delete/Backspace cross grouping separators. Native form reset restores grouping
and validity on the next microtask, unless the reset was canceled. Call `valid`
when setting `.value` programmatically without an input event, or use `set()`.

## channel strip (`.wonk-strip`)

an upright fader with a lamp meter, for a bank of related values: sampling
rates per service, weights per source, budgets per team. one value alone
still reads better as a fader row. put strips side by side in `.wonk-strips`.

```html
<div class="wonk-strips">
  <fieldset class="wonk-strip" data-min="0" data-max="100" data-step="5" data-value="50">
    <legend class="wonk-label">ingest</legend>
    <div class="wonk-strip-body">
      <div class="wonk-strip-scale"></div>
      <input type="range" class="wonk-range" aria-label="ingest sampling rate, percent">
      <div class="wonk-strip-meter"></div>
    </div>
    <div class="wonk-strip-exact">
      <input type="number" class="wonk-fader-exact" aria-label="ingest sampling rate, exact percent">
      <span class="wonk-fader-unit">%</span>
    </div>
    <p class="wonk-strip-reading">65.7K kept</p>
  </fieldset>
</div>
```

`wonkControls.strip(el)` wires it with the fader's own code, so bounds,
native `input` / `change`, exact entry, `data-grouped`, invalid drafts and
`<fieldset disabled>` all behave as the fader section says. it returns
`{ value, draftValue, valid, reading, set(v), meter(fraction), destroy() }`,
stored as `el.wonkStrip` and also as `el.wonkFader`. `.wonk-strip-scale` and
`.wonk-strip-meter` are optional and filled by the script: the scale gets
max, midpoint and min, the meter gets 20 lamps. both are `aria-hidden`.

the meter shows the strip's own value until you give it a real reading:

```js
const strip = wonkControls.strip(el);
strip.meter(kept / largestVolume); // a fraction from 0 to 1, a real number you computed
strip.meter(null);                 // back to the strip's own value
strip.meter(1.2);                  // throws
```

lamps are whole: a reading rounds to the nearest lamp, and anything above
zero lights one. a meter is decoration for a number, never the number
itself, so print the reading as text too (`.wonk-strip-reading`). never
feed it invented activity.

| attribute | meaning | default |
|---|---|---|
| `data-min` / `data-max` / `data-step` / `data-value` | as on the fader | `0` / `100` / `1` / midpoint |
| `data-meter` | lit lamp colours: `shade` gets stronger toward the top, `zones` is accent, then amber, then the error colour | `shade` |
| `data-warn` / `data-err` | `zones` only: where amber and red start, as fractions of the meter | `0.7` / `0.9` |

`data-meter` may change live. `data-warn` and `data-err` are read once and
must satisfy 0 < warn < err <= 1, a bad value throws. use `zones` only when
the top of the scale means trouble (a quota, a budget, a rate limit), and
say the state in words as well: colour alone is not a status.

the geometry is exact on purpose. the body is 204px and the grip 24px, so
travel is 180px. the meter is 20 lamps on a 9px pitch. with 20 steps (0 to
100 by 5) each step moves the grip 9px and its centre line lands in the gap
above a lamp. other step counts work, they just do not line up with lamps.
change the body height, grip height, lamp pitch and meter margin together
or not at all.

## bounded time/range window (`.wonk-window`)

two plain inputs, `date`, `datetime-local`, or `number`, kept mutually
ordered.

```html
<fieldset class="wonk-window" data-min="2026-01-01" data-max="2026-12-31">
  <legend class="wonk-label">date range</legend>
  <div class="wonk-window-row">
    <input class="wonk-input" type="date" value="2026-08-01"> <!-- from -->
    <span class="wonk-window-sep">to</span>
    <input class="wonk-input" type="date" value="2026-09-01"> <!-- to -->
  </div>
</fieldset>
```

`wonkControls.window(el)` reads the first two inputs, order matters, first
is from, second is to. it fires one `change` on the fieldset,
`detail: { from, to }`, once both ends are filled in, individually valid
(native min/max/step/required satisfied), and correctly ordered. that
`change` commits a draft range, wire an explicit run/apply action to the
real query and have it read this draft. returns
`{ value, valid, set({from, to}), destroy() }`; `set()` validates like a
real commit, writing an invalid or crossed pair rolls both fields back and
throws.

ordering compares numerically for numeric-like types, never as strings:
`date`, `datetime-local`, `month`, `week`, `time`, `number`, `range`
compare via `valueAsNumber`, so a number input going from 9 to 10 is
correctly recognized as increasing. only bare `text` inputs fall back to
string comparison.

a crossed pair, from after to, is a validation error. typing "from" past
"to" retains both values exactly as typed and sets a visible custom
validity message on both via `setCustomValidity` (native `:invalid`
applies), blocking `change`. it never rewrites the other end for you, and
does not stop you from typing the crossed value, only from committing it.
the message clears the instant you fix either end.

copy recipe: label the legend with what the window scopes ("date range",
"lookback window"), not "time" alone.

## segmented selector (`.wonk-segmented`)

native radios, grouped with a sliding highlight, for a small fixed set of
mutually exclusive display modes.

```html
<fieldset class="wonk-segmented">
  <legend class="wonk-label">granularity</legend>
  <div class="wonk-segmented-track">
    <label><input type="radio" name="granularity" value="hour" checked><span>hour</span></label>
    <label><input type="radio" name="granularity" value="day"><span>day</span></label>
  </div>
</fieldset>
```

`wonkControls.segmented(el)` only adds the glide bar, without JS or under
reduced motion each option fills solid when checked. listen to native
`change` on any radio, or the fieldset since it bubbles. 3 to 5 options is
the sweet spot. `destroy()` removes the glide element and the `has-glide`
class it added, so the track falls back to the solid-fill styling.

`wonkControls.segmented(el)` returns `{ value, set(v), destroy() }` (also on
`el.wonkSegmented`). `set(v)` checks the radio with that value and moves the
glide; an unknown value throws. a framework that writes `checked` itself
(React undo, server state) sends no `change`, so call `set(value)` after it:
[adapters.md § framework lifecycle](adapters.md#optional-packs-and-framework-lifecycle).

## stepper (`.wonk-stepper`)

a plain number input is already a stepper. this wrapper adds bigger click
targets sharing the input's min/max/step. the root is a real fieldset, so
`disabled` natively disables the input and both buttons.

```html
<fieldset class="wonk-stepper" data-min="1" data-max="100" data-step="1" data-value="20">
  <legend class="wonk-label">rows per page</legend>
  <div class="wonk-stepper-row">
    <button type="button" class="wonk-stepper-btn" data-dir="-1">-</button>
    <input type="number" class="wonk-stepper-input" aria-label="rows per page">
    <button type="button" class="wonk-stepper-btn" data-dir="1">+</button>
  </div>
</fieldset>
```

`wonkControls.stepper(el)` wires the buttons to call the input's own
native `stepUp()`/`stepDown()`, the platform decides what a blank field
becomes, never "blank means 0". `data-value` only applies as an explicit
starting value when the input has none, leave it off and the field starts
blank. buttons disable at the bounds and recheck the live disabled state
on every click. returns `{ value, valid, set(v), destroy() }`; `set(v)`
throws on a non-numeric `v` instead of defaulting to 0.

## contract: instrument to data tool mapping

| data tool need | instrument | why |
|---|---|---|
| a threshold that gates an alert or highlight | knob or fader | continuous, bounded, exact value matters |
| the same kind of value for several things at once | channel strips | one upright fader each, meters comparable on one scale |
| a lookback window, cohort date range, comparison period | bounded window | two ends, must stay ordered, one commit event |
| chart granularity, view mode, aggregation function | segmented selector | small fixed set, one active at a time |
| page size, row limit, retry count, decimal precision | stepper | small integers, +/- buttons |
| a single on/off setting | `.wonk-toggle` (in `wonk.css`) | not an instrument, binary state |
| free-text filter, search, ID lookup | `.wonk-input` (in `wonk.css`) | not bounded or continuous |

## lifecycle: `init(scope)` and `destroy(scope)`

```js
wonkControls.init();              // wire every instrument on the page, runs automatically on load
wonkControls.init(someNewPanel);  // wire instruments inside injected DOM, also wires someNewPanel itself if it matches
wonkControls.destroy(somePanel);  // tear down every wired instrument inside (and including) somePanel
```

`init(scope)` wires fader/strip/window/segmented/stepper inside `scope`, plus
`scope` itself if it matches, plus any `[data-wonk-knob]` inside or as
`scope` via `wonk.knob()` directly. it does not call the broader
`wonk.init(scope)`, instruments and base behaviors stay separate. if the
injected DOM also holds base widgets (live dots, glyphs, tabs, menus,
reveals), call `wonk.init(scope)` too: it is idempotent per element, so a
second call on an already-wired scope is safe.

call `destroy(scope)` before removing a subtree containing a segmented
selector, its window resize listener is anchored outside the subtree and
would keep referencing the removed DOM otherwise. fader, window, stepper,
and the knob only attach listeners to their own elements, all collected
normally once the subtree is dereferenced, but `destroy()` is still worth
calling: it cancels an in-flight drag/edit and clears each control's
cached handle, useful if you plan to re-wire the element later.

to animate a subtree in and out, keep the order the gallery's lifecycle demo
uses: `init(scope)`, then `wonkMotion.play(scope, "panel-enter")`. on the way
out, `destroy(scope)` first, then `await wonkMotion.play(scope, "panel-exit")`,
then remove the nodes. the handles are gone before the exit starts, so nothing
can use a control that is leaving.

## selectors, for automated checks

| control | root selector | value lives on | validity |
|---|---|---|---|
| knob | `[data-wonk-knob]` | `el.wonkKnob.value`, `aria-valuenow` on the `svg`, grouped text in `.val` | `set()` throws on non-finite input; `:invalid` on `input.val-edit` while a draft is open |
| fader | `.wonk-fader` | `.wonk-range` (native `value`) | `.valid`, or `:invalid` on `.wonk-fader-exact` |
| strip | `.wonk-strip` | `.wonk-range` (native `value`); lit lamps are `.wonk-strip-meter i.is-lit`, `el.wonkStrip.reading` is the fraction shown | `.valid`, or `:invalid` on `.wonk-fader-exact`; `meter()` throws outside 0 to 1 |
| window | `.wonk-window` | the two inputs inside, in DOM order | `.valid`, or `:invalid` on either input |
| segmented | `.wonk-segmented` | `input[type=radio]:checked` in `.wonk-segmented-track` | always valid, one option checked |
| stepper | `.wonk-stepper` | `.wonk-stepper-input` (native `value`) | `.valid`, or `.checkValidity()` on the input |

every control keeps state on a real, inspectable DOM element, nothing
lives only in a closure a test can't reach.
