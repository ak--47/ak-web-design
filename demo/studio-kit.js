// ============================================================
// demo/studio-kit.js · shared helpers for the instrument studies
// Prototype only: nothing here ships in assets/ until AK chooses.
// window.studioKit: tokens, colour mixing, canvas sizing, motion
// helpers, and the seeded fixtures every round reads.
// ============================================================
(() => {
  "use strict";

  const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = () => mql.matches;

  const node = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  // exponential approach: frame-rate independent, no overshoot
  const glide = (current, target, dtMs, tauMs) => current + (target - current) * (1 - Math.exp(-dtMs / tauMs));

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- colour: any CSS colour -> rgba, OKLab mixing ----
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const probeCtx = probe.getContext("2d", { willReadFrequently: true });
  const parsed = new Map();
  function parse(color) {
    let hit = parsed.get(color);
    if (hit) return hit;
    probeCtx.clearRect(0, 0, 1, 1);
    probeCtx.fillStyle = "#000";
    probeCtx.fillStyle = color;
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

  // ---- tokens: read once per theme, flattened onto the ground ----
  let cache = null;
  let version = 0;
  const themeListeners = new Set();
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
    cache = {
      version,
      paper: theme === "paper" || theme === "light",
      mono: raw("--ak-font-mono"),
      ground: flat("--ak-ground"), surface: flat("--ak-surface"), surface2: flat("--ak-surface-2"),
      ink: flat("--ak-ink"), ink2: flat("--ak-ink-2"), ink3: flat("--ak-ink-3"),
      hairline: flat("--ak-hairline"), hairlineStrong: flat("--ak-hairline-strong"),
      a1: flat("--ak-a1"), a1Text: flat("--ak-a1-text"), a2: flat("--ak-a2"), a2Text: flat("--ak-a2-text"),
      err: flat("--ak-err"), warn: flat("--ak-warn"), echo: flat("--ak-chart-2"),
    };
    return cache;
  }
  // mix two opaque CSS colours in OKLab; t = 0 gives a, t = 1 gives b
  function mix(a, b, t) {
    const A = toOklab(parse(a));
    const B = toOklab(parse(b));
    const [r, g, bl] = fromOklab([lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]);
    return `rgb(${r},${g},${bl})`;
  }
  const alpha = (color, a) => { const [r, g, b] = parse(color); return `rgba(${r},${g},${b},${a})`; };

  function themeChanged() {
    cache = null;
    version++;
    themeListeners.forEach((fn) => fn());
  }
  new MutationObserver(themeChanged).observe(document.documentElement, {
    attributes: true, attributeFilter: ["data-theme", "data-pair", "style"],
  });
  document.addEventListener("wonk:themechange", themeChanged);
  const onTheme = (fn) => { themeListeners.add(fn); return () => themeListeners.delete(fn); };

  // ---- canvas: device-pixel sizing, redraw on resize and theme ----
  function fit(canvas, ctx) {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const W = Math.round(w * dpr);
    const H = Math.round(h * dpr);
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h, dpr };
  }
  function watch(canvas, redraw) {
    const ro = new ResizeObserver(redraw);
    ro.observe(canvas);
    const off = onTheme(redraw);
    return () => { ro.disconnect(); off(); };
  }

  const num = (v, digits = 0) => window.wonk.fmt.num(v, { digits });

  // ============================================================
  // fixture: events per hour for 8 services, 60 days. Seeded, so
  // every load and every candidate reads the same numbers.
  // Rows run near -> far; the tall services sit at the back.
  // ============================================================
  const SERVICES = ["auth", "notify", "billing", "sync", "search", "export", "query", "ingest"];
  const HOURS = 24;
  const DAYS = 60;
  const DAY_MS = 86400000;
  const START = Date.UTC(2026, 8, 1);
  const RATE_EDGES = [0.01, 0.02, 0.04, 0.08, 0.16];
  const RATE_LABELS = ["<1%", "1-2%", "2-4%", "4-8%", "8-16%", "16%+"];
  const band = (rate) => { let b = 0; while (b < RATE_EDGES.length && rate >= RATE_EDGES[b]) b++; return b; };

  const hump = (h, centre, width) => {
    let d = Math.abs(h - centre);
    d = Math.min(d, 24 - d);
    return Math.exp(-0.5 * (d / width) ** 2);
  };
  function buildFixture() {
    const rnd = mulberry32(47);
    const frames = [];
    let maxVol = 0;
    for (let d = 0; d < DAYS; d++) {
      const date = new Date(START + d * DAY_MS);
      const dow = date.getUTCDay();
      const weekend = dow === 0 || dow === 6;
      const first = date.getUTCDate() === 1;
      const g = d / (DAYS - 1);
      const vol = new Float32Array(SERVICES.length * HOURS);
      const rate = new Float32Array(SERVICES.length * HOURS);
      SERVICES.forEach((name, s) => {
        for (let h = 0; h < HOURS; h++) {
          let v = 0;
          let r = 0;
          if (name === "auth") { v = 420 + 380 * hump(h, 9, 3); r = 0.06 + 0.16 * hump(h, 3, 3.5); }
          else if (name === "notify") { v = 300 + (weekend ? 500 : 5200 * (1 - 0.6 * g)) * hump(h, 8, 1.1); r = 0.008; }
          else if (name === "billing") { v = 700 + 500 * hump(h, 12, 4) + (first ? 9000 * hump(h, 0, 1.2) : 0); r = 0.004 + (first ? 0.02 * hump(h, 0, 1.2) : 0); }
          else if (name === "sync") { v = 900 + 2600 * Math.max(hump(h, 0, 0.7), hump(h, 6, 0.7), hump(h, 12, 0.7), hump(h, 18, 0.7)); r = 0.015; }
          else if (name === "search") { v = (weekend ? 1.3 : 1) * (800 + 3800 * hump(h, 20, 2.4) + 1200 * hump(h, 13, 2)); r = 0.02; }
          else if (name === "export") { v = 250 + (1500 + 10500 * g * g) * hump(h, 2.5, 1.3); r = 0.01 + 0.07 * g * hump(h, 2.5, 1.6); }
          else if (name === "query") {
            v = (weekend ? 0.38 : 1) * (900 + 6400 * hump(h, 10.5, 1.8) + 5600 * hump(h, 15.5, 2));
            r = d >= 37 && d <= 39 && h >= 13 && h <= 17 ? (d === 38 ? 0.12 : 0.09) : 0.012;
          } else { v = (weekend ? 0.55 : 1) * (1 + 0.35 * g) * (1800 + 9000 * hump(h, 14, 3.6)); r = 0.006; }
          const i = s * HOURS + h;
          vol[i] = Math.round(v * (1 + (rnd() - 0.5) * 0.14));
          rate[i] = r * (1 + (rnd() - 0.5) * 0.3);
          if (vol[i] > maxVol) maxVol = vol[i];
        }
      });
      frames.push({ vol, rate });
    }
    return { frames, maxVol };
  }
  const { frames, maxVol } = buildFixture();
  const N = SERVICES.length * HOURS;

  // values at a fractional day, linear between whole days
  function sample(t) {
    const tt = clamp(t, 0, DAYS - 1);
    const i0 = Math.floor(tt);
    const i1 = Math.min(DAYS - 1, i0 + 1);
    const f = tt - i0;
    const a = frames[i0];
    const b = frames[i1];
    const vol = new Float32Array(N);
    const rate = new Float32Array(N);
    for (let i = 0; i < N; i++) { vol[i] = lerp(a.vol[i], b.vol[i], f); rate[i] = lerp(a.rate[i], b.rate[i], f); }
    return { vol, rate };
  }
  // one row per day: all services added up by hour, volume-weighted rate
  function hourly(frame) {
    const vol = new Float32Array(HOURS);
    const rate = new Float32Array(HOURS);
    for (let h = 0; h < HOURS; h++) {
      let v = 0;
      let e = 0;
      for (let s = 0; s < SERVICES.length; s++) { v += frame.vol[s * HOURS + h]; e += frame.vol[s * HOURS + h] * frame.rate[s * HOURS + h]; }
      vol[h] = v;
      rate[h] = v ? e / v : 0;
    }
    return { vol, rate };
  }
  const totals = frames.map((f) => f.vol.reduce((sum, v) => sum + v, 0));
  const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
  const monthDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "2-digit", timeZone: "UTC" });
  const dayDate = (d) => new Date(START + d * DAY_MS);
  const dayLabel = (d) => `${weekday.format(dayDate(d))} ${dayDate(d).toISOString().slice(0, 10)}`;
  const shortDay = (d) => monthDay.format(dayDate(d));
  const hourLabel = (h) => `${String(h).padStart(2, "0")}:00`;

  // knob round: one seeded stream of events per minute
  function stream(seed, n = 240) {
    const rnd = mulberry32(seed);
    const out = new Float32Array(n);
    let drift = 0;
    for (let i = 0; i < n; i++) {
      drift = drift * 0.92 + (rnd() - 0.5) * 2600;
      const spike = rnd() > 0.975 ? 5000 + rnd() * 5000 : 0;
      out[i] = Math.max(0, Math.round(10000 + 4600 * Math.sin(i / 19 + seed) + 2000 * Math.sin(i / 5.3) + drift + spike));
    }
    return out;
  }

  window.studioKit = {
    reduced, mql, node, clamp, lerp, glide, mulberry32,
    tokens, mix, alpha, onTheme, fit, watch, num,
    fixture: {
      services: SERVICES, hours: HOURS, days: DAYS, frames, maxVol, totals,
      sample, hourly, dayLabel, shortDay, hourLabel, band,
      rateLabels: RATE_LABELS, stream,
    },
  };
})();
