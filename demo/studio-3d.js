// ============================================================
// demo/studio-3d.js · a 3D field on a 2D canvas, no library
// Prototype only. A grid of rows x cols. Height = the value, colour =
// a band 0..5. Orthographic projection: equal values draw at equal
// heights anywhere on the field, so heights stay comparable.
//
//   studioField(host, {
//     mode: "columns" | "ridge", cols, rows, max, label,
//     colLabel(c), rowLabel(r), colTicks, rowTicks,
//     rowDepth?, dim?, onPick?(cell | null, source), onView?(view),
//   }) -> { set, view, cursor, select, cellPoint, pick, state, destroy }
//
//   row 0 is the far row. set({ value, band, ghost? }) takes arrays of
//   rows * cols, index = row * cols + col.
//   rise 0 = flat tiles seen from above, rise 1 = raised.
// ============================================================
(() => {
  "use strict";
  const K = window.studioKit;
  const RAD = Math.PI / 180;
  const HEIGHT = 9;       // world units of `max` at 100% height
  const VIEW_TAU = 140;   // ms
  const DATA_TAU = 120;
  const SUB = 4;          // ridge: curve steps per column
  const LIMITS = { yaw: [-70, 70], pitch: [20, 90], rise: [0, 1], scale: [0.25, 1.5] };
  const PAD = { x: 58, top: 30, bottom: 26 };

  const inside = (poly, x, y) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };

  // band 0..5 -> colour: two quiet steps of a1, a1, then warn, then err.
  // err stays the hottest colour on screen (tokens rule).
  function bands(t) {
    return [
      K.mix(t.surface2, t.a1, 0.45), K.mix(t.surface2, t.a1, 0.72), t.a1,
      t.warn, K.mix(t.warn, t.err, 0.5), t.err,
    ];
  }

  function field(host, o) {
    const { mode, cols, rows, max, label } = o;
    if (mode !== "columns" && mode !== "ridge") throw new Error(`studioField: mode must be "columns" or "ridge", got ${mode}`);
    if (!(cols > 0) || !(rows > 0) || !(max > 0)) throw new Error("studioField: cols, rows and max must be positive");
    if (!label) throw new Error("studioField: label is required");
    const rowDepth = o.rowDepth ?? 1;
    const n = cols * rows;
    const W = cols;
    const D = rows * rowDepth;

    host.classList.add("sk-field");
    const canvas = K.node("canvas");
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", label);
    host.replaceChildren(canvas);
    const ctx = canvas.getContext("2d");

    const target = { yaw: -28, pitch: 38, rise: 1, scale: 1 };
    const shown = { ...target };
    let value = new Float32Array(n);
    let valueTo = new Float32Array(n);
    let band = new Uint8Array(n);
    let ghost = null;
    let cursor = null;
    let cursorSource = null;
    let selected = null;
    let peak = 0;
    let P = null;
    let pal = null;
    let hits = [];
    let raf = 0;
    let last = 0;

    function palette(t) {
      if (pal && pal.version === t.version) return pal;
      const shade = t.paper ? t.ink : t.ground;
      const top = bands(t);
      pal = { version: t.version, top, front: top.map((c) => K.mix(c, shade, 0.3)), side: top.map((c) => K.mix(c, shade, 0.52)) };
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
      for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) for (const y of [0, tall]) {
        const px = x * cy - z * sy;
        const py = (x * sy + z * cy) * sp - y * cp;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      const availW = Math.max(40, w - 2 * (w < 480 ? 44 : PAD.x));
      const availH = Math.max(40, h - PAD.top - PAD.bottom);
      const S = Math.min(availW / (x1 - x0), availH / (y1 - y0));
      P = { sy, cy, sp, cp, S, ox: w / 2 - (S * (x0 + x1)) / 2, oy: PAD.top + availH / 2 - (S * (y0 + y1)) / 2 };
    }
    const pt = (x, y, z) => [P.ox + P.S * (x * P.cy - z * P.sy), P.oy + P.S * ((x * P.sy + z * P.cy) * P.sp - y * P.cp)];
    const lift = (v) => (v / max) * HEIGHT * shown.scale * shown.rise;
    const fillPoly = (poly, color, seal) => {
      ctx.beginPath();
      ctx.moveTo(poly[0][0], poly[0][1]);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      if (seal) { ctx.strokeStyle = color; ctx.lineWidth = 0.6; ctx.stroke(); }
    };
    const strokePoly = (poly, color, width, close = true) => {
      ctx.beginPath();
      ctx.moveTo(poly[0][0], poly[0][1]);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
      if (close) ctx.closePath();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    const cell = (r, c) => {
      const gx = 0.07;
      const gz = Math.min(0.07, rowDepth * 0.12);
      const x0 = c - W / 2 + gx;
      const z0 = r * rowDepth - D / 2 + gz;
      return { x0, x1: x0 + 1 - 2 * gx, z0, z1: z0 + rowDepth - 2 * gz };
    };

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
          if (!tilesOnly) hits.push({ row: r, col: c, polys });
        }
      }
    }

    // Catmull-Rom through the column centres of one row, never below 0
    function curve(r, p) {
      const q = K.clamp(p, 0, cols - 1);
      const i = Math.min(cols - 2, Math.floor(q));
      const f = q - i;
      const at = (c) => value[r * cols + K.clamp(c, 0, cols - 1)];
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      return Math.max(0, 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f));
    }
    function drawRidges(t) {
      const steps = cols * SUB;
      for (let r = 0; r < rows; r++) {
        const z = (r + 0.5) * rowDepth - D / 2;
        const line = [];
        for (let k = 0; k <= steps; k++) {
          const u = k / SUB;
          line.push(pt(u - W / 2, lift(curve(r, u - 0.5)), z));
        }
        const left = pt(-W / 2, 0, z);
        const rightEnd = pt(W / 2, 0, z);
        const isSelected = selected === r;
        fillPoly([left, ...line, rightEnd], t.ground, false);
        if (isSelected) fillPoly([left, ...line, rightEnd], K.alpha(t.a1, 0.24), false);
        else if (!o.dim) fillPoly([left, ...line, rightEnd], K.alpha(t.a1, 0.08), false);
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
          const [x, y] = pt(c + 0.5 - W / 2, lift(value[r * cols + c]), z);
          hits.push({ row: r, col: c, x, y });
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
        const [x, y] = pt(c + 0.5 - W / 2, 0, D / 2);
        haloText(t, o.colLabel(c), x, y + 8, t.ink3);
      }
      const left = P.sy <= 0;
      ctx.textBaseline = "middle";
      ctx.textAlign = left ? "right" : "left";
      // skip row labels that would sit closer than one text line apart
      const at = (r) => pt(left ? -W / 2 : W / 2, 0, (r + 0.5) * rowDepth - D / 2);
      const gap = o.rowTicks.length > 1 ? Math.abs(at(o.rowTicks[1])[1] - at(o.rowTicks[0])[1]) : 12;
      const stride = Math.max(1, Math.ceil(12 / Math.max(gap, 0.5)));
      for (let k = 0; k < o.rowTicks.length; k += stride) {
        const r = o.rowTicks[k];
        const [x, y] = at(r);
        haloText(t, o.rowLabel(r), x + (left ? -8 : 8), y, selected === r ? t.ink : t.ink3);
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
      haloText(t, window.wonk.fmt.compact(valueTo[r * cols + c]), x, y - 5, t.ink3);
    }
    function drawCursor(t) {
      const { row, col } = cursor;
      const h = lift(value[row * cols + col]);
      const { x0, x1, z0, z1 } = cell(row, col);
      if (mode === "columns") {
        strokePoly([pt(x0, h, z0), pt(x1, h, z0), pt(x1, h, z1), pt(x0, h, z1)], t.ink, 1.75);
      } else {
        const zc = (z0 + z1) / 2;
        const xc = (x0 + x1) / 2;
        const tip = pt(xc, h, zc);
        strokePoly([pt(xc, 0, zc), tip], t.ink, 1.25, false);
        ctx.beginPath(); ctx.arc(tip[0], tip[1], 3, 0, Math.PI * 2); ctx.fillStyle = t.ink; ctx.fill();
      }
    }

    function draw() {
      const { w, h } = K.fit(canvas, ctx);
      if (!w || !h) return;
      const t = K.tokens();
      palette(t);
      project(w, h);
      hits = [];
      ctx.clearRect(0, 0, w, h);
      if (mode === "columns") drawColumns(t, false);
      else {
        if (shown.rise < 0.995) { ctx.globalAlpha = 1 - shown.rise; drawColumns(t, true); }
        ctx.globalAlpha = Math.min(1, shown.rise * 1.4);
        drawRidges(t);
        ctx.globalAlpha = 1;
      }
      drawLabels(t);
      const peakRow = Math.floor(peak / cols);
      const peakCol = peak % cols;
      const cursorIsPeak = cursor && cursor.row === peakRow && cursor.col === peakCol;
      if (o.peakLabel !== false && shown.rise > 0.6 && !cursorIsPeak) {
        ctx.globalAlpha = (shown.rise - 0.6) / 0.4;
        callout(t, peakRow, peakCol, false);
        ctx.globalAlpha = 1;
      }
      if (cursor) { drawCursor(t); callout(t, cursor.row, cursor.col, true); }
    }

    function tick(now) {
      raf = 0;
      const dt = Math.min(64, now - last);
      last = now;
      let moving = false;
      for (const key of Object.keys(target)) {
        shown[key] = K.glide(shown[key], target[key], dt, VIEW_TAU);
        if (Math.abs(shown[key] - target[key]) < 0.002) shown[key] = target[key];
        else moving = true;
      }
      if (value !== valueTo) {
        let far = 0;
        for (let i = 0; i < n; i++) {
          value[i] = K.glide(value[i], valueTo[i], dt, DATA_TAU);
          far = Math.max(far, Math.abs(value[i] - valueTo[i]));
        }
        if (far < max * 0.0015) value = valueTo;
        else moving = true;
      }
      draw();
      if (moving) raf = requestAnimationFrame(tick);
    }
    function settle(immediate) {
      if (immediate || K.reduced() || !canvas.clientWidth) {
        cancelAnimationFrame(raf);
        raf = 0;
        Object.assign(shown, target);
        value = valueTo;
        draw();
        return;
      }
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    }

    function set(data, { animate = false } = {}) {
      if (data.value.length !== n || data.band.length !== n || (data.ghost && data.ghost.length !== n)) {
        throw new Error(`studioField.set: value, band and ghost must each hold ${n} items`);
      }
      const from = value === valueTo ? Float32Array.from(value) : value;
      valueTo = Float32Array.from(data.value);
      band = Uint8Array.from(data.band);
      ghost = data.ghost ? Float32Array.from(data.ghost) : null;
      peak = 0;
      for (let i = 1; i < n; i++) if (valueTo[i] > valueTo[peak]) peak = i;
      value = animate ? from : valueTo;
      settle(!animate);
    }
    function view(next, { immediate = false } = {}) {
      for (const key of Object.keys(next)) {
        if (!(key in target)) throw new Error(`studioField.view: unknown key ${key}`);
        if (!Number.isFinite(next[key])) throw new Error(`studioField.view: ${key} must be a finite number`);
        target[key] = K.clamp(next[key], LIMITS[key][0], LIMITS[key][1]);
      }
      settle(immediate);
    }
    function setCursor(next, source) {
      const same = (!next && !cursor) || (next && cursor && next.row === cursor.row && next.col === cursor.col);
      if (same) return;
      cursor = next ? { row: K.clamp(next.row, 0, rows - 1), col: K.clamp(next.col, 0, cols - 1) } : null;
      cursorSource = next ? source : null;
      if (o.onPick) o.onPick(cursor ? { ...cursor } : null, source);
      if (!raf) draw();
    }
    function pick(x, y) {
      if (mode === "columns") {
        for (let i = hits.length - 1; i >= 0; i--) {
          if (hits[i].polys.some((poly) => inside(poly, x, y))) return { row: hits[i].row, col: hits[i].col };
        }
        return null;
      }
      let best = null;
      let bestD = 18 * 18;
      for (const hit of hits) {
        const d = (hit.x - x) ** 2 + (hit.y - y) ** 2;
        if (d < bestD) { bestD = d; best = hit; }
      }
      return best ? { row: best.row, col: best.col } : null;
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
      if (!drag) { setCursor(pick(...local(e)), "pointer"); return; }
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      drag.moved = true;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (target.rise < 1) return;
      view({ yaw: target.yaw + dx * 0.35, pitch: target.pitch + dy * 0.3 }, { immediate: true });
      if (o.onView) o.onView({ ...target });
    };
    const onUp = (e) => {
      if (!drag) return;
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      const moved = drag.moved;
      drag = null;
      if (!moved) setCursor(pick(...local(e)), "pointer");
    };
    const onLeave = () => { if (!drag && cursorSource === "pointer") setCursor(null, "pointer"); };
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

    const unwatch = K.watch(canvas, () => { if (!raf) draw(); });
    return {
      canvas, set, view, pick, draw,
      cursor: (next) => setCursor(next, "keyboard"),
      select(row) { selected = row; if (!raf) draw(); },
      cellPoint(row, col) { draw(); return topOf(row, col); },
      get state() { return { target: { ...target }, shown: { ...shown }, cursor: cursor && { ...cursor }, selected, peak: { row: Math.floor(peak / cols), col: peak % cols } }; },
      destroy() {
        cancelAnimationFrame(raf);
        unwatch();
        canvas.removeEventListener("pointerdown", onDown);
        canvas.removeEventListener("pointermove", onMove);
        canvas.removeEventListener("pointerup", onUp);
        canvas.removeEventListener("pointercancel", onUp);
        canvas.removeEventListener("pointerleave", onLeave);
        canvas.removeEventListener("keydown", onKey);
        host.replaceChildren();
      },
    };
  }

  field.bands = bands;
  window.studioField = field;
})();
