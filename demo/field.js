// ============================================================
// demo/field.js · the field gallery: its wiring
// Example application code on top of assets/wonk-field.js, not a
// reusable module. Every number on the page is computed from the
// seeded fixture in demo/field-fixture.js. window.fieldDemo exposes
// the live parts for demo/field-checks.js.
// ============================================================
document.addEventListener("DOMContentLoaded", () => {
  "use strict";
  wonk.theme.init();
  wonk.palette.init();
  const fmt = wonk.fmt;
  const num = (v) => fmt.num(v);
  const $ = (id) => document.getElementById(id);

  // ============================================================
  // fixture: events per hour for 8 services, 60 days, seeded. It lives
  // in demo/field-fixture.js (window.fieldFixture), shared with the
  // field section of demo/index.html.
  // ============================================================
  const F = window.fieldFixture;
  if (!F) throw new Error("demo/field.js needs demo/field-fixture.js loaded before it (window.fieldFixture is missing)");
  const {
    services: SERVICES, hours: H, days: DAYS, frames, maxVol, totals, sample, hourly, band,
    rateLabels: RATE_LABELS, dayLabel, shortDay, hourLabel, major, minor, mondays, serviceOfRow, serviceField, cellLine,
  } = F;
  const S = SERVICES.length;

  const DAY = 38;   // the day both strips start on
  const RAISED = { yaw: -28, pitch: 38 };
  const FLAT = { rise: 0, yaw: 0, pitch: 90 };
  const IDLE = "Move over the chart, or focus it and use the arrow keys, to read one cell.";
  const legendOptions = { title: "Error rate", labels: RATE_LABELS };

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
    fixture: F,
    services: buildServices(),
    days: buildDays(),
  };
});
