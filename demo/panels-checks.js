/* ============================================================
   panels-checks.js · browser-callable checks for wonk-panels
   Runs headless via `npm test` (or `npm test -- panels`). By hand:
   open demo/panels.html, then in the console:

     await wonkPanelsChecks.run();

   Each check builds its own scratch grid, fixed at the top left of the
   viewport (drag checks need elementFromPoint), and removes it after.
   Returns { passed, failed, results }; each result is
   { name, pass, message } (message is "ok" on pass). No network calls.
   ============================================================ */
(() => {
  "use strict";

  const checks = [];
  function check(name, fn) { checks.push({ name, fn }); }
  function assert(cond, msg) { if (!cond) throw new Error(msg || "assertion failed"); }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const ids = (grid) => [...grid.querySelectorAll(":scope > .wonk-panel")].map((p) => p.dataset.panelId);
  const panel = (grid, id) => grid.querySelector(`:scope > .wonk-panel[data-panel-id="${id}"]`);
  const head = (grid, id) => panel(grid, id).querySelector(".wonk-panel-head");
  const isOpen = (grid, id) => panel(grid, id).dataset.open === "true";

  // a scratch grid: `spec` is [id, open] pairs; attrs go on the container
  function scratch(spec, attrs = {}, { top = 0 } = {}) {
    const host = document.createElement("div");
    host.style.cssText = `position:fixed; left:0; top:${top}px; width:640px; z-index:9999; background:var(--ak-ground);`;
    const grid = document.createElement("div");
    grid.className = "wonk-panels";
    for (const [k, v] of Object.entries({ "data-cols": "2", ...attrs })) grid.setAttribute(k, v);
    grid.innerHTML = spec.map(([id, open]) => `
      <section class="wonk-panel" data-panel-id="${id}"${open ? "" : ' data-open="false"'}>
        <button type="button" class="wonk-panel-head">
          <span class="wonk-panel-title">${id.toUpperCase()}</span>
          <span class="wonk-panel-facts">facts</span>
          <span class="wonk-panel-peek">42</span>
        </button>
        <div class="wonk-panel-tile"><span class="wonk-num">42</span><small>things</small></div>
        <div class="wonk-panel-body"><p>row one</p><p>row two <button type="button" class="inner-btn">inner</button></p></div>
      </section>`).join("");
    host.append(grid);
    document.body.append(host);
    wonkPanels.init(host);
    return { host, grid };
  }
  const SIX = [["a", true], ["b", true], ["c", false], ["d", true], ["e", false], ["f", false]];

  function events(grid) {
    const seen = [];
    grid.addEventListener("wonk:panels", (e) => seen.push(e.detail));
    return seen;
  }
  function centre(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(20, r.height / 2) }; }
  function pointer(type, target, x, y, pointerType = "mouse") {
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType, isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y }));
  }
  // press on `from`'s head, move in steps to `to`, release; returns after the drop settles
  async function drag(fromEl, to, { release = true } = {}) {
    const a = centre(fromEl);
    pointer("pointerdown", fromEl, a.x, a.y);
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      pointer("pointermove", document, a.x + (to.x - a.x) * (i / steps), a.y + (to.y - a.y) * (i / steps));
      await wait(10);
    }
    if (release) {
      pointer("pointerup", document, to.x, to.y);
      fromEl.click(); // the click a real release fires; a finished drag must swallow it
      await wait(300);
    }
  }
  function altKey(target, key) {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, altKey: true, bubbles: true, cancelable: true }));
  }

  check("init: builds clip, inner, mark, and ids; aria-expanded follows data-open; a closed body is inert; init twice adds nothing", () => {
    const { host, grid } = scratch(SIX);
    try {
      const p = panel(grid, "a");
      const body = p.querySelector(":scope > .wonk-panel-body");
      assert(body.querySelector(":scope > .wonk-panel-clip > .wonk-panel-inner > p"), "body children should move into .wonk-panel-clip > .wonk-panel-inner");
      assert(p.querySelectorAll(".wonk-panel-mark").length === 1, "one + mark expected");
      const h = head(grid, "a");
      assert(h.getAttribute("aria-expanded") === "true", "open panel: aria-expanded=true");
      assert(h.getAttribute("aria-controls") === body.id && body.id, "aria-controls should name the body id");
      assert(head(grid, "c").getAttribute("aria-expanded") === "false", "closed panel: aria-expanded=false");
      assert(panel(grid, "c").querySelector(".wonk-panel-body").inert === true, "closed body should be inert");
      assert(body.inert === false, "open body should not be inert");
      wonkPanels.init(host);
      assert(p.querySelectorAll(".wonk-panel-mark").length === 1, "init twice: still one mark");
      assert(p.querySelectorAll(".wonk-panel-clip").length === 1, "init twice: still one clip");
      assert(grid.querySelectorAll("[data-wonk-panels-live]").length === 1, "init twice: one live region");
      assert(wonkPanels.panels(grid) === wonkPanels.panels(grid), "same handle for the same element");
    } finally { host.remove(); }
  });

  check("toggle: a head click flips open and fires wonk:panels reason toggle; a button inside the body does not toggle", () => {
    const { host, grid } = scratch(SIX);
    try {
      const seen = events(grid);
      head(grid, "c").click();
      assert(isOpen(grid, "c"), "c should open");
      assert(head(grid, "c").getAttribute("aria-expanded") === "true", "aria-expanded should follow");
      assert(seen.length === 1 && seen[0].reason === "toggle" && seen[0].open.c === true, `expected one toggle event, got ${JSON.stringify(seen)}`);
      panel(grid, "a").querySelector(".inner-btn").click();
      assert(isOpen(grid, "a") && seen.length === 1, "a click inside the body must not toggle");
    } finally { host.remove(); }
  });

  check("toggle button: reads Collapse all while any is open, closes all, then reads Expand all and opens all", () => {
    const { host, grid } = scratch(SIX);
    grid.id = "pc-grid";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "wonk-btn";
    btn.setAttribute("data-wonk-panels-toggle", "");
    btn.setAttribute("data-target", "#pc-grid");
    host.prepend(btn);
    try {
      wonkPanels.init(host);
      assert(btn.textContent === "Collapse all", `label "${btn.textContent}"`);
      const seen = events(grid);
      btn.click();
      assert(ids(grid).every((id) => !isOpen(grid, id)), "all should be closed");
      assert(btn.textContent === "Expand all", `label after collapse "${btn.textContent}"`);
      assert(seen.at(-1).reason === "all", "reason all");
      btn.click();
      assert(ids(grid).every((id) => isOpen(grid, id)), "all should be open");
      assert(btn.textContent === "Collapse all", "label after expand");
      head(grid, "a").click(); head(grid, "b").click(); head(grid, "c").click(); head(grid, "d").click(); head(grid, "e").click();
      assert(btn.textContent === "Collapse all", "one still open: Collapse all");
      head(grid, "f").click();
      assert(btn.textContent === "Expand all", "a head click that closes the last panel flips the label");
    } finally { host.remove(); }
  });

  check("swap: swap(a, c) trades their places, state() follows the DOM, event reason swap", () => {
    const { host, grid } = scratch(SIX);
    try {
      const seen = events(grid);
      const h = wonkPanels.panels(grid);
      h.swap("a", "c");
      assert(ids(grid).join() === "c,b,a,d,e,f", `order ${ids(grid)}`);
      assert(h.state().order.join() === "c,b,a,d,e,f", "state().order should match the DOM");
      assert(seen.at(-1).reason === "swap", "reason swap");
      h.swap("b", "b");
      assert(seen.length === 1, "swapping a panel with itself changes nothing and fires nothing");
    } finally { host.remove(); }
  });

  check("drag: a mouse drag from head A onto panel D swaps them and does not toggle A", async () => {
    const { host, grid } = scratch(SIX);
    try {
      const seen = events(grid);
      await drag(head(grid, "a"), centre(panel(grid, "d")));
      assert(ids(grid).join() === "d,b,c,a,e,f", `order ${ids(grid)}`);
      assert(isOpen(grid, "a"), "the click that ends a drag must not toggle");
      assert(seen.length === 1 && seen[0].reason === "swap", `events ${JSON.stringify(seen.map((s) => s.reason))}`);
      assert(!document.querySelector(".wonk-panel-ghost"), "the ghost is gone after the drop");
      assert(!grid.querySelector(".is-drag-source, .is-drop-target"), "drag classes are cleared");
    } finally { host.remove(); }
  });

  check("drag: under 6px of travel is a click, and it toggles", async () => {
    const { host, grid } = scratch(SIX);
    try {
      const h = head(grid, "a");
      const a = centre(h);
      pointer("pointerdown", h, a.x, a.y);
      pointer("pointermove", document, a.x + 3, a.y + 2);
      pointer("pointerup", document, a.x + 3, a.y + 2);
      h.click();
      assert(!isOpen(grid, "a"), "a short press should toggle");
      assert(ids(grid).join() === "a,b,c,d,e,f", "order unchanged");
      assert(!document.querySelector(".wonk-panel-ghost"), "no ghost");
    } finally { host.remove(); }
  });

  check("drag: Escape mid-drag cancels; order unchanged, ghost gone, nothing fired (review focus 5)", async () => {
    const { host, grid } = scratch(SIX);
    try {
      const seen = events(grid);
      await drag(head(grid, "a"), centre(panel(grid, "d")), { release: false });
      assert(document.querySelector(".wonk-panel-ghost"), "a ghost should follow the pointer mid-drag");
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      assert(!document.querySelector(".wonk-panel-ghost"), "Escape removes the ghost");
      const d = centre(panel(grid, "d"));
      pointer("pointerup", document, d.x, d.y);
      await wait(50);
      assert(ids(grid).join() === "a,b,c,d,e,f", `order ${ids(grid)}`);
      assert(seen.length === 0, "a cancelled drag fires nothing");
      assert(!grid.querySelector(".is-drag-source, .is-drop-target"), "drag classes are cleared");
    } finally { host.remove(); }
  });

  check("drag: the ghost glides toward the panel's new place on a drop, not back to its old one", async () => {
    const { host, grid } = scratch(SIX);
    try {
      const start = panel(grid, "a").getBoundingClientRect();
      await drag(head(grid, "a"), centre(panel(grid, "d")), { release: false });
      const d = centre(panel(grid, "d"));
      pointer("pointerup", document, d.x, d.y);
      await wait(400);
      const end = panel(grid, "a").getBoundingClientRect();
      assert(Math.abs(end.left - start.left) > 50, "fixture: a should have moved");
      // replay the drop with the same geometry and sample the ghost mid-glide
      wonkPanels.panels(grid).swap("a", "d");
      await wait(300);
      await drag(head(grid, "a"), centre(panel(grid, "d")), { release: false });
      pointer("pointerup", document, d.x, d.y);
      await wait(120);
      const ghost = document.querySelector(".wonk-panel-ghost");
      assert(ghost, "the ghost should still be gliding at 120ms");
      const g = ghost.getBoundingClientRect();
      assert(Math.abs(g.left - end.left) < Math.abs(g.left - start.left), `ghost at left ${Math.round(g.left)} is nearer the old place (${Math.round(start.left)}) than the new one (${Math.round(end.left)})`);
      await wait(300);
    } finally { host.remove(); }
  });

  check("drag: a pointermove with no button down (released outside the window) cancels the drag", async () => {
    const { host, grid } = scratch(SIX);
    try {
      const seen = events(grid);
      await drag(head(grid, "a"), centre(panel(grid, "d")), { release: false });
      const d = centre(panel(grid, "d"));
      document.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 7, pointerType: "mouse", isPrimary: true, buttons: 0, clientX: d.x, clientY: d.y }));
      assert(!document.querySelector(".wonk-panel-ghost"), "a buttonless move should end the drag");
      pointer("pointerup", document, d.x, d.y);
      await wait(50);
      assert(ids(grid).join() === "a,b,c,d,e,f" && seen.length === 0, `order ${ids(grid)}, events ${seen.length}`);
    } finally { host.remove(); }
  });

  check("drag: the window losing focus mid-drag cancels the drag", async () => {
    const { host, grid } = scratch(SIX);
    try {
      await drag(head(grid, "a"), centre(panel(grid, "d")), { release: false });
      window.dispatchEvent(new Event("blur"));
      assert(!document.querySelector(".wonk-panel-ghost"), "blur should end the drag");
      assert(ids(grid).join() === "a,b,c,d,e,f", "order unchanged");
      pointer("pointerup", document, 0, 0);
    } finally { host.remove(); }
  });

  check("drag: Escape, then a release and click on the same head, does not toggle", async () => {
    const { host, grid } = scratch(SIX);
    try {
      const h = head(grid, "a");
      await drag(h, centre(panel(grid, "d")), { release: false });
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      await wait(30);
      const a = centre(h);
      pointer("pointerup", document, a.x, a.y);
      h.click();
      assert(isOpen(grid, "a"), "the click that follows the cancelled drag must not toggle");
      await wait(20);
      h.click();
      assert(!isOpen(grid, "a"), "a later click toggles again");
    } finally { host.remove(); }
  });

  check("css: a panel with no data-open looks open before the script enhances it (no roll on load)", () => {
    const host = document.createElement("div");
    host.style.cssText = "position:fixed; left:0; top:0; width:400px;";
    host.innerHTML = '<div class="wonk-panels-raw"><section class="wonk-panel"><button type="button" class="wonk-panel-head">x</button><div class="wonk-panel-body"><div class="wonk-panel-clip"><div class="wonk-panel-inner"><p>tall</p></div></div></div></section></div>';
    document.body.append(host);
    try {
      const body = host.querySelector(".wonk-panel-body");
      assert(getComputedStyle(body).gridTemplateRows !== "0px", `an unenhanced panel reads closed: grid-template-rows ${getComputedStyle(body).gridTemplateRows}`);
      assert(getComputedStyle(host.querySelector(".wonk-panel-inner > p")).opacity === "1", "its rows should be visible");
    } finally { host.remove(); }
  });

  check("toggle button: a data-target that holds no grid warns", () => {
    const btn = document.createElement("button");
    btn.setAttribute("data-wonk-panels-toggle", "");
    btn.setAttribute("data-target", "body > script");
    document.body.append(btn);
    const warn = console.warn;
    const warns = [];
    console.warn = (...a) => warns.push(a.join(" "));
    try {
      btn.click();
      assert(warns.some((w) => w.startsWith("wonkPanels:") && w.includes("body > script")), `expected a warning, got ${JSON.stringify(warns)}`);
    } finally { console.warn = warn; btn.remove(); }
  });

  check("drag: pointercancel mid-drag cancels like Escape", async () => {
    const { host, grid } = scratch(SIX);
    try {
      await drag(head(grid, "a"), centre(panel(grid, "d")), { release: false });
      pointer("pointercancel", document, 0, 0);
      assert(!document.querySelector(".wonk-panel-ghost"), "pointercancel removes the ghost");
      assert(ids(grid).join() === "a,b,c,d,e,f", "order unchanged");
    } finally { host.remove(); }
  });

  check("drag: a touch press that moves before 300ms is a scroll; a 300ms hold then a move drags", async () => {
    const { host, grid } = scratch(SIX);
    try {
      const h = head(grid, "a");
      const a = centre(h);
      const d = centre(panel(grid, "d"));
      pointer("pointerdown", h, a.x, a.y, "touch");
      pointer("pointermove", document, a.x, a.y + 30, "touch");
      await wait(350);
      assert(!document.querySelector(".wonk-panel-ghost"), "an early move is a scroll, not a drag");
      pointer("pointerup", document, a.x, a.y + 30, "touch");
      pointer("pointerdown", h, a.x, a.y, "touch");
      await wait(350);
      pointer("pointermove", document, d.x, d.y, "touch");
      assert(document.querySelector(".wonk-panel-ghost"), "after a 300ms hold a move drags");
      pointer("pointerup", document, d.x, d.y, "touch");
      await wait(300);
      assert(ids(grid).join() === "d,b,c,a,e,f", `order ${ids(grid)}`);
    } finally { host.remove(); }
  });

  check("keyboard: Alt+ArrowRight swaps with the next panel, Alt+ArrowDown with the one below; focus stays; the live region names the place", () => {
    const { host, grid } = scratch(SIX);
    try {
      const h = head(grid, "a");
      h.focus();
      altKey(h, "ArrowRight");
      assert(ids(grid).join() === "b,a,c,d,e,f", `after right: ${ids(grid)}`);
      assert(document.activeElement === h, "focus stays on the moved head");
      const live = grid.querySelector("[data-wonk-panels-live]");
      assert(live.textContent === "A moved to position 2 of 6", `live: "${live.textContent}"`);
      altKey(h, "ArrowDown");
      assert(ids(grid).join() === "b,d,c,a,e,f", `after down (2 cols): ${ids(grid)}`);
      altKey(h, "ArrowUp");
      assert(ids(grid).join() === "b,a,c,d,e,f", `after up: ${ids(grid)}`);
      altKey(head(grid, "b"), "ArrowLeft");
      assert(ids(grid).join() === "b,a,c,d,e,f", "Alt+ArrowLeft on the first panel does nothing");
    } finally { host.remove(); }
  });

  check("keyboard and drag: data-reorder=off ignores both, and a click still toggles", async () => {
    const { host, grid } = scratch(SIX, { "data-reorder": "off" });
    try {
      altKey(head(grid, "a"), "ArrowRight");
      assert(ids(grid).join() === "a,b,c,d,e,f", "Alt+Arrow ignored");
      await drag(head(grid, "a"), centre(panel(grid, "d")), { release: false });
      assert(!document.querySelector(".wonk-panel-ghost"), "no drag with reorder off");
      pointer("pointerup", document, 0, 0);
      head(grid, "b").click();
      assert(!isOpen(grid, "b"), "click still toggles");
    } finally { host.remove(); }
  });

  check("save: a keyed grid writes its layout; a fresh grid with the same key restores order and open state", () => {
    const key = `check-${Date.now()}`;
    const storeKey = `wonk-panels:${key}`;
    const one = scratch(SIX, { "data-panels-key": key });
    try {
      wonkPanels.panels(one.grid).swap("a", "f");
      head(one.grid, "c").click();
      const saved = JSON.parse(localStorage.getItem(storeKey));
      assert(saved.v === 1 && saved.order.join() === "f,b,c,d,e,a" && saved.open.c === true, `saved ${JSON.stringify(saved)}`);
    } finally { one.host.remove(); }
    const two = scratch(SIX, { "data-panels-key": key });
    try {
      assert(ids(two.grid).join() === "f,b,c,d,e,a", `restored order ${ids(two.grid)}`);
      assert(isOpen(two.grid, "c"), "restored open state");
      assert(head(two.grid, "c").getAttribute("aria-expanded") === "true", "restored aria");
      wonkPanels.panels(two.grid).reset();
      assert(ids(two.grid).join() === "a,b,c,d,e,f", "reset: markup order");
      assert(!isOpen(two.grid, "c"), "reset: markup open state");
      assert(localStorage.getItem(storeKey) === null, "reset clears storage");
    } finally { two.host.remove(); localStorage.removeItem(storeKey); }
  });

  check("save: a saved unknown id is dropped and a new panel is appended (review focus 1)", () => {
    const key = `check-stale-${Date.now()}`;
    const storeKey = `wonk-panels:${key}`;
    localStorage.setItem(storeKey, JSON.stringify({ v: 1, order: ["c", "gone", "a"], open: { c: true, gone: true } }));
    const { host, grid } = scratch([["a", true], ["b", false], ["c", false], ["n", false]], { "data-panels-key": key });
    try {
      assert(ids(grid).join() === "c,a,b,n", `order ${ids(grid)}`);
      assert(isOpen(grid, "c") && !isOpen(grid, "b"), "open state from storage, others from markup");
    } finally { host.remove(); localStorage.removeItem(storeKey); }
  });

  check("save: a saved layout of the wrong shape (open: null, not JSON) warns and the markup layout stands", () => {
    const key = `check-shape-${Date.now()}`;
    const storeKey = `wonk-panels:${key}`;
    const warn = console.warn;
    const warns = [];
    console.warn = (...a) => warns.push(a.join(" "));
    try {
      for (const raw of [JSON.stringify({ v: 1, order: ["b", "a"], open: null }), "{not json"]) {
        localStorage.setItem(storeKey, raw);
        const { host, grid } = scratch([["a", true], ["b", false]], { "data-panels-key": key });
        try {
          assert(ids(grid).join() === "a,b" && isOpen(grid, "a") && !isOpen(grid, "b"), `markup layout expected for ${raw}, got ${ids(grid)}`);
        } finally { host.remove(); }
      }
      assert(warns.filter((w) => w.includes(storeKey)).length === 2, `one warning per bad value, got ${JSON.stringify(warns)}`);
    } finally { console.warn = warn; localStorage.removeItem(storeKey); }
  });

  check("handle: exposes only the documented members", () => {
    const { host, grid } = scratch(SIX);
    try {
      const keys = Object.keys(wonkPanels.panels(grid)).sort().join();
      assert(keys === "destroy,el,reset,restore,setAll,setOpen,state,swap", `handle keys: ${keys}`);
    } finally { host.remove(); }
  });

  check("two grids: a drag from one onto a panel in the other changes neither (review focus 2)", async () => {
    const one = scratch([["a", true], ["b", true]], {}, { top: 0 });
    const two = scratch([["x", true], ["y", true]], {}, { top: 400 });
    try {
      await drag(head(one.grid, "a"), centre(panel(two.grid, "y")));
      assert(ids(one.grid).join() === "a,b" && ids(two.grid).join() === "x,y", `orders ${ids(one.grid)} / ${ids(two.grid)}`);
    } finally { one.host.remove(); two.host.remove(); }
  });

  check("re-render: new body content is wrapped once on init, and the head still toggles (review focus 4)", () => {
    const { host, grid } = scratch(SIX);
    try {
      const body = panel(grid, "a").querySelector(".wonk-panel-body");
      body.innerHTML = "<p>fresh one</p><p>fresh two</p>";
      wonkPanels.init(host);
      const inner = body.querySelector(":scope > .wonk-panel-clip > .wonk-panel-inner");
      assert(inner && inner.children.length === 2 && inner.textContent.includes("fresh two"), "fresh children wrapped");
      assert(body.querySelectorAll(".wonk-panel-clip").length === 1, "one clip");
      head(grid, "a").click();
      assert(!isOpen(grid, "a"), "still toggles");
    } finally { host.remove(); }
  });

  check("errors: panels(null) and data-cols=5 throw TypeError starting wonkPanels.; a duplicate data-panel-id throws", () => {
    let err = null;
    try { wonkPanels.panels(null); } catch (e) { err = e; }
    assert(err instanceof TypeError && err.message.startsWith("wonkPanels."), `panels(null): ${err}`);
    const bad = document.createElement("div");
    bad.className = "wonk-panels";
    bad.dataset.cols = "5";
    err = null;
    try { wonkPanels.panels(bad); } catch (e) { err = e; }
    assert(err instanceof TypeError && err.message.startsWith("wonkPanels."), `data-cols=5: ${err}`);
    bad.dataset.cols = "2";
    bad.innerHTML = '<section class="wonk-panel" data-panel-id="a"><button type="button" class="wonk-panel-head">A</button><div class="wonk-panel-body"></div></section>'.repeat(2);
    err = null;
    try { wonkPanels.panels(bad); } catch (e) { err = e; }
    assert(err instanceof TypeError && /data-panel-id/.test(err.message), `duplicate id: ${err}`);
  });

  check("errors: a throwing localStorage warns once and the panels still work", () => {
    const warn = console.warn;
    const warns = [];
    console.warn = (...a) => warns.push(a.join(" "));
    Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new Error("denied"); } });
    let made = null;
    try {
      made = scratch(SIX, { "data-panels-key": "denied" });
      head(made.grid, "a").click();
      head(made.grid, "a").click();
      assert(isOpen(made.grid, "a"), "toggling still works");
      const storage = warns.filter((w) => w.startsWith("wonkPanels:") && w.includes("localStorage"));
      assert(storage.length === 1, `expected one storage warning, got ${JSON.stringify(warns)}`);
    } finally {
      delete window.localStorage;
      console.warn = warn;
      made?.host.remove();
    }
  });

  check("tile: data-closed=tile shows a closed panel's tile and hides an open one's; shrink never shows it", () => {
    const tile = scratch(SIX, { "data-closed": "tile" });
    const shrink = scratch(SIX, {}, { top: 500 });
    try {
      const shown = (grid, id) => getComputedStyle(panel(grid, id).querySelector(".wonk-panel-tile")).display !== "none";
      assert(shown(tile.grid, "c"), "tile: closed panel shows its tile");
      assert(!shown(tile.grid, "a"), "tile: open panel hides its tile");
      assert(!shown(shrink.grid, "c") && !shown(shrink.grid, "a"), "shrink: tile never shown");
      const peek = (grid, id) => getComputedStyle(panel(grid, id).querySelector(".wonk-panel-peek")).display !== "none";
      assert(peek(shrink.grid, "c"), "shrink: the closed header shows the peek");
      assert(!peek(tile.grid, "c"), "tile: the header peek gives way to the tile");
    } finally { tile.host.remove(); shrink.host.remove(); }
  });

  check("grid: data-cols sets the column count, row lays every panel in one row", () => {
    const one = scratch(SIX, { "data-cols": "3" });
    const row = scratch(SIX, { "data-cols": "row" }, { top: 500 });
    try {
      const tops = (grid) => new Set([...grid.children].filter((c) => c.matches(".wonk-panel")).map((p) => Math.round(p.getBoundingClientRect().top)));
      const lefts = (grid) => new Set([...grid.children].filter((c) => c.matches(".wonk-panel")).map((p) => Math.round(p.getBoundingClientRect().left)));
      assert(lefts(one.grid).size === 3, `3 cols: ${lefts(one.grid).size} distinct lefts`);
      assert(tops(row.grid).size === 1, `row: ${tops(row.grid).size} distinct tops`);
    } finally { one.host.remove(); row.host.remove(); }
  });

  async function run() {
    const results = [];
    for (const c of checks) {
      try {
        await c.fn();
        results.push({ name: c.name, pass: true, message: "ok" });
        console.log("PASS " + c.name);
      } catch (err) {
        results.push({ name: c.name, pass: false, message: (err && err.message) || String(err) });
        console.error("FAIL " + c.name + ": " + ((err && err.message) || err));
      }
    }
    const passed = results.filter((r) => r.pass).length;
    const failed = results.length - passed;
    console.log(`wonk-panels checks: ${passed} passed, ${failed} failed`);
    return { passed, failed, results };
  }

  window.wonkPanelsChecks = { run };
})();
