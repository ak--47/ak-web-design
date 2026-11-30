// ============================================================
// demo/studio-checks.js · checks for the instrument studies
// window.wonkStudioChecks.run() -> { passed, failed, results }
// Run with `npm test -- studio`. Each check recomputes its expected
// numbers from the fixture, apart from the code under test.
// ============================================================
(() => {
  "use strict";
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const same = (actual, expected, message) => assert(JSON.stringify(actual) === JSON.stringify(expected), `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  const frames = (n = 2) => new Promise((resolve) => { const step = () => (n-- > 0 ? requestAnimationFrame(step) : resolve()); step(); });
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function until(test, message, ms = 2500) {
    const end = performance.now() + ms;
    while (performance.now() < end) { if (test()) return; await frames(1); }
    throw new Error(`timed out: ${message}`);
  }
  const key = (el, name) => el.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
  const pointer = (el, type, props = {}) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, button: 0, ...props }));
  async function selectRound(round) {
    history.replaceState(null, "", `#${round}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    await frames(3);
  }
  const painted = (canvas) => {
    const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count++;
    return count;
  };

  window.wonkStudioChecks = {
    async run() {
      const results = [];
      async function check(name, run) {
        try { await run(); results.push({ name, pass: true, message: "ok" }); }
        catch (error) { results.push({ name, pass: false, message: error.message }); }
      }
      const K = window.studioKit;
      const F = K.fixture;
      const studio = window.studio;
      const num = (v) => window.wonk.fmt.num(v);
      const H = F.hours;

      await check("fixture: seeded, repeatable, and inside the scope axis", () => {
        same([...F.stream(7)], [...F.stream(7)], "same seed, same stream");
        assert(Math.max(...studio.knobs.arc.series) <= 25000, "no minute exceeds the 25,000 axis");
        const total = F.frames[studio.DAY].vol.reduce((sum, v) => sum + v, 0);
        same(F.totals[studio.DAY], total, "day total");
        const query = F.services.indexOf("query");
        assert(F.band(F.frames[studio.DAY].rate[query * H + 14]) >= 4, "the query incident sits in the 8% or higher bands");
      });

      await selectRound("knobs");
      for (const variant of ["arc", "cap"]) {
        const { knobs, scope, series, answer } = studio.knobs[variant];
        await check(`knob ${variant}: keys step and clamp, input fires before change`, () => {
          const knob = knobs.smooth;
          const svg = knob.host.querySelector("svg");
          const seen = [];
          const log = (e) => seen.push(`${e.type}:${e.detail.value}`);
          knob.host.addEventListener("input", log);
          knob.host.addEventListener("change", log);
          try {
            knob.set(5);
            seen.length = 0;
            key(svg, "ArrowUp");
            same(seen, ["input:6", "change:6"], "one step");
            same(svg.getAttribute("aria-valuenow"), "6", "aria-valuenow");
            same(svg.getAttribute("aria-valuetext"), "6 min", "aria-valuetext");
            key(svg, "End");
            same(knob.value, 30, "End goes to max");
            seen.length = 0;
            key(svg, "ArrowUp");
            same(seen, [], "no event at the bound");
            let threw = false;
            try { knob.set(NaN); } catch { threw = true; }
            assert(threw, "set(NaN) throws");
          } finally {
            knob.host.removeEventListener("input", log);
            knob.host.removeEventListener("change", log);
            knob.set(5);
          }
        });
        await check(`knob ${variant}: drag moves the value, pointerup commits, pointercancel does not`, () => {
          const knob = knobs.span;
          const svg = knob.host.querySelector("svg");
          const box = svg.getBoundingClientRect();
          const cx = box.left + box.width / 2;
          const cy = box.top + box.height / 2;
          let changes = 0;
          const count = () => changes++;
          knob.host.addEventListener("change", count);
          try {
            knob.set(120);
            // arc: 40px up. cap: a quarter turn clockwise, from 12 to 3 o'clock.
            const from = variant === "arc" ? { clientX: cx, clientY: cy } : { clientX: cx, clientY: cy - 30 };
            const to = variant === "arc" ? { clientX: cx, clientY: cy - 40 } : { clientX: cx + 30, clientY: cy };
            pointer(svg, "pointerdown", from);
            pointer(svg, "pointermove", to);
            const expected = variant === "arc" ? 120 + Math.round(((40 / 160) * 210) / 10) * 10 : 120 + Math.round(((90 / 270) * 210) / 10) * 10;
            same(knob.value, expected, "value after the drag");
            pointer(svg, "pointercancel", to);
            same(changes, 0, "pointercancel commits nothing");
            pointer(svg, "pointerdown", to);
            pointer(svg, "pointermove", from);
            pointer(svg, "pointerup", from);
            same(changes, 1, "pointerup commits once");
            same(knob.value, 120, "the reverse drag returns to the start");
            svg.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
            same(knob.value, 240, "double-click resets to the default");
          } finally {
            knob.host.removeEventListener("change", count);
            knob.set(240);
          }
        });
        await check(`knob ${variant}: exact entry groups digits, commits in range, blocks out of range`, () => {
          const knob = knobs.threshold;
          const open = () => { knob.host.querySelector(".sk-knob-val button").click(); return knob.host.querySelector(".sk-knob-edit"); };
          try {
            let input = open();
            assert(input, "the editor opens");
            input.value = "16500";
            input.dispatchEvent(new InputEvent("input", { bubbles: true }));
            same(input.value, "16,500", "typed digits are grouped");
            key(input, "Enter");
            same(knob.value, 16500, "Enter commits");
            assert(answer.textContent.includes("16,500"), "the answer line follows the knob");
            input = open();
            input.value = "99,999";
            input.dispatchEvent(new InputEvent("input", { bubbles: true }));
            key(input, "Enter");
            assert(knob.host.querySelector(".sk-knob-edit"), "an out-of-range draft keeps the editor open");
            same(knob.value, 16500, "an out-of-range draft commits nothing");
            key(input, "Escape");
            assert(!knob.host.querySelector(".sk-knob-edit"), "Escape closes the editor");
          } finally {
            knob.set(14000);
          }
        });
        await check(`scope ${variant}: the count above the threshold matches a plain recount`, () => {
          knobs.smooth.set(5);
          knobs.threshold.set(14000);
          knobs.span.set(240);
          let above = 0;
          for (let i = 0; i < series.length; i++) {
            const a = Math.max(0, i - 2);
            const b = Math.min(series.length - 1, i + 2);
            let sum = 0;
            for (let j = a; j <= b; j++) sum += series[j];
            if (sum / (b - a + 1) > 14000) above++;
          }
          same(scope.stats().above, above, "minutes above 14,000");
          assert(answer.textContent.startsWith(`${above} of 240 minutes above 14,000`), `answer line: ${answer.textContent}`);
          assert(painted(knobs.smooth.host.closest(".studio-panel-body").querySelector("canvas")) > 500, "the scope canvas is painted");
        });
      }

      await selectRound("faders");
      for (const layout of ["rows", "strips"]) {
        const { faders, answer, sub } = studio.faders[layout];
        const kept = () => faders.reduce((sum, f) => sum + Math.round((f.volume * Number(f.range.value)) / 100), 0);
        const move = (f, value) => { f.range.value = String(value); f.range.dispatchEvent(new Event("input", { bubbles: true })); };
        await check(`faders ${layout}: totals, budget words, and exact entry`, () => {
          const start = faders.map((f) => Number(f.range.value));
          try {
            assert(answer.textContent.startsWith(`${num(kept())} of `), `start total: ${answer.textContent}`);
            assert(sub.textContent.startsWith("Within"), "the default is within the budget");
            faders.forEach((f) => move(f, 100));
            const all = faders.reduce((sum, f) => sum + f.volume, 0);
            assert(answer.textContent.startsWith(`${num(all)} of ${num(all)}`), `all at 100: ${answer.textContent}`);
            assert(sub.textContent.startsWith(`Over the ${num(studio.BUDGET)} budget by ${num(all - studio.BUDGET)}`), `over budget words: ${sub.textContent}`);
            assert(sub.classList.contains("is-over"), "over budget is marked");
            const f = faders[0];
            f.exact.value = "35";
            f.exact.dispatchEvent(new Event("change", { bubbles: true }));
            same(f.range.value, "35", "exact entry moves the fader");
            assert(answer.textContent.startsWith(`${num(kept())} of `), "the total follows exact entry");
            f.exact.value = "250";
            f.exact.dispatchEvent(new Event("change", { bubbles: true }));
            same(f.range.value, "35", "an out-of-range draft commits nothing");
            same(f.exact.value, "250", "the invalid draft stays as typed");
          } finally {
            faders.forEach((f, i) => { f.handle.set(start[i]); f.range.dispatchEvent(new Event("input", { bubbles: true })); });
          }
        });
      }
      await check("faders: both layouts start from the same numbers; strips are upright native ranges", () => {
        same(studio.faders.rows.answer.textContent, studio.faders.strips.answer.textContent, "answer parity");
        const range = studio.faders.strips.faders[0].range;
        same(getComputedStyle(range).writingMode, "vertical-lr", "writing mode");
        const box = range.getBoundingClientRect();
        assert(box.height > box.width * 2, "the strip fader is taller than wide");
      });

      await selectRound("meters");
      await check("meters: 20 whole lamps on a 9px grid, lit count matches a recount, shades differ", () => {
        assert(document.getElementById("studio-view").hidden, "the A / B filter is hidden for a four-way round");
        for (const kind of ["solid", "shade", "peak", "zones"]) {
          const { faders, top } = studio.meters[kind];
          const start = faders.map((f) => Number(f.range.value));
          try {
            for (const f of faders) {
              const lamps = [...f.meter.children];
              same(lamps.length, studio.LAMPS, `${kind}: lamps`);
              const boxes = lamps.map((lamp) => lamp.getBoundingClientRect());
              assert(boxes.every((b) => Math.abs(b.height - 7) < 0.01 && Math.abs(b.width - 10) < 0.01), `${kind}: every lamp is 10 x 7px`);
              assert(boxes.slice(1).every((b, i) => Math.abs(boxes[i].top - b.top - 9) < 0.01), `${kind}: lamps sit on a 9px pitch, bottom lamp first`);
              const kept = Math.round((f.volume * Number(f.range.value)) / 100);
              const lit = kept > 0 ? Math.max(1, Math.round((kept / top) * studio.LAMPS)) : 0;
              same(f.meter.querySelectorAll(".is-lit").length, lit, `${kind} ${f.name}: lit lamps`);
              same(f.meter.querySelectorAll(".is-peak").length, lit ? 1 : 0, `${kind} ${f.name}: one peak lamp`);
            }
            const big = faders.reduce((a, b) => (b.volume > a.volume ? b : a));
            big.range.value = "100";
            big.range.dispatchEvent(new Event("input", { bubbles: true }));
            same(big.meter.querySelectorAll(".is-lit").length, studio.LAMPS, `${kind}: the largest service at 100% lights every lamp`);
            const colors = new Set([...big.meter.children].map((lamp) => getComputedStyle(lamp).backgroundColor));
            same(colors.size, { solid: 1, shade: studio.LAMPS, peak: 2, zones: 3 }[kind], `${kind}: distinct lamp colours at full scale`);
            big.range.value = "0";
            big.range.dispatchEvent(new Event("input", { bubbles: true }));
            same(big.meter.querySelectorAll(".is-lit").length, 0, `${kind}: zero lights no lamp`);
          } finally {
            faders.forEach((f, i) => { f.handle.set(start[i]); f.range.dispatchEvent(new Event("input", { bubbles: true })); });
          }
        }
      });

      await selectRound("depth");
      const rowOf = (service) => F.services.length - 1 - F.services.indexOf(service);
      for (const mode of ["columns", "ridge"]) {
        const { field, knobs, look, readout, frame } = studio.depth[mode];
        await check(`depth ${mode}: painted, and a cell's top picks that cell`, () => {
          field.view({ yaw: -28, pitch: 38, rise: 1, scale: 1 }, { immediate: true });
          assert(painted(field.canvas) > 5000, "the canvas is painted");
          for (const [service, hour] of [["ingest", 14], ["query", 16], ["auth", 3]]) {
            const cell = { row: rowOf(service), col: hour };
            const [x, y] = field.cellPoint(cell.row, cell.col);
            same(field.pick(x, y), cell, `pick at ${service} ${hour}:00`);
          }
        });
        await check(`depth ${mode}: arrow keys read exact fixture numbers`, () => {
          field.canvas.focus();
          field.cursor({ row: rowOf("query"), col: 15 });
          key(field.canvas, "ArrowRight");
          const i = F.services.indexOf("query") * H + 16;
          const expected = `query / 16:00 / ${num(Math.round(frame.vol[i]))} events / ${window.wonk.fmt.pct(frame.rate[i], { digits: 1 })} errors / ${num(Math.round(frame.vol[i] * frame.rate[i]))} failed`;
          same(readout.textContent, expected, "readout");
          key(field.canvas, "Escape");
          assert(readout.textContent.startsWith("Move over the chart"), "Escape clears the readout");
        });
        await check(`depth ${mode}: Flat and 3D, knobs, and drag stay in step`, () => {
          const radio = (value) => look.querySelector(`input[value="${value}"]`);
          try {
            radio("flat").checked = true;
            radio("flat").dispatchEvent(new Event("change", { bubbles: true }));
            same([field.state.target.rise, field.state.target.pitch, field.state.target.yaw], [0, 90, 0], "flat view");
            assert(knobs.yaw.host.inert, "view knobs are inert while flat");
            radio("raised").checked = true;
            radio("raised").dispatchEvent(new Event("change", { bubbles: true }));
            same(field.state.target.rise, 1, "raised view");
            assert(!knobs.yaw.host.inert, "view knobs work again");
            knobs.yaw.set(10);
            same(field.state.target.yaw, 10, "the Turn knob turns the field");
            knobs.scale.set(50);
            same(field.state.target.scale, 0.5, "the Height knob scales the field");
            const box = field.canvas.getBoundingClientRect();
            const at = { clientX: box.left + 40, clientY: box.top + 40 };
            pointer(field.canvas, "pointerdown", at);
            pointer(field.canvas, "pointermove", { clientX: at.clientX + 40, clientY: at.clientY + 20 });
            pointer(field.canvas, "pointerup", { clientX: at.clientX + 40, clientY: at.clientY + 20 });
            same([field.state.target.yaw, field.state.target.pitch], [24, 44], "drag: 0.35 deg per px across, 0.3 deg per px down");
            same([knobs.yaw.value, knobs.pitch.value], [24, 44], "the knobs follow the drag");
          } finally {
            knobs.yaw.set(-28); knobs.pitch.set(38); knobs.scale.set(100);
          }
        });
      }
      await check("depth: the legend repaints for paper and back", () => {
        const swatch = () => document.querySelector("#depth-a .sk-legend i").style.background;
        const before = window.wonk.currentTheme ? window.wonk.currentTheme() : document.documentElement.getAttribute("data-theme") || "dark";
        const dark = swatch();
        const flip = before === "paper" ? "dark" : "paper";
        window.wonk.setTheme(flip);
        try {
          assert(K.tokens().paper === (flip === "paper"), "tokens follow the theme");
          assert(swatch() !== dark, "legend swatches change with the theme");
        } finally {
          window.wonk.setTheme(before === "paper" ? "paper" : "dark");
        }
        same(swatch(), dark, "legend swatches return");
      });

      await selectRound("time");
      for (const kind of ["play", "depth"]) {
        const part = studio.time[kind];
        const scrub = (day) => { part.strip.range.value = String(day); part.strip.range.dispatchEvent(new Event("input", { bubbles: true })); };
        await check(`time ${kind}: scrubbing lands on a whole day with that day's numbers`, async () => {
          scrub(30);
          await until(() => part.strip.t === 30, "the strip settles on day 30");
          same(part.day, 30, "day");
          same(part.answer.textContent, `${F.dayLabel(30)}: ${num(F.totals[30])} events`, "answer line");
          assert(part.sub.textContent.includes(F.dayLabel(23)) && part.sub.textContent.includes(num(F.totals[23])), `comparison line: ${part.sub.textContent}`);
          same(part.strip.range.getAttribute("aria-valuetext"), F.dayLabel(30), "aria-valuetext");
          if (kind === "depth") same(part.field.state.selected, 30, "the lit ridge");
          assert(painted(part.field.canvas) > 5000, "the field is painted");
          scrub(3);
          await until(() => part.strip.t === 3, "the strip settles on day 3");
          assert(part.sub.textContent.startsWith("No earlier week"), "days without a week before say so");
        });
        await check(`time ${kind}: Play moves time, Pause rests on a whole day, leaving the round stops it`, async () => {
          scrub(10);
          await until(() => part.strip.t === 10, "the strip settles on day 10");
          part.strip.playBtn.click();
          same([part.strip.playing, part.strip.playBtn.getAttribute("aria-pressed"), part.strip.playBtn.textContent], [true, "true", "Pause"], "playing state");
          await wait(350);
          assert(part.strip.t > 10, `time moved (${part.strip.t})`);
          part.strip.playBtn.click();
          assert(!part.strip.playing, "paused");
          await until(() => Number.isInteger(part.strip.t), "pause rests on a whole day");
          part.strip.playBtn.click();
          await selectRound("knobs");
          assert(!part.strip.playing, "leaving the round pauses playback");
          await selectRound("time");
          scrub(studio.DAY);
          await until(() => part.strip.t === studio.DAY, "back to the start day");
        });
      }
      await check("time: the week-before marks can be switched off and on", () => {
        const { ghost } = studio.time.play;
        ghost.checked = false;
        ghost.dispatchEvent(new Event("change", { bubbles: true }));
        ghost.checked = true;
        ghost.dispatchEvent(new Event("change", { bubbles: true }));
        assert(painted(studio.time.play.field.canvas) > 5000, "the field still paints");
      });

      await check("page: labels, ids, no native title, A and B switch", async () => {
        await selectRound("depth");
        const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
        same(ids.length, new Set(ids).size, "unique ids");
        assert(!document.querySelector("[title]"), "no native title attributes");
        for (const canvas of document.querySelectorAll("canvas:not([aria-hidden='true'])")) assert(canvas.getAttribute("aria-label"), "every visible-to-AT canvas has a label");
        for (const slider of document.querySelectorAll("[role='slider'], input[type='range']")) assert(slider.getAttribute("aria-label"), "every slider has a label");
        const only = (value) => { const r = document.querySelector(`input[name="studio-view"][value="${value}"]`); r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); };
        only("a");
        assert(getComputedStyle(document.querySelector("#depth [data-variant='b']")).display === "none", "A only hides B");
        only("both");
        assert(getComputedStyle(document.querySelector("#depth [data-variant='b']")).display !== "none", "A + B shows both");
        await selectRound("knobs");
      });

      return { passed: results.filter((r) => r.pass).length, failed: results.filter((r) => !r.pass).length, results };
    },
  };
})();
