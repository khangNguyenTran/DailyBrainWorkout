// Makes the Car escape bank: node tools/make_cars.mjs [boards per tier] [tier ...]
// Naming tiers remakes only those; boards already in the bank that still fit are kept.
// CAR_SPECS=file.json (env) replaces tiers' specs for this run, to make a bank for new rules
// before the app switches to them; CARS_OUT=path saves the bank there instead of docs/cars.js.
// Boards take seconds each to find (too slow for a phone), so they're made here, on all
// cores, and saved to docs/cars.js. Every board is checked again by the solver before saving.
// The bank is saved every 10 boards, and a new run starts from what's already in the output
// file, so a long run that gets cut off loses almost nothing.
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import os from "node:os";

const require = createRequire(import.meta.url);
const ROUNDS = { easy: 600, medium: 1500, hard: 3000, hell: 3000 };
const withSpecs = (P) => { if (process.env.CAR_SPECS) Object.assign(P.CAR_SPECS, JSON.parse(readFileSync(process.env.CAR_SPECS, "utf8"))); return P; };

if (!isMainThread) {
  const C = require("../docs/core.js");
  const P = withSpecs(require("../docs/puzzles.js"));
  const { tier, seed } = workerData;
  for (let k = 0; ; k++) {
    const p = P.buildCars(tier, C.makeRng(`${seed}:${k}`), ROUNDS[tier]);
    if (p) parentPort.postMessage(P.encodeCars(p));
  }
} else {
  const P = withSpecs(require("../docs/puzzles.js"));
  const per = Number(process.argv[2] || 200);
  const only = process.argv.slice(3);
  const out = process.env.CARS_OUT || fileURLToPath(new URL("../docs/cars.js", import.meta.url));
  const fewest = (code) => { const b = P.decodeCars(code); const sol = P.solveCars(b, b.cars.map((c) => (c.h ? c.c : c.r))); return sol ? sol.length : -1; };
  const fits = (tier, code) => {
    const spec = P.CAR_SPECS[tier], { n, blocks } = P.decodeCars(code);
    if (n !== spec.n || blocks.length < spec.blocks[0] || blocks.length > spec.blocks[1]) return false;
    const L = fewest(code);
    return L >= spec.moves[0] && L <= spec.moves[1];
  };
  // Every board already made (in the app, and in the output file from an earlier run),
  // sorted into the tiers it fits now. Tiers not reached yet keep what fits, so a save
  // mid-run is always a whole bank.
  const saved = existsSync(out) ? require(out) : {};
  const old = [...new Set([...Object.values(P.CAR_BANK), ...Object.values(saved)].flat())];
  const bank = {};
  for (const tier of P.TIERS) bank[tier] = old.filter((code) => fits(tier, code)).sort();
  const save = () => {
    const lines = P.TIERS.map((t) => `  ${t}: [\n${bank[t].map((c) => `    "${c}",`).join("\n")}\n  ],`).join("\n");
    writeFileSync(out, `// Car escape boards, made by tools/make_cars.mjs (don't edit by hand). See Puzzles.makeCars.
(function (root) {
  const bank = {
${lines}
  };
  if (typeof module !== "undefined") module.exports = bank;
  else root.CarBank = bank;
})(this);
`);
  };
  for (const tier of P.TIERS) {
    const keep = only.length && !only.includes(tier);  // not being remade: keep all that fit
    const found = new Set(bank[tier].slice(0, keep ? Infinity : per));
    bank[tier] = [...found].sort();
    if (keep || found.size >= per) { console.log(`${tier}: kept ${found.size}`); continue; }
    console.log(`${tier}: starting from ${found.size}`);
    const workers = Array.from({ length: os.cpus().length }, (_, w) => new Worker(new URL(import.meta.url), { workerData: { tier, seed: `bank:${tier}:${w}:${Date.now()}` } }));
    await new Promise((resolve) => {
      for (const wk of workers) wk.on("message", (code) => {
        if (found.size >= per) return;
        // Check it again: decodes to a board whose fewest moves are in the tier's range.
        if (found.has(code) || !fits(tier, code)) return;
        found.add(code);
        if (found.size % 10 === 0) { bank[tier] = [...found].sort(); save(); }
        if (found.size % 20 === 0) console.log(`${tier}: ${found.size}/${per}`);
        if (found.size >= per) resolve();
      });
    });
    await Promise.all(workers.map((wk) => wk.terminate()));
    bank[tier] = [...found].sort();
  }
  save();
  console.log(`saved ${out}`);
}
