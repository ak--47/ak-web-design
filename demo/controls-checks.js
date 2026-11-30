/* ============================================================
   demo/controls-checks.js · reproducible browser checks for the
   instrument controls pack (wonk-controls.css/.js + wonk.js's knob).

   Runs headless via `npm test` (or `npm test -- controls`), which
   serves the repo and calls run() through scripts/check.mjs. It is also
   a browser-callable module: load it on any page that already has
   wonk.js + wonk-controls.js loaded (e.g. demo/instruments.html, or a
   blank page with just the two scripts), then call:

     window.wonkControlsChecks.run()

   from devtools or from an automated browser session (Playwright,
   Puppeteer, etc.) via page.evaluate(). It returns a Promise<{
     passed: number, failed: number,
     results: Array<{ name: string, pass: boolean, message: string }>
   }> (message is "ok" on pass) and also prints a console.table().
   Every check builds its own fixture DOM in a detached, hidden
   container and cleans up after itself -- nothing here depends on or mutates the host page's own
   markup, so it is safe to run against the live instruments.html gallery
   without disturbing its fixtures.

   Exists to make the specific regressions fixed in this pass
   mechanically reproducible instead of only manually re-clicked:
   - window: numeric (not string) ordering; native validity gates change;
     crossed bounds get visible custom validity and never silently
     rewrite the other endpoint; clears when fixed.
   - fader: empty native attrs never produce NaN defaults; invalid/out-of
     range exact entry is retained, not reverted or clamped; Enter/blur
     never double-fire change; both inputs get an aria-label from the
     legend.
   - stepper: invalid numeric config throws; a blank value is never
     defaulted to 0; dynamic disabled is respected on button click; uses
     native stepUp()/stepDown().
   - segmented: destroy() removes the has-glide class along with the
     glide element.
   - knob: validates finite min < max, step > 0, and a finite value --
     throws rather than silently falling back; set() throws on
     non-finite input; pointercancel settles a drag WITHOUT firing the
     committing "change" event (only pointerup does).
   - knob v2 (the arc dial): 76px, a 160px drag for the full range
     accumulated per move, Shift at 1/10 speed, double-click reset to
     data-default (else the initial value), keys, grouped display and a
     grouped text editor (wonk.numberInput, the same function as
     wonkControls.numberInput), invalid drafts that stay open and commit
     nothing, a pointer glide that never delays the number or aria, no
     glide under reduced motion, and destroy() cancelling the glide.
   - init(scope): wires scope itself when it is a knob, and never calls
     the broader wonk.init() (base widgets like the live jitter or glyph
     morph are wonk.init()'s job; it is idempotent per element).
   ============================================================ */
