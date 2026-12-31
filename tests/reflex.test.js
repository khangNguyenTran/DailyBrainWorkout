// node --test tests/reflex.test.js
const test = require("node:test");
const assert = require("node:assert");
const C = require("../docs/core.js");
const X = require("../docs/reflex.js");

test("reflex games are their own list, never in the daily workout", () => {
  for (const g of X.LIST) {
    assert.ok(X.INFO[g] && X.play[g], g);
    assert.ok(!C.WORKOUT_ORDER.includes(g));
  }
});

test("Go!: harder levels wait less predictably, fake more and want faster taps", () => {
  const a = X.goParams(1), b = X.goParams(10);
  assert.ok(b.minWait < a.minWait && b.maxWait > a.maxWait);
  assert.strictEqual(X.goParams(3).fakeChance, 0);
  assert.ok(X.goParams(4).fakeChance > 0 && b.fakeChance > X.goParams(4).fakeChance);
  assert.ok(b.goodMs < a.goodMs);
  for (let l = 1; l <= 10; l++) assert.ok(X.goParams(l).minWait >= 500);
});

test("Go!: score is the middle time; false starts and misses count against accuracy", () => {
  const tries = [250, 300, 280, 260, 900].map((ms) => ({ ms })).concat([{ early: true }, { missed: true }, { ms: 270 }, { ms: 310 }, { ms: 290 }]);
  const r = X.goSummary(tries, 1);  // good = 500 ms or faster
  assert.strictEqual(r.score, 285);  // middle of 250 260 270 280 290 300 310 900
  assert.strictEqual(r.accuracy, 0.7);
  assert.match(r.line, /best try 250 ms · 1 false start · 1 missed · 7 of 10 at 500 ms or faster/);
  assert.strictEqual(X.goSummary([{ early: true }], 1).score, X.GO_TIMEOUT, "no taps on green");
});

test("Go!: a lower time is a better best, in play and in a backup merge", () => {
  const s = C.emptyState();
  C.recordResult(s, { date: "2026-12-30", game: "go", score: 300, accuracy: 0.9, mode: "free", level: 1 });
  C.recordResult(s, { date: "2026-12-30", game: "go", score: 350, accuracy: 0.9, mode: "free", level: 2 });
  assert.strictEqual(s.best.go, 300);
  C.recordResult(s, { date: "2026-12-30", game: "go", score: 260, accuracy: 0.9, mode: "free", level: 3 });
  assert.strictEqual(s.best.go, 260);
  const t = C.emptyState(); t.best.go = 240; t.best.maths = 10; s.best.maths = 50;
  const m = C.merge(s, t);
  assert.strictEqual(m.best.go, 240);
  assert.strictEqual(m.best.maths, 50);
});

test("Jump: faster and tighter at higher levels, every lane gap passable, accuracy vs the level target", () => {
  const a = X.jumpParams(1), b = X.jumpParams(10);
  assert.ok(b.speed > a.speed && b.gapMax < a.gapMax && b.target > a.target);
  assert.strictEqual(X.jumpParams(4).wideChance, 0);
  assert.ok(X.jumpParams(5).wideChance > 0);
  const rng = C.makeRng("gaps");
  for (let l = 1; l <= 10; l++) for (let k = 0; k < 200; k++) {
    const g = X.jumpGap(l, rng);
    assert.ok(g >= X.JUMP_TIME + 0.35 && g <= X.jumpParams(l).gapMax + 1e-9, `level ${l}: ${g}`);
  }
  assert.strictEqual(X.jumpAccuracy(9, 1), 0.5);
  assert.strictEqual(X.jumpAccuracy(100, 1), 1);
});

test("Crossing: busier and less patient at higher levels, two-way from level 5", () => {
  const a = X.crossParams(1), b = X.crossParams(10);
  assert.ok(b.speed > a.speed && b.gapMax < a.gapMax && b.patience < a.patience && b.target > a.target);
  assert.ok(!X.crossParams(4).twoWay && X.crossParams(5).twoWay);
  for (let l = 1; l <= 10; l++) assert.ok(X.crossParams(l).gapMin >= 1 && X.crossParams(l).patience >= 2.5);
  assert.strictEqual(X.crossAccuracy(9, 1), 0.5);
});

test("Dodge: shorter warnings and faster bolts at higher levels; there's always a safe cell", () => {
  const a = X.dodgeParams(1), b = X.dodgeParams(10);
  assert.ok(b.warn < a.warn && b.cross < a.cross && b.every < a.every && b.target > a.target);
  assert.strictEqual(X.dodgeParams(3).doubleChance, 0);
  assert.strictEqual(X.dodgeParams(6).fakeChance, 0);
  // Every set of lines dodgeCanAdd allows leaves at least one cell outside all of them.
  const all = [];
  for (const axis of ["row", "col"]) for (let k = 0; k < 3; k++) all.push({ axis, k });
  const safe = (busy) => [0, 1, 2].some((r) => [0, 1, 2].some((c) => !busy.some((b) => (b.axis === "row" ? b.k === r : b.k === c))));
  const grow = (busy) => {
    assert.ok(safe(busy), JSON.stringify(busy));
    for (const ln of all) if (X.dodgeCanAdd(busy, ln)) grow(busy.concat([ln]));
  };
  grow([]);
  assert.ok(!X.dodgeCanAdd([{ axis: "row", k: 0 }], { axis: "row", k: 0 }), "no line twice");
  assert.ok(!X.dodgeCanAdd([{ axis: "row", k: 0 }, { axis: "col", k: 1 }], { axis: "row", k: 2 }), "at most two");
});
