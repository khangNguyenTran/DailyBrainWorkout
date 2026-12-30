// The logic puzzles: Number grid, Light path, Who has what and Pipe link.
// Each maker uses a solver to make sure the puzzle has exactly one answer. No DOM.
(function (root) {
  // "hell" opens for a puzzle once its Hard has been solved (see Core.unlockedTiers).
  const TIERS = ["easy", "medium", "hard", "hell"];
  // Car escape boards, made ahead of time by tools/make_cars.mjs (see makeCars).
  const CAR_BANK = typeof module !== "undefined" ? require("./cars.js") : root.CarBank;

  // ==========================================================================
  // Number grid: every row, column and box holds 1..n once.
  // ==========================================================================
  // Box grids, boxes of br rows x bc columns: Easy 6x6 (2x3 boxes), Medium 9x9, Hard 16x16,
  // Hell 25x25. keep = how many numbers stay as clues.
  const GRID_SPECS = {
    easy: { n: 6, br: 2, bc: 3, keep: 10 },
    medium: { n: 9, br: 3, bc: 3, keep: 34 },
    hard: { n: 16, br: 4, bc: 4, keep: 120 },
    hell: { n: 25, br: 5, bc: 5, keep: 340 },
  };

  function peersOf(n, br, bc) {
    const peers = [];
    for (let i = 0; i < n * n; i++) {
      const r = Math.floor(i / n), c = i % n;
      const set = new Set();
      for (let k = 0; k < n; k++) {
        set.add(r * n + k);
        set.add(k * n + c);
      }
      const r0 = r - (r % br), c0 = c - (c % bc);
      for (let dr = 0; dr < br; dr++) for (let dc = 0; dc < bc; dc++) set.add((r0 + dr) * n + c0 + dc);
      set.delete(i);
      peers.push([...set]);
    }
    return peers;
  }

  // Row, column and box of every cell, plus each number's bit (number v = bit v-1).
  function gridIndex(spec) {
    const { n, br, bc } = spec;
    const perRow = n / bc;
    const row = [], col = [], box = [];
    for (let i = 0; i < n * n; i++) {
      const r = Math.floor(i / n), c = i % n;
      row.push(r);
      col.push(c);
      box.push(Math.floor(r / br) * perRow + Math.floor(c / bc));
    }
    return { row, col, box, full: n === 32 ? 0xffffffff : (1 << n) - 1 };
  }
  const popcount = (x) => { let k = 0; while (x) { x &= x - 1; k++; } return k; };
  const lowBit = (x) => x & -x;
  const bitValue = (b) => 31 - Math.clz32(b) + 1;

  // Counts solutions up to `limit` (0 = empty cell), using bit masks of the numbers each row,
  // column and box already holds, always filling the cell with the fewest options next.
  // Fills `out` with the first solution found.
  function countGridSolutions(cells, spec, limit = 2, out = null, rng = null) {
    const { n } = spec;
    const { row, col, box, full } = gridIndex(spec);
    const R = new Array(n).fill(0), Cm = new Array(n).fill(0), B = new Array(n).fill(0);
    const g = cells.slice();
    for (let i = 0; i < g.length; i++) {
      if (!g[i]) continue;
      const bit = 1 << (g[i] - 1);
      if ((R[row[i]] | Cm[col[i]] | B[box[i]]) & bit) return 0;  // a repeat: no solution
      R[row[i]] |= bit; Cm[col[i]] |= bit; B[box[i]] |= bit;
    }
    const empty = [];
    for (let i = 0; i < g.length; i++) if (!g[i]) empty.push(i);
    let count = 0;
    const go = (left) => {
      if (left === 0) {
        count++;
        if (out && count === 1) out.splice(0, out.length, ...g);
        return count >= limit;
      }
      // the empty cell with the fewest options
      let bestK = -1, bestCand = 0, bestN = 99;
      for (let k = 0; k < left; k++) {
        const i = empty[k];
        const cand = full & ~(R[row[i]] | Cm[col[i]] | B[box[i]]);
        const pc = popcount(cand);
        if (pc < bestN) { bestN = pc; bestK = k; bestCand = cand; if (pc <= 1) break; }
      }
      if (bestN === 0) return false;
      const i = empty[bestK];
      empty[bestK] = empty[left - 1];
      empty[left - 1] = i;
      let bits = [];
      for (let c = bestCand; c; c &= c - 1) bits.push(lowBit(c));
      if (rng) bits = rng.shuffle(bits);
      for (const bit of bits) {
        g[i] = bitValue(bit);
        R[row[i]] |= bit; Cm[col[i]] |= bit; B[box[i]] |= bit;
        const stop = go(left - 1);
        R[row[i]] &= ~bit; Cm[col[i]] &= ~bit; B[box[i]] &= ~bit;
        if (stop) { g[i] = 0; return true; }
      }
      g[i] = 0;
      empty[left - 1] = empty[bestK];
      empty[bestK] = i;
      return false;
    };
    go(empty.length);
    return count;
  }

  // True if the grid can be finished using only the two simplest moves:
  // a cell with one possible number, or a number with one possible cell in a row, column or box.
  function solvesWithSingles(cells, spec) {
    const { n } = spec;
    const { row, col, box, full } = gridIndex(spec);
    const g = cells.slice();
    const R = new Array(n).fill(0), Cm = new Array(n).fill(0), B = new Array(n).fill(0);
    const units = Array.from({ length: 3 * n }, () => []);
    for (let i = 0; i < g.length; i++) {
      units[row[i]].push(i);
      units[n + col[i]].push(i);
      units[2 * n + box[i]].push(i);
      if (g[i]) { const bit = 1 << (g[i] - 1); R[row[i]] |= bit; Cm[col[i]] |= bit; B[box[i]] |= bit; }
    }
    const place = (i, bit) => { g[i] = bitValue(bit); R[row[i]] |= bit; Cm[col[i]] |= bit; B[box[i]] |= bit; };
    const cand = (i) => full & ~(R[row[i]] | Cm[col[i]] | B[box[i]]);
    let progress = true;
    while (progress) {
      progress = false;
      for (let i = 0; i < g.length; i++) {
        if (g[i]) continue;
        const c = cand(i);
        if (!c) return false;
        if ((c & (c - 1)) === 0) { place(i, c); progress = true; }
      }
      for (const unit of units) {
        // numbers that fit exactly one empty cell of this unit
        let once = 0, twice = 0;
        for (const i of unit) {
          if (g[i]) continue;
          const c = cand(i);
          twice |= once & c;
          once |= c;
        }
        let only = once & ~twice;
        for (const i of unit) {
          if (!only || g[i]) continue;
          const hit = cand(i) & only;
          if (hit) { const bit = lowBit(hit); place(i, bit); only &= ~bit; progress = true; }
        }
      }
    }
    return g.every(Boolean);
  }

  // A full grid from the standard pattern, then shuffled (bands, rows in a band, stacks,
  // columns in a stack, and the numbers themselves), so every grid looks different.
  // Boxes are br rows x bc columns (2 x 3 on the 6x6 grid, square on the others).
  function fullGrid(spec, rng) {
    const { n, br, bc } = spec;
    // `groups` groups of `size` lines each, groups shuffled and lines shuffled inside a group.
    const order = (groups, size) => rng.shuffle([...Array(groups).keys()]).flatMap((g) => rng.shuffle([...Array(size).keys()]).map((k) => g * size + k));
    const rows = order(n / br, br), cols = order(n / bc, bc);
    const nums = rng.shuffle([...Array(n).keys()].map((k) => k + 1));
    const out = [];
    for (const r of rows) for (const c of cols) out.push(nums[(bc * (r % br) + Math.floor(r / br) + c) % n]);
    return out;
  }

  function makeNumberGrid(tier, rng) {
    const spec = GRID_SPECS[tier];
    const size = spec.n * spec.n;
    const solution = fullGrid(spec, rng);
    const cells = solution.slice();
    // A clue may go only if the grid can still be finished with simple, forced moves. Forced
    // moves leave no choice, so that also proves the answer is unique (and is fast on 25x25).
    let kept = size;
    for (const i of rng.shuffle(Array.from({ length: size }, (_, k) => k))) {
      if (kept <= spec.keep) break;
      const v = cells[i];
      cells[i] = 0;
      if (!solvesWithSingles(cells, spec)) cells[i] = v;
      else kept--;
    }
    return { kind: "grid", tier, n: spec.n, br: spec.br, bc: spec.bc, cells, solution };
  }

  // Cells that break a rule (a number repeated in its row, column or box).
  function gridConflicts(cells, spec) {
    const peers = peersOf(spec.n, spec.br, spec.bc);
    const bad = new Set();
    cells.forEach((v, i) => {
      if (v && peers[i].some((p) => cells[p] === v)) bad.add(i);
    });
    return bad;
  }

  // ==========================================================================
  // Light path: a beam enters from one edge. Tap mirrors (/ or \) so it passes
  // every star and leaves at the exit.
  // ==========================================================================
  const LIGHT_SPECS = {
    // budget = beam steps the one-answer check may take before the board is redone
    easy: { n: 8, mirrors: 10, stars: 3, budget: 200000 },
    medium: { n: 10, mirrors: 16, stars: 4, budget: 300000 },
    hard: { n: 15, mirrors: 28, stars: 5, budget: 400000 },
    hell: { n: 15, mirrors: 32, stars: 7, budget: 600000 },
  };
  // Directions: 0 = right, 1 = down, 2 = left, 3 = up.
  const DR = [0, 1, 0, -1], DC = [1, 0, -1, 0];
  const SLASH = [3, 2, 1, 0];      // "/" turns right->up, down->left, left->down, up->right
  const BACKSLASH = [1, 0, 3, 2];  // "\" turns right->down, down->right, left->up, up->left

  // Follows the beam. `mirrors` maps cell index -> 0 ("/") or 1 ("\").
  // Returns the cells visited in order and where it leaves: {r, c, dir} just outside the grid.
  // A beam that starts at an edge always leaves again: the path can't loop.
  function traceBeam(n, source, mirrors) {
    let r = source.r, c = source.c, d = source.dir;
    const path = [];
    for (let steps = 0; steps < n * n * 4 + 4; steps++) {
      r += DR[d];
      c += DC[d];
      if (r < 0 || r >= n || c < 0 || c >= n) return { path, exit: { r, c } };
      const i = r * n + c;
      path.push(i);
      if (mirrors.has(i)) d = mirrors.get(i) === 0 ? SLASH[d] : BACKSLASH[d];
    }
    return { path, exit: null };
  }

  const sameExit = (a, b) => a && b && a.r === b.r && a.c === b.c;

  function lightSolved(puzzle, mirrors) {
    const { path, exit } = traceBeam(puzzle.n, puzzle.source, mirrors);
    const seen = new Set(path);
    return sameExit(exit, puzzle.exit) && puzzle.stars.every((s) => seen.has(s));
  }

  // Finds mirror settings that solve it, up to `limit`. Follows the beam and only branches at
  // a mirror the beam reaches for the first time. A mirror the beam never touches could be
  // either way, so such a path counts as 2^(untouched) settings. `budget` caps the beam steps;
  // `cut` says the search stopped early (the count is then a lower bound).
  // Returns { count, cut, lit: [the squares each solution found lights] }.
  function solveLight(puzzle, limit = 2, budget = Infinity) {
    const { n, source, exit, stars, mirrorCells } = puzzle;
    const isMirror = new Set(mirrorCells);
    const set = new Map();
    const lit = [];
    let count = 0, steps = 0, cut = false;
    const walk = (r, c, d, seen) => {
      for (;;) {
        if (++steps > budget) { cut = true; return true; }
        r += DR[d];
        c += DC[d];
        if (r < 0 || r >= n || c < 0 || c >= n) {
          if (r === exit.r && c === exit.c && stars.every((st) => seen.has(st))) {
            count += 2 ** (mirrorCells.length - set.size);
            lit.push(seen);
          }
          return count >= limit;
        }
        const i = r * n + c;
        seen = seen.has(i) ? seen : new Set(seen).add(i);
        if (!isMirror.has(i)) continue;
        if (set.has(i)) { d = set.get(i) === 0 ? SLASH[d] : BACKSLASH[d]; continue; }
        for (const v of [0, 1]) {
          set.set(i, v);
          if (walk(r, c, v === 0 ? SLASH[d] : BACKSLASH[d], seen)) { set.delete(i); return true; }
        }
        set.delete(i);
        return false;
      }
    };
    walk(source.r, source.c, source.dir, new Set());
    return { count: Math.min(count, limit), cut, lit };
  }

  // How many mirror settings solve it (stops at `limit`).
  const countLightSolutions = (puzzle, limit = 2) => solveLight(puzzle, limit).count;

  function makeLightPath(tier, rng) {
    const spec = LIGHT_SPECS[tier];
    const n = spec.n;
    for (let attempt = 0; attempt < 500; attempt++) {
      // The beam starts just outside the left edge, heading right.
      const source = { r: rng.int(0, n - 1), c: -1, dir: 0 };
      const mirrors = new Map();
      let ok = true;
      // Add mirrors one at a time, each further along the beam than the last,
      // so every mirror is on the final path.
      let lastPos = -1;
      for (let k = 0; k < spec.mirrors && ok; k++) {
        const { path } = traceBeam(n, source, mirrors);
        const after = path.slice(lastPos + 1).filter((i) => !mirrors.has(i));
        // Try spots and turns in random order; keep the first that leaves the beam room for
        // the next mirror (a few free cells after it), and keeps every earlier mirror lit.
        ok = false;
        for (const cell of rng.shuffle(after)) {
          for (const v of rng.shuffle([0, 1])) {
            mirrors.set(cell, v);
            const next = traceBeam(n, source, mirrors).path;
            const at = next.indexOf(cell);
            const room = next.slice(at + 1).filter((i) => !mirrors.has(i)).length;
            const allLit = [...mirrors.keys()].every((m) => next.includes(m));
            if (allLit && (k === spec.mirrors - 1 || room >= 2)) { lastPos = at; ok = true; break; }
            mirrors.delete(cell);
          }
          if (ok) break;
        }
      }
      if (!ok) continue;
      const { path, exit } = traceBeam(n, source, mirrors);
      if (!exit || [...mirrors.keys()].some((m) => !path.includes(m))) continue;
      const open = [...new Set(path)].filter((i) => !mirrors.has(i));
      if (open.length < spec.stars) continue;
      const puzzle = { kind: "light", tier, n, source, exit, mirrorCells: [...mirrors.keys()].sort((a, b) => a - b), stars: [] };
      // Start with the tier's stars, then while another setting also works, put the next star
      // on a square only the real path lights, which rules that other setting out.
      const onPath = new Set(path);
      const pool = rng.shuffle(open);
      puzzle.stars = pool.splice(0, spec.stars);
      let unique = false;
      for (let tries = 0; tries < spec.stars + 24; tries++) {
        const res = solveLight(puzzle, 2, spec.budget);
        if (res.cut) break;  // too slow to prove: make another board
        if (res.count === 1) { unique = true; break; }
        const other = res.lit.find((seen) => [...onPath].some((i) => !seen.has(i)));
        const pick = other ? pool.filter((i) => !other.has(i)) : [];
        if (!pick.length) break;
        const star = rng.pick(pick);
        puzzle.stars.push(star);
        pool.splice(pool.indexOf(star), 1);
      }
      if (!unique) continue;
      puzzle.stars.sort((a, b) => a - b);
      puzzle.solution = puzzle.mirrorCells.map((c) => mirrors.get(c));
      // Start scrambled: never already solved.
      do {
        puzzle.start = puzzle.mirrorCells.map(() => rng.int(0, 1));
      } while (puzzle.start.every((v, k) => v === puzzle.solution[k]));
      return puzzle;
    }
    throw new Error("could not make a light path");
  }

  // ==========================================================================
  // Who has what: match each person to one item in every category, from clues.
  // ==========================================================================
  const LOGIC_SPECS = {
    easy: { people: 3, facts: 2 },
    medium: { people: 4, facts: 2 },
    hard: { people: 4, facts: 3 },
    hell: { people: 4, facts: 4 },
  };
  const NAMES = ["Anna", "Ben", "Chloe", "Dan", "Ella", "Finn", "Grace", "Hugo", "Ivy", "Jack", "Lily", "Max"];
  // Each category says how to phrase "has", "doesn't have" and "the person with" for an item.
  const own = (x) => ({ pos: `has the ${x}`, neg: `doesn't have the ${x}`, who: `The person with the ${x}` });
  const SPORT_WORDS = {
    swimming: { pos: "goes swimming", neg: "doesn't go swimming", who: "The swimmer" },
    cycling: { pos: "goes cycling", neg: "doesn't go cycling", who: "The cyclist" },
  };
  const CATEGORIES = [
    { key: "pet", label: "Pet", items: ["cat", "dog", "fish", "rabbit", "parrot"], say: own },
    { key: "drink", label: "Drink", items: ["tea", "coffee", "juice", "milk", "cocoa"],
      say: (x) => ({ pos: `drinks ${x}`, neg: `doesn't drink ${x}`, who: `The ${x} drinker` }) },
    { key: "colour", label: "Colour", items: ["red", "blue", "green", "yellow", "purple"],
      say: (x) => ({ pos: `likes ${x}`, neg: `doesn't like ${x}`, who: `The person who likes ${x}` }) },
    { key: "sport", label: "Sport", items: ["tennis", "swimming", "football", "cycling", "chess"],
      say: (x) => SPORT_WORDS[x] || { pos: `plays ${x}`, neg: `doesn't play ${x}`, who: `The ${x} player` } },
    { key: "fruit", label: "Fruit", items: ["mango", "apple", "banana", "kiwi", "grape"], say: own },
  ];

  function permutations(n) {
    const out = [];
    const go = (prefix, rest) => {
      if (!rest.length) return out.push(prefix);
      rest.forEach((v, i) => go([...prefix, v], rest.filter((_, k) => k !== i)));
    };
    go([], Array.from({ length: n }, (_, i) => i));
    return out;
  }

  // An assignment is one permutation per fact: perm[f][person] = item index.
  function allAssignments(people, facts) {
    const perms = permutations(people);
    let list = [[]];
    for (let f = 0; f < facts; f++) list = list.flatMap((a) => perms.map((p) => [...a, p]));
    return list;
  }

  // Clue forms:
  //   pos  {p, f, x}            person p has item x
  //   neg  {p, f, x}            person p doesn't have item x
  //   link {f, x, g, y}         whoever has x (fact f) has y (fact g)
  //   unlink {f, x, g, y}       whoever has x doesn't have y
  function clueHolds(clue, a) {
    const owner = (f, x) => a[f].indexOf(x);
    switch (clue.type) {
      case "pos": return a[clue.f][clue.p] === clue.x;
      case "neg": return a[clue.f][clue.p] !== clue.x;
      case "link": return a[clue.g][owner(clue.f, clue.x)] === clue.y;
      case "unlink": return a[clue.g][owner(clue.f, clue.x)] !== clue.y;
    }
    return false;
  }

  function trueClues(solution, people, facts) {
    const out = [];
    for (let f = 0; f < facts; f++) {
      for (let p = 0; p < people; p++) {
        for (let x = 0; x < people; x++) {
          out.push({ type: solution[f][p] === x ? "pos" : "neg", p, f, x });
        }
      }
      for (let g = f + 1; g < facts; g++) {
        for (let x = 0; x < people; x++) {
          for (let y = 0; y < people; y++) {
            const linked = solution[g][solution[f].indexOf(x)] === y;
            out.push({ type: linked ? "link" : "unlink", f, x, g, y });
          }
        }
      }
    }
    return out;
  }

  const countMatching = (all, clues) => all.filter((a) => clues.every((c) => clueHolds(c, a))).length;

  function makeWhoHasWhat(tier, rng) {
    const { people, facts } = LOGIC_SPECS[tier];
    const names = rng.shuffle(NAMES).slice(0, people);
    const cats = rng.shuffle(CATEGORIES).slice(0, facts).map((c) => ({ ...c, items: rng.shuffle(c.items).slice(0, people) }));
    const all = allAssignments(people, facts);
    const solution = rng.pick(all);
    // Prefer the "hidden" clue kinds; straight "X has Y" clues give too much away.
    const weight = { pos: 0.2, neg: 1, link: 0.8, unlink: 0.6 };
    const pool = trueClues(solution, people, facts)
      .map((c) => ({ c, key: weight[c.type] * rng() }))
      .sort((a, b) => b.key - a.key)
      .map((x) => x.c);
    const clues = [];
    let left = all;
    for (const clue of pool) {
      const next = left.filter((a) => clueHolds(clue, a));
      if (next.length === left.length) continue;  // tells nothing new
      clues.push(clue);
      left = next;
      if (left.length === 1) break;
    }
    // Drop any clue the others already imply, so every clue matters.
    for (let i = clues.length - 1; i >= 0; i--) {
      const without = clues.filter((_, k) => k !== i);
      if (countMatching(all, without) === 1) clues.splice(i, 1);
    }
    return { kind: "logic", tier, names, cats: cats.map(({ key, label, items }) => ({ key, label, items })), clues: rng.shuffle(clues), solution };
  }

  function clueText(clue, puzzle) {
    const say = (f, x) => CATEGORIES.find((c) => c.key === puzzle.cats[f].key).say(puzzle.cats[f].items[x]);
    switch (clue.type) {
      case "pos": return `${puzzle.names[clue.p]} ${say(clue.f, clue.x).pos}.`;
      case "neg": return `${puzzle.names[clue.p]} ${say(clue.f, clue.x).neg}.`;
      case "link": return `${say(clue.f, clue.x).who} ${say(clue.g, clue.y).pos}.`;
      case "unlink": return `${say(clue.f, clue.x).who} ${say(clue.g, clue.y).neg}.`;
    }
    return "";
  }

  // Clues as shown: all "Grace has / doesn't have ..." clues about one person become one
  // sentence ("Grace doesn't drink tea, has the cat and doesn't like red."), placed where that
  // person's first clue was. Returns [{ ks: clue indexes, text }].
  function clueGroups(puzzle) {
    const groups = [], byPerson = new Map();
    puzzle.clues.forEach((c, k) => {
      if (c.type !== "pos" && c.type !== "neg") return groups.push([k]);
      if (byPerson.has(c.p)) return byPerson.get(c.p).push(k);
      const g = [k];
      byPerson.set(c.p, g);
      groups.push(g);
    });
    const say = (c) => CATEGORIES.find((cat) => cat.key === puzzle.cats[c.f].key).say(puzzle.cats[c.f].items[c.x])[c.type];
    const list = (parts) => (parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);
    return groups.map((ks) => {
      const cs = ks.map((k) => puzzle.clues[k]);
      const text = cs.length === 1 ? clueText(cs[0], puzzle) : `${puzzle.names[cs[0].p]} ${list(cs.map(say))}.`;
      return { ks, text };
    });
  }

  // ==========================================================================
  // Pipe link: turn the tiles so every pipe joins one network from the water
  // source, with no open ends. Each tile's pipes are a mask: 1 up, 2 right, 4 down, 8 left.
  // ==========================================================================
  const PIPE_SPECS = {
    easy: { n: 4, wrap: false },
    medium: { n: 6, wrap: false },
    hard: { n: 7, wrap: true },  // pipes can run off one edge and come back on the other
    hell: { n: 9, wrap: true },
  };
  const UP = 1, RIGHT = 2, DOWN = 4, LEFT = 8;
  const PIPE_DIRS = [[UP, -1, 0, DOWN], [RIGHT, 0, 1, LEFT], [DOWN, 1, 0, UP], [LEFT, 0, -1, RIGHT]];
  const turn = (m, times = 1) => {
    for (let k = 0; k < ((times % 4) + 4) % 4; k++) m = ((m << 1) | (m >> 3)) & 15;
    return m;
  };
  const armCount = (m) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);

  // The cell beyond side `bit` of cell i, or -1 past an edge (when the grid doesn't wrap).
  function pipeNeighbour(i, bit, n, wrap) {
    const [, dr, dc] = PIPE_DIRS.find((d) => d[0] === bit);
    let r = Math.floor(i / n) + dr, c = (i % n) + dc;
    if (wrap) { r = (r + n) % n; c = (c + n) % n; }
    else if (r < 0 || r >= n || c < 0 || c >= n) return -1;
    return r * n + c;
  }

  // Which tiles the water reaches from the source, and every pipe end that leads nowhere.
  function pipeFlow(masks, puzzle) {
    const { n, wrap, source } = puzzle;
    const reached = new Set([source]);
    const queue = [source];
    while (queue.length) {
      const i = queue.shift();
      for (const [bit, , , back] of PIPE_DIRS) {
        if (!(masks[i] & bit)) continue;
        const j = pipeNeighbour(i, bit, n, wrap);
        if (j >= 0 && masks[j] & back && !reached.has(j)) { reached.add(j); queue.push(j); }
      }
    }
    const leaks = [];  // [cell, bit]
    masks.forEach((m, i) => {
      for (const [bit, , , back] of PIPE_DIRS) {
        if (!(m & bit)) continue;
        const j = pipeNeighbour(i, bit, n, wrap);
        if (j < 0 || !(masks[j] & back)) leaks.push([i, bit]);
      }
    });
    return { reached, leaks };
  }

  // Solved = no open ends and the water reaches every tile. The tiles hold exactly enough
  // pipe ends for a tree, so a closed, fully joined network can't contain a loop.
  function pipesSolved(masks, puzzle) {
    const { reached, leaks } = pipeFlow(masks, puzzle);
    return leaks.length === 0 && reached.size === masks.length;
  }

  // Counts the ways to turn the tiles that solve the puzzle (stops at `limit`). Tiles are
  // set in reading order; each must match the neighbours already set, and the edges when
  // the grid doesn't wrap. Full candidates are checked for being one joined network.
  function countPipeSolutions(puzzle, limit = 2) {
    const { n, wrap, solution } = puzzle;
    const N = n * n;
    const options = solution.map((m) => [...new Set([0, 1, 2, 3].map((k) => turn(m, k)))]);
    const g = new Array(N).fill(-1);
    let count = 0;
    const fits = (i, m) => {
      for (const [bit, , , back] of PIPE_DIRS) {
        const j = pipeNeighbour(i, bit, n, wrap);
        if (j < 0) { if (m & bit) return false; continue; }
        if (g[j] === -1 || j === i) continue;
        if (!!(m & bit) !== !!(g[j] & back)) return false;
      }
      return true;
    };
    const go = (i) => {
      if (i === N) {
        if (pipeFlow(g, puzzle).reached.size === N && ++count >= limit) return true;
        return false;
      }
      for (const m of options[i]) {
        if (!fits(i, m)) continue;
        g[i] = m;
        if (go(i + 1)) return true;
        g[i] = -1;
      }
      return false;
    };
    go(0);
    return count;
  }

  // A random tree of pipes grown from the centre (each tile up to 3 pipes), checked to have
  // one solution, then every tile turned at random.
  function makePipes(tier, rng) {
    const spec = PIPE_SPECS[tier];
    const { n, wrap } = spec;
    const N = n * n;
    const source = Math.floor(n / 2) * n + Math.floor(n / 2);
    let best = null;
    for (let attempt = 0; attempt < 60; attempt++) {
      const masks = new Array(N).fill(0);
      const inTree = new Set([source]);
      let stuck = false;
      while (inTree.size < N) {
        const grow = [];
        for (const i of inTree) {
          if (armCount(masks[i]) >= 3) continue;
          for (const [bit, , , back] of PIPE_DIRS) {
            const j = pipeNeighbour(i, bit, n, wrap);
            if (j >= 0 && !inTree.has(j)) grow.push([i, j, bit, back]);
          }
        }
        if (!grow.length) { stuck = true; break; }
        const [i, j, bit, back] = rng.pick(grow);
        masks[i] |= bit;
        masks[j] |= back;
        inTree.add(j);
      }
      if (stuck) continue;
      const puzzle = { kind: "pipes", tier, n, wrap, source, solution: masks };
      best = puzzle;
      if (countPipeSolutions(puzzle, 2) === 1) break;
    }
    const puzzle = best;
    do {
      puzzle.start = puzzle.solution.map((m) => turn(m, rng.int(0, 3)));
    } while (pipesSolved(puzzle.start, puzzle));
    puzzle.unique = countPipeSolutions(puzzle, 2) === 1;
    return puzzle;
  }

  // ==========================================================================
  // Car escape: slide the bricks along their own row or column until the red brick can
  // leave through the exit on the right of its row. A move = one brick slid any distance.
  // A brick is {r, c, len, h}: its top-left cell, length and whether it lies across (h).
  // Blocks are single cells that never move. A board = {n, cars, blocks}; the red brick is
  // cars[0]. A position is the list of each brick's moving coordinate (column if across).
  // ==========================================================================
  // moves = the fewest moves a board needs; slack = moves allowed beyond the fewest when the
  // move limit is on (null = no limit); polish = extra rounds spent looking for a board with
  // more positions to get lost in, once it's hard enough.
  const CAR_SPECS = {
    easy: { n: 6, cars: [9, 11], blocks: [0, 0], moves: [10, 16], slack: 15, polish: 0 },
    medium: { n: 6, cars: [11, 13], blocks: [0, 0], moves: [18, 28], slack: 12, polish: 0 },
    hard: { n: 7, cars: [14, 18], blocks: [1, 1], moves: [30, 37], slack: 8, polish: 30 },
    hell: { n: 8, cars: [16, 18], blocks: [2, 3], moves: [38, 60], slack: 3, polish: 30 },
  };
  const exitRowOf = (n) => Math.floor((n - 1) / 2);
  const carCells = (car, p, n) => Array.from({ length: car.len }, (_, k) => (car.h ? car.r * n + p + k : (p + k) * n + car.c));
  const carsSolved = (puzzle, pos) => pos[0] === puzzle.n - puzzle.cars[0].len;

  // Every move from a position: [brick, new coordinate].
  function carMoves(board, pos) {
    const { n, cars, blocks = [] } = board;
    const occ = new Array(n * n).fill(false);
    blocks.forEach((x) => { occ[x] = true; });
    cars.forEach((car, i) => carCells(car, pos[i], n).forEach((x) => { occ[x] = true; }));
    const out = [];
    cars.forEach((car, i) => {
      const at = (q) => (car.h ? car.r * n + q : q * n + car.c);
      for (let q = pos[i] - 1; q >= 0 && !occ[at(q)]; q--) out.push([i, q]);
      for (let q = pos[i] + car.len; q < n && !occ[at(q)]; q++) out.push([i, q - car.len + 1]);
    });
    return out;
  }

  // A position as one number: base n-1 (a brick's coordinate is at most n-2), so up to 18
  // bricks fit exactly on an 8×8 lot.
  const keyer = (board) => {
    const B = board.n - 1, W = board.cars.map((_, i) => B ** i);
    return {
      W, B,
      key: (pos) => pos.reduce((k, p, i) => k + p * W[i], 0),
      decode: (k) => W.map((w) => Math.floor(k / w) % B),
    };
  };

  // The shortest list of moves from `pos` that frees the red brick, or null. A search outward
  // from `pos`; positions are numbers, kept in flat arrays with the move that reached them,
  // and the board is rebuilt in one reused array for each (fast enough for a phone on 8×8).
  function solveCars(board, pos, limit = 400000) {
    const { n, cars, blocks = [] } = board;
    const { W, B, key } = keyer(board);
    const m = cars.length, goal = n - cars[0].len;
    const fixed = cars.map((car) => (car.h ? car.r * n : car.c)), step = cars.map((car) => (car.h ? 1 : n));
    const lens = cars.map((car) => car.len);
    const occ = new Int8Array(n * n), base = new Int8Array(n * n);
    blocks.forEach((x) => { base[x] = 1; });
    const keys = [key(pos)], parent = [-1], moveCar = [-1], moveTo = [-1];
    const seen = new Set(keys);
    const p = new Int8Array(m);
    for (let s = 0; s < keys.length && keys.length < limit; s++) {
      const k0 = keys[s];
      if (k0 % B === goal) {
        const path = [];
        for (let t = s; parent[t] >= 0; t = parent[t]) path.push([moveCar[t], moveTo[t]]);
        return path.reverse();
      }
      for (let i = 0; i < m; i++) p[i] = Math.floor(k0 / W[i]) % B;
      occ.set(base);
      for (let i = 0; i < m; i++) for (let j = 0, x = fixed[i] + p[i] * step[i]; j < lens[i]; j++, x += step[i]) occ[x] = 1;
      for (let i = 0; i < m; i++) {
        const at = p[i], f = fixed[i], st = step[i], L = lens[i];
        const add = (q) => {
          const k = k0 + (q - at) * W[i];
          if (seen.has(k)) return;
          seen.add(k); keys.push(k); parent.push(s); moveCar.push(i); moveTo.push(q);
        };
        for (let q = at - 1; q >= 0 && !occ[f + q * st]; q--) add(q);
        for (let q = at + L; q < n && !occ[f + q * st]; q++) add(q - L + 1);
      }
    }
    return null;
  }

  // Every position the bricks can reach from `start` (null past `cap`, or if the red brick
  // can never get out), and how many moves each is from a freed red brick. Moves can be
  // undone, so that's a search back from the freed positions. The board is rebuilt in one
  // reused array for each position.
  function exploreCars(board, start, cap) {
    const { n, cars, blocks = [] } = board;
    const { W, B, key, decode } = keyer(board);
    const m = cars.length;
    const fixed = cars.map((car) => (car.h ? car.r * n : car.c)), step = cars.map((car) => (car.h ? 1 : n));
    const lens = cars.map((car) => car.len);
    const occ = new Int8Array(n * n), base = new Int8Array(n * n);
    blocks.forEach((x) => { base[x] = 1; });
    const keys = [key(start)];
    const index = new Map([[keys[0], 0]]);
    const pos = new Int8Array(m), edges = [];
    for (let s = 0; s < keys.length; s++) {
      if (keys.length > cap) return null;
      const k0 = keys[s];
      for (let i = 0; i < m; i++) pos[i] = Math.floor(k0 / W[i]) % B;
      occ.set(base);
      for (let i = 0; i < m; i++) for (let j = 0, x = fixed[i] + pos[i] * step[i]; j < lens[i]; j++, x += step[i]) occ[x] = 1;
      const out = [];
      for (let i = 0; i < m; i++) {
        const p = pos[i], f = fixed[i], st = step[i], L = lens[i];
        for (let q = p - 1; q >= 0 && !occ[f + q * st]; q--) out.push(k0 + (q - p) * W[i]);
        for (let q = p + L; q < n && !occ[f + q * st]; q++) out.push(k0 + (q - L + 1 - p) * W[i]);
      }
      const e = new Int32Array(out.length);
      for (let j = 0; j < out.length; j++) {
        let t = index.get(out[j]);
        if (t === undefined) { t = keys.length; index.set(out[j], t); keys.push(out[j]); }
        e[j] = t;
      }
      edges.push(e);
    }
    const goal = n - lens[0];
    const dist = new Int16Array(keys.length).fill(-1);
    let queue = [];
    keys.forEach((k, s) => { if (k % B === goal) { dist[s] = 0; queue.push(s); } });
    if (!queue.length) return null;
    let far = 0;
    for (;;) {
      const next = [];
      for (const s of queue) for (const t of edges[s]) if (dist[t] === -1) { dist[t] = dist[s] + 1; next.push(t); }
      if (!next.length) break;
      far++;
      queue = next;
    }
    return { size: keys.length, far, at: (d, pick) => decode(pick(keys.filter((_, s) => dist[s] === d))) };
  }

  // Blocks and bricks are put down at random, then the board is improved a brick at a time
  // (take one out, put one in) while its hardest position doesn't get easier, until it needs
  // enough moves; then, for `polish` more rounds, while it has more positions to get lost in.
  // The start is one of its hardest positions, capped at the tier's most moves; null if the
  // board never needed enough moves. Nothing else lies across the red brick's row and no
  // block sits on it (they could never get out of its way). Too slow for a phone:
  // tools/make_cars.mjs runs it to fill the bank in cars.js.
  function buildCars(tier, rng, rounds = 600) {
    const spec = CAR_SPECS[tier];
    const { n } = spec;
    const exitRow = exitRowOf(n);
    const CAP = n === 6 ? 12000 : 40000;
    const taken = (b, start) => {
      const occ = new Array(n * n).fill(false);
      b.blocks.forEach((x) => { occ[x] = true; });
      b.cars.forEach((car, i) => carCells(car, start[i], n).forEach((x) => { occ[x] = true; }));
      return occ;
    };
    const place = (b, start) => {
      const occ = taken(b, start);
      for (let tries = 0; tries < 60; tries++) {
        const len = rng.int(1, 10) <= 7 ? 2 : 3, h = rng.int(0, 1) === 1;
        const r = h ? rng.int(0, n - 1) : rng.int(0, n - len), c = h ? rng.int(0, n - len) : rng.int(0, n - 1);
        if (h && r === exitRow) continue;
        const car = { r, c, len, h };
        if (carCells(car, h ? c : r, n).some((x) => occ[x])) continue;
        return [{ ...b, cars: b.cars.concat([car]) }, start.concat([h ? c : r])];
      }
      return null;
    };
    const fresh = () => {
      let b = { n, cars: [{ r: exitRow, c: 0, len: 2, h: true }], blocks: [] }, start = [rng.int(0, 2)];
      for (let k = rng.int(spec.blocks[0], spec.blocks[1]); b.blocks.length < k;) {
        const x = rng.int(0, n * n - 1);
        if (Math.floor(x / n) !== exitRow && !taken(b, start)[x]) b.blocks.push(x);
      }
      const want = rng.int(spec.cars[0], spec.cars[1]);
      while (b.cars.length < want) { const nx = place(b, start); if (!nx) break; [b, start] = nx; }
      return { b, start };
    };
    let cur = null, polished = 0;
    for (let round = 0; round < rounds; round++) {
      const ready = cur && cur.res.far >= spec.moves[0];
      if (ready && polished++ >= spec.polish) break;
      let cand;
      if (!ready && (!cur || round % 150 === 0)) cand = fresh();
      else {
        let { b } = cur;
        // Rebuild from the hardest position, so new bricks fit around where the others are.
        let start = cur.res.at(cur.res.far, (ks) => ks[0]);
        if (b.cars.length > spec.cars[0] && (b.cars.length >= spec.cars[1] || rng.int(0, 1))) {
          const k = rng.int(1, b.cars.length - 1);
          b = { ...b, cars: b.cars.filter((_, i) => i !== k) }; start = start.filter((_, i) => i !== k);
        }
        const nx = place(b, start);
        if (nx) [b, start] = nx;
        b = { ...b, cars: b.cars.map((car, i) => (car.h ? { ...car, c: start[i] } : { ...car, r: start[i] })) };
        cand = { b, start };
      }
      const res = exploreCars(cand.b, cand.start, CAP);
      if (!res) continue;
      const better = !cur || (ready ? res.far >= spec.moves[0] && res.size > cur.res.size : res.far >= cur.res.far);
      if (better || (!ready && round % 150 === 0)) cur = { ...cand, res };
    }
    buildCars.last = cur && { far: cur.res.far, size: cur.res.size };  // read by tools/make_cars.mjs tuning runs
    if (!cur || cur.res.far < spec.moves[0]) return null;
    const { b, res } = cur;
    const d = Math.min(res.far, spec.moves[1]);
    const start = res.at(d, rng.pick);
    const cars = b.cars.map((car, i) => (car.h ? { ...car, c: start[i] } : { ...car, r: start[i] }));
    const puzzle = { kind: "cars", tier, n, exitRow, cars, blocks: b.blocks, start, positions: res.size };
    puzzle.solution = solveCars(puzzle, start);
    return puzzle;
  }

  // The bank: each board is a string: the lot size, then 2 characters a piece (red first).
  // The first is the piece's top-left cell in base 64, the second its shape: h/v = a brick
  // 2 long across/down, H/V = 3 long, x = a block.
  const CELL64 = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
  const encodeCars = (p) => String(p.n) + p.cars.map((car) => CELL64[car.r * p.n + car.c] + (car.len === 3 ? (car.h ? "H" : "V") : car.h ? "h" : "v")).join("")
    + p.blocks.map((x) => CELL64[x] + "x").join("");
  function decodeCars(code) {
    const n = Number(code[0]);
    const cars = [], blocks = [];
    for (let k = 1; k < code.length; k += 2) {
      const x = CELL64.indexOf(code[k]), t = code[k + 1];
      if (t === "x") blocks.push(x);
      else cars.push({ r: Math.floor(x / n), c: x % n, len: t === "H" || t === "V" ? 3 : 2, h: t === "h" || t === "H" });
    }
    return { n, cars, blocks };
  }

  // A board from the bank, maybe flipped top to bottom (the exit moves to the mirror row).
  // limit = the most moves allowed when the move limit is on (null = none for this tier).
  function makeCars(tier, rng) {
    let { n, cars, blocks } = decodeCars(rng.pick(CAR_BANK[tier]));
    let exitRow = exitRowOf(n);
    const flipped = rng.int(0, 1) === 1;  // on a 7×7 lot the exit row is the middle one either way
    if (flipped) {
      cars = cars.map((car) => ({ ...car, r: car.h ? n - 1 - car.r : n - car.r - car.len }));
      blocks = blocks.map((x) => (n - 1 - Math.floor(x / n)) * n + (x % n));
      exitRow = n - 1 - exitRow;
    }
    const start = cars.map((car) => (car.h ? car.c : car.r));
    const puzzle = { kind: "cars", tier, n, exitRow, cars, blocks, start, flipped };
    puzzle.solution = solveCars(puzzle, start);
    const { slack } = CAR_SPECS[tier];
    puzzle.limit = slack == null ? null : puzzle.solution.length + slack;
    return puzzle;
  }

  // ==========================================================================
  // Daily puzzles: made from the date, so they're the same for everyone that day.
  // ==========================================================================
  // Countdown for each puzzle, in seconds, by difficulty.
  const TIME_LIMITS = {
    grid: { easy: 300, medium: 600, hard: 1800, hell: 3600 },
    light: { easy: 180, medium: 360, hard: 720, hell: 900 },
    logic: { easy: 180, medium: 360, hard: 600, hell: 900 },
    pipes: { easy: 120, medium: 300, hard: 600, hell: 900 },
    cars: { easy: 180, medium: 360, hard: 600, hell: 900 },
  };

  const KINDS = {
    grid: { name: "Number grid", icon: "#", make: makeNumberGrid, how: "Fill the grid so every row, every column and every bold box has each number exactly once. Easy is 6×6 (numbers 1–6, boxes of 2 rows × 3 columns), Medium 9×9, Hard 16×16 and Hell 25×25." },
    light: { name: "Light path", icon: "✦", make: makeLightPath, how: "Tap a mirror to flip it. Guide the beam from the arrow past every star and out through the exit." },
    logic: { name: "Who has what", icon: "?", make: makeWhoHasWhat, how: "Read the clues and work out what each person has. Everyone has a different one of each." },
    pipes: { name: "Pipe link", icon: "╋", make: makePipes, how: "Tap a tile to turn it. Join every pipe into one network from the water source in the middle, with no open ends. Hold a tile (or use Lock) to lock it. On Hard and Hell, pipes can run off one edge and come back on the other." },
    cars: { name: "Car escape", icon: "▬", make: makeCars, how: "Drag a brick along its own row or column to slide it. Make a way for the red brick to drive out through the exit on the right. Bricks lying across never share the red brick's row." },
  };

  function makePuzzle(kind, tier, rng) {
    return KINDS[kind].make(tier, rng);
  }

  const api = {
    TIERS, KINDS, TIME_LIMITS, makePuzzle,
    GRID_SPECS, peersOf, countGridSolutions, solvesWithSingles, makeNumberGrid, gridConflicts,
    LIGHT_SPECS, traceBeam, lightSolved, solveLight, countLightSolutions, makeLightPath,
    LOGIC_SPECS, CATEGORIES, permutations, allAssignments, clueHolds, countMatching, makeWhoHasWhat, clueText, clueGroups,
    PIPE_SPECS, turn, armCount, pipeNeighbour, pipeFlow, pipesSolved, countPipeSolutions, makePipes,
    CAR_SPECS, exitRowOf, carCells, carMoves, carsSolved, solveCars, exploreCars, buildCars, encodeCars, decodeCars, makeCars, CAR_BANK,
  };
  if (typeof module !== "undefined") module.exports = api;
  else root.Puzzles = api;
})(this);
