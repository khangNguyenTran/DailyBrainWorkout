// node --test tests/core.test.js
const test = require("node:test");
const assert = require("node:assert");
const C = require("../docs/core.js");

test("the same seed always gives the same numbers", () => {
  const a = C.makeRng("2026-12-26:maths"), b = C.makeRng("2026-12-26:maths");
  const xs = Array.from({ length: 20 }, () => a()), ys = Array.from({ length: 20 }, () => b());
  assert.deepStrictEqual(xs, ys);
  assert.ok(xs.every((x) => x >= 0 && x < 1));
  const c = C.makeRng("2026-12-27:maths");
  assert.notDeepStrictEqual(xs, Array.from({ length: 20 }, () => c()));
});

test("rng helpers stay in range", () => {
  const r = C.makeRng(42);
  for (let i = 0; i < 2000; i++) {
    const v = r.int(3, 7);
    assert.ok(v >= 3 && v <= 7 && Number.isInteger(v));
  }
  assert.deepStrictEqual(r.shuffle([1, 2, 3, 4, 5]).sort(), [1, 2, 3, 4, 5]);
});

test("dates use the local calendar and cross months and years", () => {
  assert.strictEqual(C.dateKey(new Date(2026, 0, 5)), "2026-01-05");
  assert.strictEqual(C.addDays("2026-12-31", 1), "2027-01-01");
  assert.strictEqual(C.addDays("2026-03-01", -1), "2026-02-28");
});

test("levels move up at 85 %, down below 60 %, and stay within 1..10", () => {
  assert.strictEqual(C.nextLevel(3, 0.85), 4);
  assert.strictEqual(C.nextLevel(3, 0.84), 3);
  assert.strictEqual(C.nextLevel(3, 0.6), 3);
  assert.strictEqual(C.nextLevel(3, 0.59), 2);
  assert.strictEqual(C.nextLevel(10, 1), 10);
  assert.strictEqual(C.nextLevel(1, 0), 1);
});

test("the daily workout is 5 games in easy-to-hard order, fixed per date", () => {
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    const day = C.addDays("2026-12-01", i);
    const g = C.dailyGames(day);
    assert.strictEqual(g.length, 5);
    assert.deepStrictEqual(g, C.dailyGames(day));
    const idx = g.map((x) => C.WORKOUT_ORDER.indexOf(x));
    assert.deepStrictEqual(idx, [...idx].sort((a, b) => a - b));
    g.forEach((x) => seen.add(x));
  }
  assert.strictEqual(seen.size, 7, "every game shows up over two months");
});

test("streak counts back from today, or from yesterday if today isn't done yet", () => {
  const days = ["2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"];
  assert.strictEqual(C.streak(days, "2026-12-25"), 4);
  assert.strictEqual(C.streak(days, "2026-12-26"), 4);  // today not done yet
  assert.strictEqual(C.streak(days, "2026-12-27"), 0);  // missed a day
  assert.strictEqual(C.bestStreak(["2026-12-01", "2026-12-02", "2026-12-05", "2026-12-06", "2026-12-07"]), 3);
  assert.strictEqual(C.bestStreak([]), 0);
});

test("recordResult moves the level and keeps the best score", () => {
  const s = C.emptyState();
  assert.deepStrictEqual(C.recordResult(s, { date: "2026-12-26", game: "maths", score: 12, accuracy: 0.9, mode: "daily" }), { before: 1, after: 2 });
  C.recordResult(s, { date: "2026-12-27", game: "maths", score: 8, accuracy: 0.5, mode: "free" });
  assert.strictEqual(C.levelOf(s, "maths"), 1);
  assert.strictEqual(s.best.maths, 12);
  assert.deepStrictEqual(C.levelHistory(s, "maths"), [{ date: "2026-12-26", level: 1 }, { date: "2026-12-27", level: 2 }]);
});

