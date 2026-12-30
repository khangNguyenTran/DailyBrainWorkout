// Shared logic with no DOM: seeded random numbers, dates, levels, streaks and stats.
// Runs in the browser (window.Core) and in the Node tests (require).
(function (root) {
  // --- seeded random numbers ----------------------------------------------
  // FNV-1a string hash -> 32-bit seed, then mulberry32. Same seed, same numbers, everywhere.
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function makeRng(seed) {
    let a = typeof seed === "number" ? seed >>> 0 : hash(String(seed));
    const next = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const rng = next;
    rng.int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));  // inclusive
    rng.pick = (arr) => arr[Math.floor(next() * arr.length)];
    rng.shuffle = (arr) => {
      const a2 = arr.slice();
      for (let i = a2.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a2[i], a2[j]] = [a2[j], a2[i]];
      }
      return a2;
    };
    rng.chance = (p) => next() < p;
    return rng;
  }

  // --- dates (always the phone's local date, never UTC) -------------------
  const pad = (n) => String(n).padStart(2, "0");
  const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  function addDays(key, n) {
    const [y, m, d] = key.split("-").map(Number);
    return dateKey(new Date(y, m - 1, d + n));
  }

  // Monday = 1 ... Sunday = 7.
  function weekday(key) {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d).getDay() || 7;
  }
  // Columns of 7 dates (Mon...Sun), oldest first; the last column holds `today`.
  function gridColumns(today, weeks) {
    const first = addDays(today, 1 - weekday(today) - 7 * (weeks - 1));
    return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (__, i) => addDays(first, w * 7 + i)));
  }
  const daysInMonth = (month) => {
    const [y, m] = month.split("-").map(Number);
    return new Date(y, m, 0).getDate();
  };
  function addMonths(month, n) {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(y, m - 1 + n, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }

  // --- levels ---------------------------------------------------------------
  const MIN_LEVEL = 1, MAX_LEVEL = 10;
  const UP_AT = 0.85, DOWN_BELOW = 0.6;

  function nextLevel(level, accuracy) {
    if (accuracy >= UP_AT) return Math.min(MAX_LEVEL, level + 1);
    if (accuracy < DOWN_BELOW) return Math.max(MIN_LEVEL, level - 1);
    return level;
  }

  // --- the daily workout -----------------------------------------------------
  // Order = easiest first. A day's 5 games are picked by the date, then shown in this order.
  const WORKOUT_ORDER = ["count", "clash", "maths", "pattern", "grid", "target", "back"];
  const WORKOUT_SIZE = 5;

  function dailyGames(date) {
    const rng = makeRng("workout:" + date);
    const chosen = new Set(rng.shuffle(WORKOUT_ORDER).slice(0, WORKOUT_SIZE));
    return WORKOUT_ORDER.filter((g) => chosen.has(g));
  }

  // --- streaks ---------------------------------------------------------------
  // `days` = set (or array) of date keys on which the workout was finished.
  // The streak still counts if today isn't done yet but yesterday was.
  function streak(days, today) {
    const set = days instanceof Set ? days : new Set(days);
    let day = set.has(today) ? today : addDays(today, -1);
    let n = 0;
    while (set.has(day)) {
      n++;
      day = addDays(day, -1);
    }
    return n;
  }

  function bestStreak(days) {
    const sorted = [...new Set(days)].sort();
    let best = 0, run = 0, prev = null;
    for (const d of sorted) {
      run = prev && addDays(prev, 1) === d ? run + 1 : 1;
      best = Math.max(best, run);
      prev = d;
    }
    return best;
  }

  // --- saved data --------------------------------------------------------------
  // state = { version, levels: {game: n}, results: [{date, game, level, score, accuracy, mode}],
  //           workouts: {date: true}, puzzles: {"date|kind|tier": seconds}, best: {game: score} }
  // 2: Number grid tiers moved up one (a 6x6 Easy was added; 9x9 is now Medium, 25x25 Hell).
  const SCHEMA = 2;
  const GRID_TIER_UP = { easy: "medium", medium: "hard", hard: "hell" };
  function emptyState() {
    return { schema: SCHEMA, levels: {}, results: [], workouts: {}, puzzles: {}, best: {} };
  }

  function normalize(raw) {
    const s = emptyState();
    if (!raw || typeof raw !== "object") return s;
    for (const k of ["levels", "workouts", "puzzles", "best"]) {
      if (raw[k] && typeof raw[k] === "object" && !Array.isArray(raw[k])) s[k] = { ...raw[k] };
    }
    // Older data: Number grid times were saved under the tier below today's name.
    if (!(raw.schema >= 2)) {
      const moved = {};
      for (const [k, v] of Object.entries(s.puzzles)) {
        const p = k.split("|");
        if (p[1] === "grid" && GRID_TIER_UP[p[2]]) p[2] = GRID_TIER_UP[p[2]];
        moved[p.join("|")] = v;
      }
      s.puzzles = moved;
    }
    if (Array.isArray(raw.results)) s.results = raw.results.filter((r) => r && typeof r.game === "string");
    return s;
  }

  const levelOf = (state, game) => state.levels[game] || MIN_LEVEL;

  // The highest level ever reached in a game: Play lets you pick any level up to this.
  function topLevel(state, game) {
    let top = levelOf(state, game);
    for (const r of state.results) {
      if (r.game === game && r.mode !== "practice") top = Math.max(top, nextLevel(r.level, r.accuracy));
    }
    return Math.min(MAX_LEVEL, top);
  }

  // Games where a lower score is better (Go!'s score is a reaction time in ms).
  const LOW_BEST = new Set(["go"]);

  // At the top level, the daily workout plays a game at a random level instead (the same all
  // day). Returns {level, random}.
  function workoutLevel(state, game, date) {
    const own = levelOf(state, game);
    if (own < MAX_LEVEL) return { level: own, random: false };
    return { level: makeRng(`level:${date}:${game}`).int(MIN_LEVEL, MAX_LEVEL), random: true };
  }

  // Records a finished game and moves its level. Returns {before, after}.
  // mode "practice" = played at a level you picked below your own: saved, but the level,
  // best score and chart stay as they were. random = a daily workout game at a random level
  // (see workoutLevel): it counts for the workout but, like practice, changes nothing else.
  function recordResult(state, { date, game, score, accuracy, mode, level, random = false }) {
    const before = levelOf(state, game);
    const practice = mode === "practice" || random;
    const after = practice ? before : nextLevel(before, accuracy);
    state.levels[game] = after;
    state.results.push({ date, game, level: practice ? level : before, score, accuracy: Math.round(accuracy * 100) / 100, mode, ...(random ? { random } : {}) });
    const better = LOW_BEST.has(game) ? !(state.best[game] <= score) : !(state.best[game] >= score);
    if (!practice && better) state.best[game] = score;
    return { before, after };
  }

  // One point per day for a chart: the level played that day (the highest, if several).
  function levelHistory(state, game) {
    const byDay = new Map();
    for (const r of state.results) {
      if (r.game !== game || r.mode === "practice" || r.random) continue;
      byDay.set(r.date, Math.max(byDay.get(r.date) || 0, r.level));
    }
    return [...byDay].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([date, level]) => ({ date, level }));
  }

  // Merge a restored backup into the current data: union of everything, higher level wins.
  function merge(a, b) {
    const s = normalize(a), t = normalize(b);
    const out = emptyState();
    out.levels = { ...s.levels };
    for (const [g, l] of Object.entries(t.levels)) out.levels[g] = Math.max(out.levels[g] || 0, l);
    out.best = { ...s.best };
    for (const [g, v] of Object.entries(t.best)) out.best[g] = LOW_BEST.has(g) ? Math.min(out.best[g] ?? Infinity, v) : Math.max(out.best[g] ?? -Infinity, v);
    out.workouts = { ...s.workouts, ...t.workouts };
    // Puzzle keys: "solved|kind|tier" and "hints|date" are counts (keep the higher); the rest are
    // seconds (keep the faster).
    out.puzzles = { ...s.puzzles };
    for (const [k, v] of Object.entries(t.puzzles)) {
      if (!(k in out.puzzles)) out.puzzles[k] = v;
      else out.puzzles[k] = k.startsWith("solved|") || k.startsWith("hints|") ? Math.max(out.puzzles[k], v) : Math.min(out.puzzles[k], v);
    }
    const seen = new Set();
    for (const r of [...s.results, ...t.results]) {
      const key = [r.date, r.game, r.level, r.score, r.accuracy, r.mode].join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      out.results.push(r);
    }
    out.results.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
    return out;
  }

  // Hints: 9 a day for all puzzles together (Today and Play). Used ones come back tomorrow.
  const DAILY_HINTS = 9;
  const hintsLeft = (state, date) => Math.max(0, DAILY_HINTS - (state.puzzles[`hints|${date}`] || 0));
  const useHint = (state, date) => { state.puzzles[`hints|${date}`] = (state.puzzles[`hints|${date}`] || 0) + 1; };

  // Hell opens for a puzzle once its Hard has been solved (any day, daily or free play).
  const unlockedTiers = (state, kind, tiers) => tiers.filter((t) => t !== "hell" || (state.puzzles[`solved|${kind}|hard`] || 0) > 0);

  // What was done on one day: games played (any mode), daily puzzles solved, workout finished.
  function dayActivity(state, date) {
    const games = state.results.filter((r) => r.date === date);
    const puzzles = Object.entries(state.puzzles)
      .filter(([k]) => k.startsWith(date + "|"))
      .map(([k, seconds]) => { const [, kind, tier] = k.split("|"); return { kind, tier, seconds }; });
    return { games, puzzles, workout: !!state.workouts[date] };
  }
  // A day's shade on the grid: 0 nothing, 1 one or two things, 2 three or more,
  // 3 the daily workout finished, 4 the workout plus at least one puzzle.
  function dayLevel(a) {
    if (a.workout) return a.puzzles.length ? 4 : 3;
    const n = a.games.length + a.puzzles.length;
    return n >= 3 ? 2 : n >= 1 ? 1 : 0;
  }

  const api = {
    hash, makeRng, dateKey, addDays, weekday, gridColumns, daysInMonth, addMonths, dayActivity, dayLevel, unlockedTiers, DAILY_HINTS, hintsLeft, useHint,
    MIN_LEVEL, MAX_LEVEL, UP_AT, DOWN_BELOW, nextLevel,
    WORKOUT_ORDER, WORKOUT_SIZE, dailyGames,
    streak, bestStreak,
    SCHEMA, emptyState, normalize, levelOf, topLevel, workoutLevel, LOW_BEST, recordResult, levelHistory, merge,
  };
  if (typeof module !== "undefined") module.exports = api;
  else root.Core = api;
})(this);
