// ============================================================
// demo/studio-knob.js · two knob candidates for round 11
// Prototype only. Same contract as the shipped wonk.knob: "input"
// while the value moves, "change" once a gesture commits, a draft
// value and nothing more. The value updates before any effect plays.
//
//   studioKnob(host, { variant: "arc" | "cap", label, min, max, step,
//                      value, def, unit }) -> { value, set, destroy }
//
//   arc: drag up or down, 160px for the full range, Shift for 1/10
//        speed, pointer and ring glide to the value.
//   cap: drag around the cap, the value follows the angle, each
//        step is a detent with a lamp ring.
//   both: arrows, PageUp/PageDown, Home/End, double-click resets to
//        the default, click the number for grouped exact entry.
// ============================================================
(() => {
  "use strict";
  const K = window.studioKit;
  const NS = "http://www.w3.org/2000/svg";
  const C = 38;            // centre of the 76px viewBox
  const SWEEP = 270;       // degrees of travel
  const START = 135;       // svg angle (clockwise from 3 o'clock) of the minimum
  const ARC_R = 33;
  const ARC_LEN = 2 * Math.PI * ARC_R;
  const LAMPS = 21;
  const DRAG_PX = 160;     // arc: pixels for the full range
  const GLIDE_MS = 55;

  const svgEl = (tag, attrs = {}) => {
    const n = document.createElementNS(NS, tag);
    for (const k of Object.keys(attrs)) n.setAttribute(k, attrs[k]);
    return n;
  };
  const polar = (r, deg) => [C + r * Math.cos((deg * Math.PI) / 180), C + r * Math.sin((deg * Math.PI) / 180)];

  function knob(host, options) {
    if (host.skKnob) return host.skKnob;
    const { variant, label, min, max, step = 1, unit = "" } = options;
    if (variant !== "arc" && variant !== "cap") throw new Error(`studioKnob: variant must be "arc" or "cap", got ${variant}`);
    if (!label) throw new Error("studioKnob: label is required");
    if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max) throw new Error("studioKnob: min and max must be finite with min < max");
    if (!Number.isFinite(step) || step <= 0) throw new Error("studioKnob: step must be a finite number > 0");
    const decimals = Math.min(6, (String(step).split(".")[1] || "").length);
    const snap = (v) => K.clamp(parseFloat((Math.round((v - min) / step) * step + min).toFixed(10)), min, max);
    const text = (v) => K.num(v, decimals);
    const def = snap(options.def ?? options.value ?? (min + max) / 2);
    if (!Number.isFinite(options.value ?? def)) throw new Error("studioKnob: value must be a finite number");
    let val = snap(options.value ?? def);
    const frac = () => (val - min) / (max - min);

    host.classList.add("sk-knob", `sk-knob--${variant}`);
    host.replaceChildren();
    const svg = svgEl("svg", { viewBox: "0 0 76 76", width: 76, height: 76, role: "slider", tabindex: "0", "aria-label": label, "aria-valuemin": min, "aria-valuemax": max, "aria-orientation": "vertical" });

    let fill = null;
    let rotor = null;
    const lamps = [];
    if (variant === "arc") {
      const arc = { cx: C, cy: C, r: ARC_R, fill: "none", transform: `rotate(${START} ${C} ${C})` };
      svg.append(svgEl("circle", { ...arc, class: "sk-k-track", "stroke-dasharray": `${0.75 * ARC_LEN} ${ARC_LEN}` }));
      fill = svgEl("circle", { ...arc, class: "sk-k-fill" });
      const [dx1, dy1] = polar(ARC_R + 3, START + ((def - min) / (max - min)) * SWEEP);
      const [dx2, dy2] = polar(ARC_R + 6, START + ((def - min) / (max - min)) * SWEEP);
      svg.append(fill, svgEl("line", { class: "sk-k-def", x1: dx1, y1: dy1, x2: dx2, y2: dy2 }));
      svg.append(svgEl("circle", { class: "sk-k-body", cx: C, cy: C, r: 25 }));
      rotor = svgEl("g");
      rotor.append(svgEl("line", { class: "sk-k-ptr", x1: C, y1: C - 10, x2: C, y2: C - 22 }));
      svg.append(rotor);
    } else {
      for (let i = 0; i < LAMPS; i++) {
        const [x, y] = polar(34.5, START + (i / (LAMPS - 1)) * SWEEP);
        const lamp = svgEl("circle", { class: "sk-k-lamp", cx: x, cy: y, r: 1.7 });
        lamps.push(lamp);
        svg.append(lamp);
      }
      svg.append(svgEl("circle", { class: "sk-k-body", cx: C, cy: C, r: 27 }));
      rotor = svgEl("g");
      for (let i = 0; i < 30; i++) {
        const [x1, y1] = polar(23, i * 12);
        const [x2, y2] = polar(27, i * 12);
        rotor.append(svgEl("line", { class: "sk-k-knurl", x1, y1, x2, y2 }));
      }
      rotor.append(svgEl("line", { class: "sk-k-ptr", x1: C, y1: C - 8, x2: C, y2: C - 22 }));
      svg.append(rotor, svgEl("circle", { class: "sk-k-hub", cx: C, cy: C, r: 2 }));
    }

    const wrap = K.node("span", "sk-knob-val");
    const valBtn = K.node("button", "wonk-num");
    valBtn.type = "button";
    valBtn.setAttribute("aria-label", `Edit ${label} exactly`);
    const unitEl = K.node("span", "sk-knob-unit", unit);
    wrap.append(valBtn, unitEl);
    host.append(svg, wrap, K.node("span", "wonk-label sk-knob-lbl", label));

    // ---- paint: aria and number first, then the pointer ----
    let shown = frac();
    let raf = 0;
    let last = 0;
    const pose = (f) => {
      rotor.setAttribute("transform", `rotate(${-135 + f * SWEEP} ${C} ${C})`);
      if (fill) fill.setAttribute("stroke-dasharray", `${f * 0.75 * ARC_LEN} ${ARC_LEN}`);
    };
    const step$ = (now) => {
      raf = 0;
      shown = K.glide(shown, frac(), now - last, GLIDE_MS);
      last = now;
      if (Math.abs(shown - frac()) < 0.0008) shown = frac();
      else raf = requestAnimationFrame(step$);
      pose(shown);
    };
    function paint() {
      svg.setAttribute("aria-valuenow", String(val));
      svg.setAttribute("aria-valuetext", unit ? `${text(val)} ${unit}` : text(val));
      valBtn.textContent = text(val);
      const lit = Math.round(frac() * (LAMPS - 1));
      lamps.forEach((lamp, i) => lamp.classList.toggle("is-lit", i <= lit));
      if (variant === "cap" || K.reduced()) { shown = frac(); pose(shown); return; }
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(step$); }
    }
    pose(shown);
    paint();

    const emit = (type) => host.dispatchEvent(new CustomEvent(type, { detail: { value: val }, bubbles: true }));
    function detent() {
      if (variant !== "cap" || K.reduced()) return;
      host.classList.remove("is-tick");
      void host.offsetWidth;
      host.classList.add("is-tick");
    }
    function move(next) {
      const snapped = snap(next);
      if (snapped === val) return false;
      val = snapped;
      paint();
      detent();
      emit("input");
      return true;
    }
    function set(v, opts = {}) {
      if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`studioKnob.set: value (${v}) must be a finite number`);
      const changed = move(v);
      if (changed && opts.commit) emit("change");
    }

    // ---- pointer ----
    let drag = null;
    const angleOf = (e) => {
      const r = svg.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      return Math.hypot(dx, dy) < 6 ? null : (Math.atan2(dy, dx) * 180) / Math.PI;
    };
    const onDown = (e) => {
      if (e.button !== 0 || drag) return;
      svg.setPointerCapture(e.pointerId);
      svg.focus();
      drag = { y: e.clientY, angle: angleOf(e), raw: val, moved: false };
      host.classList.add("is-held");
    };
    const onMove = (e) => {
      if (!drag) return;
      if (variant === "arc") {
        drag.raw = K.clamp(drag.raw + (drag.y - e.clientY) * ((max - min) / DRAG_PX) * (e.shiftKey ? 0.1 : 1), min, max);
        drag.y = e.clientY;
      } else {
        const a = angleOf(e);
        if (a === null) return;
        if (drag.angle !== null) {
          let d = a - drag.angle;
          if (d > 180) d -= 360;
          else if (d < -180) d += 360;
          drag.raw = K.clamp(drag.raw + (d / SWEEP) * (max - min), min, max);
        }
        drag.angle = a;
      }
      if (move(drag.raw)) drag.moved = true;
    };
    // pointerup commits; pointercancel never does (the gesture did not resolve)
    const settle = (commit) => (e) => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      host.classList.remove("is-held");
      if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
      if (moved && commit) emit("change");
    };
    const onUp = settle(true);
    const onCancel = settle(false);
    const onDouble = () => { if (move(def)) emit("change"); };
    const onKey = (e) => {
      const next = {
        ArrowUp: val + step, ArrowRight: val + step, ArrowDown: val - step, ArrowLeft: val - step,
        PageUp: val + step * 10, PageDown: val - step * 10, Home: min, End: max,
      }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      if (move(next)) emit("change");
    };

    // ---- exact entry: grouped text through wonkControls.numberInput ----
    let editing = false;
    function edit() {
      if (editing) return;
      editing = true;
      const input = K.node("input", "sk-knob-edit");
      input.type = "text";
      input.required = true;
      input.value = String(val);
      input.setAttribute("aria-label", `${label} exact value`);
      wrap.replaceChild(input, valBtn);
      const exact = window.wonkControls.numberInput(input, { min, max, step });
      input.focus();
      input.select();
      const done = (commit, refocus) => {
        if (!editing) return;
        if (commit && !exact.valid) { input.reportValidity(); return; }
        editing = false;
        const typed = exact.value;
        exact.destroy();
        wrap.replaceChild(valBtn, input);
        if (commit) set(typed, { commit: true });
        if (refocus) valBtn.focus();
      };
      // the editor's native events are not the knob's public events
      input.addEventListener("input", (e) => e.stopPropagation());
      input.addEventListener("change", (e) => e.stopPropagation());
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); done(true, true); }
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(false, true); }
      });
      input.addEventListener("blur", () => done(true, false));
    }

    svg.addEventListener("pointerdown", onDown);
    svg.addEventListener("pointermove", onMove);
    svg.addEventListener("pointerup", onUp);
    svg.addEventListener("pointercancel", onCancel);
    svg.addEventListener("dblclick", onDouble);
    svg.addEventListener("keydown", onKey);
    valBtn.addEventListener("click", edit);

    const api = {
      get value() { return val; },
      get def() { return def; },
      set,
      destroy() {
        cancelAnimationFrame(raf);
        svg.removeEventListener("pointerdown", onDown);
        svg.removeEventListener("pointermove", onMove);
        svg.removeEventListener("pointerup", onUp);
        svg.removeEventListener("pointercancel", onCancel);
        svg.removeEventListener("dblclick", onDouble);
        svg.removeEventListener("keydown", onKey);
        valBtn.removeEventListener("click", edit);
        delete host.skKnob;
      },
    };
    host.skKnob = api;
    return api;
  }

  window.studioKnob = knob;
})();
