// Reflex games: quick reactions, on their own list (not in the daily workout). Each runner
// draws into `el` and calls done({score, accuracy, line, unit}) when the round ends; it
// returns a stop() for when the screen is closed early. The rules below the runners'
// screens are plain functions so the tests can check them.
(function (root) {
  "use strict";

  const LIST = ["go"];
  const INFO = {
    go: {
      name: "Go!", icon: "◉", skill: "Reaction time",
      how: "Wait for the panel to turn green, then tap it as fast as you can. Tapping before green (or so fast it must be a guess) is a false start. From level 4, other colours flash first: don't tap those. 10 tries; your score is your middle time.",
      unit: "ms", lowBest: true,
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

  const api = { LIST, INFO, GO_TRIES, GO_TIMEOUT, GO_GUESS, goParams, goSummary, median, play: { go } };
  if (typeof module !== "undefined") module.exports = api;
  else root.Reflex = api;
})(this);
