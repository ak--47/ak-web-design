# 017 · Panels pack + 0.6.1 release hardening

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans
> to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** dashboards built with WONK get roll-up panels in a grid that the
user can fold, reorder by drag, and keep across reloads; and 0.6.1 is a
release consumers can vendor without local workarounds.

**Architecture:** a new optional pack, `wonk-panels.css` + `wonk-panels.js`
(`window.wonkPanels`), per SKILL.md build rule 3 (a new component earns a
pack, a reference, and a gallery entry). Markup first: `wonk-panels.js`
enhances `.wonk-panels` containers at `DOMContentLoaded` and on
`wonkPanels.init(scope)`. A separate task fixes three load and CSS gaps that
consumers hit in 0.6.0.

**Tech stack:** plain JS IIFE, CSS on `--ak-*` tokens, Playwright check
suites run by `npm test`; jsdom (new devDependency) for one load check.

## Spec (AK, 2026-12-03, chosen in the browser A/B)

Why: many WONK apps are dashboards of many sections (Cerebros Fleet). AK
wants sections that roll up, a fold-all button, drag to reorder, a grid
size per layout, and saved layout state. AK treats 0.6.1 as the v1 quality
bar; it ships as a patch on 0.6.

| Decision | AK's pick |
|---|---|
| roll motion | C, stagger + peek: the height rolls (grid rows 0fr to 1fr, `--ak-t-slow`, `--ak-ease-out`); the body's direct children fade and rise 6px, 50ms apart from 60ms; a closed panel shows its peek value in the header |
| all-panels control | Y, one button: "Collapse all" while any panel is open, else "Expand all" |
| closed panel in a grid | G1 shrink (default): it shrinks to its header. G2 tile (opt-in, `data-closed="tile"`): it keeps its cell and shows a big headline number under the title |
| drop | D2 swap: drop a panel on another panel and the two trade places |
| drag handle | H2 whole header. No grip marks anywhere |

Calls AK did not veto (2026-12-03): keyboard reorder is Alt+Arrow on the
focused header (swap with the neighbour in that direction); touch and pen
start a drag only after a 300ms hold; the app sets the grid and WONK adds
no grid switcher; under 760px every grid is one column; WONK saves order +
open state (not the grid) to `localStorage` under an app-named key and fires
an event so an app can store it elsewhere; reduced motion makes every roll
and swap instant.

Non-goals: panels that span two cells, a user-facing grid picker, drag
between two containers, nesting panels.

The A/B prototype is `.superpowers/brainstorm/71516-1796346544/content/panels-grid.html`
(not committed); match its look.

## Global constraints

- Version: `0.6.1` in `VERSION`, every asset header, `wonk.version`, `--wonk-version`.
- Tokens only: no new hex values in CSS. 4px radius, hairlines.
- No native `title=`; hints use `data-tip`.
- Copy: "Collapse all", "Expand all". Labels mono uppercase (`.wonk-label` rules), titles never uppercase prose except the panel title, which is a label.
- Errors surface: a bad argument throws a `TypeError` that starts `wonkPanels.`; unreadable storage warns once with `console.warn` and the panels still work.

## Review focus

1. A saved layout names an id that no longer exists, or misses a new panel: drop the unknown id, append the new panel in markup order.
2. Two `.wonk-panels` on one page with different keys: a drag never crosses containers; each saves on its own.
3. A click on a link or button inside an open panel body: it never toggles or starts a drag (only `.wonk-panel-head` does).
4. A panel re-rendered by the app (innerHTML of its body replaced): the stagger still runs on the new children; `init` twice wires once.
5. A drag cancelled with Escape or by pointer leaving the window: the order is unchanged, the ghost is gone, nothing saves.

---

### Task 1: consumer load gaps (jsdom, double load, right-hand menu)

Found in consumers: dm4's jsdom tests polyfill `matchMedia` because
`wonk.js` calls it at load; Cerebros keeps a local guard because a second
copy of `wonk.js` double-wires listeners; dm4 keeps a local
`.dm-link-menu .menu { left: auto; right: 0 }` and asked for
`.wonk-menu--right` upstream.

**Files:**
- Modify: `assets/wonk.js`, `assets/wonk-motion.js`, `assets/wonk-field.js`, `assets/wonk-radio.js`, `assets/wonk-controls.js`, `assets/wonk-data.js`, `assets/wonk-charts.js`, `assets/wonk-code.js`
- Modify: `assets/wonk.css` (`.wonk-menu--right`)
- Create: `scripts/jsdom-load.mjs`; Modify: `scripts/check.mjs`, `package.json`
- Test: `demo/base-checks.js`

