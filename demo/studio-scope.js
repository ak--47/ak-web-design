// ============================================================
// demo/studio-scope.js · a scope that draws real series data
// Prototype only. The shipped [data-wonk-scope] is decoration; this
// one plots a series the caller passes in and moves only when a
// control changes. Bright trace = smoothed series, faint trace = raw
// series, dashed line = threshold, trace above it drawn in --ak-err.
//
//   studioScope(host, { series, max, label }) ->
//     { set({ smooth, threshold, span }), stats(), destroy() }
// ============================================================
(() => {
  "use strict";
  const K = window.studioKit;
  const TAU = 90; // ms, how fast the drawing follows a control

  function scope(host, { series, max, label }) {
    const n = series.length;
    const prefix = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + series[i];
    const area = (x) => {
      const i = Math.floor(x);
      return i >= n ? prefix[n] : prefix[i] + (x - i) * series[i];
    };
    // centred moving average, any real width >= 1
    const smoothAt = (i, width) => {
      const a = K.clamp(i + 0.5 - width / 2, 0, n);
      const b = K.clamp(i + 0.5 + width / 2, 0, n);
      return (area(b) - area(a)) / (b - a);
    };

    host.classList.add("sk-scope");
    const canvas = K.node("canvas");
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", label);
    host.replaceChildren(canvas);
    const ctx = canvas.getContext("2d");

    const target = { smooth: 1, threshold: max / 2, span: n };
    const shown = { ...target };
    let raf = 0;
    let last = 0;

    function draw() {
      const { w, h } = K.fit(canvas, ctx);
      if (!w || !h) return;
      const t = K.tokens();
      const top = 10;
      const bottom = h - 18;
      const y = (v) => bottom - (K.clamp(v, 0, max) / max) * (bottom - top);
      const first = n - shown.span;
      const x = (i) => ((i - first) / (shown.span - 1)) * w;
      ctx.clearRect(0, 0, w, h);
      ctx.font = `10px ${t.mono}`;
      ctx.lineWidth = 1;

      // grid on data values: every 5,000 and every 60 minutes
      ctx.strokeStyle = t.hairline;
      ctx.fillStyle = t.ink3;
      ctx.textBaseline = "bottom";
      ctx.textAlign = "left";
      for (let v = 0; v <= max; v += 5000) {
        const gy = Math.round(y(v)) + 0.5;
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
        if (v && v < max) ctx.fillText(window.wonk.fmt.compact(v), 6, gy - 2);
      }
      ctx.textBaseline = "top";
      for (let ago = 0; ago < shown.span; ago += 60) {
        const gx = Math.round(x(n - 1 - ago)) + 0.5;
        ctx.beginPath(); ctx.moveTo(gx, top); ctx.lineTo(gx, bottom); ctx.stroke();
        ctx.textAlign = ago ? "center" : "right";
        ctx.fillText(ago ? `-${ago} min` : "latest", ago ? gx : w - 6, bottom + 4);
      }

      const from = Math.max(0, Math.floor(first));
      const path = (value) => {
        ctx.beginPath();
        for (let i = from; i < n; i++) {
          if (i === from) ctx.moveTo(x(i), y(value(i)));
          else ctx.lineTo(x(i), y(value(i)));
        }
      };
      ctx.lineJoin = "round";
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, w, bottom + 1); ctx.clip();
      // raw series: the faint echo
      ctx.strokeStyle = t.ink3;
      ctx.lineWidth = 1;
      path((i) => series[i]);
      ctx.stroke();
      // smoothed series
      const smoothed = (i) => smoothAt(i, shown.smooth);
      ctx.strokeStyle = t.a1Text;
      ctx.lineWidth = 1.75;
      path(smoothed);
      ctx.stroke();
      // the part above the threshold
      const ty = y(shown.threshold);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, w, ty); ctx.clip();
      ctx.strokeStyle = t.err;
      ctx.lineWidth = 2.25;
      path(smoothed);
      ctx.stroke();
      ctx.restore();
      ctx.restore();

      // threshold line and its value
      const ly = Math.round(ty) + 0.5;
      ctx.strokeStyle = t.ink2;
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(w, ly); ctx.stroke();
      ctx.setLineDash([]);
      const tag = `threshold ${K.num(Math.round(shown.threshold))}`;
      ctx.textAlign = "right";
      ctx.textBaseline = ly < 24 ? "top" : "bottom";
      const tw = ctx.measureText(tag).width;
      ctx.fillStyle = t.ground;
      ctx.fillRect(w - tw - 12, ly < 24 ? ly + 2 : ly - 15, tw + 8, 13);
      ctx.fillStyle = t.ink2;
      ctx.fillText(tag, w - 8, ly < 24 ? ly + 3 : ly - 3);
    }

    function tick(now) {
      raf = 0;
      const dt = now - last;
      last = now;
      let moving = false;
      for (const key of Object.keys(target)) {
        shown[key] = K.glide(shown[key], target[key], dt, TAU);
        if (Math.abs(shown[key] - target[key]) < Math.abs(target[key]) * 0.0005 + 0.01) shown[key] = target[key];
        else moving = true;
      }
      draw();
      if (moving) raf = requestAnimationFrame(tick);
    }

    function set(next) {
      for (const key of Object.keys(next)) {
        if (!(key in target)) throw new Error(`studioScope.set: unknown key ${key}`);
        if (!Number.isFinite(next[key])) throw new Error(`studioScope.set: ${key} must be a finite number`);
        target[key] = next[key];
      }
      if (K.reduced() || !canvas.clientWidth) { Object.assign(shown, target); draw(); return; }
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    }

    // the committed numbers, straight from the target values
    function stats() {
      let above = 0;
      let peak = 0;
      for (let i = n - target.span; i < n; i++) {
        const v = smoothAt(i, target.smooth);
        if (v > target.threshold) above++;
        if (v > peak) peak = v;
      }
      return { above, span: target.span, peak: Math.round(peak), ...target };
    }

    const unwatch = K.watch(canvas, draw);
    draw();
    return { set, stats, draw, destroy() { cancelAnimationFrame(raf); unwatch(); host.replaceChildren(); } };
  }

  window.studioScope = scope;
})();