(() => {
  "use strict";

  function assert(cond, message) {
    if (!cond) throw new Error(message);
  }

  // ---- fixture helpers ----
  // Every check gets its own hidden-but-attached container so offsetWidth/
  // offsetLeft (needed by the segmented selector's glide placement) are
  // real, not zeroed out by a detached node.
  function withFixture(html) {
    const host = document.createElement("div");
    host.style.position = "fixed";
    host.style.left = "-9999px";
    host.style.top = "0";
    host.innerHTML = html;
    document.body.appendChild(host);
    return { host, cleanup: () => host.remove() };
  }

  // pointerId 1 is the mouse: setPointerCapture accepts it for a
  // synthetic event. button 0 is the primary button.
  function dispatchPointer(el, type, props = {}) {
    const Ctor = window.PointerEvent || window.MouseEvent;
    el.dispatchEvent(new Ctor(type, { bubbles: true, cancelable: true, pointerId: 1, button: 0, clientY: 0, ...props }));
  }

  function same(actual, expected, message) {
    assert(JSON.stringify(actual) === JSON.stringify(expected), `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
  const pressKey = (el, key) => el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

  // ---- knob helpers ----
  // One wired knob in its own fixture. `seen` logs the knob's public
  // events as "type:value", in order.
  function knobFixture(attrs) {
    const { host, cleanup } = withFixture(`<div data-wonk-knob ${attrs}></div>`);
    const el = host.querySelector("[data-wonk-knob]");
    const api = wonk.knob(el);
    const seen = [];
    const log = (e) => seen.push(`${e.type}:${e.detail.value}`);
    el.addEventListener("input", log);
    el.addEventListener("change", log);
    return { host, el, api, seen, svg: el.querySelector("svg"), cleanup };
  }
  // the pointer's rotation in degrees: -135 at min, 135 at max
  function pointerAngle(el) {
    const match = /^rotate\((-?[\d.]+(?:e-?\d+)?) 38 38\)$/.exec(el.querySelector(".ptr").getAttribute("transform"));
    assert(match, `unexpected pointer transform: ${el.querySelector(".ptr").getAttribute("transform")}`);
    return Number(match[1]);
  }
  // the share of the 270 degree track the accent arc covers, 0 to 1
  function arcShare(el) {
    const length = (sel) => Number(el.querySelector(sel).getAttribute("stroke-dasharray").split(" ")[0]);
    return length(".k-fill") / length(".k-track");
  }
  const near = (actual, expected, tolerance, message) =>
    assert(Math.abs(actual - expected) <= tolerance, `${message}: expected ${expected} (+/- ${tolerance}), got ${actual}`);
  // opens the exact editor and types text one key at a time, the way a
  // keyboard does: the field already holds the regrouped digits when the
  // next one lands (1,650 then 0 reads 1,6500 until it is regrouped)
  function openEditor(el) {
    el.querySelector(".val").click();
    const input = el.querySelector("input.val-edit");
    assert(input, "clicking the number should open the exact editor");
    return input;
  }
  function typeInto(input, text) {
    input.value = ""; // the editor opens with its text selected: the first key replaces it
    for (const ch of text) {
      input.value += ch;
      input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: ch }));
    }
  }
  // Runs fn with win's requestAnimationFrame and cancelAnimationFrame
  // replaced: nothing runs until frames.run(time) is called, so a glide
  // is stepped with chosen timestamps instead of real, variable frames.
  // fn must be synchronous. Always restores the real functions.
  function withFrames(win, fn) {
    const realRequest = win.requestAnimationFrame;
    const realCancel = win.cancelAnimationFrame;
    const frames = {
      pending: new Map(),
      requested: [],
      cancelled: [],
      run(time) {
        const callbacks = [...frames.pending.values()];
        frames.pending.clear();
        callbacks.forEach((callback) => callback(time));
      },
    };
    let id = 9000;
    win.requestAnimationFrame = (callback) => {
      id += 1;
      frames.pending.set(id, callback);
      frames.requested.push(id);
      return id;
    };
    win.cancelAnimationFrame = (handle) => {
      frames.cancelled.push(handle);
      frames.pending.delete(handle);
    };
    try {
      return fn(frames);
    } finally {
      win.requestAnimationFrame = realRequest;
      win.cancelAnimationFrame = realCancel;
    }
  }
  // A second copy of wonk.js alone (no wonk-controls.js) in a throwaway
  // iframe with a mocked matchMedia, so a check can flip reduced motion
  // on demand (same technique as demo/base-checks.js).
  function loadIsolatedWonk() {
    const assetURL = new URL("../assets/wonk.js", document.baseURI).href;
    return new Promise((resolve, reject) => {
      const iframe = document.createElement("iframe");
      iframe.style.cssText = "position:absolute; width:0; height:0; border:0; visibility:hidden;";
      document.body.appendChild(iframe);
      const doc = iframe.contentDocument;
      const win = iframe.contentWindow;
      doc.open();
      doc.write("<!doctype html><html><head></head><body></body></html>");
      doc.close();
      const realMatchMedia = win.matchMedia.bind(win);
      const state = { matches: false, listeners: [] };
      win.matchMedia = function (query) {
        if (query.indexOf("prefers-reduced-motion") === -1) return realMatchMedia(query);
        return {
          get matches() { return state.matches; },
          media: query,
          addEventListener(type, cb) { if (type === "change") state.listeners.push(cb); },
          removeEventListener(type, cb) { state.listeners = state.listeners.filter((f) => f !== cb); },
        };
      };
      const script = doc.createElement("script");
      script.src = assetURL;
      script.onload = () => resolve({
        win,
        doc,
        setReduced(val) {
          state.matches = val;
          state.listeners.slice().forEach((cb) => cb({ matches: val }));
        },
        cleanup() { iframe.remove(); },
      });
      script.onerror = () => reject(new Error("could not load " + assetURL + " into isolated iframe"));
      doc.body.appendChild(script);
    });
  }

  // ---- checks ----
  const checks = [];
  function check(name, fn) {
    checks.push({ name, fn });
  }

  // -- window: numeric ordering, not string comparison --
  check("window: 9 < 10 is recognized numerically, not as strings", () => {
    const { host, cleanup } = withFixture(`
      <fieldset class="wonk-window">
        <legend>range</legend>
        <input type="number">
        <input type="number">
      </fieldset>
    `);
    try {
      const el = host.querySelector(".wonk-window");
      const [from, to] = el.querySelectorAll("input");
      const api = wonkControls.window(el);
      let changeDetail = null;
      el.addEventListener("change", (e) => (changeDetail = e.detail));

      from.value = "9";
      from.dispatchEvent(new Event("change", { bubbles: true }));
      to.value = "10";
      to.dispatchEvent(new Event("change", { bubbles: true }));

      assert(to.value === "10", `to.value should stay "10", got "${to.value}" (a string-compare bug would rewrite it to "9")`);
      assert(from.value === "9", `from.value should stay "9", got "${from.value}"`);
      assert(changeDetail !== null, "change should have fired once 9 -> 10 is recognized as correctly ordered");
      assert(changeDetail.from === "9" && changeDetail.to === "10", `unexpected change detail: ${JSON.stringify(changeDetail)}`);
      assert(api.valid === true, "api.valid should be true for an ordered, valid pair");
    } finally {
      cleanup();
    }
  });

  // -- window: native validity (min/max) gates change --
  check("window: a native min/max violation blocks change even if ordered", () => {
    const { host, cleanup } = withFixture(`
      <fieldset class="wonk-window" data-min="5" data-max="100">
        <legend>range</legend>
        <input type="number">
        <input type="number">
      </fieldset>
    `);
    try {
      const el = host.querySelector(".wonk-window");
      const [from, to] = el.querySelectorAll("input");
      wonkControls.window(el);
      let fired = false;
      el.addEventListener("change", () => (fired = true));

      from.value = "3"; // below data-min="5" -> native :invalid
      from.dispatchEvent(new Event("change", { bubbles: true }));
      to.value = "50";
      to.dispatchEvent(new Event("change", { bubbles: true }));

      assert(!from.checkValidity(), "from should be natively invalid (3 < min 5)");
      assert(fired === false, "change must not fire while either endpoint fails native validity");
    } finally {
      cleanup();
    }
  });

  // -- window: crossed bounds -> visible custom validity, no silent rewrite, clears when fixed --
  check("window: crossed bounds set visible validity on both ends, never silently swap them, and clear once fixed", () => {
    const { host, cleanup } = withFixture(`
      <fieldset class="wonk-window">
        <legend>range</legend>
        <input type="date" value="2026-10-15">
        <input type="date" value="2026-08-01">
      </fieldset>
    `);
    try {
      const el = host.querySelector(".wonk-window");
      const [from, to] = el.querySelectorAll("input");
      const api = wonkControls.window(el);
      let fired = 0;
      el.addEventListener("change", () => fired++);

      from.dispatchEvent(new Event("change", { bubbles: true }));
      to.dispatchEvent(new Event("change", { bubbles: true }));

      assert(from.value === "2026-10-15", `from must keep its own typed value, got "${from.value}"`);
      assert(to.value === "2026-08-01", `to must keep its own typed value (never silently pulled to match from), got "${to.value}"`);
      assert(from.validationMessage !== "", "from should carry a visible custom validity message while crossed");
      assert(to.validationMessage !== "", "to should carry a visible custom validity message while crossed");
      assert(fired === 0, "change must not fire while the pair is crossed");
      assert(api.valid === false, "api.valid should be false while crossed");

      // fix it
      to.value = "2026-11-01";
      to.dispatchEvent(new Event("input", { bubbles: true })); // clears live as the user types
      assert(from.validationMessage === "", "from's custom validity should clear once the pair is fixed");
      assert(to.validationMessage === "", "to's custom validity should clear once the pair is fixed");
      to.dispatchEvent(new Event("change", { bubbles: true }));
      assert(fired === 1, "change should fire exactly once now that the pair is valid and ordered");
    } finally {
      cleanup();
    }
  });

  // -- window: set() validates and rejects invalid/crossed writes --
  check("window: set() rejects a crossed pair, rolls back, and throws", () => {
    const { host, cleanup } = withFixture(`
      <fieldset class="wonk-window">
        <legend>range</legend>
        <input type="date" value="2026-01-01">
        <input type="date" value="2026-02-01">
      </fieldset>
    `);
    try {
      const el = host.querySelector(".wonk-window");
      const [from, to] = el.querySelectorAll("input");
      const api = wonkControls.window(el);
      let threw = false;
      try {
        api.set({ from: "2026-12-01", to: "2026-01-01" });
      } catch {
        threw = true;
      }
      assert(threw, "set() with from after to should throw");
      assert(from.value === "2026-01-01" && to.value === "2026-02-01", "set() must roll back both fields on an invalid write");
    } finally {
      cleanup();
    }
  });

  // -- fader: empty native attrs never produce NaN --
  check("fader: no data-* and no native min/max/step/value never yields NaN", () => {
    const { host, cleanup } = withFixture(`
      <fieldset class="wonk-fader">
        <legend>plain fader</legend>
        <div class="wonk-fader-row">
          <input type="range" class="wonk-range">
          <input type="number" class="wonk-fader-exact">
        </div>
      </fieldset>
    `);
    try {
      const el = host.querySelector(".wonk-fader");
      const range = el.querySelector(".wonk-range");
      const exact = el.querySelector(".wonk-fader-exact");
      const api = wonkControls.fader(el);
      assert(!Number.isNaN(api.value), "fader value must not be NaN with no attrs given");
      assert(range.min === "0" && range.max === "100", `expected default bounds 0/100, got ${range.min}/${range.max}`);
      assert(!Number.isNaN(parseFloat(exact.value)), "exact input must not be left showing NaN");
    } finally {
      cleanup();
    }
  });

  // -- fader: invalid/out-of-range exact entry is retained, not reverted or clamped --
  check("fader: an out-of-range exact value is retained and marked invalid, never silently reverted", () => {
    const { host, cleanup } = withFixture(`
      <fieldset class="wonk-fader" data-min="0" data-max="100" data-value="50">
        <legend>bounded fader</legend>
        <div class="wonk-fader-row">
          <input type="range" class="wonk-range">
          <input type="number" class="wonk-fader-exact">
        </div>
      </fieldset>
    `);
    try {
      const el = host.querySelector(".wonk-fader");
      const range = el.querySelector(".wonk-range");
      const exact = el.querySelector(".wonk-fader-exact");
      const api = wonkControls.fader(el);
      const before = range.value;

      exact.value = "9999";
      exact.dispatchEvent(new Event("change", { bubbles: true }));

      assert(exact.value === "9999", `exact input text must be retained exactly as typed, got "${exact.value}"`);
      assert(!exact.checkValidity(), "exact input should be natively :invalid at 9999 with max=100");
      assert(range.value === before, `range must NOT be silently clamped/updated from an invalid exact entry (was ${before}, now ${range.value})`);
      assert(api.valid === false, "api.valid should reflect the invalid exact input");
    } finally {
      cleanup();
    }
  });

  // -- fader: an in-range, off-grid exact value is valid and gets snapped, not rejected --
  check("fader: an off-grid exact value within range is accepted and snapped, not painted invalid", () => {
    const { host, cleanup } = withFixture(`
      <fieldset class="wonk-fader" data-min="0" data-max="100" data-step="10" data-value="50">
        <legend>stepped fader</legend>
        <div class="wonk-fader-row">
          <input type="range" class="wonk-range">
          <input type="number" class="wonk-fader-exact">
        </div>
      </fieldset>
    `);
    try {
      const el = host.querySelector(".wonk-fader");
      const range = el.querySelector(".wonk-range");
      const exact = el.querySelector(".wonk-fader-exact");
      const api = wonkControls.fader(el);

      exact.value = "23";
      assert(exact.checkValidity(), "an in-range off-grid value must not be natively :invalid (step must not constrain exact entry)");
      exact.dispatchEvent(new Event("change", { bubbles: true }));

      assert(range.value === "20", `off-grid exact entry should snap to the nearest step on commit, got range.value ${range.value}`);
      assert(exact.value === "20", `exact input should sync back to the snapped value, got ${exact.value}`);
      assert(api.valid === true, "api.valid should be true after a snapped commit");
    } finally {
      cleanup();
    }
  });

  // -- fader: aria-label on BOTH inputs, derived from the legend --
  check("fader: both range and exact inputs get an aria-label derived from the legend", () => {
    const { host, cleanup } = withFixture(`
      <fieldset class="wonk-fader" data-min="0" data-max="500" data-value="120">
        <legend>p95 latency alert</legend>
        <div class="wonk-fader-row">
          <input type="range" class="wonk-range">
          <input type="number" class="wonk-fader-exact">
        </div>
      </fieldset>
    `);
    try {
      const el = host.querySelector(".wonk-fader");
      wonkControls.fader(el);
      const range = el.querySelector(".wonk-range");
      const exact = el.querySelector(".wonk-fader-exact");
      assert(range.getAttribute("aria-label") === "p95 latency alert", `range aria-label was "${range.getAttribute("aria-label")}"`);
      assert(
        exact.getAttribute("aria-label") === "p95 latency alert exact value",
        `exact aria-label was "${exact.getAttribute("aria-label")}"`
      );
    } finally {
      cleanup();
    }
  });

  // -- fader: Enter and blur never double-fire change --
  check("fader: pressing Enter in the exact field fires the range's change exactly once", () => {
    const { host, cleanup } = withFixture(`
      <fieldset class="wonk-fader" data-min="0" data-max="500" data-value="120">
        <legend>p95</legend>
        <div class="wonk-fader-row">
          <input type="range" class="wonk-range">
          <input type="number" class="wonk-fader-exact">
        </div>
      </fieldset>
    `);
    try {
      const el = host.querySelector(".wonk-fader");
      wonkControls.fader(el);
      const range = el.querySelector(".wonk-range");
      const exact = el.querySelector(".wonk-fader-exact");
      let changeCount = 0;
      range.addEventListener("change", () => changeCount++);

      exact.value = "250";
      exact.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      // Enter calls exact.blur(), which fires the native "change" on exact,
      // which this control's single commit path turns into ONE change on range.
      exact.dispatchEvent(new Event("change", { bubbles: true }));

      assert(changeCount === 1, `range change should fire exactly once, fired ${changeCount} times`);
      assert(range.value === "250", `range should reflect the committed value, got ${range.value}`);
    } finally {
      cleanup();
    }
  });

  // -- stepper: invalid numeric config throws --
  check("stepper: min >= max throws instead of silently accepting a broken config", () => {
    const { host, cleanup } = withFixture(`
      <fieldset class="wonk-stepper" data-min="10" data-max="5">
        <legend>broken</legend>
        <div class="wonk-stepper-row">
          <button type="button" class="wonk-stepper-btn" data-dir="-1"></button>
          <input type="number" class="wonk-stepper-input">
          <button type="button" class="wonk-stepper-btn" data-dir="1"></button>
        </div>
      </fieldset>
    `);
    try {
      const el = host.querySelector(".wonk-stepper");
      let threw = false;
      try {
        wonkControls.stepper(el);
      } catch {
        threw = true;
      }
      assert(threw, "wonkControls.stepper() should throw when data-min >= data-max");
    } finally {
      cleanup();
    }
  });

  // -- stepper: blank value is never defaulted to 0 --
  check("stepper: an input with no value and no data-value stays blank, not 0", () => {
    const { host, cleanup } = withFixture(`
      <fieldset class="wonk-stepper" data-min="0" data-max="100">
        <legend>blank</legend>
        <div class="wonk-stepper-row">
          <button type="button" class="wonk-stepper-btn" data-dir="-1"></button>
          <input type="number" class="wonk-stepper-input">
          <button type="button" class="wonk-stepper-btn" data-dir="1"></button>
        </div>
      </fieldset>
    `);
    try {
      const el = host.querySelector(".wonk-stepper");
      wonkControls.stepper(el);
      const input = el.querySelector(".wonk-stepper-input");
      assert(input.value === "", `expected the input to stay blank, got "${input.value}"`);
    } finally {
      cleanup();
    }
  });

  // -- stepper: dynamic disabled is respected on click --
  check("stepper: disabling the fieldset AFTER wiring stops the buttons from changing the value", () => {
    const { host, cleanup } = withFixture(`
      <fieldset class="wonk-stepper" data-min="0" data-max="10" data-value="5">
        <legend>rows</legend>
        <div class="wonk-stepper-row">
          <button type="button" class="wonk-stepper-btn" data-dir="-1"></button>
          <input type="number" class="wonk-stepper-input">
          <button type="button" class="wonk-stepper-btn" data-dir="1"></button>
        </div>
      </fieldset>
    `);
    try {
      const el = host.querySelector(".wonk-stepper");
      wonkControls.stepper(el);
      const input = el.querySelector(".wonk-stepper-input");
      const plus = el.querySelector('.wonk-stepper-btn[data-dir="1"]');

      el.disabled = true; // dynamic, AFTER wiring -- native fieldset disabling cascades to input + both buttons
      const before = input.value;
      plus.click();
      assert(input.value === before, `value must not change while disabled (was ${before}, now ${input.value})`);
    } finally {
      cleanup();
    }
  });

  // -- stepper: uses native stepUp()/stepDown() --
  check("stepper: the + button uses native stepUp() semantics (value ends step-aligned)", () => {
    const { host, cleanup } = withFixture(`
      <fieldset class="wonk-stepper" data-min="0" data-max="10" data-step="2" data-value="4">
        <legend>step2</legend>
        <div class="wonk-stepper-row">
          <button type="button" class="wonk-stepper-btn" data-dir="-1"></button>
          <input type="number" class="wonk-stepper-input">
          <button type="button" class="wonk-stepper-btn" data-dir="1"></button>
        </div>
      </fieldset>
    `);
    try {
      const el = host.querySelector(".wonk-stepper");
      wonkControls.stepper(el);
      const input = el.querySelector(".wonk-stepper-input");
      const plus = el.querySelector('.wonk-stepper-btn[data-dir="1"]');
      plus.click();
      assert(input.valueAsNumber === 6, `expected native stepUp() to land on 6, got ${input.value}`);
    } finally {
      cleanup();
    }
  });

  // -- segmented: destroy() removes has-glide along with the glide element --
  check("segmented: destroy() removes both the glide element and the has-glide class", () => {
    const { host, cleanup } = withFixture(`
      <fieldset class="wonk-segmented">
        <legend>view</legend>
        <div class="wonk-segmented-track">
          <label><input type="radio" name="ccheck-view" value="a" checked><span>a</span></label>
          <label><input type="radio" name="ccheck-view" value="b"><span>b</span></label>
        </div>
      </fieldset>
    `);
    try {
      const el = host.querySelector(".wonk-segmented");
      const track = el.querySelector(".wonk-segmented-track");
      const api = wonkControls.segmented(el);
      assert(track.classList.contains("has-glide"), "has-glide should be set once wired (unless reduced motion)");
      api.destroy();
      assert(!track.classList.contains("has-glide"), "has-glide must be removed by destroy()");
      assert(!track.querySelector(".wonk-segmented-glide"), "the glide element must be removed by destroy()");
    } finally {
      cleanup();
    }
  });

  // -- segmented: wired while hidden, it falls back to the per-option
  //    fill; once shown, the glide measures a real width and returns --
  check("segmented: wired inside a hidden container shows the per-option fill, then the glide once unhidden", async () => {
    const { host, cleanup } = withFixture(`
      <div hidden>
        <fieldset class="wonk-segmented">
          <legend>view</legend>
          <div class="wonk-segmented-track">
            <label><input type="radio" name="ccheck-hidden-view" value="a" checked><span>alpha</span></label>
            <label><input type="radio" name="ccheck-hidden-view" value="b"><span>beta</span></label>
          </div>
        </fieldset>
      </div>
    `);
    try {
      const el = host.querySelector(".wonk-segmented");
      const track = el.querySelector(".wonk-segmented-track");
      const checkedSpan = el.querySelector("input:checked + span");
      wonkControls.segmented(el);
      const bg = getComputedStyle(checkedSpan).backgroundColor;
      assert(bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent", `hidden-wired checked option should keep its fallback fill, got background ${bg}`);
      assert(!track.classList.contains("has-glide"), "has-glide must be off while the glide measures 0 width");
      host.querySelector("[hidden]").hidden = false;
      const glide = track.querySelector(".wonk-segmented-glide");
      assert(!!glide, "a glide element should exist (motion is not reduced in this run)");
      for (let i = 0; i < 10 && !track.classList.contains("has-glide"); i++) {
        await new Promise((resolve) => requestAnimationFrame(() => resolve()));
      }
      assert(track.classList.contains("has-glide"), "has-glide should return once the control is visible");
      assert(glide.getBoundingClientRect().width > 0, `glide should have a measured width > 0, got ${glide.getBoundingClientRect().width}`);
      el.wonkSegmented.destroy();
    } finally {
      cleanup();
    }
  });

  // -- knob: validates finite min < max, step > 0, finite value and default --
  check("knob: throws on min >= max, on step <= 0, and on a non-finite value or default", () => {
    const cases = [
      { attrs: 'data-min="10" data-max="5"', label: "min >= max" },
      { attrs: 'data-min="0" data-max="10" data-step="0"', label: "step == 0" },
      { attrs: 'data-min="0" data-max="10" data-step="-1"', label: "step < 0" },
      { attrs: 'data-min="0" data-max="10" data-value="not-a-number"', label: "non-numeric value" },
      { attrs: 'data-min="0" data-max="10" data-value="5" data-default="soon"', label: "non-numeric default" },
      { attrs: 'data-min="0" data-max="10" data-value="5" data-default=""', label: "empty default" },
    ];
    for (const c of cases) {
      const { host, cleanup } = withFixture(`<div data-wonk-knob ${c.attrs}></div>`);
      try {
        const el = host.querySelector("[data-wonk-knob]");
        let threw = false;
        try {
          wonk.knob(el);
        } catch {
          threw = true;
        }
        assert(threw, `wonk.knob() should throw for case: ${c.label}`);
      } finally {
        cleanup();
      }
    }
  });

  // -- knob: set() throws on non-finite input --
  check("knob: set(NaN) throws instead of silently no-op-ing", () => {
    const { host, cleanup } = withFixture(`<div data-wonk-knob data-min="0" data-max="10" data-value="5"></div>`);
    try {
      const el = host.querySelector("[data-wonk-knob]");
      const api = wonk.knob(el);
      let threw = false;
      try {
        api.set(NaN);
      } catch {
        threw = true;
      }
      assert(threw, "handle.set(NaN) should throw");
      assert(api.value === 5, "value should be unchanged after the rejected set()");
    } finally {
      cleanup();
    }
  });

  // -- knob: pointercancel settles the drag WITHOUT firing "change" --
  check("knob: pointercancel fires no change (only pointerup commits)", () => {
    const { host, cleanup } = withFixture(`<div data-wonk-knob data-min="0" data-max="100" data-value="50"></div>`);
    try {
      const el = host.querySelector("[data-wonk-knob]");
      wonk.knob(el);
      const svg = el.querySelector("svg");
      let inputCount = 0, changeCount = 0;
      el.addEventListener("input", () => inputCount++);
      el.addEventListener("change", () => changeCount++);

      dispatchPointer(svg, "pointerdown", { clientY: 100 });
      dispatchPointer(svg, "pointermove", { clientY: 50 }); // dragged up -> value increased
      dispatchPointer(svg, "pointercancel");

      assert(inputCount > 0, "input should have fired at least once during the move");
      assert(changeCount === 0, `pointercancel must not commit -- change fired ${changeCount} times`);

      // now prove pointerup DOES commit, on a fresh drag
      dispatchPointer(svg, "pointerdown", { clientY: 100 });
      dispatchPointer(svg, "pointermove", { clientY: 40 });
      dispatchPointer(svg, "pointerup");
      assert(changeCount === 1, `pointerup should commit exactly once, fired ${changeCount} times total`);
    } finally {
      cleanup();
    }
  });

  // -- knob v2: the arc dial --
  check("knob: 76px arc dial with slider aria, a grouped number, and a plain aria-valuenow", () => {
    const big = knobFixture('data-label="alert threshold" data-min="0" data-max="25000" data-step="500" data-value="14000" data-unit="events"');
    const ratio = knobFixture('data-label="ratio" data-min="0" data-max="5000" data-step="0.25" data-value="1234.5"');
    try {
      const { el, svg } = big;
      const box = svg.getBoundingClientRect();
      same([box.width, box.height], [76, 76], "dial size");
      same(svg.getAttribute("viewBox"), "0 0 76 76", "viewBox");
      same(svg.getAttribute("role"), "slider", "role");
      same(svg.getAttribute("aria-label"), "alert threshold", "aria-label");
      same([svg.getAttribute("aria-valuemin"), svg.getAttribute("aria-valuemax")], ["0", "25000"], "aria bounds");
      for (const part of [".k-track", ".k-fill", ".k-def", ".k-body", ".ptr"]) {
        same(svg.querySelectorAll(part).length, 1, `one ${part} in the dial`);
        assert(getComputedStyle(svg.querySelector(part)).stroke !== "none", `${part} should take its stroke from wonk.css`);
      }
      assert(el.classList.contains("wonk-knob"), "root keeps .wonk-knob");
      same(el.querySelector(".val-wrap > .val").textContent, "14,000", "the number is grouped");
      same(el.querySelector(".val-wrap > .unit").textContent, "events", "unit");
      same(el.querySelector(".lbl").textContent, "alert threshold", "caption");
      same(svg.getAttribute("aria-valuenow"), "14000", "aria-valuenow is a plain number");
      same(svg.getAttribute("aria-valuetext"), "14,000 events", "aria-valuetext is grouped, with the unit");
      // the first paint is the value itself, not the start of a glide
      near(arcShare(el), 14000 / 25000, 1e-9, "the accent arc covers the value's share of the track");
      near(pointerAngle(el), -135 + (14000 / 25000) * 270, 1e-9, "pointer angle");
      same(ratio.el.querySelector(".val").textContent, "1,234.50", "grouping keeps the step's decimals");
      same(ratio.svg.getAttribute("aria-valuenow"), "1234.50", "plain aria-valuenow keeps the step's decimals");
      same(ratio.svg.getAttribute("aria-valuetext"), "1,234.50", "aria-valuetext with no unit");
    } finally {
      big.cleanup();
      ratio.cleanup();
    }
  });

  check("knob: the full range is a 160px drag, accumulated per move; input fires only when the value changes", () => {
    const { el, api, seen, svg, cleanup } = knobFixture('data-min="0" data-max="100" data-value="50"');
    try {
      dispatchPointer(svg, "pointerdown", { clientY: 300 });
      assert(el.classList.contains("is-held"), "the knob is .is-held while the pointer is down");
      dispatchPointer(svg, "pointermove", { clientY: 260 }); // 40px up: a quarter of the range
      same(api.value, 75, "40px up from 50");
      dispatchPointer(svg, "pointermove", { clientY: 260 }); // no distance
      same(seen, ["input:75"], "a move that changes nothing fires nothing");
      dispatchPointer(svg, "pointermove", { clientY: 220 });
      dispatchPointer(svg, "pointermove", { clientY: 180 }); // past the top: clamped
      same(api.value, 100, "clamped at max");
      dispatchPointer(svg, "pointermove", { clientY: 340 }); // 160px down from where the pointer is now
      same(api.value, 0, "160px down from max is min: distance past the clamp is not owed back");
      dispatchPointer(svg, "pointerup", { clientY: 340 });
      assert(!el.classList.contains("is-held"), ".is-held clears on release");
      same(seen, ["input:75", "input:100", "input:0", "change:0"], "events");
      // a press and release with no movement commits nothing
      seen.length = 0;
      dispatchPointer(svg, "pointerdown", { clientY: 300 });
      dispatchPointer(svg, "pointerup", { clientY: 300 });
      same(seen, [], "a click fires nothing");
      // a secondary button never starts a drag
      dispatchPointer(svg, "pointerdown", { clientY: 300, button: 2 });
      dispatchPointer(svg, "pointermove", { clientY: 200, button: 2 });
      same(api.value, 0, "right button does not drag");
    } finally {
      cleanup();
    }
  });

  check("knob: Shift drags at 1/10 speed, switched mid-drag without a jump", () => {
    const { api, seen, svg, cleanup } = knobFixture('data-min="0" data-max="100" data-value="50"');
    try {
      dispatchPointer(svg, "pointerdown", { clientY: 300 });
      dispatchPointer(svg, "pointermove", { clientY: 284 }); // 16px at full speed: +10
      same(api.value, 60, "16px up");
      dispatchPointer(svg, "pointermove", { clientY: 268, shiftKey: true }); // 16px fine: +1
      same(api.value, 61, "16px up with Shift");
      dispatchPointer(svg, "pointermove", { clientY: 108, shiftKey: true }); // a full 160px fine: +10
      same(api.value, 71, "160px with Shift is a tenth of the range");
      dispatchPointer(svg, "pointermove", { clientY: 124 }); // Shift released: 16px down, -10
      same(api.value, 61, "releasing Shift returns to full speed from the current value");
      // fine distance below one step accumulates instead of being dropped
      seen.length = 0;
      dispatchPointer(svg, "pointermove", { clientY: 120, shiftKey: true }); // +0.25
      same([api.value, seen], [61, []], "a quarter step moves nothing yet");
      dispatchPointer(svg, "pointermove", { clientY: 112, shiftKey: true }); // +0.5 more
      same([api.value, seen], [62, ["input:62"]], "three quarters of a step rounds up");
      dispatchPointer(svg, "pointerup", { clientY: 112, shiftKey: true });
      same(seen, ["input:62", "change:62"], "release commits");
    } finally {
      cleanup();
    }
  });

  check("knob: double-click resets to data-default, input then change; the tick marks the default", () => {
    const { el, api, seen, svg, cleanup } = knobFixture('data-min="0" data-max="25000" data-step="500" data-value="14000" data-default="10000"');
    const off = knobFixture('data-min="0" data-max="100" data-value="80" data-default="20" disabled');
    const far = knobFixture('data-min="0" data-max="100" data-value="80" data-default="999"');
    try {
      same(api.value, 14000, "data-default does not change the starting value");
      // the tick sits just outside the arc (radius 33) at the default's angle
      const angle = ((135 + (10000 / 25000) * 270) * Math.PI) / 180;
      const tick = el.querySelector(".k-def");
      near(Number(tick.getAttribute("x1")), 38 + 36 * Math.cos(angle), 1e-6, "tick x1");
      near(Number(tick.getAttribute("y1")), 38 + 36 * Math.sin(angle), 1e-6, "tick y1");
      near(Number(tick.getAttribute("x2")), 38 + 38 * Math.cos(angle), 1e-6, "tick x2");
      svg.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      same(seen, ["input:10000", "change:10000"], "reset events");
      same(el.querySelector(".val").textContent, "10,000", "number after the reset");
      svg.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      same(seen.length, 2, "a double-click at the default fires nothing");
      off.svg.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      same([off.api.value, off.seen], [80, []], "a disabled knob ignores the double-click");
      far.svg.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      same(far.api.value, 100, "an out-of-range default is clamped, like data-value");
    } finally {
      cleanup();
      off.cleanup();
      far.cleanup();
    }
  });

  check("knob: without data-default, double-click resets to the initial value", () => {
    const { api, seen, svg, cleanup } = knobFixture('data-min="0" data-max="100" data-value="42"');
    try {
      api.set(80);
      pressKey(svg, "ArrowUp");
      seen.length = 0;
      svg.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      same(seen, ["input:42", "change:42"], "reset events");
      same(api.value, 42, "value");
    } finally {
      cleanup();
    }
  });

  check("knob: arrows step, PageUp/PageDown move ten steps, Home/End jump; input then change", () => {
    const { api, seen, svg, cleanup } = knobFixture('data-min="0" data-max="1" data-step="0.05" data-value="0.5"');
    try {
      for (const [key, expected] of [["ArrowUp", 0.55], ["ArrowRight", 0.6], ["ArrowDown", 0.55], ["ArrowLeft", 0.5], ["PageDown", 0], ["PageUp", 0.5], ["End", 1], ["Home", 0]]) {
        seen.length = 0;
        pressKey(svg, key);
        same(api.value, expected, `value after ${key}`);
        same(seen, [`input:${expected}`, `change:${expected}`], `events after ${key}`);
      }
      seen.length = 0;
      pressKey(svg, "ArrowDown");
      same(seen, [], "no event at the bound");
      const other = new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true });
      svg.dispatchEvent(other);
      assert(!other.defaultPrevented, "other keys are left alone");
    } finally {
      cleanup();
    }
  });

  check("knob: exact entry is a grouped text editor: 16500 typed shows 16,500; Enter commits", () => {
    const { el, api, seen, cleanup } = knobFixture('data-label="alert threshold" data-min="0" data-max="25000" data-step="500" data-value="14000"');
    const fine = knobFixture('data-min="0" data-max="1" data-step="0.05" data-value="0.8"');
    try {
      const num = el.querySelector(".val");
      const input = openEditor(el);
      same(input.type, "text", "the editor is a text field: a number input cannot show commas");
      same(input.getAttribute("role"), "spinbutton", "numberInput gives it a spinbutton role");
      same(input.value, "14,000", "the editor opens on the grouped value");
      assert(!!input.wonkNumber, "the editor is wired by wonk.numberInput");
      assert(!el.contains(num), "the editor replaces the number");
      typeInto(input, "16500");
      same(input.value, "16,500", "typed digits are grouped");
      same([api.value, seen], [14000, []], "typing fires none of the knob's events");
      pressKey(input, "Enter");
      same(seen, ["input:16500", "change:16500"], "Enter commits once");
      assert(!el.querySelector("input.val-edit"), "Enter closes the editor");
      same(num.textContent, "16,500", "the number shows the committed value");
      assert(el.querySelector(".val-wrap").firstElementChild === num, "the number is back in place");
      // a typed off-step value snaps on commit, like set()
      typeInto(openEditor(el), "16700");
      pressKey(el.querySelector("input.val-edit"), "Enter");
      same(api.value, 16500, "16,700 snaps to the 500 step");
      // Escape cancels
      seen.length = 0;
      typeInto(openEditor(el), "20000");
      pressKey(el.querySelector("input.val-edit"), "Escape");
      same([api.value, seen, !!el.querySelector("input.val-edit")], [16500, [], false], "Escape closes and commits nothing");
      // blur commits
      const blurred = openEditor(el);
      typeInto(blurred, "2000");
      blurred.dispatchEvent(new FocusEvent("blur"));
      same([api.value, seen, !!el.querySelector("input.val-edit")], [2000, ["input:2000", "change:2000"], false], "blur commits");
      // decimals: the editor opens with the step's decimals
      same(openEditor(fine.el).value, "0.80", "decimal seed");
      typeInto(fine.el.querySelector("input.val-edit"), "0.65");
      pressKey(fine.el.querySelector("input.val-edit"), "Enter");
      same([fine.api.value, fine.el.querySelector(".val").textContent], [0.65, "0.65"], "decimal commit");
    } finally {
      cleanup();
      fine.cleanup();
    }
  });

  check("knob: an out-of-range, empty, or malformed draft keeps the editor open, as typed, and commits nothing", () => {
    const { el, api, seen, cleanup } = knobFixture('data-min="0" data-max="25000" data-step="500" data-value="14000"');
    try {
      const input = openEditor(el);
      for (const [draft, shown] of [["99999", "99,999"], ["", ""], ["12,5", "12,5"], ["-500", "-500"]]) {
        if (draft.includes(",")) {
          input.value = draft; // a paste: malformed grouping is not repaired
          input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }));
        } else {
          typeInto(input, draft);
        }
        pressKey(input, "Enter");
        assert(el.querySelector("input.val-edit") === input, `Enter on "${draft}" keeps the editor open`);
        same(input.value, shown, "the draft stays as typed");
        assert(!input.checkValidity(), `"${draft}" is reported invalid`);
        input.dispatchEvent(new FocusEvent("blur"));
        assert(el.querySelector("input.val-edit") === input, `blur on "${draft}" keeps the editor open`);
      }
      same([api.value, seen], [14000, []], "nothing committed");
      same(el.querySelector("svg").getAttribute("aria-valuenow"), "14000", "aria-valuenow unchanged");
      pressKey(input, "Escape");
      assert(!el.querySelector("input.val-edit"), "Escape still closes it");
      same([api.value, seen, el.querySelector(".val").textContent], [14000, [], "14,000"], "the value is intact");
    } finally {
      cleanup();
    }
  });

  check("numberInput: wonk.numberInput is wonkControls.numberInput, and groups without the pack's help", () => {
    assert(typeof wonk.numberInput === "function", "wonk.numberInput is exported by wonk.js");
    assert(wonk.numberInput === wonkControls.numberInput, "wonkControls.numberInput must be the same function");
    const { host, cleanup } = withFixture('<input value="25000">');
    try {
      const input = host.querySelector("input");
      const api = wonk.numberInput(input, { min: 0, max: 30000, step: 1000 });
      same([input.value, api.value, api.valid], ["25,000", 25000, true], "grouped, numeric, valid");
      assert(wonkControls.numberInput(input) === api, "either name returns the one handle");
      let threw = false;
      try {
        wonk.numberInput(input.parentElement);
      } catch (error) {
        threw = error instanceof TypeError;
      }
      assert(threw, "a non-input throws a TypeError");
      api.destroy();
      same(input.value, "25000", "destroy restores the plain number");
    } finally {
      cleanup();
    }
  });

  check("knob: the number and aria update at once; the pointer and arc glide after (about 55ms)", () => {
    const { el, api, svg, cleanup } = knobFixture('data-min="0" data-max="100" data-value="0" data-unit="%"');
    try {
      withFrames(window, (frames) => {
        api.set(100);
        const began = performance.now();
        same(el.querySelector(".val").textContent, "100", "the number is already the new value");
        same([svg.getAttribute("aria-valuenow"), svg.getAttribute("aria-valuetext")], ["100", "100 %"], "aria is already the new value");
        same([pointerAngle(el), arcShare(el)], [-135, 0], "the dial has not moved yet");
        same(frames.requested.length, 1, "one frame requested");
        api.set(40);
        api.set(100);
        same(frames.requested.length, 1, "more changes during a glide share its frame");
        // one time constant later the dial has covered 1 - 1/e of the way
        frames.run(began + 55);
        near(arcShare(el), 1 - Math.exp(-1), 0.02, "arc after 55ms");
        near(pointerAngle(el), -135 + (1 - Math.exp(-1)) * 270, 6, "pointer after 55ms");
        same(frames.requested.length, 2, "the glide asks for the next frame");
        // a frame stamped before the last one must not move the dial backwards
        const held = arcShare(el);
        frames.run(began);
        same(arcShare(el), held, "an early timestamp holds the pose");
        frames.run(began + 5000);
        same([pointerAngle(el), arcShare(el)], [135, 1], "the glide lands exactly on the value");
        same(frames.pending.size, 0, "a settled dial requests no more frames");
      });
    } finally {
      cleanup();
    }
  });

  check("knob: destroy() cancels the glide and an open editor, and commits neither", () => {
    const { el, api, seen, cleanup } = knobFixture('data-min="0" data-max="100" data-value="0"');
    try {
      withFrames(window, (frames) => {
        api.set(100);
        const [pending] = frames.requested;
        same(pointerAngle(el), -135, "mid-glide: the dial still shows the old value");
        typeInto(openEditor(el), "55");
        seen.length = 0;
        api.destroy();
        assert(frames.cancelled.includes(pending), "destroy() must cancel the pending animation frame");
        same(frames.pending.size, 0, "no frame left to run");
        same([pointerAngle(el), arcShare(el)], [135, 1], "the dial is left drawn at its value, not mid-glide");
      });
      assert(!el.querySelector("input.val-edit"), "destroy() closes the editor");
      same([el.querySelector(".val").textContent, seen], ["100", []], "the draft is dropped, no event fires");
      assert(el.wonkKnob === undefined, "el.wonkKnob is cleared");
      const again = wonk.knob(el);
      assert(again !== api && el.wonkKnob === again, "the element can be wired again");
      same(el.querySelectorAll("svg").length, 1, "re-wiring replaces the old dial");
    } finally {
      cleanup();
    }
  });

  check("knob: reduced motion poses the dial at once; base wonk.js alone has the grouped editor", async () => {
    const iso = await loadIsolatedWonk();
    try {
      const { win, doc } = iso;
      assert(win.wonkControls === undefined, "the isolated page loads wonk.js only");
      doc.body.innerHTML = '<div data-wonk-knob data-min="0" data-max="25000" data-step="500" data-value="0"></div>';
      const el = doc.body.firstElementChild;
      const api = win.wonk.knob(el);
      const seen = [];
      el.addEventListener("change", (e) => seen.push(e.detail.value));
      withFrames(win, (frames) => {
        // motion allowed: the dial waits for a frame
        api.set(25000);
        same([frames.requested.length, pointerAngle(el)], [1, -135], "with motion, a change starts a glide");
        // the preference flips mid-glide: the next frame lands on the value and stops
        iso.setReduced(true);
        frames.run(win.performance.now() + 16);
        same([pointerAngle(el), arcShare(el), frames.pending.size], [135, 1, 0], "reduced motion ends a glide in flight");
        // reduced motion: no frame at all
        const before = frames.requested.length;
        api.set(12500);
        same([pointerAngle(el), arcShare(el)], [0, 0.5], "the dial is posed in the same task");
        same(frames.requested.length, before, "no animation frame is requested");
        same(el.querySelector(".val").textContent, "12,500", "the number updates as always");
        // motion comes back: glides resume
        iso.setReduced(false);
        api.set(0);
        same([frames.requested.length, pointerAngle(el)], [before + 1, 0], "with motion again, the dial waits for a frame");
        frames.run(win.performance.now() + 5000);
      });
      // exact entry needs nothing from wonk-controls.js
      el.querySelector(".val").click();
      const input = el.querySelector("input.val-edit");
      assert(input, "the editor opens on a page without wonk-controls.js");
      input.value = "16500";
      input.dispatchEvent(new win.InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }));
      same(input.value, "16,500", "grouped by wonk.numberInput");
      input.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      same([api.value, seen], [16500, [16500]], "Enter commits");
    } finally {
      iso.cleanup();
    }
  });

  // -- init(scope): wires scope itself as a knob --
  check("init(scope): wires scope itself when scope is a [data-wonk-knob]", () => {
    const { host, cleanup } = withFixture(`<div data-wonk-knob data-min="0" data-max="10" data-value="5"></div>`);
    try {
      const el = host.querySelector("[data-wonk-knob]");
      wonkControls.init(el);
      assert(!!el.wonkKnob, "el.wonkKnob should be set after init(el) where el itself is the knob");
    } finally {
      cleanup();
    }
  });

  // -- init(scope): never calls the broader wonk.init() (base widgets are its job) --
  check("init(scope): does not call the broader wonk.init() (base widgets stay wonk.init()'s job)", () => {
    const { host, cleanup } = withFixture(`
      <div>
        <div data-wonk-knob data-min="0" data-max="10" data-value="5"></div>
      </div>
    `);
    try {
      const scope = host.firstElementChild;
      const original = window.wonk.init;
      let called = false;
      window.wonk.init = (...args) => {
        called = true;
        return original.apply(window.wonk, args);
      };
      try {
        wonkControls.init(scope);
      } finally {
        window.wonk.init = original;
      }
      assert(called === false, "wonkControls.init(scope) must not call wonk.init(scope) -- it should wire the knob directly via wonk.knob()");
      assert(!!scope.querySelector("[data-wonk-knob]").wonkKnob, "the knob inside scope should still be wired directly");
    } finally {
      cleanup();
    }
  });

  // -- fader: fill ramp, zones, grab cursor, held grip --
  check("fader: fill ramp by default, zones on data-fill, fill percent on the range, grab cursor", () => {
    const FADER = (attrs) => `
      <fieldset class="wonk-fader" data-min="0" data-max="200" data-step="10" data-value="50" ${attrs}>
        <legend class="wonk-label">limit</legend>
        <div class="wonk-fader-row"><input type="range" class="wonk-range"><input type="number" class="wonk-fader-exact"></div>
      </fieldset>`;
    const { host, cleanup } = withFixture(FADER("") + FADER('data-fill="zones"') + FADER('data-fill="zones" style="--wonk-fader-warn: 40%"') + FADER("disabled"));
    try {
      const [plain, zones, custom, off] = host.querySelectorAll(".wonk-fader");
      [plain, zones, custom, off].forEach((el) => wonkControls.fader(el));
      const ramp = (el) => getComputedStyle(el).getPropertyValue("--wonk-fader-ramp");
      assert(ramp(plain).includes("color-mix") && !ramp(plain).includes("70%"), `the default ramp should be one colour-mix progression, got ${ramp(plain)}`);
      assert(ramp(zones) !== ramp(plain) && ramp(zones).includes("70%") && ramp(zones).includes("90%"), `zones should switch at 70% and 90%, got ${ramp(zones)}`);
      assert(ramp(custom).includes("40%") && !ramp(custom).includes("70%"), `--wonk-fader-warn should move the amber stop, got ${ramp(custom)}`);
      const range = plain.querySelector(".wonk-range");
      assert(range.style.getPropertyValue("--wonk-fader-fill") === "25%", `50 of 200 should fill 25%, got ${range.style.getPropertyValue("--wonk-fader-fill")}`);
      range.value = "150";
      range.dispatchEvent(new Event("input", { bubbles: true }));
      assert(range.style.getPropertyValue("--wonk-fader-fill") === "75%", "the fill percent follows the range");
      assert(getComputedStyle(range).cursor === "grab", `an enabled range should show the grab cursor, got ${getComputedStyle(range).cursor}`);
      assert(getComputedStyle(off.querySelector(".wonk-range")).cursor === "not-allowed", "a disabled fader keeps the not-allowed cursor");
    } finally {
      cleanup();
    }
  });

  check("fader and strip: the stylesheet has a held-grip rule for WebKit and Firefox", () => {
    const selectors = [];
    for (const sheet of document.styleSheets) {
      if (!sheet.href || !sheet.href.endsWith("wonk-controls.css")) continue;
      for (const rule of sheet.cssRules) if (rule.selectorText) selectors.push(rule.selectorText);
    }
    assert(selectors.length > 0, "wonk-controls.css should be readable through the CSSOM");
    for (const root of [".wonk-fader", ".wonk-strip"]) {
      const held = selectors.find((s) => s.includes(root) && s.includes(":active::-webkit-slider-thumb"));
      assert(held, `${root} should have a held-grip rule for ::-webkit-slider-thumb`);
    }
  });

  // -- gallery: the lifecycle demo's enter and exit --
  check("lifecycle demo: inject enters; destroy clears the handle at once, plays the exit, then empties", async () => {
    const target = document.getElementById("inject-target");
    const state = document.getElementById("inject-state");
    const inject = document.getElementById("inject-btn");
    const destroyBtn = document.getElementById("destroy-btn");
    assert(target.children.length === 0, "the demo should start empty");
    const settle = async (test, what) => {
      const end = performance.now() + 2000;
      while (!test()) {
        if (performance.now() > end) throw new Error(`timed out: ${what}`);
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
    };
    inject.click();
    const wrap = target.firstElementChild;
    const knobEl = wrap.querySelector("[data-wonk-knob]");
    assert(!!knobEl.wonkKnob, "inject wires the knob");
    assert(state.textContent === "wired: 1 knob", `state should say wired, got ${state.textContent}`);
    assert(wonkMotion.prefersReduced() || wrap.classList.contains("wonk-anim-panel-enter"), "the injected block plays panel-enter");
    inject.click();
    assert(target.children.length === 1, "a second inject does nothing");
    await settle(() => !wrap.classList.contains("wonk-anim-panel-enter"), "the entrance ends");
    destroyBtn.click();
    assert(!knobEl.wonkKnob, "destroy clears the handle before the exit plays");
    assert(state.textContent === "destroyed: handles cleared", `state should say destroyed, got ${state.textContent}`);
    assert(wonkMotion.prefersReduced() || (wrap.isConnected && wrap.classList.contains("wonk-anim-panel-exit")), "the block is still on screen, playing panel-exit");
    destroyBtn.click();
    await settle(() => target.children.length === 0, "the block is removed after the exit");
    assert(state.textContent === "empty: nothing wired", `state should say empty, got ${state.textContent}`);
    inject.click();
    assert(target.children.length === 1 && !!target.querySelector("[data-wonk-knob]").wonkKnob, "inject works again after a destroy");
    destroyBtn.click();
    await settle(() => target.children.length === 0, "the second block is removed");
  });

  // -- channel strip --
  const STRIP_HTML = (attrs = "") => `
    <fieldset class="wonk-strip" data-min="0" data-max="100" data-step="5" data-value="50" ${attrs}>
      <legend class="wonk-label">ingest</legend>
      <div class="wonk-strip-body"><div class="wonk-strip-scale"></div><input type="range" class="wonk-range"><div class="wonk-strip-meter"></div></div>
      <div class="wonk-strip-exact"><input type="number" class="wonk-fader-exact"><span class="wonk-fader-unit">%</span></div>
    </fieldset>`;
  const litCount = (el) => el.querySelectorAll(".wonk-strip-meter .is-lit").length;

  check("strip: upright native range, 20 lamps on a 9px pitch, scale from the bounds", () => {
    const { host, cleanup } = withFixture(STRIP_HTML());
    try {
      const el = host.querySelector(".wonk-strip");
      const api = wonkControls.strip(el);
      assert(api === el.wonkStrip && api === el.wonkFader, "one handle under el.wonkStrip and el.wonkFader");
      assert(wonkControls.strip(el) === api, "wiring twice returns the same handle");
      const range = el.querySelector(".wonk-range");
      assert(getComputedStyle(range).writingMode === "vertical-lr", "the range is upright");
      const box = range.getBoundingClientRect();
      assert(box.height === 204 && box.width === 44, `range box should be 44 x 204, got ${box.width} x ${box.height}`);
      const lamps = [...el.querySelectorAll(".wonk-strip-meter i")];
      assert(lamps.length === 20, `20 lamps, got ${lamps.length}`);
      const boxes = lamps.map((lamp) => lamp.getBoundingClientRect());
      assert(boxes.every((b) => b.width === 10 && b.height === 7), "every lamp is 10 x 7px");
      assert(boxes.slice(1).every((b, i) => boxes[i].top - b.top === 9), "lamps sit on a 9px pitch, bottom lamp first");
      assert(boxes[0].bottom - boxes[19].top === 178 && boxes[19].top - box.top === 13, "the lamp column is 178px tall, 13px below the top of the body");
      const scale = [...el.querySelectorAll(".wonk-strip-scale span")].map((s) => s.textContent);
      assert(scale.join("|") === "100|50|0", `scale should read 100|50|0, got ${scale.join("|")}`);
      assert(el.querySelector(".wonk-strip-meter").getAttribute("aria-hidden") === "true", "the meter is hidden from assistive tech");
      assert(range.getAttribute("aria-label") === "ingest", "the range takes its label from the legend");
    } finally {
      cleanup();
    }
  });

  check("strip: the meter follows the value, then a real reading, then the value again", () => {
    const { host, cleanup } = withFixture(STRIP_HTML());
    try {
      const el = host.querySelector(".wonk-strip");
      const api = wonkControls.strip(el);
      const range = el.querySelector(".wonk-range");
      assert(litCount(el) === 10, `50% lights 10 lamps, got ${litCount(el)}`);
      range.value = "75";
      range.dispatchEvent(new Event("input", { bubbles: true }));
      assert(litCount(el) === 15, `75% lights 15 lamps, got ${litCount(el)}`);
      api.set(0);
      assert(litCount(el) === 0, "zero lights no lamp");
      el.wonkFader.set(100);
      assert(litCount(el) === 20, "set() through the fader alias also repaints the meter");
      api.meter(0.01);
      assert(litCount(el) === 1 && api.reading === 0.01, "any reading above zero lights one lamp");
      api.set(40);
      assert(litCount(el) === 1, "with a reading set, the value no longer drives the meter");
      api.meter(null);
      assert(litCount(el) === 8 && api.reading === 0.4, "meter(null) returns to the value");
      for (const bad of [1.2, -0.1, NaN, "0.5", undefined]) {
        let threw = false;
        try { api.meter(bad); } catch { threw = true; }
        assert(threw, `meter(${String(bad)}) should throw`);
      }
      let threw = false;
      try { api.set(NaN); } catch { threw = true; }
      assert(threw, "set(NaN) should throw");
    } finally {
      cleanup();
    }
  });

  check("strip: exact entry moves the range once; an out-of-range draft stays and commits nothing", () => {
    const { host, cleanup } = withFixture(STRIP_HTML());
    try {
      const el = host.querySelector(".wonk-strip");
      const api = wonkControls.strip(el);
      const range = el.querySelector(".wonk-range");
      const exact = el.querySelector(".wonk-fader-exact");
      let changes = 0;
      range.addEventListener("change", () => changes++);
      exact.value = "35";
      exact.dispatchEvent(new Event("change", { bubbles: true }));
      assert(api.value === 35 && changes === 1 && litCount(el) === 7, `35 commits once and lights 7 lamps (value ${api.value}, changes ${changes}, lit ${litCount(el)})`);
      exact.value = "250";
      exact.dispatchEvent(new Event("change", { bubbles: true }));
      assert(api.value === 35 && changes === 1, "an out-of-range draft commits nothing");
      assert(exact.value === "250" && api.valid === false, "the invalid draft stays as typed");
    } finally {
      cleanup();
    }
  });

  check("strip: shade gives 20 strengths; zones follow data-warn and data-err and switch live", () => {
    const { host, cleanup } = withFixture(STRIP_HTML() + STRIP_HTML('data-meter="zones" data-warn="0.5" data-err="0.8"'));
    try {
      const [shade, zones] = host.querySelectorAll(".wonk-strip");
      wonkControls.strip(shade).set(100);
      wonkControls.strip(zones).set(100);
      const colors = (el) => [...el.querySelectorAll(".wonk-strip-meter i")].map((lamp) => getComputedStyle(lamp).backgroundColor);
      assert(new Set(colors(shade)).size === 20, `shade should give 20 distinct lamp colours, got ${new Set(colors(shade)).size}`);
      const zoneOf = [...zones.querySelectorAll(".wonk-strip-meter i")].map((lamp) => lamp.dataset.zone);
      assert(zoneOf.filter((z) => z === "ok").length === 10 && zoneOf.filter((z) => z === "warn").length === 6 && zoneOf.filter((z) => z === "err").length === 4, `zones should split 10 / 6 / 4, got ${zoneOf.join(",")}`);
      assert(new Set(colors(zones)).size === 3, `zones should give 3 lamp colours, got ${new Set(colors(zones)).size}`);
      shade.dataset.meter = "zones";
      assert(new Set(colors(shade)).size === 3, "data-meter switches live");
      const top = getComputedStyle(shade.querySelector(".wonk-strip-meter i:last-child")).backgroundColor;
      const probe = document.createElement("span");
      probe.style.background = "var(--ak-err)";
      host.appendChild(probe);
      assert(top === getComputedStyle(probe).backgroundColor, "the top zone is the error colour");
    } finally {
      cleanup();
    }
  });

  check("strip: bad config throws before wiring; init and destroy cover the strip", () => {
    for (const attrs of ['data-meter="peak"', 'data-warn="0.9" data-err="0.7"', 'data-warn="x"', 'data-err="1.5"']) {
      const { host, cleanup } = withFixture(STRIP_HTML(attrs));
      try {
        const el = host.querySelector(".wonk-strip");
        let threw = false;
        try { wonkControls.strip(el); } catch { threw = true; }
        assert(threw, `${attrs} should throw`);
        assert(!el.wonkStrip && !el.wonkFader, `${attrs} should leave the strip unwired`);
      } finally {
        cleanup();
      }
    }
    const { host, cleanup } = withFixture(`<div class="scope">${STRIP_HTML()}</div>`);
    try {
      const scope = host.querySelector(".scope");
      const el = scope.querySelector(".wonk-strip");
      wonkControls.init(scope);
      assert(!!el.wonkStrip, "init(scope) wires a strip");
      wonkControls.destroy(scope);
      assert(!el.wonkStrip && !el.wonkFader, "destroy(scope) clears both handles");
      assert(el.querySelectorAll(".wonk-strip-meter i, .wonk-strip-scale span").length === 0, "destroy removes the lamps and scale");
      const range = el.querySelector(".wonk-range");
      range.value = "90";
      range.dispatchEvent(new Event("input", { bubbles: true }));
      assert(el.querySelector(".wonk-fader-exact").value === "50", "after destroy the range no longer drives the exact input");
    } finally {
      cleanup();
    }
  });

  // ---- runner ----
  async function run() {
    const results = [];
    for (const { name, fn } of checks) {
      try {
        await fn();
        results.push({ name, pass: true, message: "ok" });
      } catch (err) {
        results.push({ name, pass: false, message: err && err.message ? err.message : String(err) });
      }
    }
    const failed = results.filter((r) => !r.pass);
    try {
      console.table(results);
    } catch {
      results.forEach((r) => console.log(`[${r.pass ? "PASS" : "FAIL"}] ${r.name} -- ${r.message}`));
    }
    console.log(`wonkControlsChecks: ${results.length - failed.length}/${results.length} passed`);
    return { passed: results.length - failed.length, failed: failed.length, results };
  }

  window.wonkControlsChecks = { run, checks };
})();
