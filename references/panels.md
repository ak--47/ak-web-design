# WONK panels

a dashboard of sections that roll up, trade places by drag, and keep
their layout. `wonk-panels.js` (`window.wonkPanels`, frozen: `init`,
`panels`) is the contract. `demo/panels.html` is the living gallery, open
it, don't just read this.

use panels for a page of peer sections (health, cost, errors, jobs). use
`.wonk-fold` for one "How this works" unfold in prose and
`.wonk-card--fold` for a list of records ([components.md § disclosure](components.md#disclosure)).

## load order

```html
<link rel="stylesheet" href="/wonk/wonk-fonts.css">
<link rel="stylesheet" href="/wonk/wonk-tokens.css">
<link rel="stylesheet" href="/wonk/wonk.css">
<link rel="stylesheet" href="/wonk/wonk-panels.css">
<script defer src="/wonk/wonk.js"></script>
<script defer src="/wonk/wonk-panels.js"></script>
```

- `wonk-panels.js` does not need `wonk.js`. it needs the tokens and
  `wonk.css` (`.wonk-sr` for its live region).
- it enhances every `.wonk-panels` on the page at `DOMContentLoaded`.
  panels rendered later need `wonkPanels.init(host)` after the render.
- a grid with bad markup at load is reported as an uncaught `TypeError`;
  the other grids still work. `wonkPanels.init(host)` throws instead.
- before the script runs, a panel with no `data-open` already looks open,
  so nothing rolls on page load.

## markup

```html
<div class="wonk-row">
  <button type="button" class="wonk-btn" data-wonk-panels-toggle data-target="#cmd">Collapse all</button>
</div>
<div class="wonk-panels" id="cmd" data-cols="2" data-panels-key="fleet-command">
  <section class="wonk-panel" data-panel-id="health">
    <button type="button" class="wonk-panel-head">
      <span class="wonk-panel-title">Health</span>
      <span class="wonk-panel-facts">6 services</span>
      <span class="wonk-panel-peek">1 watch</span>
    </button>
    <div class="wonk-panel-body">
      <div class="svc">…</div>
      <p>…</p>
    </div>
  </section>
  <section class="wonk-panel" data-panel-id="errors" data-open="false">
    …
  </section>
</div>
```

| part | rule |
|---|---|
| `.wonk-panels` | the grid. `data-cols` is `1` (default), `2`, `3`, `4`, or `row` (every panel in one row, scrolls sideways). under 760px every grid but `row` is one column |
| `data-closed` | `shrink` (default): a closed panel is its header. `tile`: a closed panel keeps its cell and shows its `.wonk-panel-tile` |
| `data-reorder="off"` | no drag, no Alt+Arrow. clicks still roll |
| `data-panels-key` | saves the layout in `localStorage` under `wonk-panels:<key>`. no key, nothing saved |
| `.wonk-panel` | a direct child of the grid. `data-panel-id` is required and unique in its grid. `data-open="false"` starts it closed |
| `.wonk-panel-head` | a `<button>`, a direct child of the panel. holds the title, the facts, and the peek. the script adds the `+` mark |
| `.wonk-panel-title` | a label: mono, uppercase |
| `.wonk-panel-facts` | short context, ink-3, right-aligned, cut with an ellipsis |
| `.wonk-panel-peek` | the key number while closed (accent text). it fades out while open. optional |
| `.wonk-panel-tile` | `data-closed="tile"` only: `<span class="wonk-num">` + `<small>`. the big number under a closed panel's title |
| `.wonk-panel-body` | the content. the script moves its children into `.wonk-panel-clip > .wonk-panel-inner`. each direct child steps in on open, so give it a few blocks (a row, a chart, a sentence), not one wrapper |

the script sets `aria-expanded` and `aria-controls` on the head, an id on
the body, and `inert` on a closed body. a grid gets one visually hidden
`aria-live` region that reads out a keyboard move.

## the all-panels button

`data-wonk-panels-toggle` on a button. it reads **Collapse all** while any
panel it controls is open, else **Expand all**, and a click sets them all.
the script writes the label: leave either word in the markup.

- `data-target` names the grid, or an element that holds several grids.
- with no `data-target` it controls the grids in its closest `section`,
  `article`, or `[data-fold-scope]` that holds one.
- a `data-target` that matches nothing, or holds no enhanced grid, warns in
  the console and does nothing.

## reorder

- **mouse:** press a head and move 6px: a lifted copy follows the pointer.
  drop it on another panel of the same grid and the two trade places. a
  short click still rolls the panel.
- **touch and pen:** hold a head for 300ms, then move. a move before 300ms
  scrolls the page.
- **keyboard:** focus a head, then Alt+ArrowLeft / Alt+ArrowRight trades
  places with the panel before / after it, Alt+ArrowUp / Alt+ArrowDown
  with the panel above / below. focus stays on the head; the live region
  says "Health moved to position 3 of 6".
- Escape, a cancelled pointer, a release outside the window, or the window
  losing focus ends a drag with nothing changed. the click that follows
  never rolls the panel.
- a drag never leaves its grid. there are no grip marks: the head is the
  handle.

## save and events

a keyed grid saves `{ v: 1, order, open }` after every change and restores
it on init. a saved id that no longer exists is dropped; a panel the saved
layout does not name goes after the saved ones, in markup order; a panel
with no saved open state keeps its markup state. a saved value that is
not JSON, or not that shape, warns and the markup layout stands. an
unreadable `localStorage` warns once; the panels still work.

every change fires a bubbling `wonk:panels` on the grid:

```js
grid.addEventListener("wonk:panels", (e) => {
  const { order, open, reason } = e.detail; // reason: toggle | all | swap | restore | reset
  history.replaceState(null, "", `?layout=${encodeURIComponent(JSON.stringify({ order, open }))}`);
});
```

to keep a layout somewhere else (the URL, a server), leave out
`data-panels-key`, store `e.detail`, and call `restore` on load.

## JS

```js
const h = wonkPanels.panels(grid);    // the same handle every call
h.state();                            // { order: ["health", …], open: { health: true, … } }
h.restore({ order, open });           // apply a layout (fires reason "restore", saves if keyed)
h.setOpen("errors", true);
h.setAll(false);
h.swap("health", "cost");
h.reset();                            // markup order and open state, clears the saved layout
h.destroy();                          // the grid stops reacting; markup stays as it is
```

render with JS, then init:

```js
host.innerHTML = renderPanels(data);  // your markup, as above
wonkPanels.init(host);                // idempotent: safe after every render
```

re-rendering one body's content, then calling `wonkPanels.init(host)`
again, wraps the new children. a bad argument throws a `TypeError` that
starts `wonkPanels.`: no grid, a `data-cols` or `data-closed` outside the
list, a missing or repeated `data-panel-id`, a head that is not a
`<button>`, a missing body.

## motion

the body rolls open (grid rows, `--ak-t-slow`, `--ak-ease-out`), then its
direct children fade in and rise 6px, 50ms apart. the `+` turns to `×`.
a swap glides both panels 250ms. reduced motion: every roll, step, and
glide is instant.