**Interfaces:** produces `wonkMedia(query)` inside each file that needs it: returns the `MediaQueryList`, or, when `window.matchMedia` is not a function, a frozen stand-in `{ matches: false, media: query, addEventListener() {}, removeEventListener() {} }`. Rationale for CHANGELOG: an environment with no media queries expresses no preference.

- [ ] Step 1: add `checkJsdomLoad()` to `check.mjs` (runs before the browser, like `checkFonts`): for each top-level `assets/*.js`, a fresh `JSDOM` with `runScripts: "outside-only"`, no `matchMedia`, no `CSS`; eval the file; FAIL on a throw. Then eval `wonk.js` twice in one window and assert one `console.warn` naming "already loaded" and that `window.wonk` is the first object.
- [ ] Step 2: `npm i -D jsdom`; run `npm test`; expect FAIL lines for the files that call `matchMedia` at load.
- [ ] Step 3: each IIFE starts with a guard: if its global (`wonk`, `wonkMotion`, `wonkField`, …) already exists, `console.warn("wonk.js is already loaded (v<old>); this copy (v<new>) did nothing.")` and return. Replace load-time `window.matchMedia(...)` calls with `wonkMedia(...)`.
- [ ] Step 4: add `.wonk-menu--right .menu { left: auto; right: 0; }`; a base check renders `<details class="wonk-menu wonk-menu--right" open>` at the right edge of a 400px box and asserts the menu's right edge equals the summary's right edge (±1px). Document it in components.md § navigation.
- [ ] Step 5: `npm test` passes.

### Task 2: the panels pack

**Files:**
- Create: `assets/wonk-panels.css`, `assets/wonk-panels.js`
- Create: `demo/panels.html` (gallery page: one 2-col grid with 6 panels and the toggle; one `data-closed="tile"` 3-col grid; one 1-col stack with `data-reorder="off"`), `demo/panels-checks.js`
- Modify: `scripts/check.mjs` (suite `{ name: "panels", page: "/demo/panels.html", global: "wonkPanelsChecks" }`)

**Markup contract:**

```html
<div class="wonk-panels" id="cmd" data-cols="2" data-panels-key="fleet-command">
  <section class="wonk-panel" data-panel-id="health">            <!-- data-open="false" starts closed -->
    <button type="button" class="wonk-panel-head">
      <span class="wonk-panel-title">Health</span>
      <span class="wonk-panel-facts">6 services</span>
      <span class="wonk-panel-peek">1 watch</span>              <!-- optional -->
    </button>
    <div class="wonk-panel-tile"><span class="wonk-num">1</span><small>on watch</small></div>  <!-- tile variant only -->
    <div class="wonk-panel-body">…app content…</div>
  </section>
</div>
<button type="button" class="wonk-btn" data-wonk-panels-toggle data-target="#cmd">Collapse all</button>
```

- `data-cols`: `1` | `2` | `3` | `4` | `row` (one row, scrolls sideways). Default `1`. Any other value throws in `init`.
- `data-closed`: `shrink` (default) | `tile`. `data-reorder="off"` turns drag and Alt+Arrow off.
- `init` wraps the body's children in `.wonk-panel-clip > .wonk-panel-inner`, appends the `+` mark (`.wonk-panel-mark`, `aria-hidden`), sets `aria-expanded` / `aria-controls` / ids, sets `inert` on a closed body, adds one visually hidden `aria-live="polite"` region per container.
- A toggle with no `data-target` controls its closest `section`, `article`, or `[data-fold-scope]` that holds a `.wonk-panels`; a target that matches nothing warns and does nothing (same rule as fold-all).

**Interfaces (produces):**
- `wonkPanels.init(scope = document): void`, idempotent.
- `wonkPanels.panels(el): Handle`, same handle for the same element. Handle: `state(): { order: string[], open: Record<string, boolean> }`, `restore(state): void`, `setOpen(id, open): void`, `setAll(open): void`, `swap(idA, idB): void`, `reset(): void` (markup order and markup open states, clears storage), `destroy(): void`.
- Event `wonk:panels` (bubbles) on the container after every change: `detail: { order, open, reason }`, reason one of `"toggle" | "all" | "swap" | "restore" | "reset"`.
- Storage: key `wonk-panels:<data-panels-key>`, JSON `{ v: 1, order, open }`. No key, no storage.

