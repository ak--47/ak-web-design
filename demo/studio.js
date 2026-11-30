// ============================================================
// demo/studio.js · instrument studies, rounds 11-14
// Prototype only. Builds both candidates of each round from the same
// seeded fixture (studio-kit.js). Every number on the page is
// computed from that fixture. window.studio exposes the live parts
// for demo/studio-checks.js.
// ============================================================
(() => {
  "use strict";
  const K = window.studioKit;
  const F = K.fixture;
  const { node, num } = K;
  const fmt = window.wonk.fmt;
  const S = F.services.length;
  const H = F.hours;
  const DAY = 38;               // the day rounds 12 and 13 read
  const BUDGET = 200000;        // round 12: events per day
  const SCOPE_MAX = 25000;

  const rounds = {
    knobs: ["Which knob feels right in the hand?", "Same three values and the same data scope. A and B differ in look and in gesture. You can pick the look of one and the gesture of the other."],
    faders: ["Rows or channel strips for a bank of faders?", "Same four sampling rates, same exact entry, same budget. Only the layout and the meter change."],
    meters: ["Which shade should the strip meter use?", "Same four strips and the same lamp grid: 20 lamps, 7px tall, 2px apart, whole lamps only. Only the colour of the lit lamps changes. Raise ingest to 100 to light every lamp. You can keep more than one as an option."],
    depth: ["Which 3D form shows volume and error rate best?", "Same day, same height scale, same colour bands, same controls. Height is events per hour. Colour is error rate."],
    time: ["Should time play, or should time be a dimension you can see?", "Same 60 days and the same time strip. A shows services for one day and moves. B shows every day at once and loses the services."],
  };
  const LAMPS = 20;             // strip meter: one lamp per 5%
  const studio = { knobs: {}, faders: {}, meters: {}, depth: {}, time: {}, DAY, BUDGET, LAMPS };

  function shell(id, title, fixture) {
    const panel = document.getElementById(id);
    const head = node("div", "studio-panel-head");
    head.append(node("strong", "", title), node("span", "", fixture));
    const body = node("div", "studio-panel-body");
    panel.replaceChildren(head, body);
    return body;
  }
  function segmented(name, legend, options, checked) {
    const set = node("fieldset", "wonk-segmented");
    set.append(node("legend", "wonk-label", legend));
    const track = node("div", "wonk-segmented-track");
    for (const [value, text] of options) {
      const label = node("label");
      const input = node("input");
      input.type = "radio";
      input.name = name;
      input.value = value;
      input.checked = value === checked;
      label.append(input, node("span", "", text));
      track.append(label);
    }
    set.append(track);
    window.wonkControls.segmented(set);
    return set;
  }
  function knobBank(bank, variant, defs) {
    const knobs = {};
    for (const def of defs) {
      const host = node("div");
      bank.append(host);
      knobs[def.key] = window.studioKnob(host, { variant, ...def });
      knobs[def.key].host = host;
    }
    return knobs;
  }

  // ============================================================
  // round 11 · knobs
  // ============================================================
  function buildKnobs(variant, id) {
    const body = shell(id, "Event volume", "Fixture / 240 minutes");
    const answer = node("h3", "sk-answer");
    const sub = node("p", "sk-sub");
    const scopeHost = node("div");
    const bank = node("div", "sk-bank");
    const hint = node("p", "sk-hint", variant === "arc"
      ? "Drag up or down. Hold Shift for fine steps. Double-click to reset. Click a number to type it."
      : "Drag around the cap. Each step is a detent. Double-click to reset. Click a number to type it.");
    body.append(answer, sub, scopeHost, bank, hint);
    const series = F.stream(7);
    const scope = window.studioScope(scopeHost, { series, max: SCOPE_MAX, label: "Events per minute for the last 240 minutes, with the alert threshold" });
    const knobs = knobBank(bank, variant, [
      { key: "smooth", label: "Smoothing", min: 1, max: 30, step: 1, value: 5, unit: "min" },
      { key: "threshold", label: "Alert threshold", min: 0, max: SCOPE_MAX, step: 500, value: 14000, unit: "/ min" },
      { key: "span", label: "Window", min: 30, max: 240, step: 10, value: 240, unit: "min" },
    ]);
    const sync = () => {
      scope.set({ smooth: knobs.smooth.value, threshold: knobs.threshold.value, span: knobs.span.value });
      const s = scope.stats();
      answer.textContent = `${num(s.above)} of ${num(s.span)} minutes above ${num(s.threshold)} events per minute`;
      sub.textContent = `Peak ${num(s.peak)} events per minute after ${num(s.smooth)}-minute smoothing.`;
    };
    bank.addEventListener("input", sync);
    sync();
    studio.knobs[variant] = { knobs, scope, series, answer, sub };
  }

  // ============================================================
  // round 12 · faders
  // ============================================================
  const SAMPLED = [["ingest", 50], ["query", 100], ["search", 60], ["export", 25]];
  const dayVolume = (name) => {
    const s = F.services.indexOf(name);
    let total = 0;
    for (let h = 0; h < H; h++) total += F.frames[DAY].vol[s * H + h];
    return total;
  };
  // lamp meter: the first child is the bottom lamp. whole lamps only; any
  // value above zero lights at least one lamp.
  function lampMeter(kind) {
    const el = node("div", "sk-lamps");
    el.dataset.meter = kind;
    el.setAttribute("aria-hidden", "true");
    for (let i = 0; i < LAMPS; i++) {
      const lamp = node("i");
      lamp.style.setProperty("--p", (i / (LAMPS - 1)).toFixed(3));
      lamp.dataset.zone = i >= LAMPS * 0.9 ? "err" : i >= LAMPS * 0.7 ? "warn" : "ok";
      el.append(lamp);
    }
    return el;
  }
  function light(el, frac) {
    const lit = frac > 0 ? Math.max(1, Math.round(frac * LAMPS)) : 0;
    [...el.children].forEach((lamp, i) => {
      lamp.classList.toggle("is-lit", i < lit);
      lamp.classList.toggle("is-peak", i === lit - 1);
    });
  }
  function buildFaders(layout, id, meterKind = "solid", registry = studio.faders, key = layout) {
    const body = shell(id, "Sampling by service", `Fixture / ${F.dayLabel(DAY)}`);
    const answer = node("h3", "sk-answer");
    const sub = node("p", "sk-sub");
    const bank = node("div", layout === "rows" ? "sk-rows" : "sk-strips");
    body.append(answer, sub, bank, node("p", "sk-hint", "Meter = events kept per day, on one scale for all four services. Nothing runs until Apply; this page has no Apply."));
    const volumes = SAMPLED.map(([name]) => dayVolume(name));
    const top = Math.max(...volumes);
    const faders = [];
    SAMPLED.forEach(([name, rate], i) => {
      const set = node("fieldset", layout === "rows" ? "wonk-fader" : "sk-strip");
      set.dataset.min = "0";
      set.dataset.max = "100";
      set.dataset.step = "5";
      set.dataset.value = String(rate);
      set.append(node("legend", "wonk-label", layout === "rows" ? `${name} / ${num(volumes[i])} events per day` : name));
      const range = node("input", layout === "rows" ? "wonk-range" : "wonk-range sk-vrange");
      range.type = "range";
      range.setAttribute("aria-label", `${name} sampling rate, percent`);
      const exact = node("input", "wonk-fader-exact");
      exact.type = "number";
      exact.setAttribute("aria-label", `${name} sampling rate, exact percent`);
      const meter = layout === "rows" ? node("div", "sk-meter") : lampMeter(meterKind);
      if (layout === "rows") meter.append(node("span"));
      const kept = node("p", "sk-kept");
      if (layout === "rows") {
        const row = node("div", "wonk-fader-row");
        row.append(range, exact, node("span", "wonk-fader-unit", "%"));
        set.append(row, meter, kept);
      } else {
        const stripBody = node("div", "sk-strip-body");
        const scale = node("div", "sk-strip-scale");
        scale.setAttribute("aria-hidden", "true");
        scale.append(node("span", "", "100"), node("span", "", "50"), node("span", "", "0"));
        stripBody.append(scale, range, meter);
        const exactRow = node("div", "sk-strip-exact");
        exactRow.append(exact, node("span", "", "%"));
        set.append(stripBody, exactRow, kept);
      }
      bank.append(set);
      faders.push({ name, volume: volumes[i], range, exact, meter, kept, handle: window.wonkControls.fader(set) });
    });
    const sync = () => {
      let total = 0;
      let all = 0;
      for (const f of faders) {
        const keptCount = Math.round((f.volume * f.handle.value) / 100);
        total += keptCount;
        all += f.volume;
        if (layout === "rows") f.meter.style.setProperty("--kept", `${(keptCount / top) * 100}%`);
        else light(f.meter, keptCount / top);
        f.kept.textContent = layout === "rows" ? `${num(keptCount)} kept` : `${fmt.compact(keptCount)} kept`;
      }
      const over = total > BUDGET;
      answer.textContent = `${num(total)} of ${num(all)} events kept per day`;
      sub.textContent = over
        ? `Over the ${num(BUDGET)} budget by ${num(total - BUDGET)} events.`
        : `Within the ${num(BUDGET)} budget. ${num(BUDGET - total)} events of room.`;
      sub.classList.toggle("is-over", over);
      return total;
    };
    bank.addEventListener("input", sync);
    sync();
    registry[key] = { faders, answer, sub, sync, top };
  }

  // ============================================================
  // fields: fixture frame -> engine arrays (row 0 = far = last service)
  // ============================================================
  const serviceOfRow = (r) => S - 1 - r;
  function serviceField(frame) {
    const value = new Float32Array(S * H);
    const band = new Uint8Array(S * H);
    for (let r = 0; r < S; r++) for (let h = 0; h < H; h++) {
      const i = serviceOfRow(r) * H + h;
      value[r * H + h] = frame.vol[i];
      band[r * H + h] = F.band(frame.rate[i]);
    }
    return { value, band };
  }
  function legend(host) {
    const paint = () => {
      const colors = window.studioField.bands(K.tokens());
      host.replaceChildren(node("span", "", "Error rate"));
      F.rateLabels.forEach((text, b) => {
        const item = node("span");
        const swatch = node("i");
        swatch.style.background = colors[b];
        item.append(swatch, document.createTextNode(text));
        host.append(item);
      });
    };
    paint();
    K.onTheme(paint);
  }
  const IDLE = "Move over the chart, or focus it and use the arrow keys, to read one cell.";
  const cellLine = (name, hour, vol, rate) =>
    `${name} / ${F.hourLabel(hour)} / ${num(Math.round(vol))} events / ${fmt.pct(rate, { digits: 1 })} errors / ${num(Math.round(vol * rate))} failed`;

  // ============================================================
  // round 13 · depth
  // ============================================================
  function buildDepth(mode, id) {
    const body = shell(id, "Events by service and hour", `Fixture / ${F.dayLabel(DAY)}`);
    const frame = F.frames[DAY];
    let worst = 0;
    let hottest = 0;
    for (let i = 1; i < S * H; i++) {
      if (frame.vol[i] * frame.rate[i] > frame.vol[worst] * frame.rate[worst]) worst = i;
      if (frame.rate[i] > frame.rate[hottest]) hottest = i;
    }
    const where = (i) => `${F.services[Math.floor(i / H)]} at ${F.hourLabel(i % H)}`;
    const answer = node("h3", "sk-answer", `Most failed events: ${where(worst)}, ${num(Math.round(frame.vol[worst] * frame.rate[worst]))} of ${num(frame.vol[worst])}`);
    const sub = node("p", "sk-sub", `Highest error rate: ${where(hottest)}, ${fmt.pct(frame.rate[hottest], { digits: 1 })} of ${num(frame.vol[hottest])} events. The flat view shows the rate. The raised view shows how many events that rate hit.`);
    const fieldHost = node("div");
    const readout = node("p", "sk-readout", IDLE);
    readout.setAttribute("aria-live", "polite");
    const legendHost = node("div", "sk-legend");
    const bank = node("div", "sk-bank");
    body.append(answer, sub, fieldHost, readout, legendHost, bank, node("p", "sk-hint", "Drag the chart to turn it. The knobs follow. Height = events per hour, one scale, no perspective."));

    let fromDrag = false;
    let knobs = null;
    const field = window.studioField(fieldHost, {
      mode, cols: H, rows: S, max: F.maxVol, rowDepth: 1.6,
      label: `Events per hour by service on ${F.dayLabel(DAY)}. Height is volume, colour is error rate. Arrow keys read one cell.`,
      colLabel: F.hourLabel, rowLabel: (r) => F.services[serviceOfRow(r)],
      colTicks: [0, 6, 12, 18], rowTicks: F.services.map((_, r) => r),
      onPick(cell) {
        if (!cell) { readout.textContent = IDLE; return; }
        const i = serviceOfRow(cell.row) * H + cell.col;
        readout.textContent = cellLine(F.services[serviceOfRow(cell.row)], cell.col, frame.vol[i], frame.rate[i]);
      },
      onView(view) {
        fromDrag = true;
        knobs.yaw.set(Math.round(view.yaw));
        knobs.pitch.set(Math.round(view.pitch));
        fromDrag = false;
      },
    });
    field.set(serviceField(frame));
    legend(legendHost);

    const look = segmented(`${id}-look`, "View", [["flat", "Flat"], ["raised", "3D"]], "raised");
    bank.append(look);
    knobs = knobBank(bank, "arc", [
      { key: "yaw", label: "Turn", min: -70, max: 70, step: 1, value: -28, unit: "deg" },
      { key: "pitch", label: "Tilt", min: 20, max: 80, step: 1, value: 38, unit: "deg" },
      { key: "scale", label: "Height", min: 25, max: 150, step: 5, value: 100, unit: "%" },
    ]);
    const apply = (immediate = false) => {
      const flat = look.wonkSegmented.value === "flat";
      for (const key of ["yaw", "pitch", "scale"]) knobs[key].host.inert = flat;
      field.view(flat
        ? { rise: 0, yaw: 0, pitch: 90 }
        : { rise: 1, yaw: knobs.yaw.value, pitch: knobs.pitch.value, scale: knobs.scale.value / 100 }, { immediate });
    };
    look.addEventListener("change", () => apply());
    bank.addEventListener("input", (e) => { if (!fromDrag && e.target.closest(".sk-knob")) apply(); });
    apply(true);
    studio.depth[mode] = { field, knobs, look, readout, frame, worst, hottest };
  }

  // ============================================================
  // round 14 · time
  // ============================================================
  const hourlyDays = F.frames.map((frame) => F.hourly(frame));
  const maxHourly = Math.max(...hourlyDays.map((d) => Math.max(...d.vol)));
  const strips = [];
  function dayAnswer(answer, sub, day) {
    answer.textContent = `${F.dayLabel(day)}: ${num(F.totals[day])} events`;
    if (day < 7) { sub.textContent = "No earlier week in this fixture to compare with."; return; }
    const before = F.totals[day - 7];
    const delta = fmt.delta((F.totals[day] - before) / before, { digits: 1 });
    sub.textContent = `${delta.text} against ${F.dayLabel(day - 7)}, which had ${num(before)} events.`;
  }
  function buildTime(kind, id) {
    const body = shell(id, kind === "play" ? "Services by hour, one day" : "All services by hour, 60 days", "Fixture / 60 days");
    const answer = node("h3", "sk-answer");
    const sub = node("p", "sk-sub");
    const fieldHost = node("div");
    const stripHost = node("div");
    const readout = node("p", "sk-readout", IDLE);
    readout.setAttribute("aria-live", "polite");
    const legendHost = node("div", "sk-legend");
    const bank = node("div", "sk-bank");
    body.append(answer, sub, fieldHost, stripHost, readout, legendHost, bank);
    let field;
    let day = DAY;
    let ghostOn = true;
    let lastT = DAY;

    if (kind === "play") {
      field = window.studioField(fieldHost, {
        mode: "columns", cols: H, rows: S, max: F.maxVol, rowDepth: 1.6,
        label: "Events per hour by service for the day on the time strip. Height is volume, colour is error rate. Arrow keys read one cell.",
        colLabel: F.hourLabel, rowLabel: (r) => F.services[serviceOfRow(r)],
        colTicks: [0, 6, 12, 18], rowTicks: F.services.map((_, r) => r),
        onPick(cell) {
          if (!cell) { readout.textContent = IDLE; return; }
          const i = serviceOfRow(cell.row) * H + cell.col;
          readout.textContent = `${F.dayLabel(day)} / ${cellLine(F.services[serviceOfRow(cell.row)], cell.col, F.frames[day].vol[i], F.frames[day].rate[i])}`;
        },
      });
    } else {
      const value = new Float32Array(F.days * H);
      const band = new Uint8Array(F.days * H);
      hourlyDays.forEach((d, r) => { for (let h = 0; h < H; h++) { value[r * H + h] = d.vol[h]; band[r * H + h] = F.band(d.rate[h]); } });
      field = window.studioField(fieldHost, {
        mode: "ridge", cols: H, rows: F.days, max: maxHourly, rowDepth: 0.6, dim: true,
        label: "Events per hour for all services, one ridge per day for 60 days, oldest at the back. Height is volume, colour is error rate. Arrow keys read one cell.",
        colLabel: F.hourLabel, rowLabel: F.shortDay,
        colTicks: [0, 6, 12, 18], rowTicks: F.frames.map((_, d) => d).filter((d) => F.dayLabel(d).startsWith("Mon")),
        onPick(cell) {
          if (!cell) { readout.textContent = IDLE; return; }
          const d = hourlyDays[cell.row];
          readout.textContent = cellLine(F.dayLabel(cell.row), cell.col, d.vol[cell.col], d.rate[cell.col]);
        },
      });
      field.set({ value, band });
      field.view({ yaw: -34, pitch: 36 }, { immediate: true });
    }
    legend(legendHost);

    const render = (t) => {
      lastT = t;
      if (kind === "play") {
        const data = serviceField(F.sample(t));
        if (ghostOn && t >= 7) data.ghost = serviceField(F.sample(t - 7)).value;
        field.set(data);
      } else {
        field.select(Math.round(t));
      }
    };
    const strip = window.studioTime(stripHost, {
      days: F.days, totals: F.totals, day: DAY, dayLabel: F.dayLabel, shortDay: F.shortDay,
      label: "Day shown, from the 60 days of the fixture",
      onTime(t, info) {
        if (info.day !== day || !answer.textContent) { day = info.day; dayAnswer(answer, sub, day); }
        render(t);
      },
    });
    strips.push(strip);

    const knobs = knobBank(bank, "arc", [{ key: "speed", label: "Play speed", min: 1, max: 12, step: 1, value: 4, unit: "days / s" }]);
    knobs.speed.host.addEventListener("input", () => { strip.speed = knobs.speed.value; });
    let ghost = null;
    if (kind === "play") {
      const label = node("label", "sk-check");
      const toggle = node("span", "wonk-toggle");
      ghost = node("input");
      ghost.type = "checkbox";
      ghost.checked = true;
      toggle.append(ghost, node("span", "track"));
      label.append(toggle, node("span", "", "Mark the week before"));
      bank.append(label);
      ghost.addEventListener("change", () => { ghostOn = ghost.checked; render(lastT); });
      body.append(node("p", "sk-hint", "A thin outline above a column = the value 7 days earlier was higher. A notch on a column = it was lower. Drag the chart to turn it."));
    } else {
      body.append(node("p", "sk-hint", "The lit ridge is the day on the strip. The oldest day is at the back. Drag the chart to turn it."));
    }
    studio.time[kind] = { field, strip, knobs, ghost, answer, sub, readout, get day() { return day; } };
  }

  // ============================================================
  // rounds and view
  // ============================================================
  function showRound() {
    const requested = location.hash.slice(1);
    const active = Object.hasOwn(rounds, requested) ? requested : "knobs";
    strips.forEach((strip) => strip.pause());
    for (const name of Object.keys(rounds)) document.getElementById(name).hidden = name !== active;
    document.querySelectorAll("[data-round]").forEach((link) => {
      if (link.dataset.round === active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    document.getElementById("question").textContent = rounds[active][0];
    document.getElementById("comparison-note").textContent = rounds[active][1];
    // the A / B filter only fits a round with two candidates
    document.getElementById("studio-view").hidden = active === "meters";
    document.title = `WONK / ${active} study`;
  }

  buildKnobs("arc", "knobs-a");
  buildKnobs("cap", "knobs-b");
  buildFaders("rows", "faders-a");
  buildFaders("strips", "faders-b");
  buildDepth("columns", "depth-a");
  buildDepth("ridge", "depth-b");
  buildTime("play", "time-a");
  buildTime("depth", "time-b");
  [["solid", "a"], ["shade", "b"], ["peak", "c"], ["zones", "d"]].forEach(([kind, letter]) => buildFaders("strips", `meters-${letter}`, kind, studio.meters, kind));

  window.addEventListener("hashchange", showRound);
  document.getElementById("studio-view").addEventListener("change", (e) => {
    document.querySelectorAll(".studio-grid:not(#meters)").forEach((grid) => { grid.dataset.view = e.target.value; });
  });
  showRound();
  window.studio = studio;
})();
