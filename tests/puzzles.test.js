// node --test tests/puzzles.test.js
const test = require("node:test");
const assert = require("node:assert");
const C = require("../docs/core.js");
const P = require("../docs/puzzles.js");

const SEEDS = 25;
const seedsFor = (tier) => (tier === "hell" ? 8 : SEEDS);  // Hell boards are slow to check one by one
const timed = (fn) => {
  const t = performance.now();
  const r = fn();
  return [r, performance.now() - t];
};

for (const tier of P.TIERS) {
  test(`number grid (${tier}): exactly one solution, clues match it, made quickly`, () => {
    let slowest = 0;
    for (let s = 0; s < seedsFor(tier); s++) {
      const [p, ms] = timed(() => P.makeNumberGrid(tier, C.makeRng(`g:${tier}:${s}`)));
      slowest = Math.max(slowest, ms);
      const spec = P.GRID_SPECS[tier];
      assert.strictEqual(P.countGridSolutions(p.cells, spec, 3), 1);
      p.cells.forEach((v, i) => v && assert.strictEqual(v, p.solution[i]));
      assert.strictEqual(P.gridConflicts(p.solution, spec).size, 0);
      assert.ok(p.cells.filter(Boolean).length <= spec.keep + 6, `${p.cells.filter(Boolean).length} clues`);
      assert.ok(P.solvesWithSingles(p.cells, spec), "finishable with simple, forced moves");
    }
    assert.ok(slowest < 1500, `slowest ${slowest.toFixed(0)} ms`);
  });

  test(`light path (${tier}): exactly one mirror setting works, and the start isn't it`, () => {
    for (let s = 0; s < seedsFor(tier); s++) {
      const p = P.makeLightPath(tier, C.makeRng(`l:${tier}:${s}`));
      assert.strictEqual(p.mirrorCells.length, P.LIGHT_SPECS[tier].mirrors);
      assert.strictEqual(P.countLightSolutions(p, 3), 1);
      const sol = new Map(p.mirrorCells.map((c, k) => [c, p.solution[k]]));
      assert.ok(P.lightSolved(p, sol));
      const start = new Map(p.mirrorCells.map((c, k) => [c, p.start[k]]));
      assert.ok(!P.lightSolved(p, start));
      assert.ok(p.stars.every((st) => !p.mirrorCells.includes(st)));
    }
  });

  test(`who has what (${tier}): clues allow exactly one answer, none is redundant`, () => {
    for (let s = 0; s < seedsFor(tier); s++) {
      const p = P.makeWhoHasWhat(tier, C.makeRng(`w:${tier}:${s}`));
      const spec = P.LOGIC_SPECS[tier];
      const all = P.allAssignments(spec.people, spec.facts);
      assert.strictEqual(P.countMatching(all, p.clues), 1);
      assert.ok(p.clues.every((c) => P.clueHolds(c, p.solution)));
      p.clues.forEach((_, i) => assert.ok(P.countMatching(all, p.clues.filter((__, k) => k !== i)) > 1, "every clue is needed"));
      p.clues.forEach((c) => assert.match(P.clueText(c, p), /^[A-Z].+\.$/));
    }
  });
}

test("beam rules: / and \\ turn the right way", () => {
  // 3x3, beam enters row 1 heading right; "/" at the middle turns it up.
  const up = P.traceBeam(3, { r: 1, c: -1, dir: 0 }, new Map([[4, 0]]));
  assert.deepStrictEqual(up.path, [3, 4, 1]);
  assert.deepStrictEqual(up.exit, { r: -1, c: 1 });
  const down = P.traceBeam(3, { r: 1, c: -1, dir: 0 }, new Map([[4, 1]]));
  assert.deepStrictEqual(down.path, [3, 4, 7]);
  assert.deepStrictEqual(down.exit, { r: 3, c: 1 });
});

test("a date's puzzles are the same every time", () => {
  for (const kind of Object.keys(P.KINDS)) {
    for (const tier of P.TIERS) {
      const seed = `2026-12-26:${kind}:${tier}`;
      assert.deepStrictEqual(P.makePuzzle(kind, tier, C.makeRng(seed)), P.makePuzzle(kind, tier, C.makeRng(seed)));
    }
  }
});

