/* ============================================================
   WONK v0.6.1 · wonk.js · behaviors for the WONK design system
   Dependency-free. A second copy on one page warns and does nothing.
   Everything respects prefers-reduced-motion.
   ============================================================ */
(() => {
  "use strict";

  // one copy per page: a second copy would wire every delegated listener twice
  // (own property: an element with id="wonk" also shows up on window)
  if (Object.hasOwn(window, "wonk")) {
    console.warn(`wonk.js is already loaded (v${window.wonk.version}); this copy did nothing.`);
    return;
  }

  // a DOM with no media queries (jsdom) expresses no preference: every
  // query reads as not matching, and its change listeners never fire
  const wonkMedia = (query) => typeof window.matchMedia === "function"
    ? window.matchMedia(query)
    : Object.freeze({ matches: false, media: query, addEventListener() {}, removeEventListener() {} });

  // live, not read once: the OS preference can flip mid-session
  const mql = wonkMedia("(prefers-reduced-motion: reduce)");
  const reduced = () => mql.matches;
  const rand = (min, max) => min + Math.random() * (max - min);
  const token = (name) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  // marks "JS is here" so CSS may hide things that JS will reveal
  document.documentElement.classList.add("wonk-js");

  // ---- easter egg: every WONK app greets whoever opens the console ----
  const GREETINGS = [
    "you're getting wonkier...",
    "music is endlessly divisible. so is this DOM.",
    "COLLABORATION IS HOW PROJECTS GET FINISHED",
    "knock, knock...",
  ];
  console.log(
    "%c" + GREETINGS[Math.floor(Math.random() * GREETINGS.length)],
    "font-family: monospace; letter-spacing: 0.2em; color: #00eeff;"
  );

  // ---- idempotent wiring + reduced-motion registry ----
  // Every helper wires an element at most once (per-helper WeakMap/
  // WeakSet), so wonk.init(scope) is safe to call repeatedly on the same
  // subtree. Every decorative loop registers {el, start, stop} here;
  // when reduced motion turns on mid-session the running loops stop,
  // and when it turns off the still-connected ones resume. start() and
  // stop() are themselves idempotent.
  const WIRED = {
    live: new WeakMap(),
    glyph: new WeakMap(),
    scatter: new WeakSet(),
    vu: new WeakMap(),
    scope: new WeakMap(),
    secret: new WeakSet(),
    menu: new WeakSet(),
    themeToggle: new WeakSet(),
    drawer: new WeakSet(),
  };
  const decorations = new Set();
  // register a decoration and start it unless reduced motion is on. Also
  // used on a repeat call for an already-wired element: a loop drops
  // itself from the registry when its element leaves the DOM, so this
  // re-registers it; a still-running loop ignores start().
  function engage(d) {
    decorations.add(d);
    if (!reduced()) d.start();
  }
  // a loop whose element left the DOM stops and leaves the registry
  const retire = (d) => { d.stop(); decorations.delete(d); };
  mql.addEventListener("change", () => {
    decorations.forEach((d) => {
      if (!d.el.isConnected) retire(d);
      else if (reduced()) d.stop();
      else d.start();
    });
  });

  // ---- irregular live jitter ----
  // The WONK signature: bursts of 100-180ms blinks, then a rest.
  // Apply to any element with [data-wonk-live].
  function live(el) {
    const known = WIRED.live.get(el);
    if (known) { engage(known); return; }
    let on = true, timer = null, running = false;
    const d = {
      el,
      start() {
        if (running) return;
        running = true;
        el.style.animation = "none"; // take over from the CSS fallback
        (function tick() {
          if (!running) return;
          if (!el.isConnected) { retire(d); return; }
          on = !on;
          el.style.opacity = on ? 1 : 0.15;
          const burst = Math.random() < 0.7;
          timer = setTimeout(tick, burst ? rand(100, 180) : rand(600, 1500));
        })();
      },
      stop() {
        if (!running) return;
        running = false;
        clearTimeout(timer);
        el.style.opacity = "";
        el.style.animation = ""; // hand back to the CSS fallback
      },
    };
    WIRED.live.set(el, d);
    engage(d);
  }

  // ---- glyph morph ----
  // Slow cycle through glyphs + token colors; strobes on hover.
  // Apply to any element with [data-wonk-glyph].
  // [data-glyph-rest] makes it an icon: the markup glyph stays at rest and
  // returns on leave, blur, Escape, disabled, and reduced motion. Hover or
  // keyboard focus cycles at 200ms; setActive(true) cycles at
  // data-glyph-active-ms (default 700) with no hover.
  const glyphCodes = [
    0x223f, 0x2301, 0x2325, 0x29c9,
    0x0393, 0x0394, 0x0398, 0x039b, 0x039e, 0x03a0, 0x03a3, 0x03a6, 0x03a8, 0x03a9,
    0x03b1, 0x03b2, 0x03b3, 0x03b4, 0x03b5, 0x03b6, 0x03b7, 0x03b8, 0x03b9,
    0x03ba, 0x03bb, 0x03bc, 0x03bd, 0x03be, 0x03c0, 0x03c1, 0x03c3, 0x03c4,
    0x03c5, 0x03c6, 0x03c7, 0x03c8, 0x03c9,
    0x2300, 0x2302, 0x2303, 0x2304, 0x2305, 0x2306, 0x2307, 0x2308, 0x2309,
    0x230a, 0x230b, 0x2310, 0x2312, 0x2313, 0x2314, 0x2315, 0x2316, 0x2317,
    0x2318, 0x2319, 0x231c, 0x231d, 0x231e, 0x231f, 0x2320, 0x2321,
    0x2322, 0x2323, 0x2324, 0x2326, 0x2327, 0x232b, 0x2370, 0x2371,
    0x2372, 0x2373, 0x2374, 0x2375, 0x2376, 0x2377, 0x2378, 0x2379, 0x237a,
    0x23b0, 0x23b1, 0x23b4, 0x23b5, 0x23b6, 0x23b7,
    0x2605, 0x2606, 0x2609, 0x263c, 0x2669, 0x266a, 0x266b, 0x266c, 0x266d, 0x266e, 0x266f,
    0x27c0, 0x27c1, 0x27c2, 0x27c3, 0x27c4, 0x27c5, 0x27c6,
    0x27d0, 0x27d1, 0x27d2, 0x27d3, 0x27d4, 0x27d5, 0x27d6, 0x27d7, 0x27d8, 0x27d9,
  ];
  for (const [first, last] of [[0x2190, 0x21ff], [0x2200, 0x22ff], [0x25a0, 0x25ef]]) {
    for (let code = first; code <= last; code++) glyphCodes.push(code);
  }
  const GLYPHS = Object.freeze([...new Set(glyphCodes)].map((code) => String.fromCodePoint(code)));
  function glyph(el) {
    const known = WIRED.glyph.get(el);
    if (known) { engage(known); return known; }
    const rest = el.hasAttribute("data-glyph-rest") ? el.textContent.trim() : null;
    if (rest === "") throw new TypeError("wonk.glyph: data-glyph-rest needs a glyph in the markup");
    const idle = Number(el.dataset.glyphIdle ?? (rest === null ? 1500 : 0));
    if (!Number.isFinite(idle) || idle < 0) throw new TypeError("wonk.glyph: data-glyph-idle must be a non-negative duration");
    if (rest !== null && idle) throw new TypeError("wonk.glyph: data-glyph-rest has no idle cycle; remove data-glyph-idle or set it to 0");
    const activeMs = Number(el.dataset.glyphActiveMs ?? 700);
    if (!Number.isFinite(activeMs) || activeMs <= 0) throw new TypeError("wonk.glyph: data-glyph-active-ms must be a positive duration");
    let slow = null, strobe = null, running = false, active = false;
    let bag = [];
    let previous = null;
    let animation;
    const trigger = el.closest("button") || el;
    function next() {
      if (!bag.length) {
        bag = [...GLYPHS];
        for (let index = bag.length - 1; index > 0; index--) {
          const swapIndex = Math.floor(Math.random() * (index + 1));
          [bag[index], bag[swapIndex]] = [bag[swapIndex], bag[index]];
        }
        if (bag.at(-1) === previous) [bag[0], bag[bag.length - 1]] = [bag.at(-1), bag[0]];
      }
      previous = bag.pop();
      return previous;
    }
    const paint = () => {
      el.textContent = next();
      if (!reduced()) {
        animation?.cancel();
        animation = el.animate([{ opacity: 0.6, transform: "translateY(2px)" }, { opacity: 1, transform: "none" }], { duration: 120, easing: "ease-out" });
      }
    };
    // timer callback: a removed element stops cycling instead of
    // swapping forever in the background
    const swap = () => {
      if (!el.isConnected) { d.destroy(); return; }
      if (reduced() || document.hidden || trigger.matches(":disabled")) {
        if (rest !== null) el.textContent = rest;
        return;
      }
      paint();
    };
    if (rest === null) el.textContent = next();
    const d = {
      el,
      start() {
        if (running || reduced()) return;
        running = true;
        const every = rest === null ? idle : active ? activeMs : 0;
        if (every && !document.hidden) slow = setInterval(swap, every);
      },
      stop() {
        running = false;
        clearInterval(slow);
        clearTimeout(strobe);
        animation?.cancel();
        if (rest !== null) el.textContent = rest;
      },
      setActive(on) {
        if (rest === null) throw new TypeError("wonk.glyph: setActive needs data-glyph-rest");
        active = Boolean(on);
        d.stop();
        if (!reduced()) d.start();
      },
      next() { if (!reduced()) swap(); return el.textContent; },
      destroy() {
        retire(d);
        trigger.removeEventListener("mouseenter", hover);
        trigger.removeEventListener("mouseleave", leave);
        trigger.removeEventListener("blur", leave);
        trigger.removeEventListener("focus", focus);
        trigger.removeEventListener("click", burst);
        window.removeEventListener("keydown", escape, true);
        document.removeEventListener("visibilitychange", visibility);
        WIRED.glyph.delete(el);
      },
    };
    WIRED.glyph.set(el, d);
    engage(d);
    function cycle(left) {
      if (reduced() || document.hidden || trigger.matches(":disabled")) return;
      running = true;
      clearInterval(slow);
      clearTimeout(strobe);
      (function step() {
        if (!el.isConnected) { d.destroy(); return; }
        if (!running || reduced() || trigger.matches(":disabled")) { d.stop(); return; }
        if (left === 0) { leave(); return; }
        swap();
        if (left !== null) left--;
        strobe = setTimeout(step, 200);
      })();
    }
    function hover() { cycle(null); }
    function burst() { cycle(6); }
    function leave() { d.stop(); if (!reduced()) d.start(); }
    function escape(event) {
      if (event.key !== "Escape") return;
      if (rest === null) d.stop();
      else leave();
    }
    function focus() { if (rest !== null && trigger.matches(":focus-visible")) cycle(null); }
    function visibility() { if (document.hidden) d.stop(); else if (!reduced()) d.start(); }
    trigger.addEventListener("mouseenter", hover);
    trigger.addEventListener("mouseleave", leave);
    trigger.addEventListener("blur", leave);
    trigger.addEventListener("focus", focus);
    trigger.addEventListener("click", burst);
    window.addEventListener("keydown", escape, true);
    document.addEventListener("visibilitychange", visibility);
    return d;
  }

  // ---- type scatter ----
  // Letters spring apart on hover, spring back on leave.
  // Apply to short display text with [data-wonk-scatter]. One per view.
  function scatter(el) {
    if (WIRED.scatter.has(el)) return;
    if (reduced()) return;
    WIRED.scatter.add(el);
    const text = el.textContent;
    el.textContent = "";
    el.setAttribute("aria-label", text);
    const spans = [...text].map((ch) => {
      const s = document.createElement("span");
      s.textContent = ch;
      s.setAttribute("aria-hidden", "true");
      s.style.display = "inline-block";
      s.style.whiteSpace = "pre";
      s.style.transition = "transform 300ms cubic-bezier(.2,.9,.25,1.05)";
      el.appendChild(s);
      return s;
    });
    el.addEventListener("mouseenter", () => {
      if (reduced()) return;
      spans.forEach((s) => {
        s.style.transform =
          `translate(${rand(-6, 6)}px, ${rand(-10, 10)}px) rotate(${rand(-14, 14)}deg)`;
      });
    });
    el.addEventListener("mouseleave", () =>
      spans.forEach((s) => (s.style.transform = "none"))
    );
  }

  // ---- scroll reveal ----
  // Elements with .wonk-reveal fade/slide in when they enter the viewport.
  // CSS hides only elements this function has armed (.is-armed), so a
  // no-JS page, or an element JS never saw, stays visible. Each element
  // is armed at most once. A MutationObserver (watchInjected, below) arms
  // .wonk-reveal elements injected after init.
  const REVEAL_SEL = ".wonk-reveal:not(.is-in):not(.is-armed)";
  let revealIO = null;
  function reveal(scope = document) {
    const els = [...scope.querySelectorAll(REVEAL_SEL)];
    if (scope.matches && scope.matches(REVEAL_SEL)) els.unshift(scope);
    if (!els.length) return;
    if (reduced() || !("IntersectionObserver" in window)) {
      els.forEach((e) => e.classList.add("is-in"));
      return;
    }
    revealIO = revealIO || new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            revealIO.unobserve(e.target);
          }
        }),
      { threshold: 0.08 }
    );
    els.forEach((e) => {
      e.classList.add("is-armed");
      revealIO.observe(e);
    });
  }
  // one observer for the page; added subtrees are batched and passed to
  // reveal() and focusTips() at most once per animation frame (before
  // that frame paints). Removals drop a hint whose target left the DOM.
  // Keyed folds are restored at once, in the observer callback: a
  // <details open> inserted by a render queues a toggle event, and that
  // event must see the remembered state, not the rendered default.
  function watchInjected() {
    if (!("MutationObserver" in window)) return;
    const added = new Set();
    let queued = false;
    new MutationObserver((records) => {
      const fresh = [];
      records.forEach((r) => {
        // aria-hidden came off (a modal library closed): the subtree may
        // now take the hint tab stops focusTips skipped
        if (r.type === "attributes") {
          if (r.target.getAttribute("aria-hidden") !== "true") added.add(r.target);
          return;
        }
        r.addedNodes.forEach((n) => { if (n.nodeType === 1) { added.add(n); fresh.push(n); } });
      });
      if (foldState.size) fresh.forEach((n) => { if (n.isConnected) restoreFolds(n); });
      pruneHint();
      if (!added.size || queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        const nodes = [...added];
        added.clear();
        nodes.forEach((n) => {
          if (!n.isConnected) return;
          reveal(n);
          focusTips(n);
        });
      });
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-hidden"] });
  }

  // ---- sparkline ----
  // wonk.spark(el, values, {stroke, dot, w, h}) -> inline SVG trend.
  // No axes, no labels: a spark is a shape, not a chart. For anything the
  // reader must decode precisely, use a real Plot chart (references/charts.md).
  // Missing values (null, "", NaN, +-Infinity) are dropped, never
  // plotted as 0. No values -> the element is emptied; one value -> a
  // single centered dot.
  function spark(el, values, opts = {}) {
    const w = opts.w || 120, h = opts.h || 32, pad = 3;
    const vals = Array.from(values, (v) => (v === null || v === "" ? NaN : Number(v))).filter(Number.isFinite);
    if (!vals.length) { el.replaceChildren(); return; }
    const stroke = opts.stroke || token("--ak-chart-1") || "currentColor";
    const dot = opts.dot || token("--ak-chart-2") || stroke;
    const min = Math.min(...vals), max = Math.max(...vals);
    const span = max - min || 1;
    const pts = vals.length === 1
      ? [[w / 2, h / 2]]
      : vals.map((v, i) => [
        pad + (i / (vals.length - 1)) * (w - pad * 2),
        h - pad - ((v - min) / span) * (h - pad * 2),
      ]);
    const last = pts[pts.length - 1];
    const line = pts.length > 1
      ? `<polyline points="${pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ")}"` +
        ` fill="none" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>`
      : "";
    el.innerHTML =
      `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" style="display:inline-block;vertical-align:middle">` +
      line +
      `<circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3" fill="${dot}"/></svg>`;
  }

  // ---- VU meter ----
  // <div data-wonk-vu="12"></div> -> animated level bars, WONK-irregular timing.
  // Decorative by default; call wonk.vu(el).set([0..100,...]) to drive it with
  // real values (it stops self-animating once you feed it).
  function vu(el) {
    const known = WIRED.vu.get(el);
    if (known) { engage(known.d); return known.api; }
    const n = parseInt(el.dataset.wonkVu, 10) || 12;
    el.classList.add("wonk-vu");
    el.setAttribute("aria-hidden", "true");
    el.replaceChildren();
    const bars = Array.from({ length: n }, () => {
      const b = document.createElement("span");
      b.className = "bar";
      el.appendChild(b);
      return b;
    });
    const paint = (levels) =>
      bars.forEach((b, i) => {
        const l = Math.max(4, Math.min(100, levels[i] ?? 4));
        b.style.height = l + "%";
        b.classList.toggle("clip", l > 88);
        b.classList.toggle("hot", l > 68 && l <= 88);
      });
    let auto = true, running = false, timer = null;
    let levels = bars.map(() => rand(10, 60));
    paint(levels);
    const d = {
      el,
      start() {
        if (running || !auto) return;
        running = true;
        (function tick() {
          if (!running) return;
          if (!el.isConnected) { retire(d); return; }
          levels = levels.map((l) => Math.max(4, Math.min(100, l + rand(-22, 24))));
          paint(levels);
          timer = setTimeout(tick, rand(90, 160));
        })();
      },
      stop() {
        running = false;
        clearTimeout(timer);
      },
    };
    const api = { set(vals) { auto = false; retire(d); paint(vals); } };
    WIRED.vu.set(el, { d, api });
    engage(d);
    el.wonkVu = api;
    return api;
  }

  // ---- grouped number input ----
  // wonk.numberInput(input, { min, max, step }) -> { value, valid, set(n), destroy() }
  // Exact quantity entry with en-US comma grouping: 25000 shows as 25,000
  // while .value stays the plain number. The input becomes type=text with
  // a spinbutton role, because a native number input cannot display
  // commas. A draft that is malformed, empty while required, or out of
  // range stays as typed and is reported through the field's validity;
  // nothing is clamped or reverted. Bounds come from the options only,
  // never from native min/max/step attributes. A typed off-step value is
  // valid; step only sets the arrow and PageUp/PageDown movement.
  // Calling it twice on one input returns the existing handle (also on
  // input.wonkNumber). destroy() restores the original type and attributes.
  // The knob's exact editor below and the grouped fader in
  // wonk-controls.js use it; wonkControls.numberInput is this same function.
  // Full contract: references/instruments.md.
  function numberInput(input, { min = -Number.MAX_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER, step = 1 } = {}) {
    if (!(input instanceof HTMLInputElement) || ![min, max, step].every(Number.isFinite) || min >= max || step <= 0) throw new TypeError("wonk.numberInput: valid input, bounds and positive step required");
    if (input.wonkNumber) return input.wonkNumber;
    const originalType = input.type;
    const originalAttributes = new Map(["role", "inputmode", "aria-valuemin", "aria-valuemax", "aria-valuenow", "aria-valuetext", "aria-invalid"].map((name) => [name, input.getAttribute(name)]));
    input.type = "text";
    input.inputMode = "decimal";
    input.setAttribute("role", "spinbutton");
    input.setAttribute("aria-valuemin", String(min));
    input.setAttribute("aria-valuemax", String(max));
    const integers = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
    function decimalText(number) {
      const negative = number < 0;
      const [coefficient, exponent = "0"] = Math.abs(number).toString().split("e");
      const [whole, fraction = ""] = coefficient.split(".");
      const digits = whole + fraction;
      const point = whole.length + Number(exponent);
      const text = point <= 0 ? `0.${"0".repeat(-point)}${digits}`
        : point >= digits.length ? digits + "0".repeat(point - digits.length)
        : `${digits.slice(0, point)}.${digits.slice(point)}`;
      return `${negative ? "-" : ""}${text}`;
    }
    const format = { format(number) {
      const [whole, fraction] = decimalText(number).split(".");
      return `${whole === "-0" ? "-0" : integers.format(BigInt(whole))}${fraction === undefined ? "" : `.${fraction}`}`;
    } };
    function addStep(number, movement) {
      const left = decimalText(number);
      const right = decimalText(movement);
      const places = Math.max(left.split(".")[1]?.length || 0, right.split(".")[1]?.length || 0);
      const scaled = (text) => {
        const [whole, fraction = ""] = text.split(".");
        return BigInt(whole + fraction.padEnd(places, "0"));
      };
      const sum = scaled(left) + scaled(right);
      const digits = (sum < 0n ? -sum : sum).toString().padStart(places + 1, "0");
      return Number(`${sum < 0n ? "-" : ""}${places ? `${digits.slice(0, -places)}.${digits.slice(-places)}` : digits}`);
    }
    const value = () => /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(input.value.trim()) ? Number(input.value.replaceAll(",", "")) : NaN;
    function validate() {
      const number = value();
      const optionalEmpty = !input.required && input.value === "";
      const error = optionalEmpty ? "" : !Number.isFinite(number) ? "Enter a number, such as 25,000."
        : Math.abs(number) > Number.MAX_SAFE_INTEGER ? "This number is too large to represent exactly."
        : number < min || number > max ? `Enter a value from ${format.format(min)} to ${format.format(max)}.` : "";
      input.setCustomValidity(error);
      input.setAttribute("aria-invalid", String(Boolean(error)));
      if (!error && !optionalEmpty) {
        input.setAttribute("aria-valuenow", String(number));
        input.setAttribute("aria-valuetext", format.format(number));
      } else {
        input.removeAttribute("aria-valuenow");
        input.removeAttribute("aria-valuetext");
      }
      return !error;
    }
    function paint(event) {
      if (event?.isComposing) return;
      const local = event?.inputType?.startsWith("delete") || (event?.inputType === "insertText" && event.data?.length === 1);
      const raw = local ? input.value.replaceAll(",", "") : input.value;
      const parseable = /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?$/.test(raw);
      if (parseable && Math.abs(Number(raw.replaceAll(",", ""))) <= Number.MAX_SAFE_INTEGER) {
        const caretUnits = input.value.slice(0, input.selectionStart).replaceAll(",", "").length;
        const [integer, decimals] = raw.replaceAll(",", "").split(".");
        input.value = `${integer === "-0" ? "-0" : integers.format(BigInt(integer))}${decimals === undefined ? "" : `.${decimals}`}`;
        let caret = 0;
        let units = 0;
        while (caret < input.value.length && units < caretUnits) { if (input.value[caret] !== ",") units++; caret++; }
        if (document.activeElement === input) input.setSelectionRange(caret, caret);
      }
      validate();
    }
    function keydown(event) {
      const movement = { ArrowUp: step, ArrowDown: -step, PageUp: step * 10, PageDown: -step * 10 }[event.key];
      if (movement === undefined || input.readOnly || input.matches(":disabled")) return;
      event.preventDefault();
      if (!validate() || !Number.isFinite(value())) return;
      api.set(Math.max(min, Math.min(max, addStep(value(), movement))));
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
    function beforeInput(event) {
      if (input.readOnly || input.matches(":disabled") || input.selectionStart !== input.selectionEnd) return;
      const position = input.selectionStart;
      if (event.inputType === "deleteContentForward" && input.value[position] === ",") {
        input.setSelectionRange(position, position + 2);
      } else if (event.inputType === "deleteContentBackward" && input.value[position - 1] === ",") {
        input.setSelectionRange(Math.max(0, position - 2), position);
      }
    }
    const form = input.form;
    let destroyed = false;
    function reset(event) {
      queueMicrotask(() => {
        if (!event.defaultPrevented && !destroyed) paint();
      });
    }
    const api = {
      get value() { return value(); },
      get valid() { return validate(); },
      set(number) {
        if (typeof number !== "number" || !Number.isFinite(number) || Math.abs(number) > Number.MAX_SAFE_INTEGER || number < min || number > max) throw new TypeError("wonk.numberInput.set: finite in-range number required");
        input.value = format.format(number);
        validate();
      },
      destroy() {
        destroyed = true;
        input.removeEventListener("input", paint);
        input.removeEventListener("beforeinput", beforeInput);
        form?.removeEventListener("reset", reset);
        input.removeEventListener("compositionend", paint);
        input.removeEventListener("change", validate);
        input.removeEventListener("keydown", keydown);
        const raw = Number.isFinite(value()) ? String(value()) : input.value;
        input.type = originalType;
        input.value = raw;
        for (const [name, value] of originalAttributes) {
          if (value === null) input.removeAttribute(name);
          else input.setAttribute(name, value);
        }
        input.setCustomValidity("");
        delete input.wonkNumber;
      },
    };
    input.addEventListener("input", paint);
    input.addEventListener("beforeinput", beforeInput);
    form?.addEventListener("reset", reset);
    input.addEventListener("compositionend", paint);
    input.addEventListener("change", validate);
    input.addEventListener("keydown", keydown);
    input.wonkNumber = api;
    paint();
    return api;
  }

  // ---- knob ----
  // <div data-wonk-knob data-label="alert threshold" data-min="0" data-max="25000"
  //      data-step="500" data-value="14000" data-default="10000" data-unit="events"></div>
  // Precision rotary control: a 76px dial with a 270 degree track, an
  // accent arc for the value, and a tick at the default.
  //  - drag up or down, 160px for the full range; hold Shift for 1/10 speed
  //  - double-click the dial to reset to data-default (the initial value
  //    when the attribute is absent)
  //  - arrow/Home/End/PageUp/PageDown keys
  //  - click the number to type an exact, comma-grouped value (Enter
  //    commits, Escape cancels, blur commits)
  // Fires "input" each time the value moves and "change" once a gesture
  // commits (mirrors native range inputs). The number and the aria values
  // update at once; only the pointer and the arc glide to the value, and
  // they do not glide under reduced motion. Disable with the standard
  // `disabled` attribute or property; a disabled knob ignores all input.
  // Returns {get value(), set(v, opts), disabled, destroy()}; also stored
  // on el.wonkKnob. Calling knob(el) twice on the same element is a no-op
  // that returns the existing API (idempotent wiring) -- use the returned
  // .set()/.destroy() instead of re-wiring an already-wired knob.
  // Full contract, copy recipes, and data-tool mapping: references/instruments.md.
  const SVG_NS = "http://www.w3.org/2000/svg";
  const KNOB_C = 38;             // centre of the 76px viewBox
  const KNOB_ARC_R = 33;
  const KNOB_ARC_LEN = 2 * Math.PI * KNOB_ARC_R;
  const KNOB_START = 135;        // svg angle (clockwise from 3 o'clock) of the minimum
  const KNOB_SWEEP = 270;        // degrees of travel
  const KNOB_DRAG_PX = 160;      // pointer travel for the full range
  const KNOB_FINE = 0.1;         // drag speed while Shift is held
  const KNOB_GLIDE_MS = 55;      // time constant of the pointer's approach
  const KNOB_SETTLED = 0.0008;   // fraction of the range (about 0.2 degrees)
  const svgNode = (tag, attrs) => {
    const node = document.createElementNS(SVG_NS, tag);
    for (const name of Object.keys(attrs)) node.setAttribute(name, attrs[name]);
    return node;
  };
  function knob(el) {
    if (el.wonkKnob) return el.wonkKnob;

    // validate config up front -- a knob with an inverted or zero range has
    // no sane geometry, and silently "fixing" it (e.g. swapping min/max)
    // would hide a real bug in whoever configured this element. fail loud.
    const rawMin = Number(el.dataset.min ?? 0);
    const rawMax = Number(el.dataset.max ?? 100);
    const rawStep = el.dataset.step === undefined ? 1 : Number(el.dataset.step);
    if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax) || rawMin >= rawMax) {
      throw new Error(
        `wonk.knob: data-min (${el.dataset.min}) and data-max (${el.dataset.max}) must be finite numbers with min < max`
      );
    }
    if (!Number.isFinite(rawStep) || rawStep <= 0) {
      throw new Error(`wonk.knob: data-step (${el.dataset.step}) must be a finite number > 0`);
    }
    const min = rawMin;
    const max = rawMax;
    const step = rawStep;
    const unit = el.dataset.unit || "";
    const label = el.dataset.label || "";
    const precision = (n) => {
      const [coefficient, exponent = "0"] = String(n).split("e");
      return Math.max(0, (coefficient.split(".")[1]?.length || 0) - Number(exponent));
    };
    const decimals = Math.min(10, Math.max(precision(step), precision(min)));
    const clamp = (v) => Math.max(min, Math.min(max, v));
    const snap = (v) => {
      const snapped = Math.round((v - min) / step) * step + min;
      // + 0: a negative float tail must never surface as "-0"
      return clamp(parseFloat(snapped.toFixed(10))) + 0;
    };
    // plain for aria-valuenow and the editor's seed; grouped for people
    // (25,000). en-US on purpose: it is what the grouped editor parses.
    const plain = (v) => v.toFixed(decimals);
    const grouped = new Intl.NumberFormat("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    const text = (v) => grouped.format(v);

    const rawValue = el.dataset.value === undefined ? (min + max) / 2 : Number(el.dataset.value);
    if (!Number.isFinite(rawValue)) {
      throw new Error(`wonk.knob: data-value (${el.dataset.value}) must be a finite number`);
    }
    let val = snap(rawValue);
    // the value a double-click returns to: data-default, else the initial
    // value. An empty data-default is a mistake, not a zero.
    let def = val;
    if (el.dataset.default !== undefined) {
      const rawDefault = el.dataset.default.trim() === "" ? NaN : Number(el.dataset.default);
      if (!Number.isFinite(rawDefault)) {
        throw new Error(`wonk.knob: data-default (${JSON.stringify(el.dataset.default)}) must be a finite number`);
      }
      def = snap(rawDefault);
    }
    let disabled = el.hasAttribute("disabled") || el.dataset.disabled === "true";
    const frac = (v) => (v - min) / (max - min);

    el.classList.add("wonk-knob");
    el.replaceChildren();

    const svg = svgNode("svg", {
      width: 76, height: 76, viewBox: "0 0 76 76", role: "slider", tabindex: disabled ? "-1" : "0",
      "aria-label": label, "aria-orientation": "vertical", "aria-valuemin": String(min), "aria-valuemax": String(max),
    });
    svg.style.touchAction = "none"; // vertical drag must not also scroll the page
    // a circle's stroke starts at 3 o'clock: turned to the minimum, three
    // quarters of it is the track, and the same share of the value fills it
    const arc = { cx: KNOB_C, cy: KNOB_C, r: KNOB_ARC_R, fill: "none", transform: `rotate(${KNOB_START} ${KNOB_C} ${KNOB_C})` };
    const fill = svgNode("circle", { ...arc, class: "k-fill" });
    const polar = (r, deg) => [KNOB_C + r * Math.cos((deg * Math.PI) / 180), KNOB_C + r * Math.sin((deg * Math.PI) / 180)];
    const defAngle = KNOB_START + frac(def) * KNOB_SWEEP;
    const [tx1, ty1] = polar(KNOB_ARC_R + 3, defAngle);
    const [tx2, ty2] = polar(KNOB_ARC_R + 5, defAngle);
    const ptr = svgNode("line", { class: "ptr", x1: KNOB_C, y1: KNOB_C - 10, x2: KNOB_C, y2: KNOB_C - 22 });
    svg.append(
      svgNode("circle", { ...arc, class: "k-track", "stroke-dasharray": `${0.75 * KNOB_ARC_LEN} ${KNOB_ARC_LEN}` }),
      fill,
      svgNode("line", { class: "k-def", x1: tx1, y1: ty1, x2: tx2, y2: ty2 }),
      svgNode("circle", { class: "k-body", cx: KNOB_C, cy: KNOB_C, r: 25 }),
      ptr
    );

    const out = document.createElement("span");
    out.className = "val-wrap";
    const num = document.createElement("span");
    num.className = "val wonk-num";
    num.tabIndex = disabled ? -1 : 0;
    num.setAttribute("role", "button");
    num.setAttribute("aria-label", `edit ${label || "value"} exactly`);
    const unitEl = document.createElement("span");
    unitEl.className = "unit wonk-label";
    unitEl.textContent = unit;
    unitEl.setAttribute("aria-hidden", "true");
    out.append(num, unitEl);

    const lbl = document.createElement("span");
    lbl.className = "lbl wonk-label";
    lbl.textContent = label;

    el.append(svg, out, lbl);

    // ---- paint: the number and aria first, then the pointer ----
    // `shown` is the fraction of the range the dial draws. It eases to the
    // value (exponential approach) one frame at a time; the value itself
    // never waits for it.
    let shown = frac(val), raf = 0, last = 0;
    const pose = (f) => {
      // the pointer is drawn pointing up, svg angle 270
      ptr.setAttribute("transform", `rotate(${KNOB_START - 270 + f * KNOB_SWEEP} ${KNOB_C} ${KNOB_C})`);
      fill.setAttribute("stroke-dasharray", `${f * 0.75 * KNOB_ARC_LEN} ${KNOB_ARC_LEN}`);
    };
    // draw the value now and drop any pending frame
    const settle = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      shown = frac(val);
      pose(shown);
    };
    const glide = (now) => {
      raf = 0;
      if (reduced()) { settle(); return; } // the preference flipped mid-glide
      const target = frac(val);
      // a frame's timestamp can precede the performance.now() taken when
      // the glide began: a negative step would move away from the target
      shown += (target - shown) * (1 - Math.exp(-Math.max(0, now - last) / KNOB_GLIDE_MS));
      last = now;
      if (Math.abs(target - shown) < KNOB_SETTLED) shown = target;
      else raf = requestAnimationFrame(glide);
      pose(shown);
    };
    const render = () => {
      svg.setAttribute("aria-valuenow", plain(val));
      svg.setAttribute("aria-valuetext", unit ? `${text(val)} ${unit}` : text(val));
      num.textContent = text(val);
      if (reduced()) { settle(); return; }
      if (!raf && shown !== frac(val)) {
        last = performance.now();
        raf = requestAnimationFrame(glide);
      }
    };

    const paintDisabled = () => {
      el.classList.toggle("is-disabled", disabled);
      svg.setAttribute("aria-disabled", String(disabled));
      svg.setAttribute("tabindex", disabled ? "-1" : "0");
      num.tabIndex = disabled ? -1 : 0;
    };
    paintDisabled();
    pose(shown); // the first paint never glides
    render();

    const emit = (type) =>
      el.dispatchEvent(new CustomEvent(type, { detail: { value: val }, bubbles: true }));
    // user gestures: move to the nearest step; "input" only when the value changed
    const move = (next) => {
      const snapped = snap(next);
      if (snapped === val) return false;
      val = snapped;
      render();
      emit("input");
      return true;
    };

    // set(v): programmatic update. Emits "input" only (never "change") unless
    // opts.commit is true, matching how a caller resets state vs. a user
    // committing a gesture. throws on a non-numeric v instead of silently
    // ignoring it -- a caller passing garbage has a bug worth surfacing,
    // not a value worth swallowing.
    function set(v, opts = {}) {
      const parsed = v === "" || v === null ? NaN : Number(v);
      if (!Number.isFinite(parsed)) {
        throw new Error(`wonk.knob.set: value (${v}) must be a finite number`);
      }
      const next = snap(parsed);
      const changed = next !== val;
      val = next;
      render();
      if (changed || opts.force) {
        emit("input");
        if (opts.commit) emit("change");
      }
    }

    // ---- pointer: vertical drag, accumulated per move ----
    // Each move adds its own distance at the speed in force for that move,
    // so pressing or releasing Shift mid-drag changes the speed from there
    // on and never jumps the value. `raw` is the unsnapped position.
    let drag = null; // { id, y, raw, moved }
    const dropDrag = () => {
      if (!drag) return;
      const { id } = drag;
      drag = null;
      el.classList.remove("is-held");
      if (svg.hasPointerCapture(id)) svg.releasePointerCapture(id);
    };
    const onPointerDown = (e) => {
      if (disabled || e.button !== 0 || drag) return;
      svg.setPointerCapture(e.pointerId);
      svg.focus();
      drag = { id: e.pointerId, y: e.clientY, raw: val, moved: false };
      el.classList.add("is-held");
    };
    const onPointerMove = (e) => {
      if (!drag || disabled || e.pointerId !== drag.id) return;
      const speed = ((max - min) / KNOB_DRAG_PX) * (e.shiftKey ? KNOB_FINE : 1);
      drag.raw = clamp(drag.raw + (drag.y - e.clientY) * speed);
      drag.y = e.clientY;
      if (move(drag.raw)) drag.moved = true;
    };
    // pointerup is a real commit (the user released a completed drag) --
    // fire "change" to commit the draft. Expensive work needs explicit Run.
    // pointercancel is NOT a commit (touch scroll takeover, alt-tab,
    // browser-initiated interruption): the gesture never resolved, so it
    // must never fire "change" -- only "input" already fired during the
    // move. otherwise an interrupted, accidental drag could trigger the
    // same expensive query a real release would.
    const settleDrag = (commit) => (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { moved } = drag;
      dropDrag();
      if (moved && commit) emit("change");
    };
    const onPointerUp = settleDrag(true);
    const onPointerCancel = settleDrag(false);
    // double-click the dial: back to the default, committed like a key press
    const onDoubleClick = () => {
      if (disabled) return;
      if (move(def)) emit("change");
    };

    const onKeydown = (e) => {
      if (disabled) return;
      let next = null;
      if (e.key === "ArrowUp" || e.key === "ArrowRight") next = val + step;
      else if (e.key === "ArrowDown" || e.key === "ArrowLeft") next = val - step;
      else if (e.key === "PageUp") next = val + step * 10;
      else if (e.key === "PageDown") next = val - step * 10;
      else if (e.key === "Home") next = min;
      else if (e.key === "End") next = max;
      if (next === null) return;
      e.preventDefault();
      if (move(next)) emit("change");
    };

    // exact numeric entry: click/Enter/Space on the number swaps it for a
    // grouped text editor (numberInput above), so typing, paste, and
    // screen readers all work and 16500 reads 16,500 as you type.
    let closeEditor = null; // set while the editor is open
    const startEdit = () => {
      if (disabled || closeEditor) return;
      const input = document.createElement("input");
      input.type = "text";
      input.className = "val-edit";
      input.required = true;
      input.value = plain(val);
      input.setAttribute("aria-label", `${label || "value"} exact input`);
      out.replaceChild(input, num);
      const exact = numberInput(input, { min, max, step });
      input.focus();
      input.select();

      const finish = (commit, restoreFocus = false) => {
        if (!closeEditor) return;
        const apply = commit && !disabled;
        // an invalid draft (empty, malformed, out of range) stays as typed
        // and blocks the commit; the editor stays open
        if (apply && !exact.valid) {
          input.reportValidity();
          return;
        }
        closeEditor = null;
        const typed = exact.value;
        exact.destroy();
        out.replaceChild(num, input);
        if (apply) set(typed, { commit: true });
        if (restoreFocus) num.focus();
      };
      closeEditor = () => finish(false);
      // this is a text field for typing/paste/screen-reader support, not
      // the control's public API -- stop its input/change from bubbling
      // onto el, where they'd be mistaken for the knob's own custom
      // events (set() above fires the real ones once committed).
      input.addEventListener("input", (e) => e.stopPropagation());
      input.addEventListener("change", (e) => e.stopPropagation());
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); finish(true, true); }
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false, true); }
      });
      input.addEventListener("blur", () => finish(true));
    };
    const onNumClick = () => startEdit();
    const onNumKeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); startEdit(); }
    };

    svg.addEventListener("pointerdown", onPointerDown);
    svg.addEventListener("pointermove", onPointerMove);
    svg.addEventListener("pointerup", onPointerUp);
    svg.addEventListener("pointercancel", onPointerCancel);
    svg.addEventListener("dblclick", onDoubleClick);
    svg.addEventListener("keydown", onKeydown);
    num.addEventListener("click", onNumClick);
    num.addEventListener("keydown", onNumKeydown);

    const api = {
      get value() { return val; },
      set,
      get disabled() { return disabled; },
      set disabled(v) {
        disabled = !!v;
        if (disabled) dropDrag(); // a held drag ends without a commit
        paintDisabled();
      },
      // ends anything in flight without committing it: the pending glide
      // frame (the dial is drawn at its value), a held drag, an open editor
      destroy() {
        settle();
        dropDrag();
        if (closeEditor) closeEditor();
        svg.removeEventListener("pointerdown", onPointerDown);
        svg.removeEventListener("pointermove", onPointerMove);
        svg.removeEventListener("pointerup", onPointerUp);
        svg.removeEventListener("pointercancel", onPointerCancel);
        svg.removeEventListener("dblclick", onDoubleClick);
        svg.removeEventListener("keydown", onKeydown);
        num.removeEventListener("click", onNumClick);
        num.removeEventListener("keydown", onNumKeydown);
        delete el.wonkKnob;
      },
    };
    el.wonkKnob = api;
    return api;
  }

  // ---- oscilloscope ----
  // <div data-wonk-scope></div> -> animated trace over a hairline grid.
  // Decoration for brand corners and loading walls; reduced motion gets one
  // static frame.
  function scopeWidget(el) {
    const known = WIRED.scope.get(el);
    if (known) { engage(known); return; }
    el.classList.add("wonk-scope");
    el.setAttribute("aria-hidden", "true");
    const c = document.createElement("canvas");
    el.replaceChildren(c);
    const ctx = c.getContext("2d");
    let t = rand(0, 100);
    const frame = () => {
      // backing store in device pixels, so the trace is sharp on dense
      // screens; assigning width/height clears the canvas, so only on change
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const w = c.clientWidth || 300;
      const h = c.clientHeight || 120;
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (c.width !== pw) c.width = pw;
      if (c.height !== ph) c.height = ph;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const css = getComputedStyle(document.documentElement);
      const grid = css.getPropertyValue("--ak-hairline").trim();
      const trace = css.getPropertyValue("--ak-a1-text").trim();
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = grid;
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y < h; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.strokeStyle = trace;
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 2) {
        const y =
          h / 2 +
          Math.sin(x * 0.045 + t) * (h * 0.28) * Math.sin(t * 0.31 + x * 0.003) +
          Math.sin(x * 0.21 - t * 1.7) * 4;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    // reduced motion (now or later) gets one static frame, no loop
    let running = false, raf = 0;
    if (reduced()) frame();
    const d = {
      el,
      start() {
        if (running) return;
        running = true;
        (function loop() {
          if (!running) return;
          if (!el.isConnected) { retire(d); return; }
          t += 0.045;
          frame();
          raf = requestAnimationFrame(loop);
        })();
      },
      stop() {
        if (!running) return;
        running = false;
        cancelAnimationFrame(raf);
        if (el.isConnected) frame();
      },
    };
    WIRED.scope.set(el, d);
    engage(d);
  }

  // ---- toast ----
  // wonk.toast("Deployed", "ok" | "warn" | "err" | "info") -> the toast element
  // The host is a polite status live region; an err toast is also
  // role=alert. Each toast has a Dismiss button; hover or focus inside
  // it pauses its timer. A modal <dialog> makes everything outside it
  // inert, so while one is open the host moves inside it (and back to
  // <body> when it closes) so the toast stays visible and announced.
  // jsdom has no CSS object (vitest defines the key as undefined): test
  // the function, not the key, so loading wonk.js never throws there
  const MODAL_SELECTOR = typeof CSS !== "undefined" && typeof CSS?.supports === "function" && CSS.supports("selector(:modal)");
  const topModal = () =>
    MODAL_SELECTOR
      ? [...document.querySelectorAll("dialog[open]")].filter((d) => d.matches(":modal")).pop() || null
      : null;
  function toastHost() {
    let host = document.querySelector(".wonk-toasts");
    if (!host) {
      host = document.createElement("div");
      host.className = "wonk-toasts";
    }
    host.setAttribute("role", "status");
    host.setAttribute("aria-live", "polite");
    const modal = topModal();
    const container = modal || document.body;
    if (host.parentNode !== container) {
      container.appendChild(host);
      if (modal) {
        modal.addEventListener("close", () => {
          if (host.parentNode === modal) document.body.appendChild(host);
        }, { once: true });
      }
    }
    return host;
  }
  function toast(msg, kind = "info", ms = 3500) {
    const host = toastHost();
    const t = document.createElement("div");
    t.className = `wonk-toast wonk-toast--${kind}`;
    if (kind === "err") t.setAttribute("role", "alert");
    t.textContent = msg;
    const x = document.createElement("button");
    x.type = "button";
    x.className = "wonk-toast-x";
    x.setAttribute("aria-label", "Dismiss"); // the x glyph is CSS content
    t.appendChild(x);
    host.appendChild(t);

    let timer = null, left = ms, since = 0, hover = false, focus = false;
    const fade = () => {
      t.style.transition = "opacity 250ms, transform 250ms";
      t.style.opacity = "0";
      t.style.transform = "translateX(20px)";
      setTimeout(() => t.remove(), 260);
    };
    const run = () => { since = Date.now(); timer = setTimeout(fade, left); };
    const hold = () => { clearTimeout(timer); timer = null; left -= Date.now() - since; };
    const sync = () => {
      const paused = hover || focus;
      if (paused && timer !== null) hold();
      else if (!paused && timer === null) run();
    };
    t.addEventListener("mouseenter", () => { hover = true; sync(); });
    t.addEventListener("mouseleave", () => { hover = false; sync(); });
    t.addEventListener("focusin", () => { focus = true; sync(); });
    t.addEventListener("focusout", (e) => { focus = t.contains(e.relatedTarget); sync(); });
    x.addEventListener("click", () => { clearTimeout(timer); t.remove(); });
    run();
    return t;
  }

  // ---- hints: data-tip, .wonk-term, wonk.tip ----
  // The one way to do help text. Markup: [data-tip="text"] on anything
  // ([data-hint] is an alias), .wonk-term[data-term="key"] resolved from
  // wonk.glossary(), and a focused form control shows its <label>'s tip.
  // Document-level delegation, no per-element wiring:
  //  - one visual box, div.wonk-hint (aria-hidden), in <body> or inside
  //    the open modal dialog (same rule as toasts). position: fixed,
  //    8px from the viewport edges; follows resizes. Centered below its
  //    target, unless the box would cover another control there: then
  //    above, right, or left, the first side that fits and covers none.
  //    When every side covers one, below (above when below overflows).
  //  - hover shows after 50ms; keyboard focus (:focus-visible) and a
  //    touch/pen tap show at once. A mouse click that focuses a checkbox,
  //    radio, or button shows no box of its own (the hover path covers
  //    it); a text field matches :focus-visible on a click, so its box
  //    shows and stays while you type. Leaving the
  //    target starts a 150ms grace timer and entering the box cancels
  //    it (hoverable). When it runs out, the keyboard-focused control's
  //    tip comes back, else the box hides. Escape hides it. A scroll
  //    hides it; a focus tip follows its control instead.
  //  - screen readers: on every focus (mouse too) the text goes into the
  //    visually hidden #wonk-hint-sr, and "wonk-hint-sr" is appended to
  //    the control's aria-describedby (the page's own tokens stay; blur
  //    removes only ours). Pointer movement never changes the
  //    description.
  //  - wonk.tip(root, selector, render): rich tips. render(el) returns a
  //    Node (built with DOM APIs) or a string (shown as text, never
  //    parsed as HTML). Same box and rules.
  const TIP_SEL = "[data-tip], [data-hint], [data-term]";
  const SR_ID = "wonk-hint-sr";
  const SR_ONLY = "position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;";
  const HOVER_DELAY = 50, GRACE = 150, EDGE = 8, GAP = 6;
  const glossaryMap = Object.create(null);
  const warnedTerms = new Set();
  const tipRegs = [];
  let hintBox = null, hintSr = null;
  let shown = null, shownBy = null; // tip in the box: {el, anchor, text | reg}; "hover" | "touch" | "focus" | "api"
  let srFor = null, srReg = null;   // control described by #wonk-hint-sr, and the rich tip it came from
  let escaped = null;               // tip closed with Escape: hover leaves it closed until the pointer moves on
  let hoverTimer = null, graceTimer = null;

  // wonk.glossary({ term: "definition" }) merges; returns the current map
  function glossary(map) {
    if (map !== undefined) {
      if (map === null || typeof map !== "object") {
        throw new TypeError("wonk.glossary(map): map must be an object of term -> definition strings");
      }
      const entries = Object.entries(map);
      entries.forEach(([term, def]) => {
        if (typeof def !== "string") {
          throw new TypeError(`wonk.glossary: the definition for "${term}" must be a string, got ${typeof def}`);
        }
      });
      entries.forEach(([term, def]) => { glossaryMap[term] = def; });
    }
    return { ...glossaryMap };
  }

  // the plain tip text of one element, or null. An unknown data-term
  // has no tip and warns once per term.
  function tipText(el) {
    const text = el.getAttribute("data-tip") || el.getAttribute("data-hint");
    if (text) return text;
    const term = el.getAttribute("data-term");
    if (term === null) return null;
    if (term in glossaryMap) return glossaryMap[term] || null;
    if (!warnedTerms.has(term)) {
      warnedTerms.add(term);
      console.warn(`wonk.hint: no glossary entry for data-term=${JSON.stringify(term)}; add it with wonk.glossary({ ${JSON.stringify(term)}: "definition" })`);
    }
    return null;
  }

  // the tip for a node: the nearest ancestor with a rich tip, a
  // data-tip/data-hint, or a known data-term. With labels, a form
  // control falls back to its first <label> with a tip (the box then
  // sits under the control). Returns {el, anchor, text | reg} or null.
  function tipFor(node, labels) {
    const start = node && (node.nodeType === 1 ? node : node.parentElement);
    for (let el = start; el; el = el.parentElement) {
      if (hintBox && hintBox.contains(el)) return null;
      for (const reg of tipRegs) {
        if (reg.root.contains(el) && el.matches(reg.selector)) return { el, anchor: el, reg };
      }
      if (el.matches(TIP_SEL)) {
        const text = tipText(el);
        if (text) return { el, anchor: el, text };
      }
    }
    if (labels && start && start.labels) {
      for (const label of start.labels) {
        const text = label.matches(TIP_SEL) && tipText(label);
        if (text) return { el: label, anchor: start, text };
      }
    }
    return null;
  }

  // create the box and the screen-reader node once, and keep both in
  // <body>, or inside the open modal dialog so neither is inert or
  // hidden behind the top layer
  function hintHome() {
    if (!hintBox) {
      hintBox = document.createElement("div");
      hintBox.className = "wonk-hint";
      hintBox.setAttribute("aria-hidden", "true");
      hintBox.hidden = true;
      hintSr = document.createElement("div");
      hintSr.id = SR_ID;
      hintSr.style.cssText = SR_ONLY;
    }
    const home = topModal() || document.body;
    if (hintBox.parentNode !== home) home.appendChild(hintBox);
    if (hintSr.parentNode !== home) home.appendChild(hintSr);
    return home;
  }

  const hintOpen = () => !!hintBox && !hintBox.hidden;
  const stopTimers = () => {
    clearTimeout(hoverTimer);
    clearTimeout(graceTimer);
    hoverTimer = graceTimer = null;
  };

  function hideHint() {
    stopTimers();
    if (hintBox) {
      hintBox.hidden = true;
      hintBox.replaceChildren();
    }
    shown = shownBy = null;
  }

  // true when a box at viewport rect r would cover a control other
  // than the tip's own target (a checkbox row just below, say): the box
  // would take the click meant for it. Probes 9 points; at each, the
  // topmost element that is not the box. In an open modal only the
  // modal's content counts (the rest is inert).
  function coversControl(r) {
    const modal = topModal();
    for (const x of [r.left + 2, r.left + r.width / 2, r.left + r.width - 2]) {
      for (const y of [r.top + 2, r.top + r.height / 2, r.top + r.height - 2]) {
        const hit = document.elementsFromPoint(x, y).find((el) => !hintBox.contains(el));
        const control = hit && hit.closest(COVERS);
        if (!control || (modal && !modal.contains(control))) continue;
        if (control.contains(shown.anchor) || control.contains(shown.el) || shown.el.contains(control)) continue;
        return true;
      }
    }
    return false;
  }

  // below, centered; else above, right, or left: the first side that
  // fits the viewport and covers no other control. When every side
  // covers one: below, or above when below would overflow and above
  // fits (or has more room). Then clamped EDGE px inside the viewport.
  // The chosen side sticks while the same tip shows (scroll, resize)
  // and still fits.
  function placeHint() {
    if (!hintOpen() || !shown) return;
    if (!shown.anchor.isConnected) { hideHint(); return; }
    const s = hintBox.style;
    s.left = "0px";
    s.top = "0px";
    // at 0,0 the box has its natural size, and its rect shows where its
    // containing block starts (not 0,0 only under a transformed ancestor)
    const o = hintBox.getBoundingClientRect();
    const a = shown.anchor.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const clampX = (x) => Math.max(EDGE, Math.min(x, vw - EDGE - o.width));
    const clampY = (y) => Math.max(EDGE, Math.min(y, vh - EDGE - o.height));
    const midX = clampX(a.left + a.width / 2 - o.width / 2);
    const midY = clampY(a.top + a.height / 2 - o.height / 2);
    const sides = {
      below: { left: midX, top: a.bottom + GAP },
      above: { left: midX, top: a.top - GAP - o.height },
      right: { left: a.right + GAP, top: midY },
      left: { left: a.left - GAP - o.width, top: midY },
    };
    const fits = (p) => p.left >= EDGE && p.left + o.width <= vw - EDGE && p.top >= EDGE && p.top + o.height <= vh - EDGE;
    let side = shown.side && fits(sides[shown.side]) ? shown.side : null;
    if (!side) {
      side = Object.keys(sides).find((k) => {
        const p = sides[k];
        return fits(p) && !coversControl({ left: p.left, top: p.top, width: o.width, height: o.height });
      });
      if (!side) {
        const overflows = sides.below.top + o.height > vh - EDGE;
        side = overflows && (sides.above.top >= EDGE || a.top > vh - a.bottom) ? "above" : "below";
      }
      shown.side = side;
    }
    s.left = `${clampX(sides[side].left) - o.left}px`;
    s.top = `${clampY(sides[side].top) - o.top}px`;
  }

  const renderTip = (tip) => (tip.reg ? tip.reg.render(tip.el) : tip.text);
  const isNode = (v) => v !== null && typeof v === "object" && typeof v.nodeType === "number";
  // the text a tip gives screen readers, without showing the box
  function tipSrText(tip) {
    const content = renderTip(tip);
    if (content === null || content === undefined) return "";
    return isNode(content) ? content.textContent : String(content);
  }
  // keyboard focus, not the focus a mouse click gives a checkbox or
  // button. A focus event names a web component's host; the element
  // that matches :focus-visible is the focused one inside its shadow root.
  function keyboardFocus(el) {
    let focused = el;
    while (focused.shadowRoot && focused.shadowRoot.activeElement) focused = focused.shadowRoot.activeElement;
    return focused.matches(":focus-visible");
  }

  // show a resolved tip at once; returns the text now in the box ("" if
  // the tip rendered nothing)
  function showTip(tip, by) {
    stopTimers();
    const content = renderTip(tip);
    if (content === null || content === undefined || content === "") { hideHint(); return ""; }
    hintHome();
    if (isNode(content)) hintBox.replaceChildren(content);
    else hintBox.textContent = String(content);
    hintBox.hidden = false;
    shown = tip;
    shownBy = by;
    escaped = null;
    placeHint();
    return hintBox.textContent;
  }

  function describe(control, text, reg) {
    undescribe();
    if (!text) return;
    hintHome();
    hintSr.textContent = text;
    const ids = (control.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
    if (!ids.includes(SR_ID)) ids.push(SR_ID);
    control.setAttribute("aria-describedby", ids.join(" "));
    srFor = control;
    srReg = reg || null;
  }
  function undescribe() {
    if (srFor) {
      const ids = (srFor.getAttribute("aria-describedby") || "").split(/\s+/).filter((id) => id && id !== SR_ID);
      if (ids.length) srFor.setAttribute("aria-describedby", ids.join(" "));
      else srFor.removeAttribute("aria-describedby");
    }
    srFor = srReg = null;
    if (hintSr) hintSr.textContent = "";
  }

  // the grace timer ran out: the keyboard-focused control's tip comes
  // back, else the box hides
  function settleHint() {
    graceTimer = null;
    const tip = srFor && keyboardFocus(srFor) ? tipFor(srFor, true) : null;
    if (!tip) hideHint();
    else if (!hintOpen() || !shown || tip.el !== shown.el) showTip(tip, "focus");
  }

  // a removed target takes its box and its description with it
  function pruneHint() {
    if (shown && (!shown.el.isConnected || !shown.anchor.isConnected)) hideHint();
    if (srFor && !srFor.isConnected) undescribe();
  }

  document.addEventListener("mouseover", (e) => {
    if (hintBox && hintBox.contains(e.target)) { clearTimeout(graceTimer); graceTimer = null; return; }
    const tip = tipFor(e.target, false);
    if (!tip || tip.el !== escaped) escaped = null;
    if (!tip) { clearTimeout(hoverTimer); hoverTimer = null; return; }
    if (tip.el === escaped) return;
    if (hintOpen() && shown && tip.el === shown.el) { stopTimers(); return; }
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => showTip(tip, "hover"), HOVER_DELAY);
  }, true);

  document.addEventListener("mouseout", (e) => {
    const to = e.relatedTarget;
    if (!to) { clearTimeout(hoverTimer); hoverTimer = null; } // the pointer left the page
    if (!hintOpen() || !shown || shownBy === "focus") return;
    const from = e.target;
    if (!shown.el.contains(from) && !hintBox.contains(from)) return;
    if (to && (shown.el.contains(to) || hintBox.contains(to))) return;
    clearTimeout(graceTimer);
    graceTimer = setTimeout(settleHint, GRACE);
  }, true);

  // touch and pen: iOS sends no mouseover to plain text, but pointer
  // events reach every element. The tap's click still fires.
  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    if (hintBox && hintBox.contains(e.target)) return;
    const tip = tipFor(e.target, false);
    if (tip) showTip(tip, "touch");
    else if (hintOpen()) hideHint();
  }, true);

  document.addEventListener("focusin", (e) => {
    if (hintBox && hintBox.contains(e.target)) return;
    const tip = tipFor(e.target, true);
    if (!tip) {
      undescribe();
      if (hintOpen()) hideHint();
      return;
    }
    // a mouse click that focuses a checkbox or button shows no box: a
    // focus box would stay after the pointer leaves, until blur. Screen
    // readers get the description either way.
    if (keyboardFocus(e.target)) describe(e.target, showTip(tip, "focus"), tip.reg);
    else describe(e.target, tipSrText(tip), tip.reg);
  }, true);

  document.addEventListener("focusout", (e) => {
    if (srFor === e.target) undescribe();
    if (shownBy === "focus" && shown && (shown.el.contains(e.target) || shown.anchor === e.target)) hideHint();
  }, true);

  // Escape closes the box (WCAG 1.4.13); the description stays while
  // focus stays. When the box shows the focused element's tip, that
  // Escape does nothing else: capture phase, so it is cancelled before a
  // dialog, drawer, or menu sees it, and one key never closes a tip and
  // a dialog at once. A second Escape reaches them as usual. A hover or
  // tap tip on anything else closes, and the key goes on to the app.
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !hintOpen()) return;
    const focused = document.activeElement;
    if (shown && focused && focused !== document.body && (shown.anchor === focused || shown.el.contains(focused))) {
      e.preventDefault();
      e.stopPropagation();
    }
    escaped = shown && shown.el;
    hideHint();
  }, true);

  // position: fixed would leave the box behind a scrolled target. A focus
  // tip follows its control (focusing an off-screen control scrolls it
  // into view) and closes once the control leaves the viewport.
  window.addEventListener("scroll", () => {
    if (!hintOpen()) return;
    if (shownBy !== "focus" || !shown) { hideHint(); return; }
    const a = shown.anchor.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    if (a.bottom < 0 || a.top > vh || a.right < 0 || a.left > vw) hideHint();
    else placeHint();
  }, true);
  window.addEventListener("resize", placeHint);
  // an ancestor that finished moving carried the target with it: place
  // again. Covers a scroll reveal sliding in, and a modal's open
  // animation (its transform makes the dialog the box's containing
  // block until it ends).
  const replaceHint = (e) => {
    if (hintOpen() && shown && e.target.contains && e.target.contains(shown.anchor)) placeHint();
  };
  document.addEventListener("transitionend", replaceHint, true);
  document.addEventListener("animationend", replaceHint, true);

  // keyboard reach: .wonk-term and tip elements that cannot take focus
  // get tabindex="0", except inside an interactive element (no nested
  // tab stops), inside a tbody (per-row repeats rely on their column
  // header's tip), inside aria-hidden content (hidden content must never
  // take focus; the body observer runs this again once aria-hidden comes
  // off), a <label> of a control (the control's focus shows it) and a
  // .wonk-term with no tip of its own inside one, an author-set tabindex,
  // or data-tip-focus="off". Inert content needs no skip: the browser
  // keeps it out of the tab order until inert comes off.
  const FOCUS_SEL = `.wonk-term, ${TIP_SEL}`;
  const NATIVE_FOCUS =
    "a[href], area[href], button, input, select, textarea, iframe, summary, audio[controls], video[controls], " +
    "[contenteditable]:not([contenteditable='false'])";
  const INTERACTIVE =
    `${NATIVE_FOCUS}, [role='button'], [role='link'], [role='tab'], [role='menuitem'], ` +
    "[role='option'], [role='checkbox'], [role='switch'], [role='slider']";
  // what a hint box must not cover (placeHint): a control the pointer may
  // head for next. Not any [tabindex]: a scroll region or a skip-link
  // target is no click target.
  const COVERS = `${INTERACTIVE}, label`;
  function focusTips(scope = document) {
    const els = [...scope.querySelectorAll(FOCUS_SEL)];
    if (scope.matches && scope.matches(FOCUS_SEL)) els.unshift(scope);
    els.forEach((el) => {
      if (el.hasAttribute("tabindex") || el.getAttribute("data-tip-focus") === "off") return;
      if (el.matches(NATIVE_FOCUS) || (el.localName === "label" && el.control)) return;
      if (el.closest("tbody, .wonk-hint, [aria-hidden='true']")) return;
      if (!el.matches(TIP_SEL) && el.closest("label")?.control) return;
      if (el.parentElement && el.parentElement.closest(INTERACTIVE)) return;
      el.setAttribute("tabindex", "0");
    });
  }

  // wonk.tip(root, selector, render) -> {destroy}. Scoped to root;
  // a second call with the same root and selector returns the same
  // handle (and uses the newer render). wonk.tip adds no tabindex: make
  // targets focusable yourself when keyboard users need them.
  function tip(root, selector, render) {
    if (!root || typeof root.contains !== "function" || typeof root.querySelector !== "function") {
      throw new TypeError("wonk.tip(root, selector, render): root must be an element or a document");
    }
    if (typeof selector !== "string" || !selector.trim()) {
      throw new TypeError("wonk.tip: selector must be a non-empty CSS selector string");
    }
    if (typeof render !== "function") {
      throw new TypeError("wonk.tip: render must be a function (el) => Node | string");
    }
    root.querySelector(selector); // an invalid selector throws here, not on every hover
    const known = tipRegs.find((r) => r.root === root && r.selector === selector);
    if (known) {
      known.render = render;
      return known.handle;
    }
    const reg = { root, selector, render };
    reg.handle = {
      destroy() {
        const i = tipRegs.indexOf(reg);
        if (i === -1) return;
        tipRegs.splice(i, 1);
        if (shown && shown.reg === reg) hideHint();
        if (srReg === reg) undescribe();
      },
    };
    tipRegs.push(reg);
    return reg.handle;
  }

  const hint = {
    // show el's tip (or its label's) now; returns false if el has none
    show(el) {
      const found = tipFor(el, true);
      if (!found) return false;
      showTip(found, "api");
      return hintOpen();
    },
    hide: hideHint,
  };

  // ---- menu ----
  // Markup: details.wonk-menu > summary + .menu > button|a
  // Works without JS (native <details>). This adds: choosing an item
  // closes the menu; Escape closes it and returns focus to the summary;
  // on open, a menu that would run off the viewport's right edge gets
  // .wonk-menu--end (right-aligned). An author-set .wonk-menu--end is
  // left alone.
  function menu(d) {
    if (WIRED.menu.has(d)) return;
    WIRED.menu.add(d);
    const summary = d.querySelector(":scope > summary");
    const panel = d.querySelector(":scope > .menu");
    const authorEnd = d.classList.contains("wonk-menu--end");
    d.addEventListener("click", (e) => {
      const item = e.target.closest("button, a");
      if (item && panel && panel.contains(item)) d.open = false;
    });
    d.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !d.open) return;
      e.preventDefault();
      e.stopPropagation(); // Escape here closes the menu, not an enclosing dialog
      d.open = false;
      if (summary) summary.focus();
    });
    d.addEventListener("toggle", () => {
      if (!d.open || !panel || authorEnd) return;
      d.classList.remove("wonk-menu--end");
      if (panel.getBoundingClientRect().right > document.documentElement.clientWidth) {
        d.classList.add("wonk-menu--end");
      }
    });
  }

  // ---- tabs ----
  // Markup: .wonk-tabs > button.wonk-tab[data-panel="#id"]
  // Adds the ARIA tabs pattern: tablist/tab/tabpanel roles, ids where
  // missing, aria-controls/aria-labelledby, roving tabindex, and
  // ArrowLeft/ArrowRight (wrapping), Home, End with automatic
  // activation. On wiring, the tab with aria-selected="true" (else the
  // first) is selected and only its panel is visible. A tab whose
  // data-panel is missing or matches nothing is skipped with a warning.
  // A click or key that selects another tab fires a bubbling
  // wonk:tabchange on the tablist, detail { tab, panel }.
  let uid = 0;
  const ensureId = (el, prefix) => {
    if (el.id) return el.id;
    let id;
    do { id = `${prefix}-${++uid}`; } while (document.getElementById(id));
    el.id = id;
    return id;
  };
  const findPanel = (sel) => {
    if (!sel) return null;
    try { return document.querySelector(sel); } catch { return null; } // invalid selector: caller warns
  };
  function tabs(root) {
    if (root.dataset.wonkWired) return;
    root.dataset.wonkWired = "1";
    root.setAttribute("role", "tablist");
    const items = [];
    root.querySelectorAll(".wonk-tab").forEach((tab) => {
      const panel = findPanel(tab.dataset.panel);
      if (!panel) {
        console.warn(
          `wonk.tabs: skipped tab "${tab.textContent.trim()}": data-panel ${JSON.stringify(tab.dataset.panel ?? null)} does not match an element`
        );
        return;
      }
      tab.setAttribute("role", "tab");
      panel.setAttribute("role", "tabpanel");
      tab.setAttribute("aria-controls", ensureId(panel, "wonk-tabpanel"));
      panel.setAttribute("aria-labelledby", ensureId(tab, "wonk-tab"));
      items.push({ tab, panel });
    });
    if (!items.length) return;
    let current = null;
    const select = (chosen, focus = false) => {
      items.forEach(({ tab, panel }) => {
        const on = tab === chosen;
        tab.setAttribute("aria-selected", String(on));
        tab.tabIndex = on ? 0 : -1;
        panel.hidden = !on;
      });
      if (focus) chosen.focus();
      const changed = current !== null && chosen !== current;
      current = chosen;
      if (changed) {
        const { panel } = items.find(({ tab }) => tab === chosen);
        root.dispatchEvent(new CustomEvent("wonk:tabchange", { bubbles: true, detail: { tab: chosen, panel } }));
      }
    };
    items.forEach(({ tab }, i) => {
      tab.addEventListener("click", () => select(tab));
      tab.addEventListener("keydown", (e) => {
        const last = items.length - 1;
        const to =
          e.key === "ArrowRight" ? (i === last ? 0 : i + 1) :
          e.key === "ArrowLeft" ? (i === 0 ? last : i - 1) :
          e.key === "Home" ? 0 :
          e.key === "End" ? last : null;
        if (to === null) return;
        e.preventDefault();
        select(items[to].tab, true);
      });
    });
    const initial = items.find(({ tab }) => tab.getAttribute("aria-selected") === "true") || items[0];
    select(initial.tab);
  }

  // ---- disclosure: row toggles, foldAll, fold-all buttons, fold keys ----
  // Markup: button.wonk-row-toggle[aria-expanded][aria-controls="id"]
  // (the id names a tr.wonk-row-detail), [data-wonk-fold-all="open" |
  // "close"][data-target], and data-fold-key="..." on a <details> or a
  // row toggle. Document-level delegation, no per-element wiring:
  //  - a click on a row toggle flips its aria-expanded and the hidden
  //    attribute of the element(s) its aria-controls names. A missing
  //    target warns once per toggle and changes nothing.
  //  - wonk.foldAll(root, open, {nested = true}) sets every <details> in
  //    root (root included, .wonk-menu popups excluded) and every row
  //    toggle in root. nested: false sets only the outermost ones: those
  //    not inside another <details> or row detail within root. Returns
  //    how many changed.
  //  - a row toggle that changes (click, foldAll, a restored key) and a
  //    keyed <details> that toggles fire a bubbling wonk:fold on the
  //    element, detail { el, key (null when unkeyed), open }. A row
  //    toggle fires it at once; a <details> after its native toggle.
  //  - a fold-all button folds document.querySelector(data-target), or,
  //    with no data-target, its closest section, article, or
  //    [data-fold-scope]. No match warns and changes nothing.
  //  - wonk.foldState is a Map (memory only) of data-fold-key -> open.
  //    A keyed <details> is recorded on toggle (capture phase: toggle
  //    does not bubble), a keyed row toggle on click and by foldAll.
  //    Keyed elements inserted later (the body observer) and those in
  //    wonk.init(scope) get their remembered state back.
  const foldState = new Map();
  const warnedRows = new WeakSet();
  const FOLD_KEY_SEL = "details[data-fold-key], .wonk-row-toggle[data-fold-key]";

  const remember = (el, open) => {
    const key = el.getAttribute("data-fold-key");
    if (key !== null) foldState.set(key, open);
  };

  // the element(s) a row toggle controls, or null (warned once per
  // toggle) when aria-controls is empty or names a missing id
  function rowTargets(btn) {
    const ids = (btn.getAttribute("aria-controls") || "").split(/\s+/).filter(Boolean);
    const home = btn.getRootNode();
    const byId = (id) => (home.getElementById ? home.getElementById(id) : home.querySelector(`[id="${id.replace(/["\\]/g, "\\$&")}"]`));
    const targets = ids.map(byId);
    if (ids.length && targets.every(Boolean)) return targets;
    if (!warnedRows.has(btn)) {
      warnedRows.add(btn);
      console.warn(`wonk.rowToggle: aria-controls=${JSON.stringify(btn.getAttribute("aria-controls"))} on "${btn.textContent.trim()}" does not name an element; the toggle does nothing`);
    }
    return null;
  }

  const emitFold = (el, open) =>
    el.dispatchEvent(new CustomEvent("wonk:fold", { bubbles: true, detail: { el, key: el.getAttribute("data-fold-key"), open } }));

  // set one row toggle; returns true when anything changed
  function setRow(btn, open) {
    const targets = rowTargets(btn);
    if (!targets) return false;
    const changed = btn.getAttribute("aria-expanded") !== String(open) || targets.some((t) => t.hidden === open);
    btn.setAttribute("aria-expanded", String(open));
    targets.forEach((t) => { t.hidden = !open; });
    remember(btn, open);
    if (changed) emitFold(btn, open);
    return changed;
  }

  function setDetails(d, open) {
    remember(d, open);
    if (d.open === open) return false;
    d.open = open;
    return true;
  }

  function foldAll(root, open, { nested = true } = {}) {
    if (!root || typeof root.querySelectorAll !== "function") {
      throw new TypeError("wonk.foldAll(root, open): root must be an element or a document");
    }
    if (typeof open !== "boolean") {
      throw new TypeError("wonk.foldAll(root, open): open must be true or false");
    }
    if (typeof nested !== "boolean") {
      throw new TypeError("wonk.foldAll(root, open, {nested}): nested must be true or false");
    }
    // outermost: no <details> or row detail between el and root
    const outermost = (el) => {
      for (let p = el === root ? null : el.parentElement; p && p !== root; p = p.parentElement) {
        if (p.matches("details, .wonk-row-detail")) return false;
      }
      return true;
    };
    const pick = (el) => nested || outermost(el);
    const details = [...root.querySelectorAll("details")];
    if (root.matches && root.matches("details")) details.unshift(root);
    let changed = 0;
    details.forEach((d) => { if (!d.closest(".wonk-menu") && pick(d) && setDetails(d, open)) changed++; });
    root.querySelectorAll(".wonk-row-toggle").forEach((b) => { if (pick(b) && setRow(b, open)) changed++; });
    return changed;
  }

  // give keyed elements in scope (scope included) their remembered state
  function restoreFolds(scope) {
    if (!foldState.size) return;
    const els = [...scope.querySelectorAll(FOLD_KEY_SEL)];
    if (scope.matches && scope.matches(FOLD_KEY_SEL)) els.unshift(scope);
    els.forEach((el) => {
      const key = el.getAttribute("data-fold-key");
      if (!foldState.has(key)) return;
      const open = foldState.get(key);
      if (el.localName === "details") { if (el.open !== open) el.open = open; }
      else setRow(el, open);
    });
  }

  document.addEventListener("toggle", (e) => {
    const d = e.target;
    if (d.localName !== "details" || !d.hasAttribute("data-fold-key")) return;
    remember(d, d.open);
    emitFold(d, d.open);
  }, true);

  document.addEventListener("click", (e) => {
    if (!(e.target instanceof Element)) return;
    const row = e.target.closest(".wonk-row-toggle");
    if (row) {
      setRow(row, row.getAttribute("aria-expanded") !== "true");
      return;
    }
    const btn = e.target.closest("[data-wonk-fold-all]");
    if (!btn) return;
    const sel = btn.getAttribute("data-target");
    const target = sel ? document.querySelector(sel) : btn.closest("section, article, [data-fold-scope]");
    if (!target) {
      console.warn(sel
        ? `wonk.foldAll: data-target ${JSON.stringify(sel)} matches no element`
        : "wonk.foldAll: a [data-wonk-fold-all] button needs a data-target or an enclosing section, article, or [data-fold-scope]");
      return;
    }
    foldAll(target, btn.getAttribute("data-wonk-fold-all") === "open");
  });

  // ---- formatting: wonk.fmt ----
  // Every helper returns a string. null, undefined, "", NaN, and
  // +-Infinity are unknown and format as "—", never as 0. Numeric
  // strings are accepted. wonk.fmt.locale (default "en-US") applies to
  // every number; dates are always YYYY-MM-DD.
  //   num(n, {digits=0})                     1234.5 -> "1,235"
  //   compact(n, {digits})                   1234 -> "1.2K", 971100 -> "971K"
  //   money(n, {currency="USD", compact=false, digits=0})
  //     compact: true -> "$971K", "$1.2M", "$12M"
  //   compact without digits rounds the standard Intl way: at most 2
  //   significant digits, never fewer than the whole number (971K, not
  //   970K). digits fixes the maximum decimals instead.
  //   pct(ratio, {digits=0})                 0.123 -> "12%"
  //   duration(ms)                           200000 -> "3m 20s"
  //   date(value, {tz="UTC", time=false})    "2026-09-24 15:04 UTC" with time
  //   delta(change, {higherIsBetter=true, format="pct"|"num"|"money"|fn, digits, currency})
  //     -> {text, direction, sentiment, className}. The arrow carries the
  //     direction and the class carries the sentiment, so color is never
  //     the only signal. A change that formats as zero is flat.
  const UNKNOWN = "—";
  const toNumber = (v) => {
    if (v === null || v === undefined || v === "") return NaN;
    const n = typeof v === "number" ? v : Number(v);
    return Number.isFinite(n) ? n : NaN;
  };
  const numberFormat = (options) => new Intl.NumberFormat(fmt.locale, options);
  const fixed = (digits) => ({ minimumFractionDigits: digits, maximumFractionDigits: digits });
  // compact notation: no digits leaves Intl's compact rounding in place
  const compactDigits = (digits) => (digits === undefined ? {} : { minimumFractionDigits: 0, maximumFractionDigits: digits });
  const fmt = {
    locale: "en-US",
    num(n, { digits = 0 } = {}) {
      const v = toNumber(n);
      return Number.isNaN(v) ? UNKNOWN : numberFormat(fixed(digits)).format(v);
    },
    compact(n, { digits } = {}) {
      const v = toNumber(n);
      return Number.isNaN(v) ? UNKNOWN : numberFormat({ notation: "compact", ...compactDigits(digits) }).format(v);
    },
    money(n, { currency = "USD", compact = false, digits } = {}) {
      const v = toNumber(n);
      if (Number.isNaN(v)) return UNKNOWN;
      const options = compact
        ? { style: "currency", currency, notation: "compact", ...compactDigits(digits) }
        : { style: "currency", currency, ...fixed(digits ?? 0) };
      return numberFormat(options).format(v);
    },
    pct(ratio, { digits = 0 } = {}) {
      const v = toNumber(ratio);
      return Number.isNaN(v) ? UNKNOWN : numberFormat({ style: "percent", ...fixed(digits) }).format(v);
    },
    duration(ms) {
      const v = toNumber(ms);
      if (Number.isNaN(v)) return UNKNOWN;
      if (v < 0) return `-${fmt.duration(-v)}`;
      const whole = (n) => numberFormat(fixed(0)).format(n);
      if (v < 999.5) return `${whole(Math.round(v))} ms`;
      if (v < 59950) return `${numberFormat({ maximumFractionDigits: 1 }).format(v / 1000)} s`;
      const secs = Math.round(v / 1000);
      if (secs < 3600) return `${Math.floor(secs / 60)}m ${secs % 60}s`;
      const mins = Math.round(v / 60000);
      if (mins < 1440) return `${Math.floor(mins / 60)}h ${mins % 60}m`;
      const hours = Math.round(v / 3600000);
      return `${whole(Math.floor(hours / 24))}d ${hours % 24}h`;
    },
    date(value, { tz = "UTC", time = false } = {}) {
      if (value === null || value === undefined || value === "") return UNKNOWN;
      const d = value instanceof Date ? value : new Date(typeof value === "number" ? value : String(value));
      if (Number.isNaN(d.getTime())) return UNKNOWN;
      const parts = {};
      new Intl.DateTimeFormat("en-US", {
        timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "short",
      }).formatToParts(d).forEach((p) => { parts[p.type] = p.value; });
      const day = `${parts.year}-${parts.month}-${parts.day}`;
      if (!time) return day;
      const zone = tz === "UTC" ? "UTC" : parts.timeZoneName;
      return `${day} ${parts.hour}:${parts.minute} ${zone}`;
    },
    delta(change, { higherIsBetter = true, format = "pct", digits, currency } = {}) {
      const v = toNumber(change);
      if (Number.isNaN(v)) return { text: UNKNOWN, direction: "flat", sentiment: "neutral", className: "delta--neutral" };
      const opts = {};
      if (digits !== undefined) opts.digits = digits;
      if (currency !== undefined) opts.currency = currency;
      let render;
      if (typeof format === "function") render = (n) => String(format(n));
      else if (format === "pct" || format === "num" || format === "money") render = (n) => fmt[format](n, opts);
      else throw new TypeError(`wonk.fmt.delta: format must be "pct", "num", "money", or a function, got ${JSON.stringify(format)}`);
      const text = render(Math.abs(v));
      const direction = v === 0 || text === render(0) ? "flat" : v > 0 ? "up" : "down";
      if (direction === "flat") return { text: `— ${render(0)}`, direction, sentiment: "neutral", className: "delta--neutral" };
      const good = (direction === "up") === higherIsBetter;
      const sentiment = good ? "good" : "bad";
      return { text: `${direction === "up" ? "▲" : "▼"} ${text}`, direction, sentiment, className: `delta--${sentiment}` };
    },
  };

  // ---- theme + pair helpers ----
  // setTheme("dark" | "paper" | "light") -- "light" is an alias of paper
  // and applies data-theme="paper" (wonk-tokens.css also styles a
  // hand-written data-theme="light" as paper). setPair(name) takes one of
  // PAIRS. Both throw on an unknown name, and both dispatch
  // wonk:themechange on document with {detail: {theme, pair}}.
  // wonk.theme.init({key = "wonk-theme"}) applies the stored theme, else
  // paper when prefers-color-scheme is light, else dark, and returns it.
  // After init, every setTheme stores the choice under key. init itself
  // stores nothing, so an unchosen theme keeps following the OS.
  // [data-wonk-theme-toggle] buttons (wired by wonk.init) flip dark and
  // paper; each reads "Paper" in dark and "Dark" in paper, and
  // aria-pressed is true in paper.
  // The no-flash head snippet (README install, references/components.md)
  // applies a stored paper theme before the first paint.
  const PAIRS = ["metathesis", "glorpla", "demogorgon", "ancient", "flourish"];
  const THEMES = { dark: "dark", paper: "paper", light: "paper" };
  const TOGGLE_SEL = "[data-wonk-theme-toggle]";
  let themeKey = null;
  let paletteKey = "wonk-palette";
  let paletteEnabled = false;
  let paletteSeed = null;
  let paletteMemory = null;
  let generatedPalette = null;
  let paintedPaletteTheme = null;
  const paletteOriginal = new Map();
  const palettePickers = new WeakMap();

  function paletteRead() {
    if (paletteMemory) return paletteMemory;
    for (const storageName of ["sessionStorage", "localStorage"]) {
      try {
        const raw = window[storageName].getItem(paletteKey);
        if (!raw) continue;
        const value = JSON.parse(raw);
        if (value?.version !== 1 || ![...PAIRS, "dice"].includes(value.pair)
          || (value.pair === "dice" && (!Number.isInteger(value.seed) || value.seed < 0 || value.seed > 0xffffffff))) {
          console.warn(`wonk.palette: ignoring invalid saved palette in ${storageName}`);
          continue;
        }
        return value;
      } catch (error) {
        console.warn(`wonk.palette: cannot read ${storageName}; trying the next store`, error);
      }
    }
    return null;
  }

  function paletteSave(value) {
    paletteMemory = value;
    for (const storageName of ["localStorage", "sessionStorage"]) {
      try {
        window[storageName].setItem(paletteKey, JSON.stringify(value));
        if (storageName === "localStorage") {
          try { sessionStorage.removeItem(paletteKey); }
          catch (error) { console.warn("wonk.palette: could not clear the session copy", error); }
        }
        return storageName;
      } catch (error) {
        console.warn(`wonk.palette: cannot write ${storageName}; trying the next store`, error);
      }
    }
    console.warn("wonk.palette: storage unavailable; the choice lasts for this page only");
    return "memory";
  }

  function paletteRgb(hue, saturation, lightness) {
    const amplitude = saturation * Math.min(lightness, 1 - lightness);
    return [0, 8, 4].map((offset) => {
      const phase = (offset + hue / 30) % 12;
      return Math.round(255 * (lightness - amplitude * Math.max(-1, Math.min(phase - 3, 9 - phase, 1))));
    });
  }
  const paletteHex = (rgb) => `#${rgb.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
  function paletteLuminance(rgb) {
    const linear = rgb.map((channel) => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  }
  function paletteContrast(first, second) {
    const left = paletteLuminance(first);
    const right = paletteLuminance(second);
    return (Math.max(left, right) + 0.05) / (Math.min(left, right) + 0.05);
  }
  function paletteColor(hue, saturation, paper) {
    const backgrounds = paper ? [[236, 228, 212], [242, 236, 223], [247, 243, 233]] : [[15, 18, 20], [22, 25, 28], [28, 32, 36]];
    for (let step = 0; step <= 100; step++) {
      const lightness = paper ? 0.48 - step * 0.004 : 0.5 + step * 0.004;
      const rgb = paletteRgb(hue, saturation, lightness);
      if (backgrounds.every((background) => paletteContrast(rgb, background) >= 4.8)) return rgb;
    }
    throw new Error("wonk.palette: could not generate a readable accent");
  }
  function generatePalette(seed) {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new TypeError("wonk.palette.generate: seed must be an unsigned 32-bit integer");
    let state = seed || 0x9e3779b9;
    const random = () => {
      state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
      return (state >>> 0) / 0x100000000;
    };
    const hue = Math.floor(random() * 360);
    const secondHue = (hue + 105 + Math.floor(random() * 150)) % 360;
    const saturation = 0.55 + random() * 0.27;
    const chartPair = PAIRS[Math.floor(random() * PAIRS.length)];
    const build = (paper) => {
      const accent = paletteColor(hue, saturation, paper);
      const secondary = paletteColor(secondHue, saturation, paper);
      const ink = paletteContrast(accent, [15, 18, 20]) >= 4.5 ? "#0f1214" : "#ffffff";
      const tokens = {
        "--ak-a1": paletteHex(accent), "--ak-a1-text": paletteHex(accent), "--ak-a1-ink": ink,
        "--ak-a2": paletteHex(secondary), "--ak-a2-text": paletteHex(secondary),
        "--ak-wash": `rgba(${accent.join(", ")}, ${paper ? 0.1 : 0.08})`,
        "--ak-ok": paletteHex(paletteColor(135, 0.46, paper)),
        "--ak-warn": paletteHex(paletteColor(36, 0.82, paper)),
        "--ak-err": paletteHex(paletteColor(4, 0.75, paper)),
        "--ak-info": paletteHex(accent),
      };
      const probe = document.createElement("span");
      probe.hidden = true;
      probe.dataset.pair = chartPair;
      if (paper) probe.dataset.theme = "paper";
      document.documentElement.append(probe);
      try {
        const style = getComputedStyle(probe);
        for (let index = 1; index <= 6; index++) {
          const key = `--ak-chart-${index}`;
          const color = style.getPropertyValue(key).trim();
          if (!color) throw new Error("wonk.palette: load wonk-tokens.css before generating a palette");
          tokens[key] = color;
        }
      } finally { probe.remove(); }
      return Object.freeze(tokens);
    };
    return Object.freeze({ version: 1, seed, chartPair, dark: build(false), paper: build(true) });
  }
  function paintPalette() {
    if (!generatedPalette || currentPair() !== "dice") return;
    paintedPaletteTheme = currentTheme();
    const style = document.documentElement.style;
    for (const [key, value] of Object.entries(generatedPalette[currentTheme()])) {
      if (!paletteOriginal.has(key)) paletteOriginal.set(key, [style.getPropertyValue(key), style.getPropertyPriority(key)]);
      style.setProperty(key, value);
    }
  }
  function clearPalette() {
    const style = document.documentElement.style;
    for (const [key, [value, priority]] of paletteOriginal) {
      if (value) style.setProperty(key, value, priority);
      else style.removeProperty(key);
    }
    paletteOriginal.clear();
    paintedPaletteTheme = null;
  }
  function rollPalette({ seed } = {}) {
    if (seed === undefined) {
      const bytes = new Uint32Array(1);
      do { crypto.getRandomValues(bytes); } while (bytes[0] === paletteSeed);
      seed = bytes[0];
    }
    const next = generatePalette(seed);
    paletteEnabled = true;
    paletteSeed = seed;
    generatedPalette = next;
    document.documentElement.setAttribute("data-pair", "dice");
    paintPalette();
    const storage = paletteSave({ version: 1, pair: "dice", seed });
    emitTheme();
    return { ...next, storage };
  }
  function initPalette({ key = "wonk-palette" } = {}) {
    if (typeof key !== "string" || !key) throw new TypeError("wonk.palette.init: key must be a non-empty string");
    if (key !== paletteKey) paletteMemory = null;
    paletteKey = key;
    paletteEnabled = true;
    const saved = paletteRead();
    if (saved?.pair === "dice") {
      generatedPalette = generatePalette(saved.seed);
      paletteSeed = saved.seed;
      document.documentElement.setAttribute("data-pair", "dice");
      paintPalette();
    } else if (saved) {
      clearPalette();
      document.documentElement.setAttribute("data-pair", saved.pair);
    }
    emitTheme();
    return { pair: currentPair(), seed: currentPair() === "dice" ? paletteSeed : null };
  }
  function palettePicker(host) {
    if (!(host instanceof Element)) throw new TypeError("wonk.palette.mount: host element required");
    if (palettePickers.has(host)) return palettePickers.get(host);
    if (!paletteEnabled) initPalette();
    host.classList.add("wonk-palette");
    const label = document.createElement("label");
    label.textContent = "Palette";
    const select = document.createElement("select");
    select.className = "wonk-select";
    select.setAttribute("aria-label", "Color palette");
    for (const name of [...PAIRS, "dice"]) {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name === "dice" ? "Dice roll" : name;
      select.append(option);
    }
    label.append(select);
    const roll = document.createElement("button");
    roll.type = "button";
    roll.className = "wonk-palette-dice";
    roll.setAttribute("aria-label", "Roll a new color palette");
    roll.dataset.tip = "Roll a new color palette";
    const icon = document.createElement("span");
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = "\u2684";
    roll.append(icon);
    const status = document.createElement("output");
    status.className = "wonk-sr";
    status.setAttribute("aria-live", "polite");
    const sync = () => { select.value = currentPair(); };
    const reroll = () => {
      const result = rollPalette();
      status.textContent = `New palette ${result.seed.toString(16)}. ${result.storage === "memory" ? "Available for this page only." : result.storage === "sessionStorage" ? "Saved for this session." : "Saved on this device."}`;
    };
    const change = () => { if (select.value === "dice") reroll(); else { setPair(select.value); status.textContent = `${select.value} palette selected.`; } };
    select.addEventListener("change", change);
    roll.addEventListener("click", reroll);
    document.addEventListener("wonk:themechange", sync);
    host.append(label, roll, status);
    sync();
    const api = { destroy() {
      document.removeEventListener("wonk:themechange", sync);
      select.removeEventListener("change", change);
      roll.removeEventListener("click", reroll);
      label.remove(); roll.remove(); status.remove();
      palettePickers.delete(host);
    } };
    palettePickers.set(host, api);
    return api;
  }

  const currentTheme = () => {
    const t = document.documentElement.getAttribute("data-theme");
    return t === "paper" || t === "light" ? "paper" : "dark";
  };
  // no data-pair: :root carries the metathesis values
  const currentPair = () => document.documentElement.getAttribute("data-pair") || "metathesis";

  function paintToggle(btn) {
    const paper = currentTheme() === "paper";
    btn.textContent = paper ? "Dark" : "Paper";
    btn.setAttribute("aria-pressed", String(paper));
  }
  const emitTheme = () => {
    document.querySelectorAll(TOGGLE_SEL).forEach(paintToggle);
    document.dispatchEvent(new CustomEvent("wonk:themechange", { detail: { theme: currentTheme(), pair: currentPair() } }));
  };
  new MutationObserver(() => {
    if (currentPair() === "dice" && generatedPalette && paintedPaletteTheme !== currentTheme()) {
      paintPalette();
      emitTheme();
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  function applyTheme(theme) {
    if (theme === "paper") document.documentElement.setAttribute("data-theme", "paper");
    else document.documentElement.removeAttribute("data-theme");
    paintPalette();
    emitTheme();
  }

  function setTheme(name) {
    if (!Object.prototype.hasOwnProperty.call(THEMES, name)) {
      throw new TypeError(`wonk.setTheme: unknown theme ${JSON.stringify(name)}; use "dark", "paper", or "light" (an alias of paper)`);
    }
    const theme = THEMES[name];
    if (themeKey !== null) {
      // storage throws in some sandboxed iframes: the theme still
      // applies, the warning says it will not persist
      try {
        localStorage.setItem(themeKey, theme);
      } catch (err) {
        console.warn(`wonk.setTheme: localStorage is not writable, the theme will not survive a reload.`, err);
      }
    }
    applyTheme(theme);
  }

  function setPair(name) {
    if (name === "dice") return rollPalette(paletteSeed === null ? {} : { seed: paletteSeed });
    if (!PAIRS.includes(name)) {
      throw new TypeError(`wonk.setPair: unknown pair ${JSON.stringify(name)}; use one of ${PAIRS.join(", ")}`);
    }
    clearPalette();
    document.documentElement.setAttribute("data-pair", name);
    if (paletteEnabled) paletteSave({ version: 1, pair: name });
    emitTheme();
  }

  function initTheme({ key = "wonk-theme" } = {}) {
    if (typeof key !== "string" || !key) {
      throw new TypeError(`wonk.theme.init({key}): key must be a non-empty string, got ${JSON.stringify(key)}`);
    }
    themeKey = key;
    let stored = null;
    try {
      stored = localStorage.getItem(key);
    } catch (err) {
      console.warn(`wonk.theme.init: localStorage is not readable, using prefers-color-scheme.`, err);
    }
    const theme = Object.prototype.hasOwnProperty.call(THEMES, stored)
      ? THEMES[stored]
      : wonkMedia("(prefers-color-scheme: light)").matches ? "paper" : "dark";
    applyTheme(theme);
    return theme;
  }

  // [data-wonk-theme-toggle]: labeled for the current theme on wiring
  function themeToggle(btn) {
    if (WIRED.themeToggle.has(btn)) return;
    WIRED.themeToggle.add(btn);
    paintToggle(btn);
    btn.addEventListener("click", () => setTheme(currentTheme() === "paper" ? "dark" : "paper"));
  }

  // ---- responsive shell: drawer ----
  // Markup: button.wonk-drawer-btn[data-wonk-drawer][aria-controls=id]
  // in the .wonk-topbar, and aside.wonk-side#id. Below 800px the side is
  // an off-canvas panel (wonk.css). Closed there, it is inert, so a
  // keyboard or screen-reader user never lands on a link hidden off the
  // left edge. The button toggles it and keeps aria-expanded; a link
  // click inside it, Escape, and a click outside it close it (Escape
  // also returns focus to the button). Crossing the breakpoint resets
  // it to closed, and the side is never inert above 800px.
  const DRAWER_QUERY = "(max-width: 800px)";
  function drawer(btn) {
    if (WIRED.drawer.has(btn)) return;
    const id = btn.getAttribute("aria-controls");
    const side = id ? document.getElementById(id) : null;
    if (!side) {
      console.warn(`wonk.drawer: aria-controls=${JSON.stringify(id)} on the [data-wonk-drawer] button does not name an element; the drawer does nothing`);
      return;
    }
    WIRED.drawer.add(btn);
    const mq = wonkMedia(DRAWER_QUERY);
    const isOpen = () => side.classList.contains("is-open");
    const set = (open) => {
      side.classList.toggle("is-open", open);
      btn.setAttribute("aria-expanded", String(open));
      side.inert = mq.matches && !open;
    };
    const sync = () => set(mq.matches && isOpen());
    sync();
    btn.addEventListener("click", () => set(!isOpen()));
    side.addEventListener("click", (e) => {
      if (e.target instanceof Element && e.target.closest("a")) set(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !isOpen()) return;
      set(false);
      btn.focus();
    });
    document.addEventListener("click", (e) => {
      if (!mq.matches || !isOpen()) return;
      if (side.contains(e.target) || btn.contains(e.target)) return;
      set(false);
    });
    mq.addEventListener("change", sync);
  }

  // ---- hidden puzzle slot ----
  // Give any element [data-wonk-secret="<message>"]. Seven rapid clicks reveal it.
  // (aktunes idiom: there is always a reward for whoever bothers to look.)
  function secret(el) {
    if (WIRED.secret.has(el)) return;
    WIRED.secret.add(el);
    let clicks = 0, timer = null;
    el.addEventListener("click", () => {
      clicks++;
      clearTimeout(timer);
      timer = setTimeout(() => (clicks = 0), 800);
      if (clicks >= 7) {
        clicks = 0;
        toast(el.dataset.wonkSecret || "oh... interesting", "info", 6000);
      }
    });
  }

  // ---- auto-wire ----
  // Idempotent per element: safe to call again on the same subtree after
  // a render (already-wired elements are skipped, new ones get wired).
  function init(scope = document) {
    scope.querySelectorAll("[data-wonk-live]").forEach(live);
    scope.querySelectorAll("[data-wonk-glyph]").forEach(glyph);
    scope.querySelectorAll("[data-wonk-scatter]").forEach(scatter);
    scope.querySelectorAll("[data-wonk-vu]").forEach(vu);
    scope.querySelectorAll("[data-wonk-knob]").forEach(knob);
    scope.querySelectorAll("[data-wonk-scope]").forEach(scopeWidget);
    scope.querySelectorAll(".wonk-tabs").forEach(tabs);
    scope.querySelectorAll(".wonk-menu").forEach(menu);
    scope.querySelectorAll("[data-wonk-secret]").forEach(secret);
    scope.querySelectorAll(TOGGLE_SEL).forEach(themeToggle);
    scope.querySelectorAll("[data-wonk-palette]").forEach(palettePicker);
    scope.querySelectorAll("[data-wonk-palette-roll]").forEach((button) => {
      if (button.dataset.wonkPaletteWired) return;
      button.dataset.wonkPaletteWired = "true";
      button.addEventListener("click", () => rollPalette());
    });
    scope.querySelectorAll("[data-wonk-drawer]").forEach(drawer);
    restoreFolds(scope);
    focusTips(scope);
    reveal(scope);
  }
  const boot = () => { init(); watchInjected(); };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  window.wonk = {
    toast, live, glyph, glyphs: GLYPHS, tabs, menu, setPair, setTheme, init, reveal, spark, scatter,
    vu, knob, numberInput, scope: scopeWidget, glossary, tip, hint, foldAll, foldState, fmt,
    theme: { init: initTheme },
    palette: Object.freeze({ init: initPalette, roll: rollPalette, generate: generatePalette, mount: palettePicker, presets: Object.freeze([...PAIRS]) }),
    drawer, version: "0.6.1",
  };
})();
