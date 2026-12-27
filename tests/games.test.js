// node --test tests/games.test.js
const test = require("node:test");
const assert = require("node:assert");
const C = require("../docs/core.js");
const G = require("../docs/games.js");

const LEVELS = Array.from({ length: 10 }, (_, i) => i + 1);
const SEEDS = 40;

function each(fn) {
  for (const level of LEVELS) for (let s = 0; s < SEEDS; s++) fn(level, C.makeRng(`t:${level}:${s}`), s);
}

test("same seed, same question (every game)", () => {
  const makers = [G.countQuestion, G.clashQuestion, G.mathsQuestion, G.patternQuestion, G.gridRound, G.targetQuestion, G.backSequence];
  for (const make of makers) {
    for (const level of LEVELS) assert.deepStrictEqual(make(level, C.makeRng("x" + level)), make(level, C.makeRng("x" + level)));
  }
});

test("quick count: right number of dots, answer among 4 distinct choices", () => {
  each((level, rng) => {
    const q = G.countQuestion(level, rng);
    const [lo, hi] = G.COUNT_LEVELS[level - 1];
    assert.ok(q.dots.length >= lo && q.dots.length <= hi, `level ${level}: ${q.dots.length} dots`);
    const counted = q.ask === "all" ? q.dots.length : q.dots.filter((d) => d.color === q.ask).length;
    assert.strictEqual(counted, q.answer);
    assert.strictEqual(new Set(q.choices).size, 4);
    assert.ok(q.choices.includes(q.answer));
    assert.ok(q.choices.every((c) => c >= 1));
    assert.strictEqual(q.ask !== "all", level >= 6);
    if (level >= 6) {
      const colours = new Set(q.dots.map((d) => d.color));
      assert.ok(colours.size <= (level >= 10 ? 4 : level >= 8 ? 3 : 2) && colours.size >= 2, `level ${level}: ${[...colours]}`);
      assert.ok(G.DOT_COLOURS.includes(q.ask) && q.answer >= 2);
    }
  });
});

test("quick count gets harder: more dots and shorter flashes", () => {
  for (let l = 1; l < 10; l++) assert.ok(G.COUNT_LEVELS[l][2] <= G.COUNT_LEVELS[l - 1][2]);
});

test("colour clash: the answer follows the rule, and options grow with level", () => {
  each((level, rng) => {
    const q = G.clashQuestion(level, rng);
    assert.strictEqual(q.answer, q.rule === "ink" ? q.ink : q.word);
    assert.ok(q.options.includes(q.word) && q.options.includes(q.ink));
    if (level < 6) assert.strictEqual(q.rule, "ink");
  });
  assert.strictEqual(G.clashQuestion(1, C.makeRng(1)).options.length, 3);
  assert.strictEqual(G.clashQuestion(10, C.makeRng(1)).options.length, 6);
});

test("maths sprint: every answer matches its sum and is a whole number >= 0", () => {
  const evalSum = (text) => Function(`return (${text.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-")})`)();
  each((level, rng) => {
    const q = G.mathsQuestion(level, rng);
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0, `level ${level}: ${q.text} = ${q.answer}`);
    assert.strictEqual(evalSum(q.text), q.answer, `level ${level}: ${q.text}`);
  });
});

test("what comes next: the answer is one of 4 distinct options", () => {
  each((level, rng) => {
    const q = G.patternQuestion(level, rng);
    const keys = q.options.map((o) => o.key);
    assert.strictEqual(new Set(keys).size, 4, `level ${level}: ${keys}`);
    assert.ok(keys.includes(q.answer));
    assert.ok(q.items.length >= 5);
  });
});

test("what comes next: one gap, last at levels 1-2, anywhere from level 3, and the answer fills it", () => {
  const places = new Set();
  each((level, rng) => {
    const q = G.patternQuestion(level, rng);
    assert.strictEqual(q.items.filter((i) => i.t === "gap").length, 1, `level ${level}`);
    const at = q.items.findIndex((i) => i.t === "gap");
    if (level <= 2) assert.strictEqual(at, q.items.length - 1, `level ${level}: gap is last`);
    else places.add(at);
  });
  assert.ok(places.size >= 5, `gap seen at ${[...places]}`);
  assert.ok(places.has(0) && places.has(6), "the gap can be first or last");
  // Arithmetic rows at level 3: with the answer in the gap, every step is the same.
  for (let s = 0; s < SEEDS; s++) {
    const q = G.patternQuestion(3, C.makeRng("p" + s));
    const v = q.items.map((i) => (i.t === "gap" ? Number(q.answer) : i.v));
    const step = v[1] - v[0];
    v.forEach((x, k) => k && assert.strictEqual(x - v[k - 1], step, `seed ${s}: ${v}`));
  }
});

test("memory grid: distinct squares inside the grid, more squares at higher levels", () => {
  each((level, rng) => {
    const r = G.gridRound(level, rng);
    assert.strictEqual(new Set(r.cells).size, r.cells.length);
    assert.ok(r.cells.every((c) => c >= 0 && c < r.size * r.size));
  });
  assert.ok(G.gridRound(10, C.makeRng(1)).cells.length > G.gridRound(1, C.makeRng(1)).cells.length);
  assert.strictEqual(G.gridRound(1, C.makeRng(1), 2).cells.length, 5);
});

