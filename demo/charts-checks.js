/* ============================================================
   demo/charts-checks.js · browser-callable checks for wonk-charts.js
   (window.wonkCharts: plot)
   Runs headless via `npm test` (or `npm test -- charts`). By hand:
   load it on any page that already has wonk-tokens.css, wonk.css,
   the vendored d3 + Plot, and wonk-charts.js loaded (e.g.
   demo/index.html), then call:

     await wonkChartsChecks.run();

   Every chart renders into its own hidden fixture host, which is
   destroyed and removed afterwards. Checks that switch data-pair
   restore the original pair in a finally block. The chart checks do
   not depend on the host page's markup. The "gallery" checks at the
   end do: they drive the field section (window.catalogField, built by
   demo/catalog.js) and the channel strips of demo/index.html, recount
   every expected number from window.fieldFixture or the markup, and
   put the page back as they found it. No network calls. Returns
   { passed, failed, results } where each result is
   { name, pass, message } (message is "ok" on pass), and also prints
   a console.table().
   ============================================================ */
(() => {
  "use strict";

  const checks = [];
  function check(name, fn) { checks.push({ name, fn }); }

  function assert(cond, msg) {
    if (!cond) throw new Error(msg || "assertion failed");
  }

  // a hidden host, off screen but rendered (layout and clientWidth work)
  function withHost() {
    const host = document.createElement("div");
    host.style.cssText = "position:fixed; left:-9999px; top:0; width:800px;";
    document.body.appendChild(host);
    return host;
  }

  const frames = (n) => new Promise((resolve) => {
    const step = (left) => (left === 0 ? resolve() : requestAnimationFrame(() => step(left - 1)));
    step(n);
  });
  const same = (got, want, label) =>
    assert(JSON.stringify(got) === JSON.stringify(want), `${label}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);

  const root = document.documentElement;
  const PAIRS = ["metathesis", "glorpla", "demogorgon", "ancient", "flourish"];
  const computedSeries = () => {
    const css = getComputedStyle(root);
    return [1, 2, 3, 4, 5, 6].map((i) => css.getPropertyValue(`--ak-chart-${i}`).trim());
  };
  // the first pair (other than the current one) whose series differ
  function otherPair() {
    const start = root.getAttribute("data-pair");
    const before = JSON.stringify(computedSeries());
    try {
      for (const p of PAIRS) {
        if (p === start) continue;
        root.setAttribute("data-pair", p);
        if (JSON.stringify(computedSeries()) !== before) return p;
      }
    } finally {
      root.setAttribute("data-pair", start);
    }
    throw new Error("no pair with different chart series found");
  }

  const DATA = [{ k: "a", v: 3 }, { k: "b", v: 7 }, { k: "c", v: 5 }];
  const bars = (t) => ({ height: 160, marks: [Plot.barY(DATA, { x: "k", y: "v", fill: t.series[0], tip: true })] });
  const figureOf = (host) => host.querySelector(':scope > [role="img"]');

  // ============================================================
  // rendering and accessible name
  // ============================================================
  check("plot: el gets one figure/svg with role=img and aria-label = label; t.width is the element's clientWidth; a legend figure spans el", () => {
    const host = withHost();
    let chart;
    let seen;
    try {
      chart = wonkCharts.plot(host, (t) => { seen = t; return bars(t); }, { label: "Fixture bars" });
      const fig = figureOf(host);
      assert(fig, `host should hold a [role=img] child, got ${host.innerHTML.slice(0, 120)}`);
      assert(/^(figure|svg)$/i.test(fig.tagName), `the role=img element should be a figure or svg, got ${fig.tagName}`);
      assert(fig.getAttribute("aria-label") === "Fixture bars", `aria-label should be "Fixture bars", got ${JSON.stringify(fig.getAttribute("aria-label"))}`);
      assert(fig.tagName.toLowerCase() === "svg" || fig.querySelector("svg"), "the figure should be or contain the rendered Plot svg");
      assert(seen && seen.width === host.clientWidth, `t.width should be ${host.clientWidth}, got ${seen && seen.width}`);
      assert(typeof chart.render === "function" && typeof chart.destroy === "function", "the controller should have render() and destroy()");
      assert(Object.isFrozen(wonkCharts), "window.wonkCharts should be frozen");

      // a legend makes Plot return a <figure>; it must span el, not shrink the svg
      chart = wonkCharts.plot(host, (t) => ({
        height: 160,
        color: { domain: ["a", "b", "c"], range: t.series, legend: true },
        marks: [Plot.barY(DATA, { x: "k", y: "v", fill: "k" })],
      }), { label: "Fixture legend" });
      const legendFig = figureOf(host);
      assert(legendFig && legendFig.tagName === "FIGURE", `a legend should render a figure, got ${legendFig && legendFig.tagName}`);
      const svgW = Math.round([...legendFig.querySelectorAll("svg")].pop().getBoundingClientRect().width);
      const figW = Math.round(legendFig.getBoundingClientRect().width);
      assert(figW === host.clientWidth && svgW === host.clientWidth,
        `the figure and its chart svg should be ${host.clientWidth}px wide, got figure ${figW}px, svg ${svgW}px`);
    } finally {
      if (chart) chart.destroy();
      host.remove();
    }
  });

  check("plot: a missing or empty label throws and renders nothing", () => {
    assert(window.wonkCharts && typeof window.wonkCharts.plot === "function", "window.wonkCharts.plot should exist");
    const host = withHost();
    try {
      for (const opts of [undefined, {}, { label: "" }, { label: "   " }]) {
        let error = null;
        try {
          wonkCharts.plot(host, bars, opts);
        } catch (err) {
          error = err;
        }
        assert(error instanceof Error && /label/.test(error.message),
          `plot() with options ${JSON.stringify(opts)} should throw an Error naming label, got ${error && error.message}`);
        assert(host.childNodes.length === 0, `nothing should render after a throw, got ${host.innerHTML.slice(0, 120)}`);
      }
    } finally {
      host.remove();
    }
  });

  // ============================================================
  // tokens
  // ============================================================
  check("tokens: build receives t.series (6 non-empty strings equal to the computed --ak-chart-1..6) plus ink, muted, grid, ground, font", () => {
    const host = withHost();
    let chart;
    let t;
    try {
      chart = wonkCharts.plot(host, (tokens) => { t = tokens; return bars(tokens); }, { label: "Fixture tokens" });
      assert(t && Array.isArray(t.series), "build should receive t.series as an array");
      assert(t.series.length === 6, `t.series should have 6 entries, got ${t.series.length}`);
      assert(t.series.every((s) => typeof s === "string" && s.length > 0), `every series entry should be a non-empty string, got ${JSON.stringify(t.series)}`);
      same(t.series, computedSeries(), "t.series");
      const css = getComputedStyle(root);
      const v = (n) => css.getPropertyValue(n).trim();
      same(
        { ink: t.ink, muted: t.muted, grid: t.grid, ground: t.ground, font: t.font },
        { ink: v("--ak-ink-2"), muted: v("--ak-ink-3"), grid: v("--ak-hairline"), ground: v("--ak-ground"), font: v("--ak-font-mono") },
        "t.ink/muted/grid/ground/font"
      );
    } finally {
      if (chart) chart.destroy();
      host.remove();
    }
  });

  check("theme: switching <html data-pair> re-renders within 2 frames with the new series", async () => {
    const host = withHost();
    const start = root.getAttribute("data-pair");
    const next = otherPair();
    const calls = [];
    let chart;
    try {
      chart = wonkCharts.plot(host, (t) => { calls.push(t.series.slice()); return bars(t); }, { label: "Fixture theme" });
      assert(calls.length === 1, `build should run once on plot(), ran ${calls.length} times`);
      root.setAttribute("data-pair", next);
      await frames(2);
      assert(calls.length >= 2, `build should run again within 2 frames of the pair switch, ran ${calls.length} times`);
      assert(JSON.stringify(calls[calls.length - 1]) !== JSON.stringify(calls[0]), "the series passed to build should change with the pair");
      same(calls[calls.length - 1], computedSeries(), `t.series after switching to ${next}`);
      assert(figureOf(host) && host.querySelectorAll(':scope > [role="img"]').length === 1, "exactly one figure after the re-render");
    } finally {
      root.setAttribute("data-pair", start);
      await frames(2);
      if (chart) chart.destroy();
      host.remove();
    }
  });

  // ============================================================
  // table view
  // ============================================================
  check("table: a Show table button (aria-expanded=false, aria-controls) toggles a table with one row per datum; the plain fallback works without wonkData", () => {
    const columns = [{ key: "k", label: "key" }, { key: "v", label: "value", type: "num" }];
    const host = withHost();
    let chart;
    const verify = (where) => {
      const btn = host.querySelector(":scope > button.wonk-btn.wonk-btn--quiet");
      assert(btn, `${where}: a button.wonk-btn.wonk-btn--quiet should follow the chart`);
      assert(btn.type === "button", `${where}: the toggle should be type=button`);
      assert(btn.textContent.trim() === "Show table", `${where}: the button should read "Show table", got ${JSON.stringify(btn.textContent)}`);
      assert(btn.getAttribute("aria-expanded") === "false", `${where}: aria-expanded should start "false"`);
      const panel = document.getElementById(btn.getAttribute("aria-controls") || "");
      assert(panel && host.contains(panel), `${where}: aria-controls should name the table container inside el`);
      assert(panel.hidden, `${where}: the table container should start hidden`);
      btn.click();
      assert(btn.getAttribute("aria-expanded") === "true" && btn.textContent.trim() === "Hide table", `${where}: after a click the button should read "Hide table" with aria-expanded="true"`);
      assert(!panel.hidden, `${where}: the table container should be visible after a click`);
      const table = panel.querySelector("table.wonk-table");
      assert(table, `${where}: the container should hold a table.wonk-table`);
      const rows = [...table.querySelectorAll("tbody tr:not(.wonk-row-detail)")];
      assert(rows.length === DATA.length, `${where}: expected ${DATA.length} body rows, got ${rows.length}`);
      same(rows.map((tr) => tr.cells[0].textContent.trim()), DATA.map((d) => d.k), `${where}: first-column cells`);
      btn.click();
      assert(panel.hidden && btn.getAttribute("aria-expanded") === "false" && btn.textContent.trim() === "Show table", `${where}: a second click should hide the table again`);
      return table;
    };
    const saved = window.wonkData;
    try {
      assert(window.wonkData && typeof window.wonkData.table === "function", "this page should load wonk-data.js (wonkData.table)");
      chart = wonkCharts.plot(host, bars, { label: "Fixture table", table: { columns, rows: DATA } });
      const table = verify("with wonkData");
      assert(table.closest(".wonk-table-scroll[role=region]"), "with wonkData: the table should come from wonkData.table (inside its .wonk-table-scroll region)");
      chart.destroy();
      chart = null;

      window.wonkData = undefined;
      chart = wonkCharts.plot(host, bars, { label: "Fixture fallback", table: { columns, rows: DATA } });
      verify("fallback");
      same([...host.querySelectorAll("thead th")].map((th) => th.textContent.trim()), ["key", "value"], "fallback: header labels");
    } finally {
      window.wonkData = saved;
      if (chart) chart.destroy();
      host.remove();
    }
  });

  // ============================================================
  // lifecycle
  // ============================================================
  check("lifecycle: plot() twice on one el leaves one figure (and one table toggle); destroy() empties el and stops re-rendering", async () => {
    const host = withHost();
    const start = root.getAttribute("data-pair");
    const next = otherPair();
    let chart;
    let builds = 0;
    const build = (t) => { builds++; return bars(t); };
    try {
      wonkCharts.plot(host, build, { label: "First", table: { columns: [{ key: "k" }], rows: DATA } });
      chart = wonkCharts.plot(host, build, { label: "Second", table: { columns: [{ key: "k" }], rows: DATA } });
      const figs = host.querySelectorAll(':scope > [role="img"]');
      assert(figs.length === 1, `expected one figure after two plot() calls, got ${figs.length}`);
      assert(figs[0].getAttribute("aria-label") === "Second", "the second call's label should win");
      assert(host.querySelectorAll(":scope > button").length === 1, `expected one table toggle, got ${host.querySelectorAll(":scope > button").length}`);
      assert(host.querySelectorAll("table").length === 1, `expected one table, got ${host.querySelectorAll("table").length}`);

      chart.destroy();
      assert(host.childNodes.length === 0, `destroy() should empty el, got ${host.innerHTML.slice(0, 120)}`);
      const after = builds;
      root.setAttribute("data-pair", next);
      await frames(2);
      assert(builds === after, `build should not run after destroy(), ran ${builds - after} more times`);
      assert(host.childNodes.length === 0, "el should stay empty after a pair switch");
      chart.destroy(); // a second destroy is a no-op
    } finally {
      root.setAttribute("data-pair", start);
      await frames(2);
      if (chart) chart.destroy();
      host.remove();
    }
  });

  // ============================================================
  // click-through
  // ============================================================
  check("onClick: a click on the figure calls onClick(figure.value) when value is set, and not when it is null", () => {
    const host = withHost();
    let chart;
    const got = [];
    try {
      chart = wonkCharts.plot(host, bars, { label: "Fixture click", onClick: (d) => got.push(d) });
      const fig = figureOf(host);
      assert(fig, "a figure should render");
      fig.value = null;
      fig.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      assert(got.length === 0, `onClick should not run while figure.value is null, ran ${got.length} times`);
      fig.value = DATA[1];
      fig.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      assert(got.length === 1 && got[0] === DATA[1], `onClick should receive figure.value once, got ${JSON.stringify(got)}`);
    } finally {
      if (chart) chart.destroy();
      host.remove();
    }
  });

  check("onClick: a click that calls onClick clears Plot's pinned tip: the chart re-renders on the next frame (a new figure, value null)", async () => {
    const host = withHost();
    let chart;
    const got = [];
    try {
      chart = wonkCharts.plot(host, bars, { label: "Fixture pin", onClick: (d) => got.push(d) });
      const fig = figureOf(host);
      const bar = fig.querySelectorAll("rect")[1];
      assert(bar, "the fixture should render bar rects");
      const box = bar.getBoundingClientRect();
      const at = { bubbles: true, clientX: box.left + box.width / 2, clientY: box.top + box.height / 2, pointerType: "mouse" };
      // Plot pins its tip on pointerdown while it points at a datum
      fig.dispatchEvent(new PointerEvent("pointermove", at));
      bar.dispatchEvent(new PointerEvent("pointerdown", { ...at, buttons: 1 }));
      fig.dispatchEvent(new PointerEvent("pointermove", { ...at, clientX: at.clientX + 300 }));
      assert(fig.value === DATA[1], `the pointer should pin DATA[1], got ${JSON.stringify(fig.value)}`);
      bar.dispatchEvent(new MouseEvent("click", { ...at }));
      assert(got.length === 1 && got[0] === DATA[1], `onClick should receive the pinned datum once, got ${JSON.stringify(got)}`);
      await frames(2);
      const next = figureOf(host);
      assert(next && next !== fig, "the chart should re-render (a new figure element) after onClick");
      assert(next.value === null, `the new figure's value should be null (no pinned tip), got ${JSON.stringify(next.value)}`);
      assert(host.querySelectorAll(':scope > [role="img"]').length === 1, "exactly one figure after the re-render");
    } finally {
      if (chart) chart.destroy();
      host.remove();
    }
  });

  check("onClick: a click on a legend swatch does not call onClick, even with a stale figure.value", () => {
    const host = withHost();
    let chart;
    const got = [];
    try {
      chart = wonkCharts.plot(host, (t) => ({
        height: 160,
        color: { domain: ["a", "b", "c"], range: t.series, legend: true },
        marks: [Plot.barY(DATA, { x: "k", y: "v", fill: "k", tip: true })],
      }), { label: "Fixture legend click", onClick: (d) => got.push(d) });
      const fig = figureOf(host);
      assert(fig && fig.tagName === "FIGURE", `a legend should render a figure, got ${fig && fig.tagName}`);
      const swatch = fig.querySelector(':scope > div [class$="-swatch"]');
      assert(swatch, "the legend should render swatches");
      fig.value = DATA[1];
      swatch.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      assert(got.length === 0, `a legend click should not call onClick, got ${JSON.stringify(got)}`);
      const plotSvg = fig.querySelector(":scope > svg:last-of-type");
      plotSvg.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      assert(got.length === 1 && got[0] === DATA[1], `a click on the plot svg should call onClick(figure.value), got ${JSON.stringify(got)}`);
    } finally {
      if (chart) chart.destroy();
      host.remove();
    }
  });

  // ============================================================
  // failure leaves nothing behind
  // ============================================================
  check("plot: a table option that throws leaves el empty and registers nothing (a later pair switch does not call build)", async () => {
    const host = withHost();
    const start = root.getAttribute("data-pair");
    const next = otherPair();
    let builds = 0;
    const build = (t) => { builds++; return bars(t); };
    try {
      let error = null;
      try {
        wonkCharts.plot(host, build, { label: "Fixture bad table", table: { columns: [{ key: "v", type: "bogus" }], rows: DATA } });
      } catch (err) {
        error = err;
      }
      assert(error instanceof Error, "plot() with a bogus table column type should throw");
      assert(host.childNodes.length === 0, `el should be empty after the throw, got ${host.innerHTML.slice(0, 120)}`);
      const after = builds;
      root.setAttribute("data-pair", next);
      await frames(2);
      assert(builds === after, `build should not run after the failed plot(), ran ${builds - after} more times`);
      assert(host.childNodes.length === 0, "el should stay empty after a pair switch");
    } finally {
      root.setAttribute("data-pair", start);
      await frames(2);
      host.remove();
    }
  });

  check("plot: on a live chart, a table option that throws leaves the chart and its table as they were", () => {
    const host = withHost();
    let chart;
    try {
      chart = wonkCharts.plot(host, bars, { label: "Live", table: { columns: [{ key: "k" }], rows: DATA } });
      const fig = figureOf(host);
      const panel = host.querySelector(".wonk-chart-table");
      const rowsBefore = panel.querySelectorAll("tbody tr").length;
      let error = null;
      try {
        wonkCharts.plot(host, bars, { label: "Broken", table: { columns: [{ key: "v", type: "bogus" }], rows: DATA } });
      } catch (err) {
        error = err;
      }
      assert(error instanceof Error, "the second plot() with a bogus table column type should throw");
      assert(figureOf(host) === fig && fig.getAttribute("aria-label") === "Live", "the live figure should stay in place with its label");
      const panelNow = host.querySelector(".wonk-chart-table");
      assert(panelNow && panelNow.querySelectorAll("tbody tr").length === rowsBefore, `the table should keep its ${rowsBefore} rows`);
      assert(host.querySelectorAll(":scope > button").length === 1, "one table toggle should remain");
    } finally {
      if (chart) chart.destroy();
      host.remove();
    }
  });

  // ============================================================
  // gallery: the field section and the strips of demo/index.html
  // ============================================================
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function until(test, message, ms = 2500) {
    const end = performance.now() + ms;
    while (performance.now() < end) { if (test()) return; await frames(1); }
    throw new Error(`timed out: ${message}`);
  }
  const near = (got, want, label) => assert(Math.abs(got - want) < 1e-9, `${label}: expected ${want}, got ${got}`);
  const key = (el, name) => el.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
  // setPointerCapture needs a pointerId, and the field turns on button 0 only
  const pointer = (el, type, props = {}) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, button: 0, ...props }));
  const painted = (canvas) => {
    const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count++;
    return count;
  };
  const choose = (set, value) => set.querySelector(`input[value="${value}"]`).click();
  const scrub = (strip, index) => { strip.range.value = String(index); strip.range.dispatchEvent(new Event("input", { bubbles: true })); };
  const move = (range, value, commit) => {
    range.value = String(value);
    range.dispatchEvent(new Event("input", { bubbles: true }));
    if (commit) range.dispatchEvent(new Event("change", { bubbles: true }));
  };
  // the gallery's live parts plus plain recounts from the fixture
  function gallery() {
    const G = window.catalogField;
    const F = window.fieldFixture;
    assert(G && F, "window.catalogField and window.fieldFixture should exist: the gallery checks run on demo/index.html");
    const H = F.hours;
    const S = F.services.length;
    const fmt = window.wonk.fmt;
    const failedAt = (day, i) => Math.round(F.frames[day].vol[i] * F.frames[day].rate[i]);
    return {
      G, F, H, S,
      fields: [["ridges", G.ridges], ["columns", G.columns]],
      headline(day) {
        const { vol, rate } = F.frames[day];
        let events = 0;
        let failed = 0;
        let worst = 0;
        for (let i = 0; i < S * H; i++) {
          events += vol[i];
          failed += failedAt(day, i);
          if (vol[i] * rate[i] > vol[worst] * rate[worst]) worst = i;
        }
        return {
          answer: `${F.dayLabel(day)}: ${fmt.num(events)} events, ${fmt.num(failed)} failed`,
          sub: `Most failed events: ${F.services[Math.floor(worst / H)]} at ${F.hourLabel(worst % H)}, ${fmt.num(failedAt(day, worst))} of ${fmt.num(vol[worst])}.`,
        };
      },
      // the highest cell of a day, as a field cell: row 0 is the last service
      peak(day) {
        const { vol } = F.frames[day];
        let top = 0;
        for (let i = 1; i < S * H; i++) if (vol[i] > vol[top]) top = i;
        return { row: S - 1 - Math.floor(top / H), col: top % H };
      },
      cellText(day, cell) {
        const service = S - 1 - cell.row;
        const i = service * H + cell.col;
        const { vol, rate } = F.frames[day];
        return `${F.dayLabel(day)} / ${F.services[service]} / ${F.hourLabel(cell.col)} / ${fmt.num(Math.round(vol[i]))} events / ${fmt.pct(rate[i], { digits: 1 })} errors / ${fmt.num(failedAt(day, i))} failed`;
      },
    };
  }

  check("gallery field: ridges and columns are painted and labelled, sit side by side on wide screens, and lead with the start day's computed numbers", async () => {
    const { G, F, fields, headline, peak } = gallery();
    await until(() => G.strip.t === G.DAY, "the strip rests on the start day");
    same([G.ridges.mode, G.columns.mode], ["ridge", "columns"], "the two forms");
    for (const [name, field] of fields) {
      const { canvas } = field;
      assert(canvas === document.querySelector(`#field #field-${name}.wonk-field-plot > canvas`), `${name}: the canvas sits in #field-${name}`);
      assert(painted(canvas) > 5000, `${name}: the canvas should be painted, got ${painted(canvas)} pixels`);
      same([canvas.getAttribute("role"), canvas.tabIndex], ["img", 0], `${name}: role and tab stop`);
      assert(canvas.getAttribute("aria-label").includes("Arrow keys"), `${name}: the label names the keys`);
      same(field.state.peak, peak(G.DAY), `${name}: the highest cell of the start day`);
    }
    const a = G.ridges.canvas.getBoundingClientRect();
    const b = G.columns.canvas.getBoundingClientRect();
    same([Math.round(a.width), Math.round(a.height)], [Math.round(b.width), Math.round(b.height)], "both fields are the same size");
    if (window.innerWidth >= 1200) {
      assert(Math.abs(a.top - b.top) < 1 && a.right < b.left, `ridges should sit left of columns at ${window.innerWidth}px, got ridges ${Math.round(a.left)},${Math.round(a.top)} and columns ${Math.round(b.left)},${Math.round(b.top)}`);
      assert(a.width / a.height > 1.2 && a.width / a.height < 1.4, `each panel should be about 1.3:1, got ${(a.width / a.height).toFixed(2)}`);
    }
    same([G.day, G.answer.textContent, G.sub.textContent], [G.DAY, headline(G.DAY).answer, headline(G.DAY).sub], "the headline");
    assert(/\d,\d{3}/.test(G.answer.textContent), `the headline groups its quantities: ${G.answer.textContent}`);
    same([G.readout.getAttribute("aria-live"), G.readout.textContent], ["polite", G.IDLE], "the shared readout at rest");
    const section = document.getElementById("field");
    same([section.querySelectorAll(".wonk-field-plot").length, section.querySelectorAll(".wonk-time-range").length, section.querySelectorAll(".wonk-field-readout").length, section.querySelectorAll(".wonk-segmented").length],
      [2, 1, 1, 1], "two fields, one time strip, one readout, one switch");
    same([...section.querySelectorAll(".wonk-field-legend-item")].map((item) => item.textContent), F.rateLabels, "one legend, in band order");
    assert(section.querySelector(".wonk-freshness .wonk-badge").textContent === "fixture", "the data is labelled as a fixture");
    assert(!section.querySelector("[title]"), "no native title attributes in the section");
  });

  check("gallery field: the Flat / 3D switch sets both fields' view targets, and each field returns to the angle it was turned to", async () => {
    const { G, fields } = gallery();
    const flat = { yaw: 0, pitch: 90, rise: 0, scale: 1 };
    const raised = { yaw: -28, pitch: 38, rise: 1, scale: 1 };
    const box = G.ridges.canvas.getBoundingClientRect();
    const at = { clientX: box.left + 40, clientY: box.top + 40 };
    const to = { clientX: at.clientX + 40, clientY: at.clientY + 20 };
    const drag = (from, end) => { pointer(G.ridges.canvas, "pointerdown", from); pointer(G.ridges.canvas, "pointermove", end); pointer(G.ridges.canvas, "pointerup", end); };
    let turned = false;
    try {
      for (const [name, field] of fields) same(field.state.target, raised, `${name}: starts raised`);
      choose(G.lookSet, "flat");
      for (const [name, field] of fields) same(field.state.target, flat, `${name}: flat target`);
      await until(() => fields.every(([, field]) => field.state.shown.rise === 0), "both fields lie flat");
      for (const [name, field] of fields) assert(painted(field.canvas) > 5000, `${name}: the flat field is painted`);
      choose(G.lookSet, "raised");
      for (const [name, field] of fields) same(field.state.target, raised, `${name}: raised target`);
      await until(() => fields.every(([, field]) => field.state.shown.rise === 1), "both fields are raised");

      drag(at, to);
      turned = true;
      near(G.ridges.state.target.yaw, -28 + 40 * 0.35, "a drag turns the ridges: yaw");
      near(G.ridges.state.target.pitch, 38 + 20 * 0.3, "a drag turns the ridges: pitch");
      same(G.columns.state.target, raised, "the drag leaves the columns alone");
      choose(G.lookSet, "flat");
      choose(G.lookSet, "raised");
      near(G.ridges.state.target.yaw, -14, "3D returns the ridges to the turned yaw");
      near(G.ridges.state.target.pitch, 44, "3D returns the ridges to the turned pitch");
      same(G.columns.state.target, raised, "3D returns the columns to their own angle");
    } finally {
      choose(G.lookSet, "raised");
      if (turned) drag(to, at);
    }
    near(G.ridges.state.target.yaw, -28, "the reverse drag returns the yaw");
    near(G.ridges.state.target.pitch, 38, "the reverse drag returns the pitch");
  });

  check("gallery field: a scrub to another day updates the headline to that day's computed numbers and both fields' data", async () => {
    const { G, F, H, S, fields, headline, peak } = gallery();
    const { strip } = G;
    // a day whose highest cell is another cell, so the fields must redraw other data
    let other = -1;
    for (let d = 0; d < F.days && other < 0; d++) if (JSON.stringify(peak(d)) !== JSON.stringify(peak(G.DAY))) other = d;
    assert(other >= 0, "the fixture should hold a day whose highest cell differs from the start day's");
    const cell = peak(G.DAY);
    const i = (S - 1 - cell.row) * H + cell.col;
    assert(F.frames[other].vol[i] < F.frames[G.DAY].vol[i], "the start day's highest cell is lower on the other day");
    const before = fields.map(([, field]) => ({ pixels: field.canvas.toDataURL(), y: field.cellPoint(cell.row, cell.col)[1] }));
    try {
      scrub(strip, other);
      assert(strip.index === other, `the scrub targets day ${other}`);
      await until(() => strip.t === other, `the strip settles on day ${other}`);
      same([strip.range.value, strip.range.getAttribute("aria-valuetext")], [String(other), F.dayLabel(other)], "the native range");
      same([G.day, G.answer.textContent, G.sub.textContent], [other, headline(other).answer, headline(other).sub], "the headline");
      fields.forEach(([name, field], n) => {
        same(field.state.peak, peak(other), `${name}: the highest cell is the other day's`);
        assert(field.cellPoint(cell.row, cell.col)[1] > before[n].y, `${name}: the start day's highest cell draws lower`);
        assert(field.canvas.toDataURL() !== before[n].pixels, `${name}: the drawing changed`);
      });
      for (const [row, col] of [[0, 14], [1, 16], [S - 1, 3]]) same(G.columns.cellPoint(row, col), G.ridges.cellPoint(row, col), `both fields draw cell ${row},${col} at the same point`);
      same(G.readout.textContent, G.IDLE, "a scrub leaves the readout at rest");
    } finally {
      strip.set(G.DAY);
      await until(() => strip.t === G.DAY, "back to the start day");
    }
    same([G.day, G.answer.textContent], [G.DAY, headline(G.DAY).answer], "the headline returns with the day");
  });

  check("gallery field: arrow keys on each field write exact fixture numbers to the shared readout and mark the same cell on the other field", () => {
    const { G, H, S, fields, peak, cellText } = gallery();
    try {
      for (const [name, field] of fields) {
        const twin = field === G.ridges ? G.columns : G.ridges;
        const top = peak(G.DAY);
        field.canvas.focus();
        assert(document.activeElement === field.canvas, `${name}: the canvas takes focus`);
        key(field.canvas, "ArrowDown");
        same(field.state.cursor, top, `${name}: with no reading, the first key starts at the highest cell`);
        same(G.readout.textContent, cellText(G.DAY, top), `${name}: the highest cell, by a plain recount`);
        same(twin.state.cursor, top, `${name}: the other field marks the same cell`);
        const right = { row: top.row, col: Math.min(H - 1, top.col + 1) };
        key(field.canvas, "ArrowRight");
        same([field.state.cursor, twin.state.cursor], [right, right], `${name}: ArrowRight moves both`);
        same(G.readout.textContent, cellText(G.DAY, right), `${name}: ArrowRight`);
        assert(/ \d{1,3},\d{3} events /.test(G.readout.textContent), `${name}: the readout groups its quantities: ${G.readout.textContent}`);
        const down = { row: Math.min(S - 1, right.row + 1), col: right.col };
        key(field.canvas, "ArrowDown");
        same(G.readout.textContent, cellText(G.DAY, down), `${name}: ArrowDown reads the row in front`);
        key(field.canvas, "Home");
        same(G.readout.textContent, cellText(G.DAY, { row: down.row, col: 0 }), `${name}: Home`);
        key(field.canvas, "End");
        same(G.readout.textContent, cellText(G.DAY, { row: down.row, col: H - 1 }), `${name}: End`);
        key(field.canvas, "Escape");
        same([field.state.cursor, twin.state.cursor, G.readout.textContent], [null, null, G.IDLE], `${name}: Escape clears both fields and the readout`);
        field.canvas.blur();
      }
      // a reading made on one field moves on from the other
      key(G.ridges.canvas, "ArrowDown");
      key(G.columns.canvas, "ArrowLeft");
      const left = { row: peak(G.DAY).row, col: Math.max(0, peak(G.DAY).col - 1) };
      same([G.ridges.state.cursor, G.columns.state.cursor, G.readout.textContent], [left, left, cellText(G.DAY, left)], "the columns continue the reading the ridges started");
      // the pointer reads too, from either field
      const [x, y] = G.columns.cellPoint(1, 16);
      const box = G.columns.canvas.getBoundingClientRect();
      pointer(G.columns.canvas, "pointermove", { clientX: box.left + x, clientY: box.top + y });
      same([G.columns.state.cursor, G.ridges.state.cursor, G.readout.textContent], [{ row: 1, col: 16 }, { row: 1, col: 16 }, cellText(G.DAY, { row: 1, col: 16 })], "the pointer on the columns");
      pointer(G.columns.canvas, "pointerleave");
      same([G.columns.state.cursor, G.ridges.state.cursor, G.readout.textContent], [null, null, G.IDLE], "pointerleave clears both fields and the readout");
    } finally {
      G.ridges.cursor(null);
      G.columns.cursor(null);
    }
  });

  check("gallery field: Play advances both fields, and Pause rests on a whole index with that day's headline", async () => {
    const { G, F, fields, headline, peak } = gallery();
    const { strip } = G;
    const button = strip.playButton;
    try {
      strip.set(10);
      await until(() => strip.t === 10, "the strip settles on index 10");
      const before = fields.map(([, field]) => field.canvas.toDataURL());
      button.click();
      same([strip.playing, button.getAttribute("aria-pressed"), button.textContent], [true, "true", "Pause"], "playing state");
      await wait(400);
      assert(strip.t > 10, `time moved (${strip.t})`);
      button.click();
      same([strip.playing, button.getAttribute("aria-pressed"), button.textContent], [false, "false", "Play"], "paused state");
      await until(() => Number.isInteger(strip.t) && strip.t === strip.index, "Pause rests on a whole index");
      const rest = strip.index;
      assert(rest > 10 && rest < F.days, `Pause rests on a later day, got ${rest}`);
      same(strip.range.getAttribute("aria-valuetext"), F.dayLabel(rest), "aria-valuetext after the pause");
      same([G.day, G.answer.textContent, G.sub.textContent], [rest, headline(rest).answer, headline(rest).sub], "the headline is the resting day's");
      fields.forEach(([name, field], n) => {
        same(field.state.peak, peak(rest), `${name}: the highest cell is the resting day's`);
        assert(field.canvas.toDataURL() !== before[n], `${name}: the drawing changed`);
      });
    } finally {
      strip.pause();
      strip.set(G.DAY);
      await until(() => strip.t === G.DAY, "back to the start day");
    }
  });

  check("gallery instruments: each strip meter lights its computed reading, the switch sets the meter kind on all four, and the zones fader says its zone in words", () => {
    const fmt = window.wonk.fmt;
    const bank = document.getElementById("instr-strip-bank");
    assert(bank && bank.classList.contains("wonk-strips"), "#instr-strip-bank should be the .wonk-strips bank of demo/index.html");
    const strips = [...bank.querySelectorAll(".wonk-strip")];
    same(strips.length, 4, "four strips");
    const volumes = strips.map((el) => Number(el.dataset.volume));
    const top = Math.max(...volumes);
    const all = volumes.reduce((sum, v) => sum + v, 0);
    const expectBank = (where) => {
      let total = 0;
      strips.forEach((el, n) => {
        const kept = Math.round((volumes[n] * el.wonkStrip.value) / 100);
        total += kept;
        const lamps = kept > 0 ? Math.max(1, Math.round((kept / top) * 20)) : 0;
        same(el.querySelectorAll(".wonk-strip-meter i.is-lit").length, lamps, `${where}: lit lamps on ${el.querySelector("legend").textContent}`);
        same(el.querySelector(".wonk-strip-reading").textContent, `${fmt.compact(kept, { digits: 1 })} kept`, `${where}: reading text`);
        near(el.wonkStrip.reading, kept / top, `${where}: the meter's reading`);
      });
      same(document.getElementById("instr-strip-total").textContent, `${fmt.num(total)} of ${fmt.num(all)} events kept per day.`, `${where}: total line`);
    };
    const kindSet = document.getElementById("instr-strip-meter");
    const first = strips[0].querySelector(".wonk-range");
    const start = first.value;
    const fader = document.querySelector("#instr-zones .wonk-fader");
    const quota = fader.querySelector(".wonk-range");
    const quotaStart = quota.value;
    const state = document.getElementById("instr-zones-state");
    const zoneText = (value) => `${fmt.num(value)} of ${fmt.num(Number(quota.max))} rows, ${fmt.pct(value / Number(quota.max))} of the fixture limit.`;
    try {
      expectBank("at rest");
      move(first, 100);
      expectBank("with the first strip at 100");
      same(strips[0].querySelectorAll(".wonk-strip-meter i.is-lit").length, 20, "the largest volume at 100 lights every lamp");
      choose(kindSet, "zones");
      same(strips.map((el) => el.dataset.meter), ["zones", "zones", "zones", "zones"], "the switch sets zones on all four");
      assert(strips[0].querySelector('.wonk-strip-meter i.is-lit[data-zone="err"]'), "a full zones meter lights its error zone");
      choose(kindSet, "shade");
      same(strips.map((el) => el.dataset.meter), ["shade", "shade", "shade", "shade"], "and back to shaded");

      same(fader.dataset.fill, "zones", "the fader uses the zones fill");
      for (const [value, word] of [[20000, "clear"], [38000, "near the limit"], [46000, "at the limit"]]) {
        move(quota, value);
        same(state.firstElementChild.textContent, zoneText(value), `zones fader at ${value}: the sentence`);
        assert(state.querySelector(".wonk-badge").textContent.includes(word), `zones fader at ${value}: the badge should say "${word}", got "${state.querySelector(".wonk-badge").textContent}"`);
        same(fader.querySelector(".wonk-fader-exact").value, fmt.num(value), `zones fader at ${value}: grouped exact entry`);
      }
    } finally {
      choose(kindSet, "shade");
      move(first, start, true);
      move(quota, quotaStart, true);
    }
    expectBank("restored");
  });

  // ============================================================
  // runner
  // ============================================================
  async function run() {
    const results = [];
    for (const { name, fn } of checks) {
      try {
        await fn();
        results.push({ name, pass: true, message: "ok" });
        console.log("PASS " + name);
      } catch (err) {
        results.push({ name, pass: false, message: (err && err.message) || String(err) });
        console.error("FAIL " + name + ": " + ((err && err.message) || err));
      }
    }
    try { console.table(results); } catch { /* console.table not available in some hosts */ }
    const failed = results.filter((r) => !r.pass);
    console.log(`wonkChartsChecks: ${results.length - failed.length}/${results.length} passed`);
    return { passed: results.length - failed.length, failed: failed.length, results };
  }

  window.wonkChartsChecks = { run, checks };
})();
