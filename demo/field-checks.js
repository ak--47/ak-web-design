// ============================================================
// demo/field-checks.js · checks for the field pack (wonk-field.js)
// window.wonkFieldChecks.run() -> { passed, failed, results }
// Run with `npm test -- field`. Each check recomputes its expected
// numbers from the fixture, apart from the code under test. Scratch
// instances live in an off-screen host and are destroyed again.
// ============================================================
(() => {
  "use strict";
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const same = (actual, expected, message) => assert(JSON.stringify(actual) === JSON.stringify(expected), `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  const near = (actual, expected, message) => assert(Math.abs(actual - expected) < 1e-9, `${message}: expected ${expected}, got ${actual}`);
  const frames = (n = 2) => new Promise((resolve) => { const step = () => (n-- > 0 ? requestAnimationFrame(step) : resolve()); step(); });
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function until(test, message, ms = 2500) {
    const end = performance.now() + ms;
    while (performance.now() < end) { if (test()) return; await frames(1); }
    throw new Error(`timed out: ${message}`);
  }
  function throws(run, prefix, message) {
    let error = null;
    try { run(); } catch (caught) { error = caught; }
    assert(error, `${message}: did not throw`);
    assert(error.message.startsWith(prefix), `${message}: the message should start with "${prefix}", got "${error.message}"`);
  }
  const key = (el, name) => el.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
  const pointer = (el, type, props = {}) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, button: 0, ...props }));
  const painted = (canvas) => {
    const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count++;
    return count;
  };
  const tight = (color) => color.replace(/\s+/g, "");
  function scratch(width = 640, height = 360) {
    const el = document.createElement("div");
    el.style.cssText = `position:absolute;left:-9999px;top:0;width:${width}px;height:${height}px`;
    document.body.append(el);
    return el;
  }
  // counts add/removeEventListener and ResizeObserver use while it is open
  function ledger() {
    const add = EventTarget.prototype.addEventListener;
    const remove = EventTarget.prototype.removeEventListener;
    const Observer = window.ResizeObserver;
    const counts = new Map();
    const observers = [];
    let added = 0;
    EventTarget.prototype.addEventListener = function (...args) { added++; counts.set(this, (counts.get(this) || 0) + 1); return add.apply(this, args); };
    EventTarget.prototype.removeEventListener = function (...args) { counts.set(this, (counts.get(this) || 0) - 1); return remove.apply(this, args); };
    window.ResizeObserver = class extends Observer {
      constructor(callback) { super(callback); this.off = false; observers.push(this); }
      disconnect() { this.off = true; super.disconnect(); }
    };
    return {
      close() {
        EventTarget.prototype.addEventListener = add;
        EventTarget.prototype.removeEventListener = remove;
        window.ResizeObserver = Observer;
        return { added, open: [...counts.values()].reduce((sum, count) => sum + count, 0), observers: observers.length, observing: observers.filter((o) => !o.off).length };
      },
    };
  }

  window.wonkFieldChecks = {
    async run() {
      const results = [];
      async function check(name, run) {
        try { await run(); results.push({ name, pass: true, message: "ok" }); }
        catch (error) { results.push({ name, pass: false, message: error.message }); }
      }
      const D = window.fieldDemo;
      const F = D.fixture;
      const H = F.hours;
      const S = F.services.length;
      const num = (v) => window.wonk.fmt.num(v);
      const rowOf = (service) => S - 1 - F.services.indexOf(service);
      const cellText = (day, service, hour) => {
        const i = F.services.indexOf(service) * H + hour;
        const { vol, rate } = F.frames[day];
        return `${F.dayLabel(day)} / ${service} / ${F.hourLabel(hour)} / ${num(Math.round(vol[i]))} events / ${window.wonk.fmt.pct(rate[i], { digits: 1 })} errors / ${num(Math.round(vol[i] * rate[i]))} failed`;
      };
      const base = () => ({ label: "Scratch field", cols: 4, rows: 3, max: 10, colLabel: (c) => `c${c}`, rowLabel: (r) => `r${r}` });
      const timeBase = () => ({ label: "Scratch strip", count: 5, totals: [1, 2, 3, 2, 1], valueText: (i) => `step ${i}` });
      const scrub = (strip, index) => { strip.range.value = String(index); strip.range.dispatchEvent(new Event("input", { bubbles: true })); };
      const choose = (set, value) => set.querySelector(`input[value="${value}"]`).click();
      const { services, days } = D;
      const field = services.field;

      await until(() => services.strip.t === D.DAY && days.strip.t === D.DAY, "both strips rest on the start day");

      await check("fixture: seeded, and the totals match a plain recount", () => {
        const total = F.frames[D.DAY].vol.reduce((sum, v) => sum + v, 0);
        same(F.totals[D.DAY], total, "day total");
        same(F.totals.length, F.days, "one total per day");
        assert(F.frames.every((frame) => frame.vol.every((v) => v >= 0 && v <= F.maxVol)), "every value sits between 0 and maxVol");
        assert(F.band(F.frames[D.DAY].rate[F.services.indexOf("query") * H + 14]) >= 4, "the query incident sits in the 8% or higher bands");
      });

      await check("field: invalid options and arguments throw, and change nothing", () => {
        const host = scratch();
        try {
          const P = "wonkField.field:";
          throws(() => window.wonkField.field(null, base()), P, "el is not an Element");
          throws(() => window.wonkField.field(host), P, "no options");
          const bad = {
            "label missing": { label: undefined }, "label blank": { label: "  " }, "mode": { mode: "bars" },
            "cols 0": { cols: 0 }, "cols 2.5": { cols: 2.5 }, "rows missing": { rows: undefined }, "max 0": { max: 0 }, "max NaN": { max: NaN },
            "rowDepth 0": { rowDepth: 0 }, "dim": { dim: "yes" }, "colLabel": { colLabel: "hour" }, "rowLabel missing": { rowLabel: undefined },
            "colTicks out of range": { colTicks: [4] }, "rowTicks not an array": { rowTicks: 1 }, "format": { format: 1 },
            "peakLabel": { peakLabel: 1 }, "onPick": { onPick: 1 }, "onView": { onView: "log" }, "unknown option": { heigth: 3 },
          };
          for (const [name, patch] of Object.entries(bad)) throws(() => window.wonkField.field(host, { ...base(), ...patch }), P, name);
          same([host.childElementCount, host.className], [0, ""], "a throwing call leaves the host untouched");

          const f = window.wonkField.field(host, base());
          same(f.mode, "ridge", "the default mode");
          assert(host.classList.contains("wonk-field-plot"), "the host gets .wonk-field-plot");
          const value = new Array(12).fill(1);
          const band = new Array(12).fill(0);
          throws(() => f.set(), P, "set() with nothing");
          throws(() => f.set({ value: [1], band }), P, "set() with a short value");
          throws(() => f.set({ value: value.with(3, NaN), band }), P, "set() with NaN");
          throws(() => f.set({ value: value.with(3, -1), band }), P, "set() with a negative value");
          throws(() => f.set({ value, band: band.with(0, 6) }), P, "set() with band 6");
          throws(() => f.set({ value, band: band.with(0, 1.5) }), P, "set() with band 1.5");
          throws(() => f.set({ value, band, ghost: [1] }), P, "set() with a short ghost");
          throws(() => f.set({ value, band }, { animate: "yes" }), P, "set() with animate: \"yes\"");
          throws(() => f.view({ spin: 1 }), P, "view() with an unknown key");
          throws(() => f.view({ yaw: NaN }), P, "view() with NaN");
          throws(() => f.setMode("bars"), P, "setMode() with an unknown mode");
          throws(() => f.cursor({ row: 3, col: 0 }), P, "cursor() out of range");
          throws(() => f.cursor("r1"), P, "cursor() with a string");
          throws(() => f.select(3), P, "select() out of range");
          throws(() => f.pick(NaN, 0), P, "pick() with NaN");
          throws(() => f.cellPoint(0, 4), P, "cellPoint() out of range");
          f.view({ yaw: 500, pitch: 0, scale: 9 }, { immediate: true });
          same([f.state.target.yaw, f.state.target.pitch, f.state.target.scale], [70, 20, 1.5], "view() clamps to its limits");
          f.destroy();
        } finally {
          host.remove();
        }
      });

      await check("time and legend: invalid options and arguments throw", () => {
        const host = scratch(480, 80);
        try {
          const T = "wonkField.time:";
          throws(() => window.wonkField.time(null, timeBase()), T, "el is not an Element");
          const bad = {
            "label missing": { label: undefined }, "count 1": { count: 1 }, "count 2.5": { count: 2.5 }, "totals missing": { totals: undefined },
            "totals too short": { totals: [1, 2] }, "totals with NaN": { totals: [1, 2, NaN, 2, 1] }, "index out of range": { index: 5 },
            "index 1.5": { index: 1.5 }, "speed 0": { speed: 0 }, "valueText missing": { valueText: undefined }, "onTime": { onTime: 1 },
            "major index": { major: [{ index: 9, text: "x" }] }, "major text": { major: [{ index: 1 }] }, "minor": { minor: [7] }, "unknown option": { days: 5 },
          };
          for (const [name, patch] of Object.entries(bad)) throws(() => window.wonkField.time(host, { ...timeBase(), ...patch }), T, name);
          same(host.childElementCount, 0, "a throwing call leaves the host untouched");
          const strip = window.wonkField.time(host, timeBase());
          same([strip.index, strip.t, strip.speed, strip.playing], [4, 4, 4, false], "defaults: the last step, 4 steps per second, paused");
          throws(() => { strip.speed = 0; }, T, "speed = 0");
          throws(() => { strip.speed = "fast"; }, T, "speed = \"fast\"");
          throws(() => strip.set(5), T, "set() out of range");
          throws(() => strip.set(1.5), T, "set() with a fraction");
          strip.destroy();

          const L = "wonkField.legend:";
          throws(() => window.wonkField.legend(null, { title: "Rate", labels: F.rateLabels }), L, "el is not an Element");
          throws(() => window.wonkField.legend(host, { labels: F.rateLabels }), L, "title missing");
          throws(() => window.wonkField.legend(host, { title: "Rate", labels: ["a", "b"] }), L, "two labels");
          throws(() => window.wonkField.legend(host, { title: "Rate", labels: [1, 2, 3, 4, 5, 6] }), L, "labels that are not strings");
          throws(() => window.wonkField.legend(host, { title: "Rate", labels: F.rateLabels, swatch: 1 }), L, "unknown option");
          same(host.childElementCount, 0, "a throwing legend leaves the host untouched");
          same(window.wonkField.bands().length, 6, "bands() returns 6 colours");
          assert(Object.isFrozen(window.wonkField), "window.wonkField is frozen");
        } finally {
          host.remove();
        }
      });

      await check("field: both canvases are painted, labelled, and focusable", () => {
        for (const part of [services, days]) {
          const { canvas } = part.field;
          assert(painted(canvas) > 5000, "the canvas is painted");
          same([canvas.getAttribute("role"), canvas.tabIndex], ["img", 0], "role and tab stop");
          assert(canvas.getAttribute("aria-label").includes("Arrow keys"), "the label names the keys");
          assert(canvas.width > canvas.clientWidth || window.devicePixelRatio === 1, "the canvas is sized in device pixels");
        }
      });

      for (const mode of ["ridge", "columns"]) {
        await check(`field ${mode}: a cell's point picks that cell, raised and flat`, () => {
          try {
            field.setMode(mode);
            for (const [look, viewOf] of [["raised", { rise: 1, ...D.RAISED }], ["flat", D.FLAT]]) {
              field.view(viewOf, { immediate: true });
              for (const [service, hour] of [["ingest", 14], ["query", 16], ["auth", 3]]) {
                const cell = { row: rowOf(service), col: hour };
                const [x, y] = field.cellPoint(cell.row, cell.col);
                same(field.pick(x, y), cell, `${look}: pick at ${service} ${hour}:00`);
              }
            }
            same(field.pick(2, 2), null, "the empty corner picks nothing");
          } finally {
            field.setMode("ridge");
            field.view({ rise: 1, ...D.RAISED }, { immediate: true });
          }
        });
      }

      await check("field: the pointer reads the cell under it, and leaving clears it", () => {
        const cell = { row: rowOf("query"), col: 16 };
        const [x, y] = field.cellPoint(cell.row, cell.col);
        const box = field.canvas.getBoundingClientRect();
        pointer(field.canvas, "pointermove", { clientX: box.left + x, clientY: box.top + y });
        same(field.state.cursor, cell, "cursor under the pointer");
        same(services.readout.textContent, cellText(D.DAY, "query", 16), "readout");
        pointer(field.canvas, "pointerleave");
        same([field.state.cursor, services.readout.textContent], [null, D.IDLE], "pointerleave clears the reading");
      });

      await check("field: setMode keeps the data, the view, and the cursor, and tells onPick nothing", () => {
        const host = scratch();
        const picks = [];
        try {
          const f = window.wonkField.field(host, { ...base(), cols: H, rows: S, max: F.maxVol, onPick: (cell, source) => picks.push([cell, source]) });
          const value = [];
          const band = [];
          for (let r = 0; r < S; r++) for (let h = 0; h < H; h++) {
            const i = (S - 1 - r) * H + h;
            value.push(F.frames[D.DAY].vol[i]);
            band.push(F.band(F.frames[D.DAY].rate[i]));
          }
          f.set({ value, band });
          f.view({ yaw: 12, pitch: 50, scale: 0.8 }, { immediate: true });
          f.cursor({ row: 2, col: 5 });
          same(picks, [[{ row: 2, col: 5 }, "api"]], "cursor() reports to onPick as \"api\"");
          const before = { state: f.state, point: f.cellPoint(1, 16), pixels: f.canvas.toDataURL() };
          f.setMode("columns");
          same(f.mode, "columns", "mode");
          same({ ...f.state, mode: "ridge" }, before.state, "view, cursor, and peak are unchanged");
          same(f.cellPoint(1, 16), before.point, "the same cell draws at the same height");
          assert(f.canvas.toDataURL() !== before.pixels, "the drawing changed");
          f.setMode("ridge");
          same(f.canvas.toDataURL(), before.pixels, "switching back draws the same picture");
          same(picks.length, 1, "setMode calls onPick for nothing");
          key(f.canvas, "ArrowRight");
          same(picks[1], [{ row: 2, col: 6 }, "keyboard"], "a key reports to onPick as \"keyboard\"");
          const ghost = value.map((v) => v * 1.5);
          f.setMode("columns");
          const plain = f.canvas.toDataURL();
          f.set({ value, band, ghost });
          assert(f.canvas.toDataURL() !== plain, "a ghost draws its marks on columns");
          f.set({ value, band });
          same(f.canvas.toDataURL(), plain, "set() without a ghost removes the marks");
          f.destroy();
        } finally {
          host.remove();
        }
      });

      await check("field: arrow keys, Home, End, and Escape read exact fixture numbers", () => {
        field.canvas.focus();
        field.cursor({ row: rowOf("query"), col: 15 });
        key(field.canvas, "ArrowRight");
        same(services.readout.textContent, cellText(D.DAY, "query", 16), "ArrowRight");
        key(field.canvas, "ArrowUp");
        same(services.readout.textContent, cellText(D.DAY, "ingest", 16), "ArrowUp moves to the row behind");
        key(field.canvas, "ArrowUp");
        same(field.state.cursor, { row: 0, col: 16 }, "the far row is the limit");
        key(field.canvas, "Home");
        same(services.readout.textContent, cellText(D.DAY, "ingest", 0), "Home");
        key(field.canvas, "End");
        same(services.readout.textContent, cellText(D.DAY, "ingest", 23), "End");
        key(field.canvas, "ArrowDown");
        key(field.canvas, "ArrowLeft");
        same(services.readout.textContent, cellText(D.DAY, "query", 22), "ArrowDown, ArrowLeft");
        key(field.canvas, "Escape");
        same([field.state.cursor, services.readout.textContent], [null, D.IDLE], "Escape clears the reading");
        key(field.canvas, "ArrowDown");
        same(field.state.cursor, field.state.peak, "with no cursor, the first key starts at the peak");
        let peak = 0;
        const { vol } = F.frames[D.DAY];
        for (let i = 1; i < vol.length; i++) if (vol[i] > vol[peak]) peak = i;
        same(services.readout.textContent, cellText(D.DAY, F.services[Math.floor(peak / H)], peak % H), "the peak cell, by a plain recount");
        key(field.canvas, "Escape");
      });

      await check("field: Flat and 3D set the view targets, and flat ignores a drag", async () => {
        try {
          choose(services.lookSet, "flat");
          same(field.state.target, { yaw: 0, pitch: 90, rise: 0, scale: 1 }, "flat target");
          await until(() => field.state.shown.rise === 0, "the field lies flat");
          const box = field.canvas.getBoundingClientRect();
          const at = { clientX: box.left + 40, clientY: box.top + 40 };
          pointer(field.canvas, "pointerdown", at);
          pointer(field.canvas, "pointermove", { clientX: at.clientX + 40, clientY: at.clientY + 20 });
          pointer(field.canvas, "pointerup", { clientX: at.clientX + 40, clientY: at.clientY + 20 });
          same(field.state.target, { yaw: 0, pitch: 90, rise: 0, scale: 1 }, "a drag does not turn a flat field");
          assert(painted(field.canvas) > 5000, "the flat field is painted");
          choose(services.lookSet, "raised");
          same(field.state.target, { yaw: -28, pitch: 38, rise: 1, scale: 1 }, "raised target");
          await until(() => field.state.shown.rise === 1, "the field is raised");
        } finally {
          choose(services.lookSet, "raised");
        }
      });

      await check("field: a drag turns 0.35 degrees per px across and 0.3 degrees per px down", () => {
        const box = field.canvas.getBoundingClientRect();
        const at = { clientX: box.left + 40, clientY: box.top + 40 };
        const to = { clientX: at.clientX + 40, clientY: at.clientY + 20 };
        field.view({ rise: 1, ...D.RAISED }, { immediate: true });
        try {
          pointer(field.canvas, "pointerdown", at);
          pointer(field.canvas, "pointermove", to);
          pointer(field.canvas, "pointerup", to);
          near(field.state.target.yaw, -28 + 40 * 0.35, "yaw");
          near(field.state.target.pitch, 38 + 20 * 0.3, "pitch");
          same(field.state.shown, field.state.target, "a drag applies at once");
          choose(services.lookSet, "flat");
          choose(services.lookSet, "raised");
          near(field.state.target.yaw, -14, "3D returns to the turned view: yaw");
          near(field.state.target.pitch, 44, "3D returns to the turned view: pitch");
        } finally {
          pointer(field.canvas, "pointerdown", to);
          pointer(field.canvas, "pointermove", at);
          pointer(field.canvas, "pointerup", at);
        }
        near(field.state.target.yaw, -28, "the reverse drag returns the yaw");
        near(field.state.target.pitch, 38, "the reverse drag returns the pitch");
      });

      await check("page: the Ridges / Columns switch changes the form live and keeps the reading", () => {
        try {
          field.cursor({ row: rowOf("query"), col: 16 });
          const before = { ...field.state, mode: "columns" };
          choose(services.formSet, "columns");
          same([field.mode, services.form.value], ["columns", "columns"], "Columns");
          same(field.state, before, "view, cursor, and peak are unchanged");
          same(services.readout.textContent, cellText(D.DAY, "query", 16), "the reading stays");
          choose(services.formSet, "ridge");
          same(field.mode, "ridge", "Ridges");
        } finally {
          choose(services.formSet, "ridge");
          field.cursor(null);
        }
      });

      await check("legend: six labelled swatches that repaint for theme and pair", () => {
        const host = document.getElementById("services-legend");
        const swatches = () => [...host.querySelectorAll("i")].map((i) => tight(i.style.background));
        same([...host.querySelectorAll(".wonk-field-legend-item")].map((item) => item.textContent), F.rateLabels, "labels in band order");
        same(host.querySelector(".wonk-field-legend-title").textContent, "Error rate", "title");
        const root = document.documentElement;
        const theme = root.getAttribute("data-theme") === "paper" ? "paper" : "dark";
        const pair = root.getAttribute("data-pair");
        const start = swatches();
        same(start, window.wonkField.bands().map(tight), "swatches match bands()");
        same(new Set(start).size, 6, "six distinct colours");
        try {
          window.wonk.setTheme(theme === "paper" ? "dark" : "paper");
          const flipped = swatches();
          assert(flipped.every((color, i) => color !== start[i]), "every swatch changes with the theme");
          same(flipped, window.wonkField.bands().map(tight), "bands() follows the theme");
          window.wonk.setPair(pair === "glorpla" ? "ancient" : "glorpla");
          assert(swatches()[2] !== flipped[2], "the accent swatch changes with the pair");
        } finally {
          window.wonk.setPair(pair);
          window.wonk.setTheme(theme);
        }
        same(swatches(), start, "the swatches return");
        assert(painted(field.canvas) > 5000, "the field still paints");
      });

      for (const [name, part] of [["services", services], ["days", days]]) {
        await check(`time ${name}: a scrub lands on a whole index with that day's words and numbers`, async () => {
          const { strip } = part;
          scrub(strip, 30);
          assert(strip.t !== 30 && strip.index === 30, "the scrub glides: index is the target, t follows");
          await until(() => strip.t === 30, "the strip settles on index 30");
          same([strip.index, part.day], [30, 30], "index");
          same([strip.range.value, strip.range.getAttribute("aria-valuetext")], ["30", F.dayLabel(30)], "the native range");
          assert(strip.range.getAttribute("aria-label"), "the range has a label");
          if (name === "services") {
            same(part.answer.textContent, `${F.dayLabel(30)}: ${num(F.totals[30])} events`, "answer line");
            assert(part.sub.textContent.includes(F.dayLabel(23)) && part.sub.textContent.includes(num(F.totals[23])), `comparison line: ${part.sub.textContent}`);
          } else {
            const { vol } = F.hourly(F.frames[30]);
            let top = 0;
            for (let h = 1; h < H; h++) if (vol[h] > vol[top]) top = h;
            same(part.answer.textContent, `${F.dayLabel(30)}: peak hour ${F.hourLabel(top)}, ${num(vol[top])} events`, "answer line");
            assert(part.sub.textContent.startsWith(`${num(F.totals[30])} events that day.`), `day total: ${part.sub.textContent}`);
            same(part.field.state.selected, 30, "the lit ridge");
          }
          assert(painted(part.field.canvas) > 5000, "the field is painted");
          assert(painted(strip.range.previousElementSibling) > 500, "the strip is painted");
          scrub(strip, 3);
          await until(() => strip.t === 3, "the strip settles on index 3");
          if (name === "services") assert(part.sub.textContent.startsWith("No earlier week"), "days without a week before say so");
          strip.set(D.DAY);
          await until(() => strip.t === D.DAY, "set() glides back to the start day");
        });

        await check(`time ${name}: Play advances, Pause rests on a whole index, play stops at the end`, async () => {
          const { strip } = part;
          const button = strip.playButton;
          try {
            strip.set(10);
            await until(() => strip.t === 10, "the strip settles on index 10");
            button.click();
            same([strip.playing, button.getAttribute("aria-pressed"), button.textContent], [true, "true", "Pause"], "playing state");
            await wait(350);
            assert(strip.t > 10, `time moved (${strip.t})`);
            button.click();
            same([strip.playing, button.getAttribute("aria-pressed"), button.textContent], [false, "false", "Play"], "paused state");
            await until(() => Number.isInteger(strip.t) && strip.t === strip.index, "pause rests on a whole index");
            same(strip.range.getAttribute("aria-valuetext"), F.dayLabel(strip.index), "aria-valuetext after the pause");
            strip.set(F.days - 2);
            await until(() => strip.t === F.days - 2, "the strip settles one step before the end");
            strip.speed = 8;
            strip.play();
            await until(() => !strip.playing, "play stops by itself");
            same([strip.t, strip.index, button.textContent], [F.days - 1, F.days - 1, "Play"], "it stops on the last index");
            strip.play();
            assert(strip.playing && strip.t < 1, "Play at the end starts again from the first index");
            scrub(strip, 5);
            assert(!strip.playing, "a scrub stops playback");
          } finally {
            strip.pause();
            strip.speed = 4;
            strip.set(D.DAY);
            await until(() => strip.t === D.DAY, "back to the start day");
          }
        });
      }

      await check("time: onTime reports the first state at once, then each move, then the settled index", async () => {
        const host = scratch(480, 80);
        const seen = [];
        try {
          const strip = window.wonkField.time(host, {
            ...timeBase(), index: 0, major: [{ index: 0, text: "start" }, { index: 4, text: "end" }], minor: [2],
            onTime: (t, info) => seen.push({ t, ...info }),
          });
          same(seen, [{ t: 0, index: 0, settled: true }], "the first call, inside time()");
          same([host.querySelectorAll("button.wonk-time-play").length, host.querySelectorAll("input.wonk-time-range").length, host.querySelectorAll("canvas[aria-hidden='true']").length], [1, 1, 1], "one button, one range, one hidden canvas");
          same([strip.range.min, strip.range.max, strip.range.step, strip.range.getAttribute("aria-valuetext")], ["0", "4", "1", "step 0"], "the native range");
          strip.set(2);
          await until(() => strip.t === 2, "the strip settles on index 2");
          const lastSeen = seen[seen.length - 1];
          same(lastSeen, { t: 2, index: 2, settled: true }, "the last call");
          assert(seen.slice(1, -1).every((call) => !call.settled && call.t >= 0 && call.t < 2), "the calls between are unsettled and inside the range");
          strip.destroy();
        } finally {
          host.remove();
        }
      });

      await check("time as depth: one ridge per day, and the strip lights the day it rests on", () => {
        same(days.field.mode, "ridge", "mode");
        same(days.field.state.selected, days.strip.index, "the lit ridge is the strip's index");
        let top = 0;
        for (let d = 0; d < F.days; d++) for (let h = 0; h < H; h++) if (days.hourlyDays[d].vol[h] > days.hourlyDays[top >> 8].vol[top & 255]) top = (d << 8) | h;
        same(days.field.state.peak, { row: top >> 8, col: top & 255 }, "the peak, by a plain recount");
        days.field.cursor({ row: 12, col: 9 });
        const d = days.hourlyDays[12];
        same(days.readout.textContent, D.cellLine(F.dayLabel(12), 9, d.vol[9], d.rate[9]), "readout");
        days.field.cursor(null);
        same(days.readout.textContent, D.IDLE, "cursor(null) clears the reading");
      });

      await check("table recipe: the fold lists the day's cells, follows the strip, and marks a cell on the chart", async () => {
        const { strip, fold } = services;
        try {
          fold.open = true;
          await until(() => services.table, "the table is built when the fold opens");
          const top = (day) => Math.max(...F.frames[day].vol);
          same(services.table.rows.length, S * H, "one row per cell");
          same(services.table.rows[0].events, top(D.DAY), "the largest cell leads");
          const first = services.table.rows[0];
          fold.querySelector("tbody .wonk-value-link").click();
          same(field.state.cursor, { row: first.row, col: first.col }, "a row action marks its cell on the chart");
          same(services.readout.textContent, cellText(D.DAY, first.service, first.col), "readout");
          strip.set(20);
          await until(() => strip.t === 20, "the strip settles on index 20");
          same(services.table.rows[0].events, top(20), "the table follows the day");
          same(services.readout.textContent.split(" / ")[0], F.dayLabel(20), "the reading follows the day");
        } finally {
          field.cursor(null);
          fold.open = false;
          strip.set(D.DAY);
          await until(() => strip.t === D.DAY, "back to the start day");
        }
      });

      await check("lifecycle: destroy() empties the host, removes every listener and observer, and is safe twice", () => {
        const hosts = [scratch(), scratch(480, 80), scratch(480, 40)];
        try {
          const book = ledger();
          let counts;
          let f;
          let strip;
          let legend;
          try {
            f = window.wonkField.field(hosts[0], base());
            strip = window.wonkField.time(hosts[1], timeBase());
            legend = window.wonkField.legend(hosts[2], { title: "Rate", labels: F.rateLabels });
            strip.play();
            f.view({ yaw: 20 });
            f.destroy();
            strip.destroy();
            legend.destroy();
          } finally {
            counts = book.close();
          }
          assert(counts.added >= 8, `the ledger saw the listeners (${counts.added})`);
          same(counts.open, 0, "listeners left after destroy()");
          same([counts.observers, counts.observing], [2, 0], "ResizeObservers made, and still observing");
          same(hosts.map((host) => [host.childElementCount, host.className]), [[0, ""], [0, ""], [0, ""]], "hosts are empty and lose the class the pack added");
          f.destroy();
          strip.destroy();
          legend.destroy();
          same(strip.playing, false, "a destroyed strip is not playing");
          throws(() => f.set({ value: [], band: [] }), "wonkField.field: set() after destroy()", "set() after destroy()");
          throws(() => f.view({ yaw: 0 }), "wonkField.field: view() after destroy()", "view() after destroy()");
          throws(() => strip.play(), "wonkField.time: play() after destroy()", "play() after destroy()");
          throws(() => strip.set(1), "wonkField.time: set() after destroy()", "set() after destroy()");
        } finally {
          hosts.forEach((host) => host.remove());
        }
      });

      await check("lifecycle: a second call on the same element replaces the first", () => {
        const hosts = [scratch(), scratch(480, 80), scratch(480, 40)];
        const picks = { a: 0, b: 0 };
        const ticks = { a: 0, b: 0 };
        try {
          const a = window.wonkField.field(hosts[0], { ...base(), onPick: () => picks.a++ });
          const b = window.wonkField.field(hosts[0], { ...base(), mode: "columns", onPick: () => picks.b++ });
          same([hosts[0].querySelectorAll("canvas").length, b.mode, hosts[0].className], [1, "columns", "wonk-field-plot"], "one canvas, the new options, the class once");
          throws(() => a.setMode("columns"), "wonkField.field: setMode() after destroy()", "the first controller is destroyed");
          key(b.canvas, "ArrowRight");
          same(picks, { a: 0, b: 1 }, "only the new instance hears a key");
          assert(!hosts[0].contains(a.canvas), "the first canvas is gone");

          const s1 = window.wonkField.time(hosts[1], { ...timeBase(), onTime: () => ticks.a++ });
          const s2 = window.wonkField.time(hosts[1], { ...timeBase(), onTime: () => ticks.b++ });
          same([hosts[1].querySelectorAll("input").length, hosts[1].querySelectorAll("button").length], [1, 1], "one range and one button");
          const heard = { ...ticks };
          scrub(s2, 1);
          s1.range.dispatchEvent(new Event("input", { bubbles: true }));
          assert(ticks.a === heard.a, "the first strip hears nothing more");
          throws(() => s1.play(), "wonkField.time: play() after destroy()", "the first strip is destroyed");

          window.wonkField.legend(hosts[2], { title: "One", labels: F.rateLabels });
          const second = window.wonkField.legend(hosts[2], { title: "Two", labels: F.rateLabels });
          same([hosts[2].querySelectorAll("i").length, hosts[2].querySelector(".wonk-field-legend-title").textContent], [6, "Two"], "one legend");
          b.destroy();
          s2.destroy();
          second.destroy();
        } finally {
          hosts.forEach((host) => host.remove());
        }
      });

      await check("field: a hidden field takes data, picks nothing, and says why it has no point", () => {
        const host = scratch();
        host.style.display = "none";
        try {
          const f = window.wonkField.field(host, base());
          f.set({ value: new Array(12).fill(2), band: new Array(12).fill(1) }, { animate: true });
          f.view({ rise: 0 });
          same(f.state.shown, f.state.target, "changes apply at once while hidden");
          same(f.pick(10, 10), null, "pick");
          throws(() => f.cellPoint(0, 0), "wonkField.field: cellPoint() needs a field with a size", "cellPoint()");
          host.style.display = "";
          same(f.pick(...f.cellPoint(1, 2)), { row: 1, col: 2 }, "it draws once it has a size");
          f.destroy();
        } finally {
          host.remove();
        }
      });

      await check("page: labels, live readouts, unique ids, no native title", () => {
        const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
        same(ids.length, new Set(ids).size, "unique ids");
        assert(!document.querySelector("[title]"), "no native title attributes");
        const canvases = [...document.querySelectorAll("canvas")];
        same(canvases.length, 4, "two fields and two strips");
        for (const canvas of canvases) assert(canvas.getAttribute("aria-hidden") === "true" || canvas.getAttribute("aria-label"), "every canvas is labelled or hidden from assistive technology");
        for (const slider of document.querySelectorAll("input[type='range']")) assert(slider.getAttribute("aria-label") && slider.getAttribute("aria-valuetext"), "every range has a label and a value text");
        for (const button of document.querySelectorAll(".wonk-time-play")) same([button.type, button.getAttribute("aria-pressed")], ["button", "false"], "Play is a toggle button at rest");
        for (const readout of document.querySelectorAll(".wonk-field-readout")) same([readout.getAttribute("aria-live"), readout.textContent], ["polite", D.IDLE], "readouts are polite and at rest");
        for (const heading of document.querySelectorAll("section > h2")) assert(/\d,\d{3}/.test(heading.textContent), `each panel leads with a computed, comma-grouped answer: ${heading.textContent}`);
        same([services.form.value, services.look.value, field.mode, services.strip.index, days.strip.index], ["ridge", "raised", "ridge", D.DAY, D.DAY], "the checks left the page as it started");
        const ring = getComputedStyle(field.canvas, null);
        field.canvas.focus();
        assert(document.activeElement === field.canvas && ring.cursor === "grab", "the field takes focus and shows a grab cursor");
        field.canvas.blur();
      });

      return { passed: results.filter((r) => r.pass).length, failed: results.filter((r) => !r.pass).length, results };
    },
  };
})();