test("number target: always solvable, and the shown solution really works", () => {
  const evalSum = (text) => Function(`return (${text.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-")})`)();
  each((level, rng) => {
    const q = G.targetQuestion(level, rng);
    const [count, , ops, lo, hi] = G.TARGET_LEVELS[level - 1];
    assert.strictEqual(q.numbers.length, count);
    assert.ok(q.target >= lo && q.target <= hi);
    assert.strictEqual(evalSum(q.solution), q.target, `${q.numbers} -> ${q.target}: ${q.solution}`);
    // every number used exactly once
    assert.deepStrictEqual(q.solution.match(/\d+/g).map(Number).sort((a, b) => a - b), [...q.numbers].sort((a, b) => a - b));
    // only allowed signs
    if (!ops.includes("*")) assert.ok(!q.solution.includes("×"));
    if (!ops.includes("/")) assert.ok(!q.solution.includes("÷"));
  });
});

test("number target solver: known cases, exact division only", () => {
  assert.ok(G.solveTarget([1, 2, 3], 6, "+-"));
  assert.strictEqual(G.solveTarget([1, 1, 1], 10, "+-*"), null);
  assert.ok(G.solveTarget([4, 6, 8, 2], 24, "+-*/"));
  assert.strictEqual(G.apply(7, 2, "/"), null);
  assert.strictEqual(G.apply(8, 2, "/"), 4);
  assert.strictEqual(G.apply(8, 0, "/"), null);
});

test("back memory: targets are exactly the matches", () => {
  each((level, rng) => {
    const s = G.backSequence(level, rng);
    assert.strictEqual(s.letters.length, 20 + s.n);
    s.letters.forEach((l, i) => {
      const match = i >= s.n && l === s.letters[i - s.n];
      assert.strictEqual(s.targets[i], match, `level ${level} position ${i}`);
    });
    assert.ok(s.targets.some(Boolean), "at least one match");
  });
});

test("back memory scoring: never pressing is 50 %, perfect is 100 %", () => {
  const s = G.backSequence(3, C.makeRng(9));
  assert.strictEqual(G.backAccuracy(s.targets, [], s.n).accuracy, 0.5);
  assert.strictEqual(G.backAccuracy(s.targets, s.targets.slice(), s.n).accuracy, 1);
  assert.strictEqual(G.backAccuracy(s.targets, s.targets.map(() => true), s.n).accuracy, 0.5);
});

test("every workout game has info", () => {
  for (const g of C.WORKOUT_ORDER) assert.ok(G.INFO[g] && G.INFO[g].name && G.INFO[g].how, g);
});

test("number target formula: taps must alternate numbers and signs, brackets must match", () => {
  const n = (v) => ({ t: "num", v }), op = (v) => ({ t: "op", v });
  assert.ok(G.canAdd([], "num") && G.canAdd([], "(") && !G.canAdd([], "op") && !G.canAdd([], ")"));
  assert.ok(!G.canAdd([n(3)], "num") && G.canAdd([n(3)], "op") && !G.canAdd([n(3)], ")"));
  assert.ok(G.canAdd([{ t: "(" }, n(3)], ")"));
  assert.ok(G.canAdd([n(3), op("+")], "num") && !G.canAdd([n(3), op("+")], "op"));
});

test("number target formula: × and ÷ before + and −, brackets, exact fractions", () => {
  const f = (text) => G.evalFormula(G.formulaTaps(text));
  assert.deepStrictEqual(f("2 + 3 × 4"), { n: 14, d: 1 });
  assert.deepStrictEqual(f("(2 + 3) × 4"), { n: 20, d: 1 });
  assert.deepStrictEqual(f("9 − 7 + 8"), { n: 10, d: 1 });
  assert.deepStrictEqual(f("8 ÷ (3 − 8 ÷ 3)"), { n: 24, d: 1 });
  assert.deepStrictEqual(f("7 ÷ 2"), { n: 7, d: 2 });
  assert.strictEqual(f("4 ÷ (2 − 2)"), null, "divide by zero");
  assert.strictEqual(f("4 +"), null, "ends on a sign");
  assert.strictEqual(f("(4 + 2"), null, "bracket left open");
  assert.strictEqual(G.evalFormula([]), null);
});

test("number target: every shown solution can be tapped in and makes the target", () => {
  each((level, rng) => {
    const q = G.targetQuestion(level, rng);
    const taps = G.formulaTaps(q.solution);
    const built = [];
    for (const tk of taps) {
      assert.ok(G.canAdd(built, tk.t), `level ${level}: "${q.solution}" can't add ${JSON.stringify(tk)}`);
      built.push(tk);
    }
    assert.deepStrictEqual(G.evalFormula(built), { n: q.target, d: 1 }, q.solution);
    assert.strictEqual(built.filter((t) => t.t === "num").length, q.numbers.length);
  });
});
