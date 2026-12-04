/* ============================================================
   WONK v0.6.1 · wonk-panels.js · dashboard panels: roll, reorder, save
   window.wonkPanels (frozen): init, panels.

   No library. Needs wonk-tokens.css, wonk.css, wonk-panels.css. Does
   not need wonk.js. Enhances every .wonk-panels at DOMContentLoaded;
   call wonkPanels.init(host) after rendering panels later.
   Full contract and copy-paste markup: references/panels.md.

     <div class="wonk-panels" data-cols="2" data-panels-key="fleet">
       <section class="wonk-panel" data-panel-id="health">
         <button type="button" class="wonk-panel-head">
           <span class="wonk-panel-title">Health</span>
           <span class="wonk-panel-facts">6 services</span>
           <span class="wonk-panel-peek">1 watch</span>
         </button>
         <div class="wonk-panel-body">…</div>
       </section>
     </div>
     <button type="button" class="wonk-btn" data-wonk-panels-toggle data-target="#cmd">Collapse all</button>

     const h = wonkPanels.panels(el);   // same handle per element
     h.state(); h.restore(s); h.setOpen(id, open); h.setAll(open);
     h.swap(idA, idB); h.reset(); h.destroy();
     el.addEventListener("wonk:panels", (e) => e.detail);  // { order, open, reason }

   A click on a head rolls its panel. A drag on a head (mouse: 6px of
   travel; touch and pen: a 300ms hold) drops onto another panel of the
   same grid and the two trade places. Alt+Arrow on a focused head does
   the same with its neighbour. A keyed grid saves order + open state
   to localStorage under "wonk-panels:<key>".
   ============================================================ */
