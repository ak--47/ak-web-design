// ============================================================
// demo/field-fixture.js · the one fixture behind every field demo
// window.fieldFixture (frozen): events per hour for 8 services over
// 60 days, from a seeded generator, so every load reads the same
// numbers. Used by demo/field.js (field.html) and by SECTION:field in
// demo/catalog.js (index.html). Load it before either, after wonk.js
// (cellLine formats with wonk.fmt when it is called).
// Example data, not a reusable module. Nothing here calls a backend.
// ============================================================
(() => {
  "use strict";
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  // the tall services come last: row 0 of a field is the far row
  const SERVICES = ["auth", "notify", "billing", "sync", "search", "export", "query", "ingest"];
  const S = SERVICES.length;
  const H = 24;
  const DAYS = 60;
  const DAY_MS = 86400000;
  const START = Date.UTC(2026, 8, 1);
  const RATE_EDGES = [0.01, 0.02, 0.04, 0.08, 0.16];
  const RATE_LABELS = ["<1%", "1-2%", "2-4%", "4-8%", "8-16%", "16%+"];
  const band = (rate) => { let b = 0; while (b < RATE_EDGES.length && rate >= RATE_EDGES[b]) b++; return b; };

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
      const vol = new Float32Array(S * H);
      const rate = new Float32Array(S * H);
      SERVICES.forEach((name, s) => {
        for (let h = 0; h < H; h++) {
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
          const i = s * H + h;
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

  // values at a fractional day, linear between whole days
  function sample(t) {
    const tt = clamp(t, 0, DAYS - 1);
    const i0 = Math.floor(tt);
    const i1 = Math.min(DAYS - 1, i0 + 1);
    const f = tt - i0;
    const a = frames[i0];
    const b = frames[i1];
    const vol = new Float32Array(S * H);
    const rate = new Float32Array(S * H);
    for (let i = 0; i < S * H; i++) { vol[i] = lerp(a.vol[i], b.vol[i], f); rate[i] = lerp(a.rate[i], b.rate[i], f); }
    return { vol, rate };
  }
  // one row per day: all services added up by hour, volume-weighted rate
  function hourly(frame) {
    const vol = new Float32Array(H);
    const rate = new Float32Array(H);
    for (let h = 0; h < H; h++) {
      let v = 0;
      let e = 0;
      for (let s = 0; s < S; s++) { v += frame.vol[s * H + h]; e += frame.vol[s * H + h] * frame.rate[s * H + h]; }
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

  // time strip ticks: a strong tick with text on the first of a month,
  // a faint tick on every other Monday
  const major = [];
  const minor = [];
  const mondays = [];
  for (let d = 0; d < DAYS; d++) {
    const monday = dayDate(d).getUTCDay() === 1;
    if (monday) mondays.push(d);
    if (dayDate(d).getUTCDate() === 1) major.push({ index: d, text: shortDay(d) });
    else if (monday) minor.push(d);
  }

  // fixture frame -> field arrays. Row 0 is the far row = the last service.
  const serviceOfRow = (r) => S - 1 - r;
  function serviceField(frame) {
    const value = new Float32Array(S * H);
    const bands = new Uint8Array(S * H);
    for (let r = 0; r < S; r++) for (let h = 0; h < H; h++) {
      const i = serviceOfRow(r) * H + h;
      value[r * H + h] = frame.vol[i];
      bands[r * H + h] = band(frame.rate[i]);
    }
    return { value, band: bands };
  }
  // the words for one cell, every number in full
  const cellLine = (name, hour, vol, rate) => {
    const fmt = window.wonk.fmt;
    return `${name} / ${hourLabel(hour)} / ${fmt.num(Math.round(vol))} events / ${fmt.pct(rate, { digits: 1 })} errors / ${fmt.num(Math.round(vol * rate))} failed`;
  };

  window.fieldFixture = Object.freeze({
    services: SERVICES, hours: H, days: DAYS, frames, maxVol, totals,
    sample, hourly, band, rateLabels: RATE_LABELS,
    dayLabel, shortDay, hourLabel, major, minor, mondays,
    serviceOfRow, serviceField, cellLine,
  });
})();
