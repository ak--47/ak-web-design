// ============================================================
// demo/field.js · the field gallery: its fixture and its wiring
// Example application code on top of assets/wonk-field.js, not a
// reusable module. Every number on the page is computed from the
// seeded fixture below. window.fieldDemo exposes the live parts for
// demo/field-checks.js.
// ============================================================
document.addEventListener("DOMContentLoaded", () => {
  "use strict";
  wonk.theme.init();
  wonk.palette.init();
  const fmt = wonk.fmt;
  const num = (v) => fmt.num(v);
  const $ = (id) => document.getElementById(id);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  // ============================================================
  // fixture: events per hour for 8 services, 60 days. Seeded, so
  // every load reads the same numbers. The tall services come last.
  // ============================================================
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

  const DAY = 38;   // the day both strips start on
  const RAISED = { yaw: -28, pitch: 38 };
  const FLAT = { rise: 0, yaw: 0, pitch: 90 };
  const IDLE = "Move over the chart, or focus it and use the arrow keys, to read one cell.";
  const cellLine = (name, hour, vol, rate) =>
    `${name} / ${hourLabel(hour)} / ${num(Math.round(vol))} events / ${fmt.pct(rate, { digits: 1 })} errors / ${num(Math.round(vol * rate))} failed`;
  const legendOptions = { title: "Error rate", labels: RATE_LABELS };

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

  // ============================================================
  // 1 · services by hour: ridges or columns, flat or raised, playback
  // ============================================================
  function buildServices() {
    const answer = $("services-answer");
    const sub = $("services-sub");
    const readout = $("services-readout");
    const ghostBox = $("services-ghost");
    const fold = $("services-fold");
    let day = -1;
    let lastT = DAY;
    let picked = null;
    let table = null;
    const raised = { ...RAISED };   // the last raised view, kept while Flat is on

    function showAnswer() {
      const frame = frames[day];
      answer.textContent = `${dayLabel(day)}: ${num(totals[day])} events`;
      let worst = 0;
      for (let i = 1; i < S * H; i++) if (frame.vol[i] * frame.rate[i] > frame.vol[worst] * frame.rate[worst]) worst = i;
      const failed = `Most failed events: ${SERVICES[Math.floor(worst / H)]} at ${hourLabel(worst % H)}, ${num(Math.round(frame.vol[worst] * frame.rate[worst]))} of ${num(frame.vol[worst])}.`;
      if (day < 7) { sub.textContent = `No earlier week in this fixture to compare with. ${failed}`; return; }
      const before = totals[day - 7];
      const delta = fmt.delta((totals[day] - before) / before, { digits: 1 });
      sub.textContent = `${delta.text} against ${dayLabel(day - 7)}, which had ${num(before)} events. ${failed}`;
    }
    function showCell() {
      if (!picked) { readout.textContent = IDLE; return; }
      const service = serviceOfRow(picked.row);
      const i = service * H + picked.col;
      readout.textContent = `${dayLabel(day)} / ${cellLine(SERVICES[service], picked.col, frames[day].vol[i], frames[day].rate[i])}`;
    }
    const tableRows = () => {
      const frame = frames[day];
      const rows = [];
      for (let s = 0; s < S; s++) for (let h = 0; h < H; h++) {
        const i = s * H + h;
        rows.push({
          id: `${SERVICES[s]}-${h}`, service: SERVICES[s], hour: hourLabel(h), events: frame.vol[i],
          rate: frame.rate[i], failed: Math.round(frame.vol[i] * frame.rate[i]), row: S - 1 - s, col: h,
        });
      }
      return rows;
    };

    const field = wonkField.field($("services-field"), {
      label: "Events per hour by service for the day on the time strip. Height is volume, colour is error rate. Arrow keys read one cell.",
      cols: H, rows: S, max: maxVol, rowDepth: 1.6,
      colLabel: hourLabel, rowLabel: (r) => SERVICES[serviceOfRow(r)],
      colTicks: [0, 6, 12, 18], rowTicks: SERVICES.map((_, r) => r),
      onPick(cell) { picked = cell; showCell(); },
      onView(view) { raised.yaw = view.yaw; raised.pitch = view.pitch; },
    });
    const legend = wonkField.legend($("services-legend"), legendOptions);

    // the recipe from references/field.md: the same day as a sortable table
    function syncTable() {
      if (!fold.open) return;
      if (table) { table.setRows(tableRows()); return; }
      table = wonkData.table($("services-table"), {
        caption: "Events by service and hour for the day on the time strip",
        captionHidden: true,
        columns: [
          { key: "service", label: "Service" },
          { key: "hour", label: "Hour / UTC" },
          { key: "events", label: "Events", type: "num", total: true },
          { key: "rate", label: "Error rate", type: "pct", format: { digits: 1 } },
          { key: "failed", label: "Failed", type: "num", total: true },
        ],
        rows: tableRows(),
        sort: { key: "events", dir: "desc" },
        limit: 12,
        onRowAction: (row) => field.cursor({ row: row.row, col: row.col }),
        actionLabel: (row) => `${row.service} at ${row.hour}: mark on the chart`,
      });
    }
    fold.addEventListener("toggle", syncTable);

    const render = (t) => {
      const data = serviceField(sample(t));
      if (ghostBox.checked && t >= 7) data.ghost = serviceField(sample(t - 7)).value;
      field.set(data);
    };
    // onTime first runs inside wonkField.time(), before `strip` exists
    const strip = wonkField.time($("services-time"), {
      label: "Day shown, from the 60 days of the fixture",
      count: DAYS, totals, index: DAY, valueText: dayLabel, major, minor,
      onTime(t, info) {
        lastT = t;
        if (info.index !== day) { day = info.index; showAnswer(); }
        render(t);
        if (info.settled) { showCell(); syncTable(); }
      },
    });
    ghostBox.addEventListener("change", () => render(lastT));

    const formSet = $("services-form");
    const lookSet = $("services-look");
    const form = wonkControls.segmented(formSet);
    const look = wonkControls.segmented(lookSet);
    const applyLook = (immediate) => field.view(look.value === "flat" ? FLAT : { rise: 1, ...raised }, { immediate });
    formSet.addEventListener("change", () => field.setMode(form.value));
    lookSet.addEventListener("change", () => applyLook(false));
    applyLook(true);
    showCell();

    return { field, strip, legend, form, look, formSet, lookSet, ghostBox, fold, answer, sub, readout, get day() { return day; }, get table() { return table; } };
  }

  // ============================================================
  // 2 · time as depth: one ridge per day, the strip lights one
  // ============================================================
  function buildDays() {
    const answer = $("days-answer");
    const sub = $("days-sub");
    const readout = $("days-readout");
    const hourlyDays = frames.map(hourly);
    let maxHourly = 0;
    const value = new Float32Array(DAYS * H);
    const bands = new Uint8Array(DAYS * H);
    hourlyDays.forEach((d, r) => {
      for (let h = 0; h < H; h++) {
        value[r * H + h] = d.vol[h];
        bands[r * H + h] = band(d.rate[h]);
        if (d.vol[h] > maxHourly) maxHourly = d.vol[h];
      }
    });
    let busiest = 0;
    for (let d = 1; d < DAYS; d++) if (totals[d] > totals[busiest]) busiest = d;
    let day = -1;

    function showAnswer() {
      const { vol } = hourlyDays[day];
      let top = 0;
      for (let h = 1; h < H; h++) if (vol[h] > vol[top]) top = h;
      answer.textContent = `${dayLabel(day)}: peak hour ${hourLabel(top)}, ${num(vol[top])} events`;
      sub.textContent = `${num(totals[day])} events that day. The busiest of the ${num(DAYS)} days is ${dayLabel(busiest)}, with ${num(totals[busiest])} events.`;
    }

    const field = wonkField.field($("days-field"), {
      mode: "ridge", cols: H, rows: DAYS, max: maxHourly, rowDepth: 0.6, dim: true,
      label: "Events per hour for all services, one ridge per day for 60 days, oldest at the back. Height is volume, colour is error rate. Arrow keys read one cell.",
      colLabel: hourLabel, rowLabel: shortDay,
      colTicks: [0, 6, 12, 18], rowTicks: mondays,
      onPick(cell) {
        if (!cell) { readout.textContent = IDLE; return; }
        const d = hourlyDays[cell.row];
        readout.textContent = cellLine(dayLabel(cell.row), cell.col, d.vol[cell.col], d.rate[cell.col]);
      },
    });
    field.set({ value, band: bands });
    field.view({ yaw: -34, pitch: 36 }, { immediate: true });
    const legend = wonkField.legend($("days-legend"), legendOptions);
    const strip = wonkField.time($("days-time"), {
      label: "Day lit, from the 60 days of the fixture",
      count: DAYS, totals, index: DAY, valueText: dayLabel, major, minor,
      onTime(t, info) {
        field.select(info.index);
        if (info.index !== day) { day = info.index; showAnswer(); }
      },
    });
    readout.textContent = IDLE;

    return { field, strip, legend, answer, sub, readout, hourlyDays, maxHourly, busiest, get day() { return day; } };
  }

  window.fieldDemo = {
    DAY, IDLE, RAISED, FLAT, cellLine, serviceOfRow,
    fixture: { services: SERVICES, hours: H, days: DAYS, frames, maxVol, totals, sample, hourly, dayLabel, shortDay, hourLabel, band, rateLabels: RATE_LABELS, major, minor },
    services: buildServices(),
    days: buildDays(),
  };
});
