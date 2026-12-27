// The logic puzzles: Number grid, Light path, Who has what and Pipe link.
// Each maker uses a solver to make sure the puzzle has exactly one answer. No DOM.
(function (root) {
  // "hell" opens for a puzzle once its Hard has been solved (see Core.unlockedTiers).
  const TIERS = ["easy", "medium", "hard", "hell"];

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
  // Daily puzzles: made from the date, so they're the same for everyone that day.
  // ==========================================================================
  // Countdown for each puzzle, in seconds, by difficulty.
  const TIME_LIMITS = {
    grid: { easy: 300, medium: 600, hard: 1800, hell: 3600 },
    light: { easy: 180, medium: 360, hard: 720, hell: 900 },
    logic: { easy: 180, medium: 360, hard: 600, hell: 900 },
    pipes: { easy: 120, medium: 300, hard: 600, hell: 900 },
  };

  const KINDS = {
    grid: { name: "Number grid", icon: "#", make: makeNumberGrid, how: "Fill the grid so every row, every column and every bold box has each number exactly once. Easy is 6×6 (numbers 1–6, boxes of 2 rows × 3 columns), Medium 9×9, Hard 16×16 and Hell 25×25." },
    light: { name: "Light path", icon: "✦", make: makeLightPath, how: "Tap a mirror to flip it. Guide the beam from the arrow past every star and out through the exit." },
    logic: { name: "Who has what", icon: "?", make: makeWhoHasWhat, how: "Read the clues and work out what each person has. Everyone has a different one of each." },
    pipes: { name: "Pipe link", icon: "╋", make: makePipes, how: "Tap a tile to turn it. Join every pipe into one network from the water source in the middle, with no open ends. Hold a tile (or use Lock) to lock it. On Hard and Hell, pipes can run off one edge and come back on the other." },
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
  };
  if (typeof module !== "undefined") module.exports = api;
  else root.Puzzles = api;
})(this);