test("6x6 grid: boxes are 2 rows x 3 columns", () => {
  const spec = P.GRID_SPECS.easy;
  assert.deepStrictEqual([spec.n, spec.br, spec.bc], [6, 2, 3]);
  const p = P.makeNumberGrid("easy", C.makeRng("box"));
  for (let b = 0; b < 6; b++) {
    const r0 = Math.floor(b / 2) * 2, c0 = (b % 2) * 3;
    const box = [0, 1].flatMap((dr) => [0, 1, 2].map((dc) => p.solution[(r0 + dr) * 6 + c0 + dc]));
    assert.deepStrictEqual(box.sort(), [1, 2, 3, 4, 5, 6], `box ${b}`);
  }
});

test("grid conflicts spot a repeat in a row", () => {
  const spec = P.GRID_SPECS.easy;
  const cells = [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  assert.deepStrictEqual([...P.gridConflicts(cells, spec)].sort(), [0, 1]);
});

for (const tier of P.TIERS) {
  test(`pipe link (${tier}): a joined tree, exactly one solution, scrambled start`, () => {
    const spec = P.PIPE_SPECS[tier];
    let slowest = 0;
    for (let s = 0; s < seedsFor(tier); s++) {
      const [p, ms] = timed(() => P.makePipes(tier, C.makeRng(`p:${tier}:${s}`)));
      slowest = Math.max(slowest, ms);
      assert.strictEqual(p.n, spec.n);
      assert.strictEqual(p.wrap, spec.wrap);
      // every pipe end meets one coming back, and the water reaches every tile
      assert.ok(P.pipesSolved(p.solution, p));
      // a tree: n*n tiles joined by n*n - 1 links (half the pipe ends)
      const ends = p.solution.reduce((a, m) => a + P.armCount(m), 0);
      assert.strictEqual(ends / 2, p.n * p.n - 1);
      assert.ok(p.solution.every((m) => P.armCount(m) >= 1 && P.armCount(m) <= 3));
      assert.strictEqual(P.countPipeSolutions(p, 3), 1, "one solution");
      assert.ok(p.unique);
      assert.ok(!P.pipesSolved(p.start, p), "starts scrambled");
      p.start.forEach((m, i) => assert.ok([0, 1, 2, 3].some((k) => P.turn(m, k) === p.solution[i]), "start is only turned"));
    }
    assert.ok(slowest < 1500, `slowest ${slowest.toFixed(0)} ms`);
  });
}

test("pipe rules: turning, edges, wrapping, open ends", () => {
  assert.strictEqual(P.turn(1), 2);       // up -> right
  assert.strictEqual(P.turn(8), 1);       // left -> up
  assert.strictEqual(P.turn(3, 4), 3);    // four turns = back
  assert.strictEqual(P.pipeNeighbour(0, 1, 4, false), -1);  // above the top row
  assert.strictEqual(P.pipeNeighbour(0, 1, 4, true), 12);   // wraps to the bottom row
  assert.strictEqual(P.pipeNeighbour(3, 2, 4, true), 0);    // wraps to the left column
  // two tiles side by side: right-pointing end + left-pointing end = joined, no leaks
  const pz = { n: 2, wrap: false, source: 0 };
  const flow = P.pipeFlow([2, 8, 0, 0], pz);
  assert.deepStrictEqual([...flow.reached].sort(), [0, 1]);
  assert.strictEqual(flow.leaks.length, 0);
  assert.strictEqual(P.pipeFlow([1, 8, 0, 0], pz).leaks.length, 2);  // up off the edge, and an unmatched left end
});

test("light path solver agrees with trying every mirror setting (small boards)", () => {
  const brute = (p, limit) => {
    let c = 0;
    for (let m = 0; m < 1 << p.mirrorCells.length; m++) {
      const set = new Map(p.mirrorCells.map((x, k) => [x, (m >> k) & 1]));
      if (P.lightSolved(p, set) && ++c >= limit) break;
    }
    return c;
  };
  for (let s = 0; s < 150; s++) {
    const p = P.makeLightPath("easy", C.makeRng(`agree:${s}`));
    p.stars = p.stars.slice(0, 1 + (s % 3));  // fewer stars, so many boards have several answers
    assert.strictEqual(P.countLightSolutions(p, 5), Math.min(brute(p, 5), 5), `seed ${s}`);
  }
});

test("who has what: one sentence per person, every clue shown once", () => {
  let merged = 0;
  for (const tier of P.TIERS) {
    for (let s = 0; s < 6; s++) {
      const p = P.makeWhoHasWhat(tier, C.makeRng(`m:${tier}:${s}`));
      const groups = P.clueGroups(p);
      assert.deepStrictEqual(groups.flatMap((g) => g.ks).sort((a, b) => a - b), p.clues.map((_, k) => k));
      const people = groups.filter((g) => ["pos", "neg"].includes(p.clues[g.ks[0]].type)).map((g) => p.clues[g.ks[0]].p);
      assert.strictEqual(new Set(people).size, people.length, "a person appears in one sentence only");
      for (const g of groups) {
        assert.match(g.text, /^[A-Z][^.]+\.$/);
        if (g.ks.length > 1) {
          merged++;
          assert.ok(g.text.startsWith(p.names[p.clues[g.ks[0]].p] + " ") && g.text.includes(" and "), g.text);
          assert.ok(g.ks.every((k) => p.clues[k].p === p.clues[g.ks[0]].p));
        }
      }
    }
  }
  assert.ok(merged > 5, `merged sentences seen: ${merged}`);
});

for (const tier of P.TIERS) {
  test(`car escape (${tier}): bank boards are sound and need the tier's moves`, () => {
    const bank = P.CAR_BANK[tier];
    assert.ok(bank.length >= (tier === "hard" || tier === "hell" ? 150 : 300), `${bank.length} boards`);
    assert.strictEqual(new Set(bank).size, bank.length, "no repeats");
    const spec = P.CAR_SPECS[tier];
    for (const code of bank) {
      const board = P.decodeCars(code), { n, cars, blocks } = board;
      assert.strictEqual(n, spec.n);
      assert.ok(blocks.length >= spec.blocks[0] && blocks.length <= spec.blocks[1], "blocks");
      const red = cars[0], exitRow = P.exitRowOf(n);
      assert.ok(red.h && red.len === 2 && red.r === exitRow, "red brick across on the exit row");
      const seen = new Set(blocks);
      assert.strictEqual(seen.size, blocks.length);
      assert.ok(blocks.every((x) => Math.floor(x / n) !== exitRow), "no block on the exit row");
      for (const car of cars) {
        assert.ok(!(car.h && car.r === exitRow && car !== red), "nothing else lies across the exit row");
        assert.ok(car.h ? car.c + car.len <= n : car.r + car.len <= n);
        for (const x of P.carCells(car, car.h ? car.c : car.r, n)) {
          assert.ok(!seen.has(x), "no overlap");
          seen.add(x);
        }
      }
    }
    // Fewest moves checked on a sample (the bank tool checked every one when it was made).
    for (const code of bank.filter((_, k) => k % 15 === 0)) {
      const board = P.decodeCars(code);
      const sol = P.solveCars(board, board.cars.map((c) => (c.h ? c.c : c.r)));
      assert.ok(sol && sol.length >= spec.moves[0] && sol.length <= spec.moves[1], `${sol && sol.length} moves`);
    }
  });

  test(`car escape (${tier}): the answer is a list of real moves that frees the red brick, flipped or not`, () => {
    let slowest = 0, flipped = 0;
    const spec = P.CAR_SPECS[tier];
    for (let s = 0; s < SEEDS; s++) {
      const [p, ms] = timed(() => P.makeCars(tier, C.makeRng(`c:${tier}:${s}`)));
      slowest = Math.max(slowest, ms);
      if (p.flipped) flipped++;
      assert.strictEqual(p.exitRow, p.flipped ? p.n - 1 - P.exitRowOf(p.n) : P.exitRowOf(p.n));
      assert.strictEqual(p.cars[0].r, p.exitRow);
      assert.ok(!P.carsSolved(p, p.start));
      let pos = p.start.slice();
      for (const [i, q] of p.solution) {
        assert.ok(P.carMoves(p, pos).some(([j, r]) => j === i && r === q), "a legal move");
        pos = pos.slice(); pos[i] = q;
      }
      assert.ok(P.carsSolved(p, pos));
      assert.ok(p.solution.length >= spec.moves[0] && p.solution.length <= spec.moves[1]);
      assert.strictEqual(p.limit, spec.slack == null ? null : p.solution.length + spec.slack);
    }
    assert.ok(flipped > 0 && flipped < SEEDS, "some boards are flipped top to bottom");
    assert.ok(slowest < 800, `slowest ${slowest.toFixed(0)} ms`);
  });
}

test("car escape: boards encode and decode, blocks included", () => {
  const p = { n: 8, cars: [{ r: 3, c: 1, len: 2, h: true }, { r: 5, c: 7, len: 3, h: false }], blocks: [63, 0] };
  assert.deepStrictEqual(P.decodeCars(P.encodeCars(p)), p);
  // A block stops a brick.
  assert.ok(!P.carMoves({ n: 6, cars: [{ r: 2, c: 0, len: 2, h: true }], blocks: [15] }, [0]).some(([, q]) => q >= 2));
});
