// Reflex games: quick reactions, on their own list (not in the daily workout). Each runner
// draws into `el` and calls done({score, accuracy, line, unit}) when the round ends; it
// returns a stop() for when the screen is closed early. The rules below the runners'
// screens are plain functions so the tests can check them.
(function (root) {
  "use strict";

  const LIST = ["go", "jump"];
  const INFO = {
    go: {
      name: "Go!", icon: "◉", skill: "Reaction time",
      how: "Wait for the panel to turn green, then tap it as fast as you can. Tapping before green (or so fast it must be a guess) is a false start. From level 4, other colours flash first: don't tap those. 10 tries; your score is your middle time.",
      unit: "ms", lowBest: true,
    },
    jump: {
      name: "Jump", icon: "⇡", skill: "Split attention",
      how: "Two runners, one in each half of the screen. Tap the top half to make the top runner jump, the bottom half for the bottom one (two thumbs work). Jump over every block: one hit ends the round. It speeds up as you go; from level 5 some blocks are wide.",
      unit: "",
    },
  };

  // --- Go! -----------------------------------------------------------------------------
  // Level 1–10: longer, less predictable waits, more fake flashes, and a faster time that
  // counts as a good try. accuracy = good tries / 10, so the usual 85% / 60% rule moves the level.
  // Under 100 ms after green is faster than anyone reacts: it was a guess, so a false start.
  const GO_TRIES = 10, GO_TIMEOUT = 1500, GO_GUESS = 100;
  function goParams(level) {
    const l = Math.max(1, Math.min(10, level)) - 1;
    return {
      minWait: 1000 - 45 * l,                   // ms before green: 1.0–3.0 s at level 1, 0.6–3.5 s at 10
      maxWait: 3000 + 55 * l,
      fakeChance: level < 4 ? 0 : level < 7 ? 0.25 : 0.4,
      goodMs: 500 - 18 * l,                     // a good try: 500 ms or faster at level 1, 338 at 10
    };
  }
  const median = (xs) => {
    const s = xs.slice().sort((a, b) => a - b), m = s.length >> 1;
    return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
  };
  // tries: [{ms} | {early: true} | {missed: true}]
  function goSummary(tries, level) {
    const { goodMs } = goParams(level);
    const times = tries.filter((t) => t.ms != null).map((t) => t.ms);
    const early = tries.filter((t) => t.early).length, missed = tries.filter((t) => t.missed).length;
    const good = times.filter((ms) => ms <= goodMs).length;
    const parts = [times.length ? `best try ${Math.min(...times)} ms` : "no taps on green"];
    if (early) parts.push(`${early} false ${early === 1 ? "start" : "starts"}`);
    if (missed) parts.push(`${missed} missed`);
    parts.push(`${good} of ${tries.length} at ${goodMs} ms or faster`);
    return { score: times.length ? median(times) : GO_TIMEOUT, accuracy: good / tries.length, line: parts.join(" · ") };
  }

  // The screen: one big panel. Grey = wait, another colour = a fake (don't tap), green = tap.
  function go(el, { level, rng, done }) {
    const p = goParams(level);
    const timers = new Set();
    const later = (ms, fn) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
    const stop = () => { timers.forEach(clearTimeout); timers.clear(); };
    el.innerHTML = `
      <div class="hud"><span class="h-left"></span><span class="h-right"></span></div>
      <button class="gopad wait" aria-live="polite"><b></b><small></small></button>`;
    const pad = el.querySelector(".gopad"), big = pad.querySelector("b"), small = pad.querySelector("small");
    const hudL = el.querySelector(".h-left"), hudR = el.querySelector(".h-right");
    const tries = [];
    let state = "idle", t0 = 0;
    const show = (cls, b, s = "") => { pad.className = `gopad ${cls}`; big.textContent = b; small.textContent = s; };

    const next = () => {
      if (tries.length === GO_TRIES) { state = "over"; return done({ ...goSummary(tries, level), unit: "ms" }); }
      hudL.textContent = `Try ${tries.length + 1} of ${GO_TRIES}`;
      state = "wait";
      show("wait", "Wait for green…");
      const wait = p.minWait + rng() * (p.maxWait - p.minWait);
      // A fake flash somewhere in the wait (never in the last 300 ms before green).
      if (rng() < p.fakeChance && wait > 900) {
        const at = 300 + rng() * (wait - 900), colour = rng() < 0.5 ? "fake-a" : "fake-b";
        later(at, () => { if (state !== "wait") return; state = "fake"; show(colour, "Not yet…"); });
        later(at + 350 + rng() * 250, () => { if (state !== "fake") return; state = "wait"; show("wait", "Wait for green…"); });
      }
      later(wait, () => {
        if (state !== "wait" && state !== "fake") return;
        state = "go";
        show("go", "TAP!");
        t0 = performance.now();
        // Time from the frame where green is first on screen.
        requestAnimationFrame(() => { if (state === "go") t0 = performance.now(); });
        later(GO_TIMEOUT, () => { if (state !== "go") return; result({ missed: true }, "Missed", "too slow"); });
      });
    };
    const result = (t, b, s) => {
      stop();
      tries.push(t);
      state = "between";
      show(t.ms != null ? (t.ms <= p.goodMs ? "good" : "slow") : "bad", b, s);
      if (t.ms != null) hudR.textContent = `${t.ms} ms`;
      later(1000, next);
    };
    pad.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (state === "go") {
        const ms = Math.max(1, Math.round(performance.now() - t0));
        if (ms < GO_GUESS) result({ early: true }, "Too soon!", "that was a guess");
        else result({ ms }, `${ms} ms`, ms <= p.goodMs ? "good" : `aim for ${p.goodMs} ms or faster`);
      } else if (state === "wait" || state === "fake") {
        result({ early: true }, "Too soon!", state === "fake" ? "that wasn't green" : "wait for green");
      }
    });
    hudL.textContent = `Try 1 of ${GO_TRIES}`;
    show("wait", "Tap to start", `Level ${level}`);
    state = "ready";
    pad.addEventListener("pointerdown", () => { if (state === "ready") next(); }, { once: true });
    return stop;
  }

  // --- Jump ----------------------------------------------------------------------------
  // Two runners, one in each half of the screen; blocks come at both. Tap a half to make its
  // runner jump. One hit ends the round; the score is blocks cleared. Speed is in lane
  // widths per second, so every phone size plays the same.
  const JUMP_TIME = 0.6;  // s in the air
  function jumpParams(level) {
    const l = Math.max(1, Math.min(10, level)) - 1;
    return {
      speed: 0.42 + 0.04 * l,             // lane widths per second at the start
      speedUp: 0.012,                     // a little faster every second (1.2%)
      gapMin: 1.15 - 0.03 * l,            // s between blocks in one lane
      gapMax: 2.3 - 0.08 * l,
      wideChance: level < 5 ? 0 : 0.1 + 0.04 * (l - 4),  // wide blocks need a well-timed jump
      target: 15 + 3 * level,             // blocks to clear for a level-up
    };
  }
  // The time to the next block in a lane. Never shorter than a jump plus a moment to land,
  // so a lane on its own is always passable.
  function jumpGap(level, rng) {
    const p = jumpParams(level);
    return Math.max(JUMP_TIME + 0.35, p.gapMin + rng() * (p.gapMax - p.gapMin));
  }
  const jumpAccuracy = (cleared, level) => Math.min(1, cleared / jumpParams(level).target);

  function jump(el, { level, rng, done }) {
    const p = jumpParams(level);
    el.innerHTML = `
      <div class="hud"><span class="h-left">Cleared: 0</span><span class="h-right">Level ${level}</span></div>
      <canvas class="jumpcv"></canvas>
      <p class="muted small" style="text-align:center;margin:6px 0 0">Tap the top half for the top runner, the bottom half for the bottom one.</p>`;
    const cv = el.querySelector("canvas"), hud = el.querySelector(".h-left");
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const W = cv.clientWidth, H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const g = cv.getContext("2d");
    g.scale(dpr, dpr);
    const css = getComputedStyle(document.documentElement);
    const col = (v, d) => css.getPropertyValue(v).trim() || d;
    const C = { lane: [col("--card", "#fff"), col("--bg", "#eef6fd")], line: col("--line", "#d8e6f3"), text: col("--text", "#16212e"),
      runner: col("--accent", "#1a73d9"), block: "#c0392b", hit: "#d64545" };
    const LH = H / 2, RUN = 26, RX = W * 0.2, PEAK = Math.min(78, LH * 0.5);
    const lanes = [0, 1].map((i) => ({ i, y0: i * LH, air: -1, blocks: [], next: 1.2 + i * 0.6 + rng() * 0.5 }));
    let speed = p.speed * W, cleared = 0, t = 0, last = 0, state = "ready", raf = 0, hitLane = -1;
    const ground = (ln) => ln.y0 + LH - 14;
    const lift = (ln) => (ln.air < 0 ? 0 : 4 * PEAK * (ln.air / JUMP_TIME) * (1 - ln.air / JUMP_TIME));
    const spawn = (ln) => {
      const wide = rng() < p.wideChance;
      const w = wide ? 44 + rng() * 12 : 16 + rng() * 14, h = wide ? 24 + rng() * 8 : 26 + rng() * (PEAK * 0.55 - 26);
      ln.blocks.push({ x: W + 10, w, h, passed: false });
      ln.next = jumpGap(level, rng) * (p.speed * W / speed) ** 0.3;  // gaps shrink a little as it speeds up
    };
    const draw = () => {
      g.clearRect(0, 0, W, H);
      for (const ln of lanes) {
        g.fillStyle = C.lane[ln.i]; g.fillRect(0, ln.y0, W, LH);
        g.fillStyle = C.line; g.fillRect(0, ground(ln), W, 2);
        g.fillStyle = C.block;
        for (const b of ln.blocks) { g.beginPath(); g.roundRect(b.x, ground(ln) - b.h, b.w, b.h, 4); g.fill(); }
        const y = ground(ln) - RUN - lift(ln);
        g.fillStyle = hitLane === ln.i ? C.hit : C.runner;
        g.beginPath(); g.roundRect(RX, y, RUN, RUN, 7); g.fill();
        g.fillStyle = "#fff"; g.beginPath(); g.arc(RX + RUN * 0.68, y + RUN * 0.36, 3.2, 0, 7); g.fill();
      }
      if (state === "ready") {
        g.fillStyle = C.text; g.font = "600 22px Figtree, system-ui, sans-serif"; g.textAlign = "center";
        g.fillText("Tap to start", W / 2, LH + 8);
      }
    };
    const frame = () => {
      if (state !== "run") return;
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
      last = now; t += dt;
      speed *= 1 + p.speedUp * dt;
      for (const ln of lanes) {
        if (ln.air >= 0) { ln.air += dt; if (ln.air >= JUMP_TIME) ln.air = -1; }
        ln.next -= dt;
        if (ln.next <= 0) spawn(ln);
        const top = ground(ln) - RUN - lift(ln);
        for (const b of ln.blocks) {
          b.x -= speed * dt;
          // A hit: the runner's box overlaps the block's (4 px of grace on each side).
          if (b.x + 4 < RX + RUN && b.x + b.w - 4 > RX && top + RUN > ground(ln) - b.h + 4) { hitLane = ln.i; return over(); }
          if (!b.passed && b.x + b.w < RX) { b.passed = true; cleared++; hud.textContent = `Cleared: ${cleared}`; }
        }
        ln.blocks = ln.blocks.filter((b) => b.x + b.w > -10);
      }
      if (window.__jumpWatch) window.__jumpWatch({ lanes: lanes.map((ln) => ({ air: ln.air, blocks: ln.blocks.map((b) => ({ x: b.x, w: b.w })) })), RX, RUN, speed, W });
      draw();
      raf = requestAnimationFrame(frame);
    };
    const over = () => {
      state = "over";
      draw();
      navigator.vibrate?.(120);
      setTimeout(() => state === "over" && done({ score: cleared, accuracy: jumpAccuracy(cleared, level),
        line: `${Math.round(t)} s · ${cleared >= p.target ? "level-up target reached" : `level-up at ${p.target}`}`, unit: "" }), 900);
    };
    cv.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (state === "ready") { state = "run"; last = performance.now(); raf = requestAnimationFrame(frame); return; }
      if (state !== "run") return;
      const r = cv.getBoundingClientRect();
      const ln = lanes[e.clientY - r.top < r.height / 2 ? 0 : 1];
      if (ln.air < 0) ln.air = 0;
    });
    draw();
    return () => { state = "stopped"; cancelAnimationFrame(raf); };
  }

  const api = { LIST, INFO, GO_TRIES, GO_TIMEOUT, GO_GUESS, goParams, goSummary, median, JUMP_TIME, jumpParams, jumpGap, jumpAccuracy, play: { go, jump } };
  if (typeof module !== "undefined") module.exports = api;
  else root.Reflex = api;
})(this);
