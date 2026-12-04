/* ============================================================
   WONK v0.6.1 · wonk-field.js · a 3D field and a time strip, on a 2D canvas
   window.wonkField (frozen): field, time, legend, bands.

   No library. Needs wonk-tokens.css, wonk.css, wonk-field.css, and
   wonk.js (the field's default callout format is wonk.fmt.compact).
   Every colour is an --ak-* token read at draw time, so a field
   follows the theme, the pair, and a generated palette. Everything
   this file adds to the page is built with DOM APIs and textContent.
   Full contract and copy-paste examples: references/field.md.

     const field = wonkField.field(el, {
       label: "Events per hour by service",   // required: the aria-label
       cols: 24, rows: 8, max: 12000,         // max = the value at full height
       colLabel: (c) => `${c}:00`, rowLabel: (r) => names[r],
     });
     field.set({ value, band });              // rows * cols each; row 0 is the far row
     field.setMode("columns");                // "ridge" | "columns", live
     field.view({ rise: 0, yaw: 0, pitch: 90 });   // flat, seen from above
     const strip = wonkField.time(el2, { label, count, totals, valueText, onTime });
     field.destroy(); strip.destroy();
   ============================================================ */
(() => {
  "use strict";

  // one copy per page: a second copy would wire its listeners twice
  // (own property: an element with id="wonkField" also shows up on window)
  if (Object.hasOwn(window, "wonkField")) {
    console.warn("wonk-field.js is already loaded; this copy did nothing.");
    return;
  }

  // a DOM with no media queries (jsdom) expresses no preference: every
  // query reads as not matching, and its change listeners never fire
  const wonkMedia = (query) => typeof window.matchMedia === "function"
    ? window.matchMedia(query)
    : Object.freeze({ matches: false, media: query, addEventListener() {}, removeEventListener() {} });

  const RAD = Math.PI / 180;
  const BANDS = 6;
  const MODES = ["ridge", "columns"];

  // ---- field constants ----
  const HEIGHT = 9;        // world units of `max` at 100% height
  const VIEW_TAU = 140;    // ms, view glide
  const DATA_TAU = 120;    // ms, data glide
  const SUB = 4;           // ridge: curve steps per column
  const PICK_RADIUS = 18;  // px, ridge: how near a point the pointer must be
  const VIEW_KEYS = ["yaw", "pitch", "rise", "scale"];
  const LIMITS = { yaw: [-70, 70], pitch: [20, 90], rise: [0, 1], scale: [0.25, 1.5] };
  const PAD = { x: 58, narrow: 44, top: 30, bottom: 26 };
  const DRAG = { yaw: 0.35, pitch: 0.3 };   // degrees per px

  // ---- time strip constants ----
  const TIME_TAU = 110;    // ms, scrub glide
  const GRIP = 14;         // px, playhead grip and native thumb width (wonk-field.css)
  const STEP_MS = 700;     // reduced motion: one whole step per tick

  const FIELD_OPTIONS = [
    "label", "mode", "cols", "rows", "max", "rowDepth", "dim", "colLabel", "rowLabel",
    "colTicks", "rowTicks", "format", "peakLabel", "onPick", "onView",
  ];
  const TIME_OPTIONS = ["label", "count", "totals", "index", "speed", "valueText", "major", "minor", "onTime"];
  const LEGEND_OPTIONS = ["title", "labels"];

  const motion = wonkMedia("(prefers-reduced-motion: reduce)");

  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  // exponential approach: frame-rate independent, no overshoot
  const glide = (current, target, dtMs, tauMs) => current + (target - current) * (1 - Math.exp(-dtMs / tauMs));

  // ---- colour: any CSS colour -> rgba, OKLab mixing ----
  // the probe is made on first use, so the file loads where no canvas
  // exists (jsdom); a field drawn there throws at its first colour
  let probeCtx = null;
  const parsed = new Map();
  function parse(color) {
    let hit = parsed.get(color);
    if (hit) return hit;
    if (!probeCtx) {
      const probe = document.createElement("canvas");
      probe.width = probe.height = 1;
      probeCtx = probe.getContext("2d", { willReadFrequently: true });
      if (!probeCtx) throw new Error("wonkField: this page has no 2D canvas, so a field cannot draw");
    }
    // a canvas ignores a value it cannot parse and keeps the last one:
    // two different starting values expose that
    probeCtx.fillStyle = "white";
    probeCtx.fillStyle = color;
    const fromWhite = probeCtx.fillStyle;
    probeCtx.fillStyle = "black";
    probeCtx.fillStyle = color;
    if (probeCtx.fillStyle !== fromWhite) {
      throw new Error(`wonkField: ${JSON.stringify(color)} is not a CSS colour. Every colour comes from an --ak-* token: load wonk-tokens.css before wonk-field.js draws`);
    }
    probeCtx.clearRect(0, 0, 1, 1);
    probeCtx.fillRect(0, 0, 1, 1);
    const d = probeCtx.getImageData(0, 0, 1, 1).data;
    hit = [d[0], d[1], d[2], d[3] / 255];
    parsed.set(color, hit);
    return hit;
  }
  const toLinear = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const fromLinear = (c) => {
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return Math.round(clamp(v, 0, 1) * 255);
  };
  function toOklab([r, g, b]) {
    r = toLinear(r); g = toLinear(g); b = toLinear(b);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }
  function fromOklab([L, a, b]) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
      fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
      fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    ];
  }
  // mix two opaque CSS colours in OKLab; t = 0 gives a, t = 1 gives b
  function mix(a, b, t) {
    const A = toOklab(parse(a));
    const B = toOklab(parse(b));
    const [r, g, bl] = fromOklab([lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]);
    return `rgb(${r},${g},${bl})`;
  }
  const alpha = (color, a) => { const [r, g, b] = parse(color); return `rgba(${r},${g},${b},${a})`; };

  // ---- tokens: read from <html>, flattened onto the ground ----
  // Cached only while the theme observer runs (it clears the cache), so
  // a call with no live field, strip, or legend reads fresh values.
  let cache = null;
  let version = 0;
  let observer = null;
  const painters = new Set();   // the repaint of every live field, strip, and legend

  function tokens() {
    if (cache) return cache;
    const css = getComputedStyle(document.documentElement);
    const raw = (name) => css.getPropertyValue(name).trim();
    const ground = parse(raw("--ak-ground"));
    const flat = (name) => {
      const [r, g, b, a] = parse(raw(name));
      return `rgb(${Math.round(lerp(ground[0], r, a))},${Math.round(lerp(ground[1], g, a))},${Math.round(lerp(ground[2], b, a))})`;
    };
    const theme = document.documentElement.getAttribute("data-theme");
    const t = {
      version,
      paper: theme === "paper" || theme === "light",
      mono: raw("--ak-font-mono"),
      ground: flat("--ak-ground"), surface2: flat("--ak-surface-2"),
      ink: flat("--ak-ink"), ink2: flat("--ak-ink-2"), ink3: flat("--ak-ink-3"),
      hairline: flat("--ak-hairline"), hairlineStrong: flat("--ak-hairline-strong"),
      a1: flat("--ak-a1"), a1Text: flat("--ak-a1-text"),
      warn: flat("--ak-warn"), err: flat("--ak-err"),
    };
    if (observer) cache = t;
    return t;
  }
  function onThemeChange() {
    cache = null;
    parsed.clear();
    version++;
    painters.forEach((paint) => paint());
  }
  // theme, pair, and generated palette all land on <html>: data-theme,
  // data-pair, and inline --ak-* values in its style attribute
  function watchTheme(paint) {
    painters.add(paint);
    if (!observer) {
      cache = null;
      observer = new MutationObserver(onThemeChange);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-pair", "style"] });
      document.addEventListener("wonk:themechange", onThemeChange);
    }
    return () => {
      painters.delete(paint);
      if (painters.size || !observer) return;
      observer.disconnect();
      observer = null;
      cache = null;
      document.removeEventListener("wonk:themechange", onThemeChange);
    };
  }

  // band 0..5 -> colour: two quiet steps of a1, a1, then warn, then err.
  // err stays the hottest colour on screen.
  function bandColors(t) {
    return [
      mix(t.surface2, t.a1, 0.45), mix(t.surface2, t.a1, 0.72), t.a1,
      t.warn, mix(t.warn, t.err, 0.5), t.err,
    ];
  }

  // device-pixel sizing; returns the CSS size the drawing code works in
  function fit(canvas, ctx) {
    const dpr = Math.min(window.devicePixelRatio, 3);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const W = Math.round(w * dpr);
    const H = Math.round(h * dpr);
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  const inside = (poly, x, y) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };

  // ---- option checks ----
  const show = (v) => {
    if (typeof v === "string") return JSON.stringify(v);
    if (typeof v === "number" || typeof v === "boolean" || v === null || v === undefined) return String(v);
    return Array.isArray(v) ? "an array" : `a ${typeof v}`;
  };
  const isIndex = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
  const given = (options, key, fallback) => (options[key] === undefined ? fallback : options[key]);

  function checkTarget(where, el, options, known, example) {
    if (!(el instanceof Element)) throw new TypeError(`${where}: el must be an Element`);
    if (!options || typeof options !== "object") throw new TypeError(`${where}: options must be an object, e.g. ${example}`);
    for (const key of Object.keys(options)) {
      if (!known.includes(key)) throw new TypeError(`${where}: unknown option ${show(key)}; the options are ${known.join(", ")}`);
    }
  }
  function checkLabel(where, label, example) {
    if (typeof label !== "string" || !label.trim()) {
      throw new TypeError(`${where}: options.label is required, the aria-label, e.g. { label: ${JSON.stringify(example)} }`);
    }
  }
  function checkFunction(where, options, key, signature, required) {
    if (options[key] === undefined && !required) return;
    if (typeof options[key] !== "function") {
      throw new TypeError(`${where}: options.${key} ${required ? "is required and " : ""}must be a function ${signature}`);
    }
  }
  function checkTicks(where, key, ticks, n, axis) {
    if (!Array.isArray(ticks)) throw new TypeError(`${where}: options.${key} must be an array of ${axis} indexes`);
    ticks.forEach((tick) => {
      if (!isIndex(tick, n)) throw new RangeError(`${where}: options.${key} holds ${show(tick)}; each item must be a whole ${axis} index from 0 to ${n - 1}`);
    });
  }
  // remembers whether the host already had the class, so destroy()
  // removes only what this file added
  function claim(el, className) {
    const had = el.classList.contains(className);
    el.classList.add(className);
    return () => { if (!had) el.classList.remove(className); };
  }

  function fieldOptions(el, options) {
    const W = "wonkField.field";
    checkTarget(W, el, options, FIELD_OPTIONS, "{ label, cols, rows, max, colLabel, rowLabel }");
    checkLabel(W, options.label, "Events per hour by service. Height is volume, colour is error rate.");
    const o = {
      label: options.label,
      mode: given(options, "mode", "ridge"),
      cols: options.cols,
      rows: options.rows,
      max: options.max,
      rowDepth: given(options, "rowDepth", 1),
      dim: given(options, "dim", false),
      colLabel: options.colLabel,
      rowLabel: options.rowLabel,
      colTicks: given(options, "colTicks", []),
      rowTicks: given(options, "rowTicks", []),
      format: given(options, "format", (value) => window.wonk.fmt.compact(value)),
      peakLabel: given(options, "peakLabel", true),
      onPick: options.onPick,
      onView: options.onView,
    };
    if (!MODES.includes(o.mode)) throw new TypeError(`${W}: options.mode must be "ridge" or "columns", got ${show(o.mode)}`);
    for (const key of ["cols", "rows"]) {
      if (!Number.isInteger(o[key]) || o[key] < 1) throw new RangeError(`${W}: options.${key} is required and must be a whole number of 1 or more, got ${show(o[key])}`);
    }
    if (!Number.isFinite(o.max) || o.max <= 0) throw new RangeError(`${W}: options.max is required, the value drawn at full height, a finite number above 0; got ${show(o.max)}`);
    if (!Number.isFinite(o.rowDepth) || o.rowDepth <= 0) throw new RangeError(`${W}: options.rowDepth must be a finite number above 0, got ${show(o.rowDepth)}`);
    for (const key of ["dim", "peakLabel"]) {
      if (typeof o[key] !== "boolean") throw new TypeError(`${W}: options.${key} must be true or false, got ${show(o[key])}`);
    }
    checkFunction(W, o, "colLabel", "(col) => text", true);
    checkFunction(W, o, "rowLabel", "(row) => text", true);
    checkFunction(W, o, "format", "(value) => text", false);
    checkFunction(W, o, "onPick", "(cell | null, source) => ...", false);
    checkFunction(W, o, "onView", "(view) => ...", false);
    checkTicks(W, "colTicks", o.colTicks, o.cols, "column");
    checkTicks(W, "rowTicks", o.rowTicks, o.rows, "row");
    o.colTicks = [...o.colTicks];
    o.rowTicks = [...o.rowTicks];
    if (!window.wonk || !window.wonk.fmt || typeof window.wonk.fmt.compact !== "function") {
      throw new Error(`${W} needs wonk.js (wonk.fmt): load <script defer src="assets/wonk.js"></script> before wonk-field.js`);
    }
    return o;
  }

  // ============================================================
  // wonkField.field(el, options) -> controller
  // A grid of rows x cols. Height = the value, colour = a band 0..5.
  // Orthographic: equal values draw at equal heights anywhere on the
  // field. Row 0 is the far row. rise 0 = flat tiles seen from above,
  // rise 1 = raised.
  // ============================================================
  const fields = new WeakMap();   // el -> controller

  function field(el, options) {
    const W = "wonkField.field";
    const o = fieldOptions(el, options);
    const previous = fields.get(el);
    if (previous) previous.destroy();

    const { cols, rows, max, rowDepth } = o;
    const n = cols * rows;
    const width = cols;
    const depth = rows * rowDepth;
    let mode = o.mode;

    const release = claim(el, "wonk-field-plot");
    const canvas = make("canvas");
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", o.label);
    el.replaceChildren(canvas);
    const ctx = canvas.getContext("2d");

    const target = { yaw: -28, pitch: 38, rise: 1, scale: 1 };
    const shown = { ...target };
    let value = new Float64Array(n);
    let valueTo = value;
    let band = new Uint8Array(n);
    let ghost = null;
    let hasData = false;
    let cursor = null;
    let cursorSource = null;
    let selected = null;
    let peak = 0;
    let P = null;            // the projection of the last draw
    let pal = null;
    let polyHits = [];       // columns, or the flat tiles under ridges
    let pointHits = [];      // ridge points
    let raf = 0;
    let last = 0;
    let destroyed = false;

    function palette(t) {
      if (pal && pal.version === t.version) return pal;
      const shade = t.paper ? t.ink : t.ground;
      const top = bandColors(t);
      pal = { version: t.version, top, front: top.map((c) => mix(c, shade, 0.3)), side: top.map((c) => mix(c, shade, 0.52)) };
      return pal;
    }

    // fit the footprint, at full height, into the canvas for this view
    function project(w, h) {
      const sy = Math.sin(shown.yaw * RAD);
      const cy = Math.cos(shown.yaw * RAD);
      const sp = Math.sin(shown.pitch * RAD);
      const cp = Math.cos(shown.pitch * RAD);
      const tall = HEIGHT * shown.scale * shown.rise;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const x of [-width / 2, width / 2]) for (const z of [-depth / 2, depth / 2]) for (const y of [0, tall]) {
        const px = x * cy - z * sy;
        const py = (x * sy + z * cy) * sp - y * cp;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      const availW = Math.max(40, w - 2 * (w < 480 ? PAD.narrow : PAD.x));
      const availH = Math.max(40, h - PAD.top - PAD.bottom);
      const S = Math.min(availW / (x1 - x0), availH / (y1 - y0));
      P = { sy, cy, sp, cp, S, ox: w / 2 - (S * (x0 + x1)) / 2, oy: PAD.top + availH / 2 - (S * (y0 + y1)) / 2 };
    }
    const pt = (x, y, z) => [P.ox + P.S * (x * P.cy - z * P.sy), P.oy + P.S * ((x * P.sy + z * P.cy) * P.sp - y * P.cp)];
    const lift = (v) => (v / max) * HEIGHT * shown.scale * shown.rise;
    // under ridges, the flat tiles are what the reader sees below half rise
    const tilesLead = () => mode === "ridge" && shown.rise < 0.5;
    const fillPoly = (poly, color, seal) => {
      ctx.beginPath();
      ctx.moveTo(poly[0][0], poly[0][1]);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      if (seal) { ctx.strokeStyle = color; ctx.lineWidth = 0.6; ctx.stroke(); }
    };
    const strokePoly = (poly, color, lineWidth, close = true) => {
      ctx.beginPath();
      ctx.moveTo(poly[0][0], poly[0][1]);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
      if (close) ctx.closePath();
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    };
    const cell = (r, c) => {
      const gx = 0.07;
      const gz = Math.min(0.07, rowDepth * 0.12);
      const x0 = c - width / 2 + gx;
      const z0 = r * rowDepth - depth / 2 + gz;
      return { x0, x1: x0 + 1 - 2 * gx, z0, z1: z0 + rowDepth - 2 * gz };
    };

    // painter order, row-major from the far row: exact for a grid at |yaw| < 90
    function drawColumns(t, tilesOnly) {
      const right = P.sy > 0;
      for (let r = 0; r < rows; r++) {
        for (let k = 0; k < cols; k++) {
          const c = right ? k : cols - 1 - k;
          const i = r * cols + c;
          const b = band[i];
          const h = tilesOnly ? 0 : lift(value[i]);
          const { x0, x1, z0, z1 } = cell(r, c);
          const top = [pt(x0, h, z0), pt(x1, h, z0), pt(x1, h, z1), pt(x0, h, z1)];
          const polys = [top];
          if (h * P.S * P.cp > 0.75) {
            const front = [top[3], top[2], pt(x1, 0, z1), pt(x0, 0, z1)];
            const side = right ? [top[1], top[2], pt(x1, 0, z1), pt(x1, 0, z0)] : [top[0], top[3], pt(x0, 0, z1), pt(x0, 0, z0)];
            fillPoly(side, pal.side[b], true);
            fillPoly(front, pal.front[b], true);
            polys.push(front, side);
          }
          fillPoly(top, pal.top[b], true);
          if (ghost && !tilesOnly) {
            const g = lift(ghost[i]);
            if (Math.abs(g - h) * P.S * P.cp > 2) {
              if (g > h) strokePoly([pt(x0, g, z0), pt(x1, g, z0), pt(x1, g, z1), pt(x0, g, z1)], t.ink2, 1);
              else strokePoly(right ? [pt(x0, g, z1), pt(x1, g, z1), pt(x1, g, z0)] : [pt(x1, g, z1), pt(x0, g, z1), pt(x0, g, z0)], t.ground, 1.5, false);
            }
          }
          polyHits.push({ row: r, col: c, polys });
        }
      }
    }

    // Catmull-Rom through the column centres of one row, never below 0
    function curve(r, p) {
      const q = clamp(p, 0, cols - 1);
      const i = Math.min(cols - 2, Math.floor(q));
      const f = q - i;
      const at = (c) => value[r * cols + clamp(c, 0, cols - 1)];
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      return Math.max(0, 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f));
    }
    function drawRidges(t) {
      const steps = cols * SUB;
      for (let r = 0; r < rows; r++) {
        const z = (r + 0.5) * rowDepth - depth / 2;
        const line = [];
        for (let k = 0; k <= steps; k++) {
          const u = k / SUB;
          line.push(pt(u - width / 2, lift(curve(r, u - 0.5)), z));
        }
        const left = pt(-width / 2, 0, z);
        const rightEnd = pt(width / 2, 0, z);
        const isSelected = selected === r;
        fillPoly([left, ...line, rightEnd], t.ground, false);
        if (isSelected) fillPoly([left, ...line, rightEnd], alpha(t.a1, 0.24), false);
        else if (!o.dim) fillPoly([left, ...line, rightEnd], alpha(t.a1, 0.08), false);
        if (!o.dim || isSelected) strokePoly([left, rightEnd], isSelected ? t.ink : t.hairline, 1, false);
        ctx.lineJoin = "round";
        ctx.lineWidth = isSelected ? 2.5 : o.dim ? 1 : 1.6;
        let start = 0;
        const bandAt = (k) => band[r * cols + Math.min(cols - 1, Math.floor(k / SUB))];
        for (let k = 1; k <= steps; k++) {
          if (k < steps && bandAt(k) === bandAt(start)) continue;
          ctx.beginPath();
          ctx.moveTo(line[start][0], line[start][1]);
          for (let j = start + 1; j <= k; j++) ctx.lineTo(line[j][0], line[j][1]);
          ctx.strokeStyle = pal.top[bandAt(start)];
          ctx.stroke();
          start = k;
        }
        for (let c = 0; c < cols; c++) {
          const [x, y] = pt(c + 0.5 - width / 2, lift(value[r * cols + c]), z);
          pointHits.push({ row: r, col: c, x, y });
        }
      }
    }

    function haloText(t, text, x, y, color) {
      ctx.lineJoin = "round";
      ctx.strokeStyle = t.ground;
      ctx.lineWidth = 3;
      ctx.strokeText(text, x, y);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    }
    function drawLabels(t) {
      ctx.font = `10px ${t.mono}`;
      ctx.textBaseline = "top";
      ctx.textAlign = "center";
      for (const c of o.colTicks) {
        const [x, y] = pt(c + 0.5 - width / 2, 0, depth / 2);
        haloText(t, String(o.colLabel(c)), x, y + 8, t.ink3);
      }
      const left = P.sy <= 0;
      ctx.textBaseline = "middle";
      ctx.textAlign = left ? "right" : "left";
      // skip row labels that would sit closer than one text line apart
      const at = (r) => pt(left ? -width / 2 : width / 2, 0, (r + 0.5) * rowDepth - depth / 2);
      const gap = o.rowTicks.length > 1 ? Math.abs(at(o.rowTicks[1])[1] - at(o.rowTicks[0])[1]) : 12;
      const stride = Math.max(1, Math.ceil(12 / Math.max(gap, 0.5)));
      for (let k = 0; k < o.rowTicks.length; k += stride) {
        const r = o.rowTicks[k];
        const [x, y] = at(r);
        haloText(t, String(o.rowLabel(r)), x + (left ? -8 : 8), y, selected === r ? t.ink : t.ink3);
      }
    }
    function topOf(r, c) {
      const { x0, x1, z0, z1 } = cell(r, c);
      return pt((x0 + x1) / 2, lift(value[r * cols + c]), (z0 + z1) / 2);
    }
    function callout(t, r, c, strong) {
      const [x, y] = topOf(r, c);
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.font = `${strong ? 500 : 400} 11px ${t.mono}`;
      haloText(t, `${o.rowLabel(r)} ${o.colLabel(c)}`, x, y - 17, strong ? t.ink : t.ink2);
      ctx.font = `10px ${t.mono}`;
      haloText(t, String(o.format(valueTo[r * cols + c])), x, y - 5, t.ink3);
    }
    function drawCursor(t) {
      const { row, col } = cursor;
      const { x0, x1, z0, z1 } = cell(row, col);
      if (mode === "columns" || tilesLead()) {
        const h = mode === "columns" ? lift(value[row * cols + col]) : 0;
        strokePoly([pt(x0, h, z0), pt(x1, h, z0), pt(x1, h, z1), pt(x0, h, z1)], t.ink, 1.75);
        return;
      }
      const zc = (z0 + z1) / 2;
      const xc = (x0 + x1) / 2;
      const tip = pt(xc, lift(value[row * cols + col]), zc);
      strokePoly([pt(xc, 0, zc), tip], t.ink, 1.25, false);
      ctx.beginPath();
      ctx.arc(tip[0], tip[1], 3, 0, Math.PI * 2);
      ctx.fillStyle = t.ink;
      ctx.fill();
    }

    // false when the canvas has no size: nothing was drawn or projected
    function draw() {
      const { w, h } = fit(canvas, ctx);
      if (!w || !h) return false;
      const t = tokens();
      palette(t);
      project(w, h);
      polyHits = [];
      pointHits = [];
      ctx.clearRect(0, 0, w, h);
      if (mode === "columns") drawColumns(t, false);
      else {
        if (shown.rise < 0.995) { ctx.globalAlpha = 1 - shown.rise; drawColumns(t, true); }
        if (shown.rise > 0) { ctx.globalAlpha = Math.min(1, shown.rise * 1.4); drawRidges(t); }
        ctx.globalAlpha = 1;
      }
      drawLabels(t);
      const peakRow = Math.floor(peak / cols);
      const peakCol = peak % cols;
      const cursorIsPeak = cursor && cursor.row === peakRow && cursor.col === peakCol;
      if (o.peakLabel && hasData && shown.rise > 0.6 && !cursorIsPeak) {
        ctx.globalAlpha = (shown.rise - 0.6) / 0.4;
        callout(t, peakRow, peakCol, false);
        ctx.globalAlpha = 1;
      }
      if (cursor) { drawCursor(t); callout(t, cursor.row, cursor.col, true); }
      return true;
    }
    const redraw = () => { if (!raf) draw(); };

    function tick(now) {
      raf = 0;
      const dt = clamp(now - last, 0, 64);   // a frame's timestamp can precede the call that asked for it
      last = now;
      let moving = false;
      for (const key of VIEW_KEYS) {
        shown[key] = glide(shown[key], target[key], dt, VIEW_TAU);
        if (Math.abs(shown[key] - target[key]) < 0.002) shown[key] = target[key];
        else moving = true;
      }
      if (value !== valueTo) {
        let far = 0;
        for (let i = 0; i < n; i++) {
          value[i] = glide(value[i], valueTo[i], dt, DATA_TAU);
          far = Math.max(far, Math.abs(value[i] - valueTo[i]));
        }
        if (far < max * 0.0015) value = valueTo;
        else moving = true;
      }
      draw();
      if (moving) raf = requestAnimationFrame(tick);
    }
    // draw now when nothing is left to glide, else keep the glide loop
    // running. Reduced motion and a hidden canvas apply every change at once.
    function refresh() {
      if (motion.matches || !canvas.clientWidth) {
        Object.assign(shown, target);
        value = valueTo;
      }
      if (value === valueTo && VIEW_KEYS.every((key) => shown[key] === target[key])) {
        cancelAnimationFrame(raf);
        raf = 0;
        draw();
        return;
      }
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    }

    function alive(method) {
      if (destroyed) throw new Error(`${W}: ${method}() after destroy(); call wonkField.field(el, ...) again`);
    }
    function checkSeries(name, list, ok, rule) {
      if (!list || typeof list !== "object" || list.length !== n) {
        throw new RangeError(`${W}: set() ${name} must hold ${n} items (rows * cols, index = row * cols + col)`);
      }
      for (let i = 0; i < n; i++) {
        if (!ok(list[i])) throw new RangeError(`${W}: set() ${name}[${i}] is ${show(list[i])}; each item must be ${rule}`);
      }
    }
    const isAmount = (v) => Number.isFinite(v) && v >= 0;
    function set(data, setOptions) {
      alive("set");
      if (!data || typeof data !== "object") throw new TypeError(`${W}: set() takes { value, band, ghost? }`);
      const animate = given(setOptions || {}, "animate", false);
      if (typeof animate !== "boolean") throw new TypeError(`${W}: set() animate must be true or false, got ${show(animate)}`);
      checkSeries("value", data.value, isAmount, "a finite number of 0 or more");
      checkSeries("band", data.band, (b) => isIndex(b, BANDS), `a whole band from 0 to ${BANDS - 1}`);
      const withGhost = data.ghost !== undefined && data.ghost !== null;
      if (withGhost) checkSeries("ghost", data.ghost, isAmount, "a finite number of 0 or more");
      const from = value === valueTo ? Float64Array.from(value) : value;
      valueTo = Float64Array.from(data.value);
      band = Uint8Array.from(data.band);
      ghost = withGhost ? Float64Array.from(data.ghost) : null;
      peak = 0;
      for (let i = 1; i < n; i++) if (valueTo[i] > valueTo[peak]) peak = i;
      value = animate ? from : valueTo;
      hasData = true;
      refresh();
    }
    function view(next, viewOptions) {
      alive("view");
      if (!next || typeof next !== "object") throw new TypeError(`${W}: view() takes { yaw, pitch, rise, scale }, any subset`);
      const immediate = given(viewOptions || {}, "immediate", false);
      if (typeof immediate !== "boolean") throw new TypeError(`${W}: view() immediate must be true or false, got ${show(immediate)}`);
      for (const key of Object.keys(next)) {
        if (!VIEW_KEYS.includes(key)) throw new TypeError(`${W}: view() has no key ${show(key)}; the keys are ${VIEW_KEYS.join(", ")}`);
        if (!Number.isFinite(next[key])) throw new TypeError(`${W}: view() ${key} must be a finite number, got ${show(next[key])}`);
      }
      for (const key of Object.keys(next)) target[key] = clamp(next[key], LIMITS[key][0], LIMITS[key][1]);
      if (immediate) Object.assign(shown, target);
      refresh();
    }
    function setMode(next) {
      alive("setMode");
      if (!MODES.includes(next)) throw new TypeError(`${W}: setMode() takes "ridge" or "columns", got ${show(next)}`);
      if (next === mode) return;
      mode = next;
      redraw();
    }
    function setCursor(next, source) {
      const same = (!next && !cursor) || (next && cursor && next.row === cursor.row && next.col === cursor.col);
      if (same) return;
      cursor = next ? { row: clamp(next.row, 0, rows - 1), col: clamp(next.col, 0, cols - 1) } : null;
      cursorSource = next ? source : null;
      if (o.onPick) o.onPick(cursor ? { ...cursor } : null, source);
      redraw();
    }
    // reads the hit list of the last draw
    function pickAt(x, y) {
      if (mode === "columns" || tilesLead()) {
        for (let i = polyHits.length - 1; i >= 0; i--) {
          if (polyHits[i].polys.some((poly) => inside(poly, x, y))) return { row: polyHits[i].row, col: polyHits[i].col };
        }
        return null;
      }
      let best = null;
      let bestD = PICK_RADIUS * PICK_RADIUS;
      for (const hit of pointHits) {
        const d = (hit.x - x) ** 2 + (hit.y - y) ** 2;
        if (d < bestD) { bestD = d; best = hit; }
      }
      return best ? { row: best.row, col: best.col } : null;
    }
    function checkCell(method, row, col) {
      if (!isIndex(row, rows)) throw new RangeError(`${W}: ${method}() row must be a whole number from 0 to ${rows - 1}, got ${show(row)}`);
      if (!isIndex(col, cols)) throw new RangeError(`${W}: ${method}() col must be a whole number from 0 to ${cols - 1}, got ${show(col)}`);
    }

    // ---- pointer: drag orbits (raised only), move reads a cell ----
    let drag = null;
    const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const onDown = (e) => {
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, moved: false };
    };
    const onMove = (e) => {
      if (!drag) { setCursor(pickAt(...local(e)), "pointer"); return; }
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      drag.moved = true;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (target.rise < 1) return;
      view({ yaw: target.yaw + dx * DRAG.yaw, pitch: target.pitch + dy * DRAG.pitch }, { immediate: true });
      if (o.onView) o.onView({ ...target });
    };
    const onUp = (e) => {
      if (!drag) return;
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      const moved = drag.moved;
      drag = null;
      if (!moved) setCursor(pickAt(...local(e)), "pointer");
    };
    const onLeave = () => { if (!drag && cursorSource === "pointer") setCursor(null, "pointer"); };
    // ---- keys: arrows, Home, End read cells; Escape clears ----
    const onKey = (e) => {
      const start = cursor || { row: Math.floor(peak / cols), col: peak % cols };
      const next = {
        ArrowLeft: { row: start.row, col: start.col - 1 }, ArrowRight: { row: start.row, col: start.col + 1 },
        ArrowUp: { row: start.row - 1, col: start.col }, ArrowDown: { row: start.row + 1, col: start.col },
        Home: { row: start.row, col: 0 }, End: { row: start.row, col: cols - 1 },
      }[e.key];
      if (e.key === "Escape" && cursor) { setCursor(null, "keyboard"); return; }
      if (!next) return;
      e.preventDefault();
      setCursor(cursor ? next : start, "keyboard");
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("keydown", onKey);
    const resizeObserver = new ResizeObserver(redraw);
    resizeObserver.observe(canvas);
    const unwatch = watchTheme(redraw);

    const controller = Object.freeze({
      canvas,
      set,
      view,
      setMode,
      get mode() { return mode; },
      cursor(next) {
        alive("cursor");
        if (next !== null) {
          if (!next || typeof next !== "object") throw new TypeError(`${W}: cursor() takes { row, col } or null`);
          checkCell("cursor", next.row, next.col);
        }
        setCursor(next, "api");
      },
      select(row) {
        alive("select");
        if (row !== null && !isIndex(row, rows)) throw new RangeError(`${W}: select() takes null or a whole row from 0 to ${rows - 1}, got ${show(row)}`);
        selected = row;
        redraw();
      },
      pick(x, y) {
        alive("pick");
        if (!Number.isFinite(x) || !Number.isFinite(y)) throw new TypeError(`${W}: pick() takes finite canvas x and y in CSS px, got ${show(x)}, ${show(y)}`);
        draw();
        return pickAt(x, y);
      },
      cellPoint(row, col) {
        alive("cellPoint");
        checkCell("cellPoint", row, col);
        if (!draw()) throw new Error(`${W}: cellPoint() needs a field with a size; its canvas is 0px wide or tall`);
        return topOf(row, col);
      },
      get state() {
        return {
          mode,
          target: { ...target },
          shown: { ...shown },
          cursor: cursor && { ...cursor },
          selected,
          peak: hasData ? { row: Math.floor(peak / cols), col: peak % cols } : null,
        };
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        cancelAnimationFrame(raf);
        raf = 0;
        unwatch();
        resizeObserver.disconnect();
        canvas.removeEventListener("pointerdown", onDown);
        canvas.removeEventListener("pointermove", onMove);
        canvas.removeEventListener("pointerup", onUp);
        canvas.removeEventListener("pointercancel", onUp);
        canvas.removeEventListener("pointerleave", onLeave);
        canvas.removeEventListener("keydown", onKey);
        if (fields.get(el) === controller) fields.delete(el);
        el.replaceChildren();
        release();
      },
    });
    fields.set(el, controller);
    return controller;
  }

  // ============================================================
  // wonkField.time(el, options) -> controller
  // A native range input (keyboard, screen reader, touch) under a
  // scope-style trace of the totals. The strip draws its own playhead;
  // the native thumb is invisible and as wide as the playhead grip, so
  // both sit at the same x. t is a fractional step. Scrubbing glides t
  // to a whole step, so a view at rest shows one real step.
  // ============================================================
  const strips = new WeakMap();   // el -> controller

  function timeOptions(el, options) {
    const W = "wonkField.time";
    checkTarget(W, el, options, TIME_OPTIONS, "{ label, count, totals, valueText, onTime }");
    checkLabel(W, options.label, "Day shown, from the last 60 days");
    const { count } = options;
    if (!Number.isInteger(count) || count < 2) throw new RangeError(`${W}: options.count is required, the number of steps, a whole number of 2 or more; got ${show(count)}`);
    if (!Array.isArray(options.totals) && !ArrayBuffer.isView(options.totals)) throw new TypeError(`${W}: options.totals is required, an array of ${count} numbers for the trace`);
    if (options.totals.length !== count) throw new RangeError(`${W}: options.totals must hold one number per step (${count}), got ${options.totals.length}`);
    const totals = Float64Array.from(options.totals);
    options.totals.forEach((v, i) => {
      if (!Number.isFinite(v) || v < 0) throw new RangeError(`${W}: options.totals[${i}] is ${show(v)}; each item must be a finite number of 0 or more`);
    });
    const index = given(options, "index", count - 1);
    if (!isIndex(index, count)) throw new RangeError(`${W}: options.index must be a whole step from 0 to ${count - 1}, got ${show(index)}`);
    const speed = given(options, "speed", 4);
    checkSpeed(speed);
    checkFunction(W, options, "valueText", "(index) => text, the aria-valuetext", true);
    checkFunction(W, options, "onTime", "(t, { index, settled }) => ...", false);
    const major = given(options, "major", []);
    if (!Array.isArray(major)) throw new TypeError(`${W}: options.major must be an array of { index, text }`);
    major.forEach((m) => {
      if (!m || typeof m !== "object" || !isIndex(m.index, count)) throw new RangeError(`${W}: options.major items must be { index, text } with a whole index from 0 to ${count - 1}`);
      if (typeof m.text !== "string") throw new TypeError(`${W}: options.major[].text must be a string, got ${show(m.text)}`);
    });
    const minor = given(options, "minor", []);
    checkTicks(W, "minor", minor, count, "step");
    return {
      label: options.label, count, totals, index, speed,
      valueText: options.valueText, onTime: options.onTime,
      major: major.map((m) => ({ index: m.index, text: m.text })), minor: [...minor],
    };
  }
  function checkSpeed(v) {
    if (!Number.isFinite(v) || v <= 0) throw new RangeError(`wonkField.time: speed must be a finite number above 0, in steps per second; got ${show(v)}`);
  }

  function time(el, options) {
    const W = "wonkField.time";
    const o = timeOptions(el, options);
    const previous = strips.get(el);
    if (previous) previous.destroy();

    const { count, totals } = o;
    const end = count - 1;
    let peak = 0;
    for (const v of totals) if (v > peak) peak = v;

    const release = claim(el, "wonk-time");
    const playButton = make("button", "wonk-btn wonk-time-play", "Play");
    playButton.type = "button";
    playButton.setAttribute("aria-pressed", "false");
    const strip = make("div", "wonk-time-strip");
    const canvas = make("canvas");
    canvas.setAttribute("aria-hidden", "true");
    const range = make("input", "wonk-time-range");
    range.type = "range";
    range.min = "0";
    range.max = String(end);
    range.step = "1";
    range.setAttribute("aria-label", o.label);
    strip.append(canvas, range);
    el.replaceChildren(playButton, strip);
    const ctx = canvas.getContext("2d");

    let index = o.index;   // the whole step the strip rests on, or glides to
    let t = index;
    let playing = false;
    let speed = o.speed;
    let raf = 0;
    let timer = 0;
    let last = 0;
    let destroyed = false;

    function draw() {
      const { w, h } = fit(canvas, ctx);
      if (!w || !h) return;
      const tk = tokens();
      const top = 6;
      const bottom = h - 16;
      const x = (i) => GRIP / 2 + (i / end) * (w - GRIP);
      const y = (v) => bottom - (peak ? v / peak : 0) * (bottom - top - 2);
      ctx.clearRect(0, 0, w, h);
      ctx.font = `10px ${tk.mono}`;
      ctx.textBaseline = "top";
      ctx.textAlign = "center";
      ctx.lineWidth = 1;
      const rule = (i, color) => {
        const gx = Math.round(x(i)) + 0.5;
        ctx.strokeStyle = color;
        ctx.beginPath(); ctx.moveTo(gx, top); ctx.lineTo(gx, bottom); ctx.stroke();
        return gx;
      };
      for (const i of o.minor) rule(i, tk.hairline);
      for (const m of o.major) {
        const gx = rule(m.index, tk.hairlineStrong);
        if (!m.text) continue;
        // keep the text inside the strip at both ends
        const half = ctx.measureText(m.text).width / 2;
        ctx.fillStyle = tk.ink3;
        ctx.fillText(m.text, clamp(gx, half, Math.max(half, w - half)), bottom + 4);
      }
      const trace = () => {
        ctx.beginPath();
        for (let i = 0; i < count; i++) { if (i) ctx.lineTo(x(i), y(totals[i])); else ctx.moveTo(x(i), y(totals[i])); }
      };
      // the steps already passed, filled
      const px = x(t);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, px, h); ctx.clip();
      trace();
      ctx.lineTo(x(end), bottom); ctx.lineTo(x(0), bottom); ctx.closePath();
      ctx.fillStyle = alpha(tk.a1, 0.2);
      ctx.fill();
      ctx.restore();
      ctx.lineJoin = "round";
      ctx.strokeStyle = tk.a1Text;
      ctx.lineWidth = 1.5;
      trace();
      ctx.stroke();
      ctx.strokeStyle = tk.hairlineStrong;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, bottom + 0.5); ctx.lineTo(w, bottom + 0.5); ctx.stroke();
      // playhead: a hairline with a console grip
      const lx = Math.round(px) + 0.5;
      ctx.strokeStyle = tk.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, bottom); ctx.stroke();
      ctx.fillStyle = tk.surface2;
      ctx.strokeStyle = tk.ink2;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.rect(lx - GRIP / 2, bottom - 9, GRIP - 1, 18); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = tk.a1Text;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(lx - 4, bottom); ctx.lineTo(lx + 3, bottom); ctx.stroke();
    }

    function publish() {
      const at = Math.round(t);
      range.value = String(at);
      range.setAttribute("aria-valuetext", String(o.valueText(at)));
      draw();
      if (o.onTime) o.onTime(t, { index: at, settled: !playing && t === index });
    }
    function stopLoops() {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      raf = 0;
      timer = 0;
    }
    function glideTick(now) {
      raf = 0;
      t = glide(t, index, Math.max(0, now - last), TIME_TAU);
      last = now;
      if (Math.abs(t - index) < 0.004) t = index;
      else raf = requestAnimationFrame(glideTick);
      publish();
    }
    function goTo(next) {
      index = next;
      if (motion.matches || !canvas.clientWidth) { stopLoops(); t = index; publish(); return; }
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(glideTick); }
    }
    function setPlaying(next) {
      playing = next;
      playButton.textContent = next ? "Pause" : "Play";
      playButton.setAttribute("aria-pressed", String(next));
    }
    function alive(method) {
      if (destroyed) throw new Error(`${W}: ${method} after destroy(); call wonkField.time(el, ...) again`);
    }
    function pause() {
      alive("pause()");
      if (!playing) return;
      stopLoops();
      setPlaying(false);
      goTo(Math.round(t));
      publish();
    }
    function playTick(now) {
      raf = 0;
      t = Math.min(end, t + (Math.max(0, now - last) / 1000) * speed);
      last = now;
      if (t >= end) { index = end; t = end; setPlaying(false); publish(); return; }
      publish();
      raf = requestAnimationFrame(playTick);
    }
    function stepTick() {
      timer = 0;
      t = Math.min(end, Math.round(t) + 1);
      index = t;
      if (t >= end) { setPlaying(false); publish(); return; }
      publish();
      timer = setTimeout(stepTick, STEP_MS);
    }
    function play() {
      alive("play()");
      if (playing) return;
      stopLoops();
      if (t >= end) { t = 0; index = 0; }
      setPlaying(true);
      publish();
      if (motion.matches) timer = setTimeout(stepTick, STEP_MS);
      else { last = performance.now(); raf = requestAnimationFrame(playTick); }
    }

    const onRange = () => {
      if (playing) { stopLoops(); setPlaying(false); }
      goTo(Number(range.value));
    };
    const onPlay = () => (playing ? pause() : play());
    range.addEventListener("input", onRange);
    playButton.addEventListener("click", onPlay);
    const resizeObserver = new ResizeObserver(draw);
    resizeObserver.observe(canvas);
    const unwatch = watchTheme(draw);

    const controller = Object.freeze({
      range,
      playButton,
      get index() { return index; },
      get t() { return t; },
      get playing() { return playing; },
      get speed() { return speed; },
      set speed(v) {
        alive("speed");
        checkSpeed(v);
        speed = v;
      },
      set(next) {
        alive("set()");
        if (!isIndex(next, count)) throw new RangeError(`${W}: set() takes a whole step from 0 to ${end}, got ${show(next)}`);
        if (playing) { stopLoops(); setPlaying(false); }
        goTo(next);
      },
      play,
      pause,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        stopLoops();
        playing = false;
        unwatch();
        resizeObserver.disconnect();
        range.removeEventListener("input", onRange);
        playButton.removeEventListener("click", onPlay);
        if (strips.get(el) === controller) strips.delete(el);
        el.replaceChildren();
        release();
      },
    });
    strips.set(el, controller);
    // the first onTime runs here, before time() returns: a throwing
    // valueText or onTime leaves nothing half-built behind
    try {
      publish();
    } catch (error) {
      controller.destroy();
      throw error;
    }
    return controller;
  }

  // ============================================================
  // wonkField.legend(el, { title, labels }) -> { destroy() }
  // Six swatches in band order, each with its label, repainted on
  // theme, pair, and palette changes.
  // ============================================================
  const legends = new WeakMap();   // el -> controller

  function legend(el, options) {
    const W = "wonkField.legend";
    checkTarget(W, el, options, LEGEND_OPTIONS, '{ title: "Error rate", labels: ["<1%", ...] }');
    const { title, labels } = options;
    if (typeof title !== "string" || !title.trim()) throw new TypeError(`${W}: options.title is required, what the colour means, e.g. "Error rate"`);
    if (!Array.isArray(labels) || labels.length !== BANDS || labels.some((text) => typeof text !== "string" || !text.trim())) {
      throw new TypeError(`${W}: options.labels must be ${BANDS} non-empty strings, one per band, lowest band first`);
    }
    const previous = legends.get(el);
    if (previous) previous.destroy();

    const release = claim(el, "wonk-field-legend");
    const swatches = [];
    const items = labels.map((text) => {
      const item = make("span", "wonk-field-legend-item");
      const swatch = make("i");
      swatch.setAttribute("aria-hidden", "true");
      swatches.push(swatch);
      item.append(swatch, document.createTextNode(text));
      return item;
    });
    el.replaceChildren(make("span", "wonk-field-legend-title", title), ...items);
    const paint = () => {
      const colors = bandColors(tokens());
      swatches.forEach((swatch, b) => { swatch.style.background = colors[b]; });
    };
    paint();
    const unwatch = watchTheme(paint);
    let destroyed = false;
    const controller = Object.freeze({
      destroy() {
        if (destroyed) return;
        destroyed = true;
        unwatch();
        if (legends.get(el) === controller) legends.delete(el);
        el.replaceChildren();
        release();
      },
    });
    legends.set(el, controller);
    return controller;
  }

  // the 6 band colours of the current theme, lowest band first. Reads the
  // tokens fresh: an inline style change reaches the observer one
  // microtask later, and a caller may ask before that.
  function bands() {
    cache = null;
    return bandColors(tokens());
  }

  window.wonkField = Object.freeze({ field, time, legend, bands });
})();