**Behaviour:** mouse drag starts after 6px of travel from a press on the head; touch and pen after a 300ms hold with under 6px travel (earlier travel is a scroll). A ghost clone follows the pointer (`pointer-events: none`, lifted: rotate(-1.2deg) scale(1.02)); the source shows a dashed `--ak-a1-text` outline; the panel under the pointer gets a 2px `--ak-a1-text` outline; drop swaps with a 250ms FLIP (`--ak-ease-out`); Escape cancels. A click that ends a drag does not toggle. Alt+ArrowLeft/Right = ±1, Alt+ArrowUp/Down = ±cols (±1 in a 1-col grid), focus stays on the moved head, the live region says "Health moved to position 3 of 6". Under 760px the grid is one column and Up/Down use ±1.

- [ ] Step 1: write `demo/panels-checks.js` (motion-checks.js idiom, scratch DOM) with these checks, then add the suite and run `npm test -- panels` (expect FAIL: no `wonkPanels`):
  - init: builds clip, inner, mark, ids; `aria-expanded` matches `data-open`; a closed body is `inert`; `init` twice leaves one mark.
  - toggle: a head click flips open, fires `wonk:panels` reason `toggle`; a click on a button inside the body does not.
  - toggle button: label "Collapse all" while one is open; click closes all and reads "Expand all"; click again opens all.
  - swap: `swap("a","c")` puts c first; `state().order` matches the DOM; event reason `swap`.
  - drag: synthetic pointer events (mouse, 20px travel) from head A onto panel C swap them; under 6px travel it is a click and toggles; Escape mid-drag leaves order unchanged and removes `.wonk-panel-ghost`.
  - keyboard: Alt+ArrowRight on head A in a 2-col grid swaps A and B; Alt+ArrowDown swaps A and C; the live region text names the new position; `data-reorder="off"` ignores both.
  - save: with a key, a swap writes `wonk-panels:<key>`; a fresh container with the same key restores order and open; a saved unknown id is dropped and a new panel is appended (Review focus 1).
  - two containers: a drag from container 1 onto a panel in container 2 changes neither (Review focus 2).
  - re-render: replacing a body's content then `init` wraps the new children once (Review focus 4).
  - errors: `wonkPanels.panels(null)` and `data-cols="5"` throw `TypeError` starting `wonkPanels.`; a throwing `localStorage` warns once and toggling still works.
  - tile: in `data-closed="tile"` a closed panel's `.wonk-panel-tile` is displayed, an open one's is not; in shrink mode it is never displayed.
- [ ] Step 2: implement `assets/wonk-panels.css` (from the prototype: grid via `--wonk-panels-cols`, roll, stagger, peek, tile, drag states, 760px rule, reduced motion) and `assets/wonk-panels.js` (the interfaces above; double-load guard and `wonkMedia` as in Task 1; header block in the house style).
- [ ] Step 3: `npm test` passes, all suites.
- [ ] Step 4: screenshot `demo/panels.html` in dark and paper at 1280px and 390px; nothing unreadable; drag and fold by hand once.

### Task 3: docs, gallery, version

**Files:**
- Create: `references/panels.md` (contract above, copy-paste markup, events, storage, keyboard, the two closed modes, a "render with JS then call `wonkPanels.init(host)`" example)
- Modify: `references/cheatsheet.md` (row: "dashboard panels: fold, reorder, save"), `README.md` (optional packs row: needs `wonk-tokens.css`, `wonk.css`; galleries table), `SKILL.md` (deeper reference link), `demo/index.html` (a short panels section linking `panels.html`, one smoke selector in the `gallery` suite), `CHANGELOG.md` (0.6.1 entry: panels pack, jsdom load, double-load guard, `.wonk-menu--right`; upgrade note: copy every asset, header numbers change), `VERSION` + all headers + `wonk.version` + `--wonk-version` to 0.6.1, `plans/README.md` (017 row)
- [ ] Step 1: docs drift pass: for each `references/*.md`, check every documented function, attribute, and event name against `assets/` (grep). List and fix each mismatch in the same change; list them in the CHANGELOG under "Docs".
- [ ] Step 2: bump the version; `npm test` passes (the version check proves every header).
- [ ] Step 3: move this plan to `plans/completed/`.
