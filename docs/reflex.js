// Reflex games: quick reactions, on their own list (not in the daily workout). Each runner
// draws into `el` and calls done({score, accuracy, line, unit}) when the round ends; it
// returns a stop() for when the screen is closed early. The rules below the runners'
// screens are plain functions so the tests can check them.
(function (root) {
  "use strict";

  const LIST = ["go", "jump", "crossing", "dodge"];
  const INFO = {
    go: {
      name: "Go!", icon: "◉", skill: "Reaction time",
      how: "Wait for the panel to turn green, then tap it as fast as you can. Tapping before green (or so fast it must be a guess) is a false start. From level 4, other colours flash first: don't tap those. 10 tries; your score is your middle time.",
      unit: "ms", lowBest: true, scoreLabel: "Middle time",
    },
    jump: {
      name: "Jump", icon: "⇡", skill: "Split attention",
      how: "Two runners, one in each half of the screen. Tap the top half to make the top runner jump, the bottom half for the bottom one (two thumbs work). Jump over every block: one hit ends the round. It speeds up as you go; from level 5 some blocks are wide.",
      unit: "", scoreLabel: "Blocks cleared",
    },
    crossing: {
      name: "Crossing", icon: "✚", skill: "Timing under pressure",
      how: "Cars drive through a crossroads on their own. Tap a car before the crossing (or anywhere on its road) to hold it at the stop line, and tap again to let it go. A held car only waits so long (it flashes, then drives anyway). Two cars touching ends the round. From level 5 the roads are two-way.",
      unit: "", scoreLabel: "Cars through",
    },
    dodge: {
      name: "Dodge", icon: "✦", skill: "Quick decisions",
      how: "You stand on a 3×3 board. An arrow at the edge warns that a bolt is about to sweep that row or column: step out of its way by swiping, or by tapping a cell next to you. One hit ends the round; last until the countdown runs out to level up. From level 4 two bolts can come at once; from level 7 some arrows are fakes (dashed) that never fire.",
      unit: "s", scoreLabel: "Time survived",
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
      <button class="gopad wait" aria-live="polite"><b></b><small></small></button>
      <p class="muted small" style="text-align:center;margin:6px 0 0">Tap on green as fast as you can. Don't tap before green${level >= 4 ? " or on other colours" : ""}.</p>`;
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
    next();  // no start tap: the first wait begins as soon as the game opens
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
      speed: 0.6 + 0.04 * l,              // lane widths per second at the start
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
    let speed = p.speed * W, cleared = 0, t = 0, last = 0, state = "run", raf = 0, hitLane = -1;
    const ground = (ln) => ln.y0 + LH - 14;
    const lift = (ln) => (ln.air < 0 ? 0 : 4 * PEAK * (ln.air / JUMP_TIME) * (1 - ln.air / JUMP_TIME));
    const spawn = (ln) => {
      const wide = rng() < p.wideChance;
      const w = wide ? 44 + rng() * 12 : 16 + rng() * 14, h = wide ? 18 + rng() * 8 : 20 + rng() * (PEAK * 0.45 - 20);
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
      if (state !== "run") return;
      const r = cv.getBoundingClientRect();
      const ln = lanes[e.clientY - r.top < r.height / 2 ? 0 : 1];
      if (ln.air < 0) ln.air = 0;
    });
    draw();
    last = performance.now(); raf = requestAnimationFrame(frame);
    return () => { state = "stopped"; cancelAnimationFrame(raf); };
  }

  // --- Crossing ------------------------------------------------------------------------
  // Two roads cross. Cars drive on their own; tap a car before the crossing to hold it at the
  // stop line, tap again to let it go. A held car waits only so long, then drives anyway.
  // Two cars touching in the crossing end the round. Score = cars through.
  // Lanes: E (left to right) and S (top to bottom); from level 5 also W and N (two-way roads).
  // Positions are 1-D along each lane: u = how far the car's front has come from the lane start.
  function crossParams(level) {
    const l = Math.max(1, Math.min(10, level)) - 1;
    return {
      speed: 0.3 + 0.03 * l,             // short-side lengths per second
      gapMin: 1.7 - 0.07 * l,            // s between cars in one lane
      gapMax: 3.4 - 0.16 * l,
      twoWay: level >= 5,
      patience: 4 - 0.15 * l,            // s a held car waits before going anyway
      target: 15 + 3 * level,            // cars through for a level-up
    };
  }
  const crossAccuracy = (through, level) => Math.min(1, through / crossParams(level).target);

  function crossing(el, { level, rng, done }) {
    const p = crossParams(level);
    el.innerHTML = `
      <div class="hud"><span class="h-left">Through: 0</span><span class="h-right">Level ${level}</span></div>
      <canvas class="reflexcv"></canvas>
      <p class="muted small" style="text-align:center;margin:6px 0 0">Tap a car (or its road) before the crossing to hold it; tap again to let it go.</p>`;
    const cv = el.querySelector("canvas"), hud = el.querySelector(".h-left");
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const W = cv.clientWidth, H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const g = cv.getContext("2d");
    g.scale(dpr, dpr);
    const css = getComputedStyle(document.documentElement);
    const col = (v, d) => css.getPropertyValue(v).trim() || d;
    const C = { ground: col("--bg", "#eef6fd"), road: "#6b7682", mark: "#e8edf2", text: col("--text", "#16212e") };
    const CARS = ["#1a73d9", "#2e9d5b", "#8e5cc2", "#e07b00", "#0f8a8f", "#c2417a"];
    const LANE = 30, L = 38, CW = 22, cx = W / 2, cy = H / 2, half = LANE;  // the crossing box is 2 lanes square
    const speed = p.speed * Math.min(W, H);
    // dir: [dx, dy]; at(u) = the car's front point; len = how far until it's fully off screen.
    const lanes = [
      { id: "E", dir: [1, 0], line: cy + LANE / 2, len: W + L, stop: cx - half - 6 },
      { id: "S", dir: [0, 1], line: cx - LANE / 2, len: H + L, stop: cy - half - 6 },
      ...(p.twoWay ? [
        { id: "W", dir: [-1, 0], line: cy - LANE / 2, len: W + L, stop: W - (cx + half + 6) },
        { id: "N", dir: [0, -1], line: cx + LANE / 2, len: H + L, stop: H - (cy + half + 6) },
      ] : []),
    ].map((ln, i) => ({ ...ln, cars: [], next: 0.6 + i * 0.9 + rng() * 1.2 }));
    const front = (ln, u) => (ln.dir[0] ? [ln.dir[0] > 0 ? u : W - u, ln.line] : [ln.line, ln.dir[1] > 0 ? u : H - u]);
    const rect = (ln, car) => {
      const [fx, fy] = front(ln, car.u);
      if (ln.dir[0]) return { x: ln.dir[0] > 0 ? fx - L : fx, y: fy - CW / 2, w: L, h: CW };
      return { x: fx - CW / 2, y: ln.dir[1] > 0 ? fy - L : fy, w: CW, h: L };
    };
    const invert = (hex) => "#" + (0xffffff ^ parseInt(hex.slice(1), 16)).toString(16).padStart(6, "0");
    const overlap = (a, b) => a.x + 2 < b.x + b.w && b.x + 2 < a.x + a.w && a.y + 2 < b.y + b.h && b.y + 2 < a.y + a.h;
    let through = 0, t = 0, last = 0, state = "run", raf = 0, crash = null, colour = 0;

    const draw = () => {
      g.fillStyle = C.ground; g.fillRect(0, 0, W, H);
      g.fillStyle = C.road;
      g.fillRect(0, cy - half, W, half * 2);
      g.fillRect(cx - half, 0, half * 2, H);
      g.strokeStyle = C.mark; g.lineWidth = 2.5; g.lineCap = "round"; g.setLineDash([12, 10]);
      g.beginPath();
      if (p.twoWay) { g.moveTo(0, cy); g.lineTo(cx - half, cy); g.moveTo(cx + half, cy); g.lineTo(W, cy); g.moveTo(cx, 0); g.lineTo(cx, cy - half); g.moveTo(cx, cy + half); g.lineTo(cx, H); }
      g.stroke(); g.setLineDash([]); g.lineCap = "butt";
      // Stop lines: rounded bars across each lane, on whole pixels so they stay crisp.
      g.fillStyle = C.mark;
      const bar = (x, y, w, h) => { g.beginPath(); g.roundRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h), 2); g.fill(); };
      bar(cx - half - 7, cy + 3, 4, half - 6); bar(cx - half + 3, cy - half - 7, half - 6, 4);
      if (p.twoWay) { bar(cx + half + 3, cy - half + 3, 4, half - 6); bar(cx + 3, cy + half + 3, half - 6, 4); }
      for (const ln of lanes) for (const car of ln.cars) {
        const r = rect(ln, car);
        const warn = car.held && car.wait > p.patience - 1 && Math.floor(t * 6) % 2 === 0;
        const body = warn ? "#e0a100" : car.colour;
        g.fillStyle = body;
        g.beginPath(); g.roundRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 6); g.fill();
        g.strokeStyle = "#1b2430"; g.lineWidth = 2; g.stroke();  // a dark border so each car stands out
        if (car.held) {  // held: a bar across the car's front in the car's opposite colour
          const [fx, fy] = front(ln, car.u), D = 7, A = CW - 8;
          const hx = ln.dir[0] ? (ln.dir[0] > 0 ? fx - 3 - D : fx + 3) : fx - A / 2;
          const hy = ln.dir[1] ? (ln.dir[1] > 0 ? fy - 3 - D : fy + 3) : fy - A / 2;
          g.fillStyle = invert(body);
          g.beginPath(); g.roundRect(hx, hy, ln.dir[0] ? D : A, ln.dir[0] ? A : D, 2); g.fill();
        }
      }
      if (crash) {
        g.strokeStyle = "#d64545"; g.lineWidth = 4;
        g.beginPath(); g.arc(crash[0], crash[1], 26, 0, 7); g.stroke();
      }
    };
    const frame = () => {
      if (state !== "run") return;
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
      last = now; t += dt;
      for (const ln of lanes) {
        ln.next -= dt;
        const back = ln.cars[ln.cars.length - 1];
        if (ln.next <= 0 && (!back || back.u > L + 14)) {
          ln.cars.push({ u: 0, held: false, wait: 0, colour: CARS[colour++ % CARS.length] });
          ln.next = p.gapMin + rng() * (p.gapMax - p.gapMin);
        }
        ln.cars.forEach((car, k) => {
          let to = car.u + speed * dt;
          if (car.held && car.u <= ln.stop + 1) to = Math.min(to, ln.stop);
          if (k > 0) to = Math.min(to, ln.cars[k - 1].u - L - 8);  // keep a gap to the car ahead
          if (car.held && car.u >= ln.stop - 0.5) {
            car.wait += dt;
            if (car.wait >= p.patience) { car.held = false; car.wait = 0; }  // waited too long: goes anyway
          }
          car.u = Math.max(car.u, to);
        });
        const gone = ln.cars.filter((car) => car.u > ln.len);
        if (gone.length) { through += gone.length; hud.textContent = `Through: ${through}`; ln.cars = ln.cars.filter((car) => !gone.includes(car)); }
      }
      // A crash: cars on crossing roads touching.
      const across = lanes.filter((ln) => ln.dir[0]), down = lanes.filter((ln) => ln.dir[1]);
      for (const a of across) for (const ca of a.cars) for (const b of down) for (const cb of b.cars) {
        const ra = rect(a, ca), rb = rect(b, cb);
        if (overlap(ra, rb)) { crash = [(ra.x + ra.w / 2 + rb.x + rb.w / 2) / 2, (ra.y + ra.h / 2 + rb.y + rb.h / 2) / 2]; return over(); }
      }
      if (window.__crossWatch) window.__crossWatch({ lanes: lanes.map((ln) => ({ id: ln.id, stop: ln.stop, cars: ln.cars.map((car) => ({ u: car.u, held: car.held, r: rect(ln, car) })) })), speed, box: { x: cx - half, y: cy - half, s: half * 2 }, L });
      draw();
      raf = requestAnimationFrame(frame);
    };
    const over = () => {
      state = "over";
      draw();
      navigator.vibrate?.(120);
      setTimeout(() => state === "over" && done({ score: through, accuracy: crossAccuracy(through, level),
        line: `${Math.round(t)} s · ${through >= p.target ? "level-up target reached" : `level-up at ${p.target}`}`, unit: "" }), 900);
    };
    cv.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (state !== "run") return;
      const b = cv.getBoundingClientRect(), x = (e.clientX - b.left) * (W / b.width), y = (e.clientY - b.top) * (H / b.height);
      // The nearest car within a finger's reach (14 px around it) that hasn't reached the crossing.
      let best = null, bestD = Infinity;
      for (const ln of lanes) for (const car of ln.cars) {
        if (car.u > ln.stop + 1) continue;
        const r = rect(ln, car);
        const dx = Math.max(r.x - x, 0, x - (r.x + r.w)), dy = Math.max(r.y - y, 0, y - (r.y + r.h));
        const d = Math.hypot(dx, dy);
        if (d <= 14 && d < bestD) { best = car; bestD = d; }
      }
      // Missed every car: a tap on a road counts for the car on it nearest the crossing (that
      // hasn't reached it). Two-way roads are split down the middle, one half per lane. The
      // crossing box itself belongs to neither road.
      const inBox = Math.abs(x - cx) <= half && Math.abs(y - cy) <= half;
      if (!best && !inBox) {
        const ids = Math.abs(y - cy) <= half ? (p.twoWay ? [y >= cy ? "E" : "W"] : ["E"])
          : Math.abs(x - cx) <= half ? (p.twoWay ? [x <= cx ? "S" : "N"] : ["S"]) : [];
        const ln = lanes.find((l) => ids.includes(l.id));
        if (ln) best = ln.cars.filter((car) => car.u <= ln.stop + 1).reduce((a, car) => (!a || car.u > a.u ? car : a), null);
      }
      if (best) { best.held = !best.held; best.wait = 0; draw(); }
    });
    draw();
    last = performance.now(); raf = requestAnimationFrame(frame);
    return () => { state = "stopped"; cancelAnimationFrame(raf); };
  }

  // --- Dodge ---------------------------------------------------------------------------
  // You stand on a 3×3 board. An arrow at the edge warns of a bolt about to sweep that row or
  // column; step out of its way by swiping (or tapping a cell next to you). One hit ends the
  // round. Score = seconds survived. Never more than two lines at once, and never all three
  // rows or all three columns, so there's always a safe cell.
  function dodgeParams(level) {
    const l = Math.max(1, Math.min(10, level)) - 1;
    return {
      warn: 1.0 - 0.05 * l,              // s of warning before a bolt fires
      cross: 0.9 - 0.04 * l,             // s for a bolt to cross the board
      every: 1.5 - 0.09 * l,             // s between new warnings
      doubleChance: level < 4 ? 0 : 0.15 + 0.05 * (l - 3),  // two lines at once
      fakeChance: level < 7 ? 0 : 0.2,   // a warning that never fires (dashed arrow)
      target: 20 + 4 * level,            // seconds for a level-up
    };
  }
  const dodgeAccuracy = (secs, level) => Math.min(1, secs / dodgeParams(level).target);
  // Lines are {axis: "row" | "col", k: 0..2}. A new line may join `busy` only if it's not
  // already busy, at most 2 are busy, and they don't cover all three of one kind.
  function dodgeCanAdd(busy, line) {
    if (busy.some((b) => b.axis === line.axis && b.k === line.k)) return false;
    if (busy.length >= 2) return false;
    return busy.filter((b) => b.axis === line.axis).length < 2;
  }

  function dodge(el, { level, rng, done }) {
    const p = dodgeParams(level);
    el.innerHTML = `
      <div class="hud"><span class="h-left">0 s</span><span class="h-right"></span></div>
      <div class="timebar"><i></i></div>
      <canvas class="reflexcv square"></canvas>
      <p class="muted small" style="text-align:center;margin:6px 0 0">Swipe (or tap a cell next to you) to step out of a bolt's row or column.</p>`;
    const cv = el.querySelector("canvas"), hud = el.querySelector(".h-left");
    const clock = el.querySelector(".h-right"), bar = el.querySelector(".timebar i");
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const S = cv.clientWidth;
    cv.width = cv.height = Math.round(S * dpr);
    const g = cv.getContext("2d");
    g.scale(dpr, dpr);
    const css = getComputedStyle(document.documentElement);
    const col = (v, d) => css.getPropertyValue(v).trim() || d;
    const C = { cell: col("--card", "#fff"), line: col("--line", "#d8e6f3"), you: col("--accent", "#1a73d9"), text: col("--text", "#16212e"),
      warn: "#e0a100", bolt: "#d64545" };
    const M = 34, CELL = (S - 2 * M) / 3;  // a margin round the board for the warning arrows
    const centre = (k) => M + CELL * (k + 0.5);
    // The round is a countdown, like a puzzle's: last until it runs out to reach the level-up target.
    const LIMIT = p.target;
    const END = 3 + (M + 12) / CELL;  // where the bolt has fully left the canvas
    // `you` is your cell (what bolts hit); `seen` is where the dot is drawn, gliding after it.
    let you = { r: 1, c: 1 }, seen = { r: 1, c: 1 }, lines = [], rest = [], t = 0, last = 0, next = 0.8, state = "run", raf = 0, hitAt = null;
    // A line: {axis, k, from: -1 | 1 (which side it comes from), warn (s left), pos (bolt's place
    // along the line in cells, from -0.5 to END) or null while warning, fake}.
    // `rest`: lines that just ended, kept free for a moment so a new arrow there isn't mistaken
    // for the old one.
    const busy = () => lines.map((ln) => ({ axis: ln.axis, k: ln.k }));
    const addLine = () => {
      for (let tries = 0; tries < 20; tries++) {
        const line = { axis: rng() < 0.5 ? "row" : "col", k: Math.floor(rng() * 3) };
        if (!dodgeCanAdd(busy(), line) || rest.some((x) => x.axis === line.axis && x.k === line.k)) continue;
        lines.push({ ...line, from: rng() < 0.5 ? -1 : 1, warn: p.warn, pos: null, fake: rng() < p.fakeChance });
        return true;
      }
      return false;
    };
    // The bolt: a bar across the line, sweeping along it.
    const drawBolt = (ln) => {
      const at = ln.from < 0 ? M + CELL * ln.pos : S - M - CELL * ln.pos;
      g.fillStyle = C.bolt;
      g.beginPath();
      if (ln.axis === "row") g.roundRect(at - 9, M + ln.k * CELL + 8, 18, CELL - 16, 9);
      else g.roundRect(M + ln.k * CELL + 8, at - 9, CELL - 16, 18, 9);
      g.fill();
    };
    const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    const showClock = () => {
      const left = Math.max(0, LIMIT - t);
      clock.textContent = `${fmt(Math.ceil(left))} left`;
      clock.classList.toggle("low", left <= 10);
      bar.style.width = `${(left / LIMIT) * 100}%`;
    };
    const draw = () => {
      g.clearRect(0, 0, S, S);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        g.fillStyle = C.cell; g.strokeStyle = C.line; g.lineWidth = 2;
        g.beginPath(); g.roundRect(M + c * CELL + 3, M + r * CELL + 3, CELL - 6, CELL - 6, 12); g.fill(); g.stroke();
      }
      for (const ln of lines) {
        // The warning arrow, outside the board on the side the bolt comes from.
        const along = ln.from < 0 ? M / 2 : S - M / 2, across = centre(ln.k);
        const [ax, ay] = ln.axis === "row" ? [along, across] : [across, along];
        const ang = ln.axis === "row" ? (ln.from < 0 ? 0 : Math.PI) : (ln.from < 0 ? Math.PI / 2 : -Math.PI / 2);
        // It fades as its bolt sweeps across and is gone before the bolt has left.
        const fade = ln.pos == null ? 1 : Math.max(0, 1 - (ln.pos + 0.5) / 3.5);
        if (fade <= 0) { drawBolt(ln); continue; }
        g.save(); g.globalAlpha = fade; g.translate(ax, ay); g.rotate(ang);
        g.fillStyle = C.warn; g.strokeStyle = C.warn; g.lineWidth = 3;
        g.beginPath(); g.moveTo(10, 0); g.lineTo(-8, -10); g.lineTo(-8, 10); g.closePath();
        if (ln.fake) { g.setLineDash([4, 3]); g.stroke(); g.setLineDash([]); } else g.fill();
        g.restore();
        if (ln.pos != null) drawBolt(ln);
      }
      g.fillStyle = hitAt ? C.bolt : C.you;
      g.beginPath(); g.arc(centre(seen.c), centre(seen.r), CELL * 0.26, 0, 7); g.fill();
    };
    const frame = () => {
      if (state !== "run") return;
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
      last = now; t += dt;
      if (t >= LIMIT) { t = LIMIT; hud.textContent = `${LIMIT} s`; return over(true); }
      hud.textContent = `${Math.floor(t)} s`;
      showClock();
      // The dot glides to its cell (about 0.1 s for a step).
      const k = 1 - Math.exp(-dt * 30);
      seen = { r: seen.r + (you.r - seen.r) * k, c: seen.c + (you.c - seen.c) * k };
      rest = rest.filter((x) => (x.wait -= dt) > 0);
      next -= dt;
      if (next <= 0) {
        addLine();
        if (rng() < p.doubleChance) addLine();
        next = p.every;
      }
      for (const ln of lines) {
        if (ln.pos == null) {
          ln.warn -= dt;
          if (ln.warn <= 0) { if (ln.fake) ln.done = true; else ln.pos = -0.5; }
          continue;
        }
        ln.pos += (4 / p.cross) * dt;  // 4 cells in `cross` seconds
        if (ln.pos > END) { ln.done = true; continue; }
        // Hit: the bolt is over your cell, in your row or column.
        const mine = ln.axis === "row" ? you.r === ln.k : you.c === ln.k;
        const cellAt = ln.from < 0 ? ln.pos : 3 - ln.pos;
        const yourK = ln.axis === "row" ? you.c : you.r;
        if (mine && cellAt > yourK + 0.15 && cellAt < yourK + 0.85) { hitAt = true; return over(); }
      }
      for (const ln of lines) if (ln.done) rest.push({ axis: ln.axis, k: ln.k, wait: 0.5 });
      lines = lines.filter((ln) => !ln.done);
      if (window.__dodgeWatch) window.__dodgeWatch({ you: { ...you }, lines: lines.map((ln) => ({ axis: ln.axis, k: ln.k, firing: ln.pos != null, fake: ln.fake })) });
      draw();
      raf = requestAnimationFrame(frame);
    };
    // survived = the countdown ran out with you untouched.
    const over = (survived = false) => {
      state = "over";
      seen = { ...you };
      showClock();
      draw();
      if (survived) {
        g.fillStyle = C.text; g.font = "600 20px Figtree, system-ui, sans-serif"; g.textAlign = "center";
        g.fillText("Time's up: you made it!", S / 2, M - 8);
      } else navigator.vibrate?.(120);
      const secs = Math.floor(t);
      setTimeout(() => state === "over" && done({ score: secs, accuracy: dodgeAccuracy(secs, level),
        line: survived ? "survived the whole round · level-up target reached" : `hit by a bolt · last the full ${p.target} s to level up`, unit: "s" }), survived ? 1200 : 900);
    };
    const move = (dr, dc) => {
      const r = you.r + dr, c = you.c + dc;
      if (r < 0 || r > 2 || c < 0 || c > 2) return;
      you = { r, c };
    };
    // A swipe steps as soon as the finger has gone 24 px, without waiting for it to lift; a tap
    // on a cell next to you steps there when the finger lifts.
    let down = null;
    const swipe = (e) => {
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return false;
      if (Math.abs(dx) > Math.abs(dy)) move(0, Math.sign(dx)); else move(Math.sign(dy), 0);
      down = null;
      return true;
    };
    cv.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      down = { x: e.clientX, y: e.clientY };
    });
    cv.addEventListener("pointermove", (e) => { if (down && state === "run") swipe(e); });
    cv.addEventListener("pointerup", (e) => {
      if (!down || state !== "run") return;
      if (swipe(e)) return;
      down = null;
      // A tap on a cell next to you (not diagonal) steps there.
      const b = cv.getBoundingClientRect(), x = (e.clientX - b.left) * (S / b.width), y = (e.clientY - b.top) * (S / b.height);
      const c = Math.floor((x - M) / CELL), r = Math.floor((y - M) / CELL);
      if (Math.abs(r - you.r) + Math.abs(c - you.c) === 1) move(r - you.r, c - you.c);
    });
    showClock();
    draw();
    last = performance.now(); raf = requestAnimationFrame(frame);
    return () => { state = "stopped"; cancelAnimationFrame(raf); };
  }

  const api = { LIST, INFO, GO_TRIES, GO_TIMEOUT, GO_GUESS, goParams, goSummary, median, JUMP_TIME, jumpParams, jumpGap, jumpAccuracy,
    crossParams, crossAccuracy, dodgeParams, dodgeAccuracy, dodgeCanAdd, play: { go, jump, crossing, dodge } };
  if (typeof module !== "undefined") module.exports = api;
  else root.Reflex = api;
})(this);