(() => {
  "use strict";

  // one copy per page: a second copy would wire its listeners twice
  // (own property: an element with id="wonkPanels" also shows up on window)
  if (Object.hasOwn(window, "wonkPanels")) {
    console.warn("wonk-panels.js is already loaded; this copy did nothing.");
    return;
  }

  // a DOM with no media queries (jsdom) expresses no preference: every
  // query reads as not matching, and its change listeners never fire
  const wonkMedia = (query) => typeof window.matchMedia === "function"
    ? window.matchMedia(query)
    : Object.freeze({ matches: false, media: query, addEventListener() {}, removeEventListener() {} });

  const motion = wonkMedia("(prefers-reduced-motion: reduce)");
  const narrow = wonkMedia("(max-width: 760px)"); // matches the one-column rule in wonk-panels.css
  const COLS = new Set(["1", "2", "3", "4", "row"]);
  const CLOSED = new Set(["shrink", "tile"]);
  const DRAG_PX = 6;      // mouse travel before a press becomes a drag
  const HOLD_MS = 300;    // touch / pen hold before a press becomes a drag
  const SWAP_MS = 250;    // FLIP glide when two panels trade places
  const SETTLE_MS = 180;  // the ghost's glide onto its new place
  const STORE_PREFIX = "wonk-panels:";
  const LABEL_OPEN = "Collapse all";
  const LABEL_CLOSED = "Expand all";
  const W = "wonkPanels";

  const handles = new WeakMap();   // container -> public handle
  const internals = new WeakMap(); // container -> { refresh, announce, cols }
  let uid = 0;
  let storageWarned = false;

  const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const panelsOf = (grid) => [...grid.children].filter((c) => c.classList.contains("wonk-panel"));
  const idOf = (p) => p.getAttribute("data-panel-id");
  const isOpen = (p) => p.getAttribute("data-open") !== "false";
  const titleOf = (p) => (p.querySelector(".wonk-panel-title") || p.querySelector(".wonk-panel-head")).textContent.trim();

  function storage() {
    try {
      return window.localStorage;
    } catch (err) {
      if (!storageWarned) {
        storageWarned = true;
        console.warn("wonkPanels: localStorage is not readable, so panel layouts will not be saved.", err);
      }
      return null;
    }
  }
  function load(key) {
    const s = storage();
    if (!s) return null;
    const raw = s.getItem(STORE_PREFIX + key);
    if (raw === null) return null;
    let saved;
    try {
      saved = JSON.parse(raw);
    } catch (err) {
      console.warn(`wonkPanels: the saved layout "${STORE_PREFIX + key}" is not JSON; using the markup layout.`, err);
      return null;
    }
    if (!saved || saved.v !== 1 || !Array.isArray(saved.order) || typeof saved.open !== "object" || saved.open === null) {
      console.warn(`wonkPanels: the saved layout "${STORE_PREFIX + key}" has an unknown shape; using the markup layout.`);
      return null;
    }
    return saved;
  }
  function store(key, state) {
    const s = storage();
    if (!s) return;
    try {
      s.setItem(STORE_PREFIX + key, JSON.stringify({ v: 1, ...state }));
    } catch (err) {
      if (!storageWarned) {
        storageWarned = true;
        console.warn("wonkPanels: localStorage is not writable, so panel layouts will not be saved.", err);
      }
    }
  }
  function forget(key) {
    const s = storage();
    if (s) s.removeItem(STORE_PREFIX + key);
  }

  // ---- one panel: structure, ids, aria ----
  function enhance(p) {
    const head = p.querySelector(":scope > .wonk-panel-head");
    const body = p.querySelector(":scope > .wonk-panel-body");
    if (!head || head.tagName !== "BUTTON") throw new TypeError(`${W}.panels: panel "${idOf(p)}" needs a <button class="wonk-panel-head"> as a direct child`);
    if (!body) throw new TypeError(`${W}.panels: panel "${idOf(p)}" needs a .wonk-panel-body as a direct child`);
    let clip = body.querySelector(":scope > .wonk-panel-clip");
    let inner = clip && clip.querySelector(":scope > .wonk-panel-inner");
    if (!inner) {
      clip?.remove();
      clip = document.createElement("div");
      clip.className = "wonk-panel-clip";
      inner = document.createElement("div");
      inner.className = "wonk-panel-inner";
      clip.append(inner);
    }
    // anything else in the body (first render, or an app re-render) moves inside
    for (const node of [...body.childNodes]) if (node !== clip) inner.append(node);
    if (clip.parentNode !== body) body.append(clip);
    if (!head.querySelector(":scope > .wonk-panel-mark")) {
      const mark = document.createElement("span");
      mark.className = "wonk-panel-mark";
      mark.setAttribute("aria-hidden", "true");
      mark.textContent = "+";
      head.append(mark);
    }
    if (!body.id) body.id = `wonk-panel-body-${++uid}`;
    head.setAttribute("aria-controls", body.id);
    paint(p, isOpen(p));
  }
  function paint(p, open) {
    p.setAttribute("data-open", String(open));
    p.querySelector(":scope > .wonk-panel-head").setAttribute("aria-expanded", String(open));
    p.querySelector(":scope > .wonk-panel-body").inert = !open;
  }

  // ---- FLIP: glide panels from their old boxes to their new ones ----
  // returns each panel's settled box, measured before any glide starts
  function flip(grid, mutate) {
    const els = panelsOf(grid);
    const before = new Map(els.map((e) => [e, e.getBoundingClientRect()]));
    mutate();
    const after = new Map(els.map((e) => [e, e.getBoundingClientRect()]));
    const easing = token("--ak-ease-out");
    if (motion.matches || !easing) return after;
    for (const e of els) {
      const a = before.get(e);
      const b = after.get(e);
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      if (dx || dy) e.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: SWAP_MS, easing });
    }
    return after;
  }
  function swapEls(a, b) {
    const mark = document.createComment("");
    a.replaceWith(mark);
    b.replaceWith(a);
    mark.replaceWith(b);
  }

  // ---- one grid ----
  function panels(el) {
    if (!(el instanceof Element) || !el.classList.contains("wonk-panels")) {
      throw new TypeError(`${W}.panels(el): el must be a .wonk-panels element, got ${el}`);
    }
    const cols = el.getAttribute("data-cols") ?? "1";
    if (!COLS.has(cols)) throw new TypeError(`${W}.panels: data-cols must be 1, 2, 3, 4, or row, got ${JSON.stringify(cols)}`);
    const closed = el.getAttribute("data-closed") ?? "shrink";
    if (!CLOSED.has(closed)) throw new TypeError(`${W}.panels: data-closed must be shrink or tile, got ${JSON.stringify(closed)}`);

    const list = panelsOf(el);
    const seen = new Set();
    for (const p of list) {
      const id = idOf(p);
      if (!id) throw new TypeError(`${W}.panels: every .wonk-panel needs a data-panel-id`);
      if (seen.has(id)) throw new TypeError(`${W}.panels: two panels share data-panel-id ${JSON.stringify(id)}`);
      seen.add(id);
    }
    const existing = handles.get(el);
    if (existing) {
      internals.get(el).refresh();
      return existing;
    }

    for (const p of list) enhance(p);
    const markup = { order: list.map(idOf), open: Object.fromEntries(list.map((p) => [idOf(p), isOpen(p)])) };
    const live = document.createElement("p");
    live.className = "wonk-sr";
    live.setAttribute("aria-live", "polite");
    live.setAttribute("data-wonk-panels-live", "");
    el.append(live);

    const key = () => el.getAttribute("data-panels-key");
    const byId = (id) => {
      const p = panelsOf(el).find((x) => idOf(x) === id);
      if (!p) throw new TypeError(`${W}.panels: no panel with data-panel-id ${JSON.stringify(id)}`);
      return p;
    };
    const state = () => {
      const ps = panelsOf(el);
      return { order: ps.map(idOf), open: Object.fromEntries(ps.map((p) => [idOf(p), isOpen(p)])) };
    };
    function emit(reason, { save = true } = {}) {
      const s = state();
      if (save && key()) store(key(), s);
      el.dispatchEvent(new CustomEvent("wonk:panels", { bubbles: true, detail: { ...s, reason } }));
      syncToggles();
    }
    // saved ids first in their saved order, then the rest in their current order
    function apply(s) {
      const ps = panelsOf(el);
      const known = new Map(ps.map((p) => [idOf(p), p]));
      const ordered = s.order.filter((id) => known.has(id)).map((id) => known.get(id));
      for (const p of ps) if (!ordered.includes(p)) ordered.push(p);
      const anchor = document.createComment("");
      ps[0]?.before(anchor);
      anchor.after(...ordered);
      anchor.remove();
      for (const p of ordered) if (typeof s.open[idOf(p)] === "boolean") paint(p, s.open[idOf(p)]);
    }

    // returns the settled boxes (null when a and b are the same panel)
    function swapPanels(a, b) {
      const pa = byId(a);
      const pb = byId(b);
      if (pa === pb) return null;
      const after = flip(el, () => swapEls(pa, pb));
      emit("swap");
      return after;
    }

    const handle = Object.freeze({
      el,
      state,
      restore(s) {
        if (!s || !Array.isArray(s.order) || typeof s.open !== "object" || s.open === null) {
          throw new TypeError(`${W}.restore(state): state must be { order: string[], open: { [id]: boolean } }`);
        }
        apply(s);
        emit("restore");
      },
      setOpen(id, open) {
        if (typeof open !== "boolean") throw new TypeError(`${W}.setOpen(id, open): open must be true or false`);
        const p = byId(id);
        if (isOpen(p) === open) return;
        paint(p, open);
        emit("toggle");
      },
      setAll(open) {
        if (typeof open !== "boolean") throw new TypeError(`${W}.setAll(open): open must be true or false`);
        for (const p of panelsOf(el)) paint(p, open);
        emit("all");
      },
      swap(a, b) { swapPanels(a, b); },
      reset() {
        apply(markup);
        if (key()) forget(key());
        emit("reset", { save: false });
      },
      destroy() {
        handles.delete(el);
        internals.delete(el);
        live.remove();
      },
    });
    handles.set(el, handle);
    internals.set(el, {
      swap: swapPanels,
      refresh() {
        for (const p of panelsOf(el)) enhance(p);
        if (!el.contains(live)) el.append(live);
      },
      announce(text) { live.textContent = text; },
      cols() {
        const c = el.getAttribute("data-cols") ?? "1";
        if (c === "row") return Infinity;
        return narrow.matches ? 1 : Number(c);
      },
    });
    if (key()) {
      const saved = load(key());
      if (saved) apply(saved);
    }
    return handle;
  }

  // ---- the all-panels toggle ----
  function toggleTargets(btn) {
    const sel = btn.getAttribute("data-target");
    let scope = null;
    if (sel) scope = document.querySelector(sel);
    else {
      for (let n = btn.closest("section, article, [data-fold-scope]"); n; n = n.parentElement?.closest("section, article, [data-fold-scope]")) {
        if (n.querySelector(".wonk-panels")) { scope = n; break; }
      }
    }
    if (!scope) return null;
    const grids = scope.matches(".wonk-panels") ? [scope] : [...scope.querySelectorAll(".wonk-panels")];
    return grids.filter((g) => handles.has(g));
  }
  function syncToggles() {
    for (const btn of document.querySelectorAll("[data-wonk-panels-toggle]")) {
      const grids = toggleTargets(btn);
      if (!grids || !grids.length) continue;
      btn.textContent = grids.some((g) => panelsOf(g).some(isOpen)) ? LABEL_OPEN : LABEL_CLOSED;
    }
  }

  // ---- delegated input: click, keyboard, drag ----
  const gridOfHead = (head) => {
    const p = head.parentElement;
    const grid = p?.parentElement;
    if (!p?.classList.contains("wonk-panel") || !grid || !handles.has(grid)) return null;
    return { p, grid, h: handles.get(grid) };
  };
  const reorderable = (grid) => grid.getAttribute("data-reorder") !== "off";

  let drag = null;           // the press or drag in progress
  let swallowClick = false;  // the click a finished drag fires
  let swallowUntilUp = null; // a drag cancelled with the button down: swallow until its pointerup
  function swallowNextClick() {
    swallowClick = true;
    setTimeout(() => { swallowClick = false; }, 0);
  }

  document.addEventListener("click", (e) => {
    const btn = e.target.closest?.("[data-wonk-panels-toggle]");
    if (btn) {
      const grids = toggleTargets(btn);
      if (!grids || !grids.length) {
        const sel = btn.getAttribute("data-target");
        console.warn(sel
          ? `wonkPanels: data-target ${JSON.stringify(sel)} matches no element, or holds no enhanced .wonk-panels`
          : "wonkPanels: a [data-wonk-panels-toggle] button needs a data-target or an enclosing section, article, or [data-fold-scope] with a .wonk-panels");
        return;
      }
      const open = !grids.some((g) => panelsOf(g).some(isOpen));
      for (const g of grids) handles.get(g).setAll(open);
      return;
    }
    const head = e.target.closest?.(".wonk-panel-head");
    if (!head) return;
    const found = gridOfHead(head);
    if (!found) return;
    found.h.setOpen(idOf(found.p), !isOpen(found.p));
  });
  // a click after a drag can land on any element (the grid, another
  // panel): the capture phase swallows it before any handler sees it
  document.addEventListener("click", (e) => {
    if (!swallowClick) return;
    swallowClick = false;
    e.stopPropagation();
    e.preventDefault();
  }, true);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && drag?.started) {
      e.preventDefault();
      e.stopPropagation();
      cancelDrag({ buttonDown: true });
      return;
    }
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const head = e.target.closest?.(".wonk-panel-head");
    if (!head) return;
    const found = gridOfHead(head);
    if (!found || !reorderable(found.grid)) return;
    const cols = internals.get(found.grid).cols();
    const vertical = cols === 1 ? 1 : cols === Infinity ? 0 : cols;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -vertical, ArrowDown: vertical }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    if (!step) return;
    const ps = panelsOf(found.grid);
    const i = ps.indexOf(found.p);
    const j = i + step;
    if (j < 0 || j >= ps.length) return;
    found.h.swap(idOf(found.p), idOf(ps[j]));
    head.focus();
    internals.get(found.grid).announce(`${titleOf(found.p)} moved to position ${j + 1} of ${ps.length}`);
  });

  document.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || drag) return;
    const head = e.target.closest?.(".wonk-panel-head");
    if (!head) return;
    const found = gridOfHead(head);
    if (!found || !reorderable(found.grid)) return;
    drag = { ...found, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, mouse: e.pointerType === "mouse", started: false, armed: e.pointerType === "mouse", target: null, timer: 0 };
    if (!drag.mouse) {
      drag.timer = setTimeout(() => {
        if (!drag || drag.started) return;
        drag.armed = true;
        startDrag();
      }, HOLD_MS);
    }
  });
  // a held touch drag must not scroll the page under it
  document.addEventListener("touchmove", (e) => { if (drag?.started) e.preventDefault(); }, { passive: false });
  document.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    // the button came up where no pointerup reached us (outside the window)
    if (drag.mouse && e.buttons === 0) {
      if (drag.started) cancelDrag();
      else endPress();
      return;
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
    const travel = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0);
    if (!drag.started) {
      if (!drag.armed) {
        // touch moved before the hold finished: the person is scrolling
        if (travel >= DRAG_PX) endPress();
        return;
      }
      if (travel < DRAG_PX) return;
      startDrag();
    }
    moveDrag();
  });
  document.addEventListener("pointerup", (e) => {
    if (swallowUntilUp === e.pointerId) {
      swallowUntilUp = null;
      swallowNextClick();
    }
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.started) {
      endPress();
      return;
    }
    dropDrag();
  });
  window.addEventListener("blur", () => {
    if (!drag) return;
    if (drag.started) cancelDrag();
    else endPress();
  });
  document.addEventListener("pointercancel", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.started) cancelDrag();
    else endPress();
  });

  function endPress() {
    if (drag) clearTimeout(drag.timer);
    drag = null;
  }
  function startDrag() {
    const d = drag;
    const r = d.p.getBoundingClientRect();
    const ghost = d.p.cloneNode(true);
    ghost.classList.add("wonk-panel-ghost");
    ghost.removeAttribute("id");
    for (const n of ghost.querySelectorAll("[id]")) n.removeAttribute("id");
    ghost.setAttribute("aria-hidden", "true");
    ghost.inert = true;
    ghost.style.width = `${r.width}px`;
    ghost.style.height = `${r.height}px`;
    ghost.style.left = `${r.left}px`;
    ghost.style.top = `${r.top}px`;
    document.body.append(ghost);
    d.ghost = ghost;
    d.dx = d.x0 - r.left;
    d.dy = d.y0 - r.top;
    d.started = true;
    d.p.classList.add("is-drag-source");
    document.documentElement.classList.add("wonk-panels-dragging");
    requestAnimationFrame(() => ghost.classList.add("is-lifted"));
    moveDrag();
  }
  function moveDrag() {
    const d = drag;
    d.ghost.style.left = `${d.x - d.dx}px`;
    d.ghost.style.top = `${d.y - d.dy}px`;
    const under = document.elementFromPoint(d.x, d.y)?.closest(".wonk-panel");
    const target = under && under !== d.p && under.parentElement === d.grid ? under : null;
    if (target === d.target) return;
    d.target?.classList.remove("is-drop-target");
    d.target = target;
    target?.classList.add("is-drop-target");
  }
  function clearDrag(d) {
    clearTimeout(d.timer);
    d.target?.classList.remove("is-drop-target");
    d.p.classList.remove("is-drag-source");
    document.documentElement.classList.remove("wonk-panels-dragging");
  }
  // buttonDown: the press is still held (Escape), so its release will
  // click the head: swallow clicks until that pointerup
  function cancelDrag({ buttonDown = false } = {}) {
    const d = drag;
    drag = null;
    clearDrag(d);
    d.ghost.remove();
    if (buttonDown) {
      swallowClick = true;
      swallowUntilUp = d.id;
    }
  }
  function dropDrag() {
    const d = drag;
    drag = null;
    const target = d.target;
    clearDrag(d);
    d.p.classList.add("is-drag-source"); // keep the hole until the ghost lands
    swallowNextClick();
    const settled = target ? internals.get(d.grid).swap(idOf(d.p), idOf(target)) : null;
    const r = settled?.get(d.p) ?? d.p.getBoundingClientRect();
    const land = () => { d.ghost.remove(); d.p.classList.remove("is-drag-source"); };
    const easing = token("--ak-ease-out");
    if (motion.matches || !easing) return land();
    d.ghost.classList.remove("is-lifted");
    d.ghost.animate(
      [{ left: d.ghost.style.left, top: d.ghost.style.top }, { left: `${r.left}px`, top: `${r.top}px` }],
      { duration: SETTLE_MS, easing },
    ).finished.then(land, land);
  }

  // ---- init ----
  function init(scope = document) {
    if (!(scope instanceof Element) && !(scope instanceof Document)) {
      throw new TypeError(`${W}.init(scope): scope must be an element or a document, got ${scope}`);
    }
    const grids = [...scope.querySelectorAll(".wonk-panels")];
    if (scope instanceof Element && scope.matches(".wonk-panels")) grids.unshift(scope);
    for (const g of grids) panels(g);
    syncToggles();
  }
  window.wonkPanels = Object.freeze({ init, panels });

  // the auto-init enhances each grid on its own: a bad grid is reported as
  // an uncaught error and the other grids still work
  function autoInit() {
    for (const g of document.querySelectorAll(".wonk-panels")) {
      try {
        panels(g);
      } catch (err) {
        setTimeout(() => { throw err; }, 0);
      }
    }
    syncToggles();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", autoInit);
  else autoInit();
})();