test("practice below your level changes nothing but is saved", () => {
  const s = C.emptyState();
  s.levels.maths = 5;
  s.best.maths = 40;
  const change = C.recordResult(s, { date: "2026-12-27", game: "maths", score: 90, accuracy: 1, mode: "practice", level: 2 });
  assert.deepStrictEqual(change, { before: 5, after: 5 });
  assert.strictEqual(C.levelOf(s, "maths"), 5);
  assert.strictEqual(s.best.maths, 40, "practice doesn't set a best score");
  assert.strictEqual(s.results.at(-1).level, 2);
  assert.deepStrictEqual(C.levelHistory(s, "maths"), [], "practice isn't in the chart");
});

test("topLevel remembers the highest level reached, even after dropping", () => {
  const s = C.emptyState();
  C.recordResult(s, { date: "2026-12-01", game: "count", score: 1, accuracy: 1, mode: "free" });  // 1 -> 2
  C.recordResult(s, { date: "2026-12-01", game: "count", score: 1, accuracy: 1, mode: "free" });  // 2 -> 3
  C.recordResult(s, { date: "2026-12-02", game: "count", score: 1, accuracy: 0, mode: "free" });  // 3 -> 2
  assert.strictEqual(C.levelOf(s, "count"), 2);
  assert.strictEqual(C.topLevel(s, "count"), 3);
  C.recordResult(s, { date: "2026-12-03", game: "count", score: 1, accuracy: 1, mode: "practice", level: 1 });
  assert.strictEqual(C.topLevel(s, "count"), 3, "practice doesn't raise the top level");
  assert.strictEqual(C.topLevel(C.emptyState(), "count"), 1);
});

test("normalize survives junk and merge unions two backups", () => {
  assert.deepStrictEqual(C.normalize(null), C.emptyState());
  assert.deepStrictEqual(C.normalize({ levels: [1, 2], results: "x" }).levels, {});
  const a = C.emptyState(), b = C.emptyState();
  C.recordResult(a, { date: "2026-12-01", game: "count", score: 5, accuracy: 0.9, mode: "daily" });
  C.recordResult(b, { date: "2026-12-02", game: "count", score: 9, accuracy: 0.9, mode: "daily" });
  C.recordResult(b, { date: "2026-12-02", game: "count", score: 9, accuracy: 0.9, mode: "daily" });
  a.workouts["2026-12-01"] = true;
  b.workouts["2026-12-02"] = true;
  const m = C.merge(a, b);
  assert.strictEqual(m.results.length, 3 - 1 + 1 - 1 + 1);  // duplicate rows collapse
  assert.strictEqual(m.best.count, 9);
  assert.strictEqual(m.levels.count, 3);
  assert.deepStrictEqual(Object.keys(m.workouts).sort(), ["2026-12-01", "2026-12-02"]);
  // merging with itself changes nothing
  assert.deepStrictEqual(C.merge(m, m), m);
});

test("calendar helpers: weeks start on Monday, months roll over", () => {
  assert.strictEqual(C.weekday("2026-12-28"), 1);  // a Monday
  assert.strictEqual(C.weekday("2026-12-27"), 7);  // a Sunday
  const cols = C.gridColumns("2026-12-26", 53);
  assert.strictEqual(cols.length, 53);
  assert.ok(cols.every((c) => c.length === 7 && C.weekday(c[0]) === 1));
  assert.ok(cols.at(-1).includes("2026-12-26"));
  assert.strictEqual(C.addDays(cols[0][0], 7 * 53 - 1), cols.at(-1)[6]);
  assert.strictEqual(C.daysInMonth("2028-02"), 29);
  assert.strictEqual(C.addMonths("2026-12", 1), "2027-01");
  assert.strictEqual(C.addMonths("2027-01", -1), "2026-12");
});

test("day activity and shade", () => {
  const s = C.emptyState();
  const d = "2026-12-26";
  assert.strictEqual(C.dayLevel(C.dayActivity(s, d)), 0);
  s.results.push({ date: d, game: "maths", score: 50, accuracy: 0.9, mode: "free", level: 2 });
  assert.strictEqual(C.dayLevel(C.dayActivity(s, d)), 1);
  s.puzzles[`${d}|grid|easy`] = 300;
  s.puzzles["free|grid|easy"] = 200;
  s.puzzles[`best|grid|easy`] = 200;
  const a = C.dayActivity(s, d);
  assert.deepStrictEqual(a.puzzles, [{ kind: "grid", tier: "easy", seconds: 300 }]);
  s.results.push({ date: d, game: "back", score: 5, accuracy: 0.5, mode: "daily", level: 1 });
  assert.strictEqual(C.dayLevel(C.dayActivity(s, d)), 2);
  s.workouts[d] = true;
  assert.strictEqual(C.dayLevel(C.dayActivity(s, d)), 4);
  delete s.puzzles[`${d}|grid|easy`];
  assert.strictEqual(C.dayLevel(C.dayActivity(s, d)), 3);
});

