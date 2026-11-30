// ============================================================
// demo/studio-time.js · a time strip for round 14
// Prototype only. A native range input (keyboard, screen reader,
// touch) under a scope-style trace of the daily totals. The strip
// draws its own playhead; the native thumb is invisible and the same
// width as the playhead grip, so both sit at the same x.
//
//   studioTime(host, { days, totals, label, dayLabel, shortDay, day,
//                      onTime(t, { day, settled }) })
//     -> { day, t, playing, speed, set(day), play(), pause(), destroy() }
//
//   t is a fractional day. Scrubbing glides t to a whole day, so a
//   view at rest always shows one real day. Play moves t at `speed`
//   days per second and stops on the last day. Reduced motion: play
//   steps one whole day at a time.
// ============================================================
(() => {
  "use strict";
  const K = window.studioKit;
  const TAU = 110;       // ms, scrub glide
  const GRIP = 14;       // px, playhead grip and native thumb width
  const STEP_MS = 700;   // reduced motion: one day per step

  function time(host, o) {
    const { days, totals, label } = o;
    if (!(days > 1) || totals.length !== days) throw new Error("studioTime: totals must hold one value per day");
    if (!label) throw new Error("studioTime: label is required");
    const peak = Math.max(...totals);

    host.classList.add("sk-time");
    const playBtn = K.node("button", "wonk-btn sk-time-play", "Play");
    playBtn.type = "button";
    playBtn.setAttribute("aria-pressed", "false");
    const strip = K.node("div", "sk-time-strip");
    const canvas = K.node("canvas");
    canvas.setAttribute("aria-hidden", "true");
    const range = K.node("input", "sk-time-range");
    range.type = "range";
    range.min = "0";
    range.max = String(days - 1);
    range.step = "1";
    range.setAttribute("aria-label", label);
    strip.append(canvas, range);
    host.replaceChildren(playBtn, strip);
    const ctx = canvas.getContext("2d");

    let day = K.clamp(Math.round(o.day ?? days - 1), 0, days - 1);
    let t = day;
    let playing = false;
    let speed = o.speed ?? 4;
    let raf = 0;
    let timer = 0;
    let last = 0;

    function draw() {
      const { w, h } = K.fit(canvas, ctx);
      if (!w || !h) return;
      const tk = K.tokens();
      const top = 6;
      const bottom = h - 16;
      const x = (d) => GRIP / 2 + (d / (days - 1)) * (w - GRIP);
      const y = (v) => bottom - (v / peak) * (bottom - top - 2);
      ctx.clearRect(0, 0, w, h);
      ctx.font = `10px ${tk.mono}`;
      ctx.textBaseline = "top";
      ctx.lineWidth = 1;
      // week lines on Mondays, month names on the first
      for (let d = 0; d < days; d++) {
        const text = o.dayLabel(d);
        const first = text.endsWith("-01");
        if (!text.startsWith("Mon") && !first) continue;
        const gx = Math.round(x(d)) + 0.5;
        ctx.strokeStyle = first ? tk.hairlineStrong : tk.hairline;
        ctx.beginPath(); ctx.moveTo(gx, top); ctx.lineTo(gx, bottom); ctx.stroke();
        if (first) { ctx.fillStyle = tk.ink3; ctx.textAlign = d ? "center" : "left"; ctx.fillText(o.shortDay(d), d ? gx : 0, bottom + 4); }
      }
      const trace = () => {
        ctx.beginPath();
        for (let d = 0; d < days; d++) { if (d) ctx.lineTo(x(d), y(totals[d])); else ctx.moveTo(x(d), y(totals[d])); }
      };
      // the days already passed, filled
      const px = x(t);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, px, h); ctx.clip();
      trace();
      ctx.lineTo(x(days - 1), bottom); ctx.lineTo(x(0), bottom); ctx.closePath();
      ctx.fillStyle = K.alpha(tk.a1, 0.2);
      ctx.fill();
      ctx.restore();
      ctx.lineJoin = "round";
      ctx.strokeStyle = tk.a1Text;
      ctx.lineWidth = 1.5;
      trace();
      ctx.stroke();
      ctx.strokeStyle = tk.hairlineStrong;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, bottom + 0.5); ctx.lineTo(w, bottom + 0.5); ctx.stroke();
      // playhead: a hairline with a console grip
      const lx = Math.round(px) + 0.5;
      ctx.strokeStyle = tk.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, bottom); ctx.stroke();
      ctx.fillStyle = tk.surface2;
      ctx.strokeStyle = tk.ink2;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.rect(lx - GRIP / 2, bottom - 9, GRIP - 1, 18); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = tk.a1Text;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(lx - 4, bottom); ctx.lineTo(lx + 3, bottom); ctx.stroke();
    }

    function publish() {
      range.value = String(Math.round(t));
      range.setAttribute("aria-valuetext", o.dayLabel(Math.round(t)));
      draw();
      o.onTime(t, { day: Math.round(t), settled: !playing && t === day });
    }
    function stopLoops() {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      raf = 0;
      timer = 0;
    }
    function glideTick(now) {
      raf = 0;
      t = K.glide(t, day, now - last, TAU);
      last = now;
      if (Math.abs(t - day) < 0.004) t = day;
      else raf = requestAnimationFrame(glideTick);
      publish();
    }
    function goTo(next) {
      day = K.clamp(Math.round(next), 0, days - 1);
      if (K.reduced() || !canvas.clientWidth) { stopLoops(); t = day; publish(); return; }
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(glideTick); }
    }
    function setPlaying(next) {
      playing = next;
      playBtn.textContent = next ? "Pause" : "Play";
      playBtn.setAttribute("aria-pressed", String(next));
    }
    function pause() {
      if (!playing) return;
      stopLoops();
      setPlaying(false);
      goTo(Math.round(t));
      publish();
    }
    function playTick(now) {
      raf = 0;
      t = Math.min(days - 1, t + ((now - last) / 1000) * speed);
      last = now;
      if (t >= days - 1) { day = days - 1; t = day; setPlaying(false); publish(); return; }
      publish();
      raf = requestAnimationFrame(playTick);
    }
    function stepTick() {
      timer = 0;
      t = Math.min(days - 1, Math.round(t) + 1);
      day = t;
      if (t >= days - 1) { setPlaying(false); publish(); return; }
      publish();
      timer = setTimeout(stepTick, STEP_MS);
    }
    function play() {
      if (playing) return;
      stopLoops();
      if (t >= days - 1) { t = 0; day = 0; }
      setPlaying(true);
      publish();
      if (K.reduced()) timer = setTimeout(stepTick, STEP_MS);
      else { last = performance.now(); raf = requestAnimationFrame(playTick); }
    }

    const onRange = () => {
      if (playing) { stopLoops(); setPlaying(false); }
      goTo(Number(range.value));
    };
    const onPlay = () => (playing ? pause() : play());
    range.addEventListener("input", onRange);
    playBtn.addEventListener("click", onPlay);
    const unwatch = K.watch(canvas, draw);
    publish();

    return {
      range, playBtn,
      get day() { return day; },
      get t() { return t; },
      get playing() { return playing; },
      get speed() { return speed; },
      set speed(v) {
        if (!Number.isFinite(v) || v <= 0) throw new Error(`studioTime.speed: (${v}) must be a finite number > 0`);
        speed = v;
      },
      set(next) {
        if (!Number.isFinite(next)) throw new Error(`studioTime.set: day (${next}) must be a finite number`);
        if (playing) { stopLoops(); setPlaying(false); }
        goTo(next);
      },
      play, pause,
      destroy() {
        stopLoops();
        unwatch();
        range.removeEventListener("input", onRange);
        playBtn.removeEventListener("click", onPlay);
        host.replaceChildren();
      },
    };
  }

  window.studioTime = time;
})();
