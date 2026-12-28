// Makes the Car escape bank: node tools/make_cars.mjs [boards per tier] [tier ...]
// Naming tiers remakes only those; boards already in the bank that still fit are kept.
// Boards take seconds each to find (too slow for a phone), so they're made here, on all
// cores, and saved to docs/cars.js. Every board is checked again by the solver before saving.
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import os from "node:os";

const require = createRequire(import.meta.url);
const ROUNDS = { easy: 600, medium: 1500, hard: 4000, hell: 6000 };

if (!isMainThread) {
  const C = require("../docs/core.js");
  const P = require("../docs/puzzles.js");
  const { tier, seed } = workerData;
  for (let k = 0; ; k++) {
    const p = P.buildCars(tier, C.makeRng(`${seed}:${k}`), ROUNDS[tier]);
    if (p) parentPort.postMessage(P.encodeCars(p));
  }
} else {
  const P = require("../docs/puzzles.js");
  const per = Number(process.argv[2] || 200);
  const only = process.argv.slice(3);
  const bank = {};
  const fewest = (code) => { const cars = P.decodeCars(code); const sol = P.solveCars({ n: 6, cars }, cars.map((c) => (c.h ? c.c : c.r))); return sol ? sol.length : -1; };
  const fits = (tier, code) => { const [lo, hi] = P.CAR_SPECS[tier].moves, L = fewest(code); return L >= lo && L <= hi; };
  // Every board already made, sorted into the tiers it fits now.
  const old = [...new Set(Object.values(P.CAR_BANK).flat())];
  for (const tier of P.TIERS) {
    const keep = only.length && !only.includes(tier);  // not being remade: keep all that fit
    const found = new Set(old.filter((code) => fits(tier, code)).slice(0, keep ? Infinity : per));
    if (keep || found.size >= per) { bank[tier] = [...found].sort(); console.log(`${tier}: kept ${found.size}`); continue; }
    const workers = Array.from({ length: os.cpus().length }, (_, w) => new Worker(new URL(import.meta.url), { workerData: { tier, seed: `bank:${tier}:${w}` } }));
    await new Promise((resolve) => {
      for (const wk of workers) wk.on("message", (code) => {
        if (found.size >= per) return;
        // Check it again: decodes to a board whose fewest moves are in the tier's range.
        if (!fits(tier, code)) return;
        found.add(code);
        if (found.size % 20 === 0) console.log(`${tier}: ${found.size}/${per}`);
        if (found.size >= per) resolve();
      });
    });
    await Promise.all(workers.map((wk) => wk.terminate()));
    bank[tier] = [...found].sort();
  }
  const lines = P.TIERS.map((t) => `  ${t}: [\n${bank[t].map((c) => `    "${c}",`).join("\n")}\n  ],`).join("\n");
  writeFileSync(new URL("../docs/cars.js", import.meta.url), `// Car escape boards, made by tools/make_cars.mjs (don't edit by hand). See Puzzles.makeCars.
(function (root) {
  const bank = {
${lines}
  };
  if (typeof module !== "undefined") module.exports = bank;
  else root.CarBank = bank;
})(this);
`);
  console.log("saved docs/cars.js");
}