test("old saved data: Number grid times move up one tier; other puzzles stay", () => {
  const s = C.normalize({ schema: 1, puzzles: { "2026-12-26|grid|easy": 90, "solved|grid|hard": 2, "best|grid|medium": 400, "2026-12-26|light|easy": 30 } });
  assert.deepStrictEqual(s.puzzles, { "2026-12-26|grid|medium": 90, "solved|grid|hell": 2, "best|grid|hard": 400, "2026-12-26|light|easy": 30 });
  // already-new data (and a backup saved after the change) is left alone
  assert.deepStrictEqual(C.normalize({ schema: 2, puzzles: { "solved|grid|easy": 1 } }).puzzles, { "solved|grid|easy": 1 });
  assert.deepStrictEqual(C.normalize(JSON.parse(JSON.stringify(s))).puzzles, s.puzzles);
});

test("Hell opens only after that puzzle's Hard is solved", () => {
  const T = ["easy", "medium", "hard", "hell"];
  const s = C.emptyState();
  assert.deepStrictEqual(C.unlockedTiers(s, "light", T), ["easy", "medium", "hard"]);
  s.puzzles["solved|light|hard"] = 1;
  assert.deepStrictEqual(C.unlockedTiers(s, "light", T), T);
  assert.deepStrictEqual(C.unlockedTiers(s, "pipes", T), ["easy", "medium", "hard"]);
});

test("hints: 9 a day for every puzzle together, back the next day, kept by a backup merge", () => {
  const s = C.emptyState();
  assert.strictEqual(C.hintsLeft(s, "2026-12-28"), 9);
  for (let k = 0; k < 9; k++) C.useHint(s, "2026-12-28");
  assert.strictEqual(C.hintsLeft(s, "2026-12-28"), 0);
  C.useHint(s, "2026-12-28");
  assert.strictEqual(C.hintsLeft(s, "2026-12-28"), 0, "never below 0");
  assert.strictEqual(C.hintsLeft(s, "2026-12-29"), 9);
  const t = C.emptyState();
  C.useHint(t, "2026-12-28");
  assert.strictEqual(C.hintsLeft(C.merge(t, s), "2026-12-28"), 0, "the higher count wins");
});

test("top level: the daily workout plays a random level, the same all day, changing nothing else", () => {
  const s = C.emptyState();
  s.levels.maths = 9;
  assert.deepStrictEqual(C.workoutLevel(s, "maths", "2026-12-28"), { level: 9, random: false });
  s.levels.maths = 10;
  const days = Array.from({ length: 40 }, (_, k) => C.addDays("2026-12-01", k));
  const levels = days.map((d) => C.workoutLevel(s, "maths", d));
  assert.ok(levels.every((l) => l.random && l.level >= 1 && l.level <= 10));
  assert.ok(new Set(levels.map((l) => l.level)).size >= 5, "levels vary from day to day");
  assert.deepStrictEqual(C.workoutLevel(s, "maths", days[3]), levels[3], "the same all day");
  s.best.maths = 50;
  const { level } = levels[0];
  const change = C.recordResult(s, { date: days[0], game: "maths", score: 99, accuracy: 0.2, mode: "daily", level, random: true });
  assert.deepStrictEqual(change, { before: 10, after: 10 });
  assert.strictEqual(s.best.maths, 50, "best score untouched");
  const r = s.results.at(-1);
  assert.ok(r.mode === "daily" && r.random && r.level === level, "counts as a daily workout game");
  assert.strictEqual(C.levelHistory(s, "maths").length, 0, "not on the chart");
});
