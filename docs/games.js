// Question generators for the seven timed games. Pure functions of (level, rng): no DOM.
// Every game gets harder from level 1 to 10.
(function (root) {
  const clampLevel = (l) => Math.max(1, Math.min(10, Math.round(l)));

  // Four answer choices: the right one plus three nearby wrong ones, shuffled.
  function numberChoices(answer, rng, spread = 3, min = 0) {
    const set = new Set([answer]);
    let tries = 0;
    while (set.size < 4 && tries++ < 200) {
      const off = rng.int(1, spread) * (rng.chance(0.5) ? 1 : -1);
      const v = answer + off;
      if (v >= min) set.add(v);
    }
    for (let v = answer + 1; set.size < 4; v++) set.add(v);
    return rng.shuffle([...set]);
  }

  // --- Quick count: dots flash, then "how many?" ----------------------------
  const COUNT_LEVELS = [
    // [min, max, flash ms, two colours]
    [3, 5, 1200, false], [4, 6, 1100, false], [5, 8, 1000, false], [6, 9, 900, false], [7, 11, 800, false],
    [6, 10, 800, true], [7, 12, 700, true], [8, 14, 600, true], [10, 16, 500, true], [12, 20, 400, true],
  ];

  const DOT_COLOURS = ["blue", "orange", "green", "purple"];

  function countQuestion(level, rng) {
    const [lo, hi, flashMs, two] = COUNT_LEVELS[clampLevel(level) - 1];
    const total = rng.int(lo, hi);
    const dots = [];
    const minGap = total > 12 ? 0.11 : 0.14;
    for (let tries = 0; dots.length < total && tries < 5000; tries++) {
      const x = 0.08 + rng() * 0.84, y = 0.08 + rng() * 0.84;
      if (dots.every((d) => (d.x - x) ** 2 + (d.y - y) ** 2 >= minGap * minGap)) dots.push({ x, y, color: "a" });
    }
    if (!two) return { dots, ask: "all", answer: dots.length, flashMs, choices: numberChoices(dots.length, rng, 2, 1) };
    // From level 6 the dots come in colours: 2 colours, then 3 from level 8, 4 at level 10.
    // One colour is asked (a different one each time); count only that colour.
    const l = clampLevel(level);
    const palette = rng.shuffle(DOT_COLOURS).slice(0, l >= 10 ? 4 : l >= 8 ? 3 : 2);
    const ask = palette[0];
    // At least 2 of the asked colour, and every other colour in the round shows up at least once.
    const others = palette.slice(1);
    const most = Math.min(dots.length - others.length, Math.ceil((dots.length * 2) / palette.length));
    const want = rng.int(Math.min(most, Math.max(2, Math.floor(dots.length / palette.length) - 1)), most);
    const order = rng.shuffle(dots.map((_, i) => i));
    order.forEach((i, k) => (dots[i].color = k < want ? ask : k - want < others.length ? others[k - want] : rng.pick(others)));
    const answer = dots.filter((d) => d.color === ask).length;
    return { dots, ask, answer, flashMs, choices: numberChoices(answer, rng, 2, 1) };
  }

  // --- Colour clash: a colour word written in another ink -----------------
  const COLOURS = ["red", "blue", "green", "yellow", "purple", "orange"];

  function clashQuestion(level, rng) {
    const l = clampLevel(level);
    const options = COLOURS.slice(0, Math.min(6, 3 + Math.floor((l - 1) / 2)));
    const word = rng.pick(options);
    const mismatch = rng.chance(Math.min(0.9, 0.45 + 0.05 * l));
    const ink = mismatch ? rng.pick(options.filter((c) => c !== word)) : word;
    // From level 6 the rule sometimes switches: tap the colour the WORD names.
    const rule = l >= 6 && rng.chance(0.2 + 0.05 * (l - 6)) ? "word" : "ink";
    return { word, ink, rule, answer: rule === "ink" ? ink : word, options };
  }

  // --- Maths sprint ----------------------------------------------------------
  function mathsQuestion(level, rng) {
    const l = clampLevel(level);
    const r = rng.int;
    const q = (text, answer) => ({ text, answer });
    const table = (lo, hi) => {
      const a = r(lo, hi), b = r(2, hi);
      return rng.chance(0.5) ? q(`${a} × ${b}`, a * b) : q(`${b} × ${a}`, a * b);
    };
    const addSub = (hi) => {
      const a = r(1, hi), b = r(1, hi);
      return rng.chance(0.5) ? q(`${a} + ${b}`, a + b) : q(`${Math.max(a, b)} − ${Math.min(a, b)}`, Math.abs(a - b));
    };
    const divide = (lo, hi) => {
      const b = r(lo, hi), ans = r(2, hi);
      return q(`${b * ans} ÷ ${b}`, ans);
    };
    switch (l) {
      case 1: { const a = r(1, 9), b = r(1, 9); return q(`${a} + ${b}`, a + b); }
      case 2: return addSub(20);
      case 3: return rng.chance(0.5) ? table(2, 5) : addSub(30);
      case 4: return rng.chance(0.5) ? table(2, 9) : addSub(50);
      case 5: return rng.chance(0.35) ? divide(2, 9) : addSub(99);
      case 6: { if (rng.chance(0.3)) return divide(3, 12); const a = r(11, 25), b = r(2, 9); return q(`${a} × ${b}`, a * b); }
      case 7: { const a = r(2, 20), b = r(2, 9), c = r(2, 9); return rng.chance(0.5) ? q(`${a} + ${b} × ${c}`, a + b * c) : q(`${b} × ${c} − ${a % (b * c)}`, b * c - (a % (b * c))); }
      case 8: {
        const a = r(2, 15), b = r(2, 15), c = r(2, 9);
        if (rng.chance(0.5)) return q(`(${a} + ${b}) × ${c}`, (a + b) * c);
        const x = r(26, 50);
        return q(`${x} × ${c}`, x * c);
      }
      case 9: { if (rng.chance(0.4)) return divide(6, 19); const a = r(11, 19), b = r(11, 19); return q(`${a} × ${b}`, a * b); }
      default: {
        // Two products, added or subtracted (bigger first, so the answer is never negative).
        const p = [r(3, 12), r(3, 12)], s = [r(2, 9), r(2, 9)];
        const [big, small] = p[0] * p[1] >= s[0] * s[1] ? [p, s] : [s, p];
        if (rng.chance(0.5)) return q(`${big[0]} × ${big[1]} − ${small[0]} × ${small[1]}`, big[0] * big[1] - small[0] * small[1]);
        return q(`${big[0]} × ${big[1]} + ${small[0]} × ${small[1]}`, big[0] * big[1] + small[0] * small[1]);
      }
    }
  }

  // --- What comes next -------------------------------------------------------
  const SHAPES = ["circle", "triangle", "square", "diamond", "star"];
  const SHAPE_COLOURS = ["red", "blue", "green", "orange"];
  const shapeKey = (s) => `${s.shape}-${s.color}`;

  // Levels 1-2: the gap is always last. From level 3 it can be anywhere in the row.
  const gapAt = (l, shown, rng) => (l >= 3 ? rng.int(0, shown) : shown);

  function patternQuestion(level, rng) {
    const l = clampLevel(level);
    if (l <= 2 || (l === 4 && rng.chance(0.4))) return shapePattern(l, rng);
    return numberPattern(l, rng);
  }

  function shapePattern(l, rng) {
    // Level 1: 2 shapes repeat. Level 2: 3 shapes. Level 4: shape and colour cycle separately.
    const shapes = rng.shuffle(SHAPES).slice(0, l === 1 ? 2 : 3);
    const colours = l === 4 ? rng.shuffle(SHAPE_COLOURS).slice(0, 2) : [rng.pick(SHAPE_COLOURS)];
    const shown = l === 1 ? 5 : 7;
    const at = (i) => ({ t: "shape", shape: shapes[i % shapes.length], color: colours[i % colours.length] });
    const gap = gapAt(l, shown, rng);
    const items = Array.from({ length: shown + 1 }, (_, i) => (i === gap ? { t: "gap" } : at(i)));
    const answer = at(gap);
    const opts = new Map([[shapeKey(answer), answer]]);
    while (opts.size < 4) {
      const o = { t: "shape", shape: rng.pick(SHAPES), color: rng.pick(l === 4 ? colours.concat(SHAPE_COLOURS[0]) : colours) };
      opts.set(shapeKey(o), o);
    }
    const options = rng.shuffle([...opts.values()]);
    return { items, answer: shapeKey(answer), options: options.map((o) => ({ ...o, key: shapeKey(o) })) };
  }

  function numberPattern(l, rng) {
    const r = rng.int;
    let seq;
    switch (l) {
      case 3: { const s = r(1, 10), k = r(2, 5); seq = (i) => s + k * i; break; }
      case 4: { const s = r(20, 60), k = r(3, 12) * (rng.chance(0.5) ? 1 : -1); seq = (i) => s + k * i; break; }
      case 5: { const s = r(1, 4), k = rng.pick([2, 3]); seq = (i) => s * k ** i; break; }
      case 6: { const s = r(1, 10), a = r(2, 6), b = r(1, 9); seq = (i) => s + Math.floor((i + 1) / 2) * a + Math.floor(i / 2) * b; break; }
      case 7: { const c = r(0, 5), f = rng.pick(["sq", "tri"]); seq = f === "sq" ? (i) => (i + 1) ** 2 + c : (i) => ((i + 1) * (i + 2)) / 2 + c; break; }
      case 8: { const s = r(1, 10), d = r(1, 3), d0 = r(1, 4); seq = (i) => s + d0 * i + (d * i * (i - 1)) / 2; break; }
      case 9: { const a = r(1, 5), b = r(1, 5); const f = [a, b]; for (let i = 2; i < 10; i++) f.push(f[i - 1] + f[i - 2]); seq = (i) => f[i]; break; }
      default: { const a = r(1, 9), k = r(2, 5), b = r(30, 60), m = r(2, 6); seq = (i) => (i % 2 === 0 ? a + k * (i / 2) : b - m * ((i - 1) / 2)); }
    }
    const shown = l >= 9 ? 7 : 6;
    const gap = gapAt(l, shown, rng);
    const items = Array.from({ length: shown + 1 }, (_, i) => (i === gap ? { t: "gap" } : { t: "num", v: seq(i) }));
    const answer = seq(gap);
    const step = Math.abs(seq(gap === shown ? gap - 1 : gap + 1) - answer);
    const spread = Math.max(3, Math.ceil(step / 2) || 3);
    const choices = numberChoices(answer, rng, spread, -1e9);
    return { items, answer: String(answer), options: choices.map((v) => ({ t: "num", v, key: String(v) })) };
  }

  // --- Memory grid -----------------------------------------------------------
  const GRID_LEVELS = [
    // [grid size, squares to remember]
    [3, 3], [3, 4], [4, 4], [4, 5], [4, 6], [5, 6], [5, 7], [5, 8], [5, 9], [5, 10],
  ];

  // Time to tap the squares back in the "each question" timer style.
  const gridAnswerSeconds = (squares) => 3 + Math.ceil(squares * 1.2);

  function gridRound(level, rng, extra = 0) {
    const [size, len] = GRID_LEVELS[clampLevel(level) - 1];
    const n = Math.min(size * size - 1, Math.max(2, len + extra));
    const cells = rng.shuffle(Array.from({ length: size * size }, (_, i) => i)).slice(0, n);
    return { size, cells, showMs: Math.max(420, 750 - level * 25) };
  }

  // --- Number target: use every number once with the allowed signs ----------
  const TARGET_LEVELS = [
    // [how many numbers, biggest number, ops, target min, target max]
    [3, 9, "+-", 5, 20], [3, 9, "+-", 8, 25], [3, 9, "+-*", 10, 40], [3, 9, "+-*", 12, 60],
    [4, 9, "+-*", 10, 50], [4, 9, "+-*", 15, 80], [4, 10, "+-*/", 10, 60], [4, 10, "+-*/", 15, 90],
    [4, 12, "+-*/", 20, 100], [4, 13, "+-*/", 24, 120],
  ];

  // Applies one sign to two whole numbers. Division only when exact, so no fractions.
  function apply(a, b, op) {
    switch (op) {
      case "+": return a + b;
      case "-": return a - b;
      case "*": return a * b;
      case "/": return b !== 0 && a % b === 0 ? a / b : null;
    }
    return null;
  }

  // Every result reachable using all the numbers, with one way to write each.
  function reachable(nums, ops) {
    const memo = new Map();
    const go = (items) => {
      if (items.length === 1) return new Map([[items[0].v, items[0].e]]);
      const key = items.map((x) => x.v).sort((a, b) => a - b).join(",");
      if (memo.has(key)) return memo.get(key);
      const out = new Map();
      for (let i = 0; i < items.length; i++) {
        for (let j = 0; j < items.length; j++) {
          if (i === j) continue;
          const rest = items.filter((_, k) => k !== i && k !== j);
          for (const op of ops) {
            if ((op === "+" || op === "*") && j < i) continue;  // same as the other order
            const v = apply(items[i].v, items[j].v, op);
            if (v === null) continue;
            const sym = { "+": "+", "-": "−", "*": "×", "/": "÷" }[op];
            for (const [rv, re] of go([...rest, { v, e: `(${items[i].e} ${sym} ${items[j].e})` }])) {
              if (!out.has(rv)) out.set(rv, re);
            }
          }
        }
      }
      memo.set(key, out);
      return out;
    };
    const res = go(nums.map((v) => ({ v, e: String(v) })));
    // Outer brackets aren't needed.
    for (const [v, e] of res) if (e.startsWith("(") && e.endsWith(")")) res.set(v, e.slice(1, -1));
    return res;
  }

  function solveTarget(nums, target, ops) {
    return reachable(nums, ops).get(target) ?? null;
  }

  function targetQuestion(level, rng) {
    const [count, top, ops, lo, hi] = TARGET_LEVELS[clampLevel(level) - 1];
    for (let tries = 0; tries < 200; tries++) {
      const numbers = Array.from({ length: count }, () => rng.int(1, top));
      const all = reachable(numbers, ops);
      const sum = numbers.reduce((a, b) => a + b, 0);
      const pool = [...all.keys()].filter((v) => v >= lo && v <= hi && (level < 5 || v !== sum));
      if (!pool.length) continue;
      const target = rng.pick(pool);
      return { numbers, target, ops, solution: all.get(target) };
    }
    throw new Error("could not make a number target");
  }

  // The player's formula for Number target: a list of tokens
  //   { t: "num", v, id }   a number tile (id = which tile, so each is used once)
  //   { t: "op", v }        + - * /
  //   { t: "(" } / { t: ")" }
  // A number or "(" may follow the start, a sign or "("; a sign or ")" may follow a number or ")".
  function canAdd(tokens, t) {
    const last = tokens[tokens.length - 1];
    const afterValue = last && (last.t === "num" || last.t === ")");
    const open = tokens.filter((x) => x.t === "(").length - tokens.filter((x) => x.t === ")").length;
    if (t === "num" || t === "(") return !afterValue;
    if (t === "op") return !!afterValue;
    if (t === ")") return !!afterValue && open > 0;
    return false;
  }

  // Exact value of a finished formula as a fraction {n, d}, or null if it isn't finished
  // (ends on a sign, brackets left open) or divides by zero. × and ÷ go before + and −.
  function evalFormula(tokens) {
    if (!tokens.length) return null;
    const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
    const frac = (n, d) => {
      if (d === 0) return null;
      if (d < 0) { n = -n; d = -d; }
      const g = gcd(n, d) || 1;
      return { n: n / g, d: d / g };
    };
    const calc = (a, b, op) => {
      if (!a || !b) return null;
      if (op === "+") return frac(a.n * b.d + b.n * a.d, a.d * b.d);
      if (op === "-") return frac(a.n * b.d - b.n * a.d, a.d * b.d);
      if (op === "*") return frac(a.n * b.n, a.d * b.d);
      return b.n === 0 ? null : frac(a.n * b.d, a.d * b.n);
    };
    let i = 0;
    const factor = () => {
      const tk = tokens[i];
      if (!tk) return null;
      if (tk.t === "num") { i++; return frac(tk.v, 1); }
      if (tk.t === "(") {
        i++;
        const v = sum();
        if (!tokens[i] || tokens[i].t !== ")") return null;
        i++;
        return v;
      }
      return null;
    };
    const product = () => {
      let v = factor();
      while (v && tokens[i] && tokens[i].t === "op" && (tokens[i].v === "*" || tokens[i].v === "/")) {
        const op = tokens[i++].v;
        v = calc(v, factor(), op);
      }
      return v;
    };
    const sum = () => {
      let v = product();
      while (v && tokens[i] && tokens[i].t === "op" && (tokens[i].v === "+" || tokens[i].v === "-")) {
        const op = tokens[i++].v;
        v = calc(v, product(), op);
      }
      return v;
    };
    const v = sum();
    return v && i === tokens.length ? v : null;
  }

  // Turns a written solution such as "(9 − 7) × 8" into the taps that build it.
  function formulaTaps(text) {
    const map = { "+": "+", "−": "-", "×": "*", "÷": "/" };
    return (text.match(/\d+|[()+−×÷]/g) || []).map((s) =>
      /\d/.test(s) ? { t: "num", v: Number(s) } : s === "(" || s === ")" ? { t: s } : { t: "op", v: map[s] });
  }

  // --- Back memory: does this letter match the one N steps back? -----------
  const BACK_LEVELS = [
    // [N, ms per letter]
    [1, 2600], [1, 2000], [2, 2800], [2, 2400], [2, 2000], [3, 3000], [3, 2600], [3, 2200], [4, 3000], [4, 2600],
  ];
  const BACK_LETTERS = ["B", "F", "H", "K", "M", "Q", "R", "T"];

  function backSequence(level, rng) {
    const [n, stepMs] = BACK_LEVELS[clampLevel(level) - 1];
    const length = 20 + n;
    // Exactly 30 % of the scored letters are matches, at random places.
    const scored = Array.from({ length: length - n }, (_, i) => i + n);
    const matchAt = new Set(rng.shuffle(scored).slice(0, Math.round(scored.length * 0.3)));
    const letters = [];
    const targets = [];
    for (let i = 0; i < length; i++) {
      const isTarget = matchAt.has(i);
      const avoid = i >= n ? letters[i - n] : null;
      letters.push(isTarget ? letters[i - n] : rng.pick(BACK_LETTERS.filter((c) => c !== avoid)));
      targets.push(isTarget);
    }
    return { n, stepMs, letters, targets };
  }

  // Hits and correct "no"s are weighed equally, so never pressing scores 50 %.
  function backAccuracy(targets, pressed, n) {
    let hit = 0, miss = 0, cr = 0, fa = 0;
    for (let i = n; i < targets.length; i++) {
      if (targets[i]) pressed[i] ? hit++ : miss++;
      else pressed[i] ? fa++ : cr++;
    }
    const hitRate = hit + miss ? hit / (hit + miss) : 1;
    const crRate = cr + fa ? cr / (cr + fa) : 1;
    return { hit, miss, fa, cr, accuracy: (hitRate + crRate) / 2, score: Math.max(0, hit * 10 - fa * 5) };
  }

  // --- the game list (shown in the app) --------------------------------------
  const INFO = {
    count: { name: "Quick count", icon: "⁘", skill: "Counting at a glance", how: "Dots flash for a moment. Pick how many there were. From level 6 the dots come in colours (2, then 3 from level 8, 4 at level 10): count only the colour it asks for.", seconds: 60, each: { seconds: 8, count: 12 } },
    clash: { name: "Colour clash", icon: "◐", skill: "Attention", how: "A colour word is written in a coloured ink. Tap the INK colour, not the word. From level 6, watch the rule at the top: sometimes it asks for the WORD.", seconds: 60, each: { seconds: 4, count: 20 } },
    maths: { name: "Maths sprint", icon: "±", skill: "Mental maths", how: "Solve as many sums as you can. The sums get harder as you go.", seconds: 60, each: { seconds: 10, count: 15 } },
    pattern: { name: "What comes next", icon: "⋯", skill: "Patterns", how: "Find the rule in the row of shapes or numbers and pick what goes in the ? gap. From level 3 the gap can be anywhere in the row.", seconds: 60, each: { seconds: 12, count: 10 } },
    grid: { name: "Memory grid", icon: "▦", skill: "Short-term memory", how: "Squares light up one by one. Tap them back in the same order. Six rounds; each right answer adds a square.", seconds: 120 },
    target: { name: "Number target", icon: "◎", skill: "Number reasoning", how: "Make the target number. Tap numbers and signs: they line up in the formula box, and the answer shows as you go. Use every number once. × and ÷ are worked out before + and −; brackets change the order.", seconds: 90, each: { seconds: 45, count: 5 } },
    back: { name: "Back memory", icon: "↺", skill: "Working memory", how: "Letters appear one at a time. Tap MATCH when the letter is the same as the one N steps back (N is shown).", seconds: 0 },
  };

  const api = {
    INFO, COLOURS, SHAPES, DOT_COLOURS, numberChoices,
    COUNT_LEVELS, countQuestion,
    clashQuestion,
    mathsQuestion,
    patternQuestion,
    GRID_LEVELS, gridRound, gridAnswerSeconds,
    TARGET_LEVELS, apply, reachable, solveTarget, targetQuestion, canAdd, evalFormula, formulaTaps,
    BACK_LEVELS, BACK_LETTERS, backSequence, backAccuracy,
  };
  if (typeof module !== "undefined") module.exports = api;
  else root.Games = api;
})(this);
