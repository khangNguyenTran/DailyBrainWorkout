// Drives the app in headless Edge at iPhone size: node tools/drive.mjs [screenshot dir]
// Plays every game to its result screen (with the page clock sped up), solves every puzzle
// tier through the real taps, and checks for script errors. Screenshots go to the given folder.
import { createServer } from "node:http";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "docs");
const SHOTS = process.argv[2] || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const EDGE = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find(existsSync);
const HTTP_PORT = 8790;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const PROBE_DONE = Symbol("probe done");
const check = (ok, msg) => { console.log(`${ok ? "pass" : "FAIL"}  ${msg}`); if (!ok) failures++; };

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const server = createServer((req, res) => {
  const path = join(ROOT, decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html"));
  if (!path.startsWith(ROOT) || !existsSync(path)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" });
  res.end(readFileSync(path));
}).listen(HTTP_PORT);

class Cdp {
  constructor(url) {
    this.ws = new WebSocket(url); this.id = 0; this.pending = new Map(); this.events = [];
    this.ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { ok, fail } = this.pending.get(msg.id); this.pending.delete(msg.id);
        msg.error ? fail(new Error(msg.error.message)) : ok(msg.result);
      } else if (msg.method) this.events.push(msg);
    };
    this.ready = new Promise((r) => (this.ws.onopen = r));
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((ok, fail) => this.pending.set(id, { ok, fail }));
  }
}

// Makes the page's clock run `window.__speed` times faster (timers and performance.now).
const SPEED_HOOK = `(() => {
  window.__speed = 1;
  const pn = performance.now.bind(performance);
  let lastReal = pn(), lastVirt = lastReal;
  performance.now = () => { const r = pn(); lastVirt += (r - lastReal) * window.__speed; lastReal = r; return lastVirt; };
  const st = window.setTimeout, si = window.setInterval;
  window.setTimeout = (fn, ms, ...a) => st(fn, (ms || 0) / window.__speed, ...a);
  window.setInterval = (fn, ms, ...a) => si(fn, Math.max(4, (ms || 0) / window.__speed), ...a);
})();`;

const profile = mkdtempSync(join(tmpdir(), "brainws-"));
const edge = spawn(EDGE, ["--headless=new", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "--no-first-run", "about:blank"], { stdio: "ignore" });

let cdp, sid;
const ev = async (expr) => {
  const r = await cdp.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
const click = (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; e.click(); return true; })()`);
async function shot(name) {
  if (!SHOTS) return;
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png" }, sid);
  writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(data, "base64"));
}
async function waitFor(expr, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await ev(expr).catch(() => false)) return true;
    await sleep(60);
  }
  return false;
}

// Plays one game from its intro screen to the result screen.
async function playGame(game) {
  await click("[data-go]");
  await sleep(900);
  await shot(`game-${game}`);
  // Number target in the daily workout: rebuild the first puzzle from its seed and tap its
  // solution into the formula box through the real buttons.
  if (game === "target" && await ev("document.querySelector('.topbar .title').textContent.includes('of 5')")) {
    const taps = await ev(`(() => {
      const lvl = Core.levelOf(S, 'target');
      const q = Games.targetQuestion(lvl, Core.makeRng(Core.dateKey() + ':target:L' + lvl));
      return Games.formulaTaps(q.solution);
    })()`);
    for (let k = 0; k < taps.length; k++) {
      const tk = taps[k];
      if (k === taps.length - 1) await shot("game-target-formula");
      const sel = tk.t === "num" ? null : tk.t === "op" ? `[data-op="${tk.v}"]` : `[data-par="${tk.t}"]`;
      const ok = await ev(sel ? `(() => { const b = document.querySelector('${sel}'); if (!b || b.disabled) return false; b.click(); return true; })()`
        : `(() => { const b = [...document.querySelectorAll('.ntile')].find((x) => !x.disabled && x.textContent === '${tk.v}'); if (!b) return false; b.click(); return true; })()`);
      if (!ok) { check(false, `target: tap ${JSON.stringify(tk)} was not possible`); break; }
    }
    check(await waitFor("document.querySelector('.hud .h-left')?.textContent === 'Solved: 1'"), "target: tapping the solution into the formula box solves it");
  }
  // Back memory: the running count under the letter updates when MATCH is tapped.
  if (game === "back") {
    await waitFor("/ of /.test(document.querySelector('.hud .h-left').textContent) && parseInt(document.querySelector('.hud .h-left').textContent) > 2", 15000);
    await click(".match");
    const counts = await ev("['caught', 'missed', 'wrong'].map((k) => Number(document.querySelector('[data-k=\"' + k + '\"]').textContent))");
    check(counts[0] + counts[2] === 1, `back: tapping MATCH shows in the count (caught ${counts[0]}, missed ${counts[1]}, wrong ${counts[2]})`);
    await shot("game-back-status");
  }
  // Answer a few questions for real where the answer is readable.
  if (game === "maths") {
    for (let k = 0; k < 3; k++) {
      await ev(`(() => { const t = document.querySelector('.big').textContent.replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-');
        const a = String(Function('return (' + t + ')')()); for (const d of a) document.querySelector('.key[data-k="' + d + '"]').click(); })()`);
      await sleep(400);
    }
  }
  await ev("window.__speed = 40");
  if (game === "grid") {
    // Keep tapping squares not yet marked right until the six rounds are over.
    for (let taps = 0; taps < 60; taps++) {
      await waitFor("document.querySelector('.ask')?.textContent.startsWith('Your turn') || !!document.querySelector('.result')", 15000);
      if (await ev("!!document.querySelector('.result')")) break;
      await click(".mcell:not(.ok):not(.miss)");
      await sleep(80);
    }
  }
  const ok = await waitFor("!!document.querySelector('.result')", 30000);
  await ev("window.__speed = 1");
  check(ok, `${game}: reaches the result screen`);
  if (ok) await shot(`result-${game}`);
  const res = await ev(`[...S.results].pop()`);
  check(res && res.game === game && Number.isFinite(res.score) && res.accuracy >= 0 && res.accuracy <= 1, `${game}: result saved (score ${res?.score}, ${Math.round((res?.accuracy || 0) * 100)}%)`);
  if (game === "maths") check(res.score >= 30, "maths: the 3 typed answers counted");
}

// Solves the open puzzle with real taps, using the same seed to know the answer.
// A tap on a Pipe link tile, the way a finger sends it (pointer down, then up on the same tile).
const TAP = `const tap = (i) => { for (const t of ['pointerdown', 'pointerup']) document.querySelector('[data-c="' + i + '"] .pbg').dispatchEvent(new PointerEvent(t, { bubbles: true })); };`;

// A finger drag on a Car escape brick: down on it, move by `cells` along its line, up.
const DRAG = `const drag = (i, cells) => { const svg = document.querySelector('.carsvg'), car = window.__openPuzzle.cars[i];
  const b = document.querySelector('.car[data-k="' + i + '"] rect').getBoundingClientRect(), x = b.left + 10, y = b.top + 10;
  const px = cells * 60 * svg.getBoundingClientRect().width / (svg.viewBox.baseVal.width);
  const at = (dx, dy) => ({ bubbles: true, pointerId: 1, clientX: x + dx, clientY: y + dy });
  document.querySelector('.car[data-k="' + i + '"] rect').dispatchEvent(new PointerEvent('pointerdown', at(0, 0)));
  svg.dispatchEvent(new PointerEvent('pointermove', car.h ? at(px / 2, 0) : at(0, px / 2)));
  svg.dispatchEvent(new PointerEvent('pointermove', car.h ? at(px, 0) : at(0, px)));
  svg.dispatchEvent(new PointerEvent('pointerup', car.h ? at(px, 0) : at(0, px))); };`;

async function solvePuzzle(kind, tier) {
  await waitFor("!!document.querySelector('.board, .lightsvg, .ltable, .pipesvg, .carsvg')");
  await shot(`puzzle-${kind}-${tier}`);
  if (kind === "light") {
    // One arrow a second, 4 cells (240 units) apart, moved by a frame loop (not SVG animation).
    await sleep(2300);
    const ds = await ev("[...document.querySelectorAll('.beamarrows .barrow')].filter((a) => a.getAttribute('visibility') === 'visible').map((a) => Number(a.dataset.d))");
    const gaps = ds.slice(1).map((d, k) => d - ds[k]);
    check(ds.length >= 1 && gaps.every((g) => Math.abs(g - 240) <= 2) && !(await ev("!!document.querySelector('animateMotion')")),
      `light ${tier}: single arrows ride the beam, one a second (${ds.length} on the beam)`);
    if (tier === "easy") {
      await shot("light-arrows");
      // A flip redraws the board but the arrows carry on: their clock doesn't restart.
      const t1 = await ev("Number(document.querySelector('.beamarrows').dataset.t)");
      const m = await ev("window.__openPuzzle.mirrorCells[0]");
      for (let k = 0; k < 2; k++) await ev(`document.querySelector('[data-m="${m}"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
      await sleep(100);
      const t2 = await ev("Number(document.querySelector('.beamarrows').dataset.t)");
      check(t2 > t1 && t2 - t1 < 1, `light: flipping a mirror doesn't restart the arrows (${t1.toFixed(2)} s -> ${t2.toFixed(2)} s)`);
    }
  }
  // Nothing may stick out past the phone's width (the board may scroll inside its own box).
  const wide = await ev(`(() => { const st = document.getElementById('stage'); if (st.scrollWidth <= st.clientWidth + 1 && innerWidth === 390) return '';
    const vw = 390; const bad = [...st.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > vw + 1 && !e.closest('.boardwrap'));
    return st.scrollWidth + 'px: ' + bad.slice(0, 4).map((e) => e.tagName + '.' + e.className.baseVal ?? e.className).join(', '); })()`);
  check(!wide, `${kind} ${tier}: fits the screen width${wide ? " (too wide " + wide + ")" : ""}`);
  const seed = `${await ev("Core.dateKey()")}:${kind}:${tier}`;
  if (kind === "pipes") {
    if (tier === "easy") {
      // Lock mode: a locked tile doesn't turn; unlocking it lets it turn again.
      const before = await ev("document.querySelector('[data-c=\"0\"] .pipe').innerHTML");
      await click('[data-act="lock"]');
      await ev(`(() => { ${TAP} tap(0); })()`);
      check(await ev("document.querySelector('[data-c=\"0\"]').classList.contains('locked')"), "pipes: Lock mode locks the tapped tile");
      await click('[data-act="lock"]');
      await ev(`(() => { ${TAP} tap(0); })()`);
      check(await ev("document.querySelector('[data-c=\"0\"] .pipe').innerHTML") === before, "pipes: a locked tile doesn't turn");
      await click('[data-act="lock"]');
      await ev(`(() => { ${TAP} tap(0); })()`);
      await click('[data-act="lock"]');
      check(await ev("document.querySelectorAll('.ptile.locked').length") === 0, "pipes: tapping again in Lock mode unlocks it");
    }
    
    await ev(`(() => {
      ${TAP}
      const p = Puzzles.makePuzzle('pipes', ${JSON.stringify(tier)}, Core.makeRng(${JSON.stringify(seed)}));
      p.start.forEach((m, i) => { let k = 0; while (Puzzles.turn(m, k) !== p.solution[i]) k++; for (let t = 0; t < k; t++) tap(i); });
    })()`);
    const ok = await waitFor("!!document.querySelector('.result')", 5000);
    check(ok, `pipes ${tier}: turning every tile into place shows "Solved!"`);
    if (ok && tier === "hard") await shot("solved-pipes");
    return;
  }
  if (kind === "cars") {
    const p = await ev("(() => { const p = window.__openPuzzle; return { start: p.start, fewest: p.solution.length, solution: p.solution, cars: p.cars, n: p.n }; })()");
    const range = await ev(`Puzzles.CAR_SPECS.${tier}.moves`);
    const lim = await ev("window.__openPuzzle.limit");
    check(await ev("document.querySelector('.carinfo').textContent") === `Fewest moves: ${p.fewest}${lim ? ` · limit ${lim}` : ""}` && p.fewest >= range[0] && p.fewest <= range[1],
      `cars ${tier}: needs ${p.fewest} moves at fewest, in the tier's range`);
    if (tier === "easy") {
      // A brick dragged too far stops at the next brick (or the edge).
      const k = p.solution[0][0], car = p.cars[k];
      const free = await ev(`(() => { const p = window.__openPuzzle, n = p.n, occ = new Set(); p.cars.forEach((c, j) => { if (j !== ${k}) Puzzles.carCells(c, p.start[j], n).forEach((x) => occ.add(x)); });
        const c = p.cars[${k}], at = (q) => (c.h ? c.r * n + q : q * n + c.c); let hi = p.start[${k}]; while (hi + c.len < n && !occ.has(at(hi + c.len))) hi++; let lo = p.start[${k}]; while (lo > 0 && !occ.has(at(lo - 1))) lo--; return [lo, hi]; })()`);
      const dir = p.solution[0][1] > p.start[k] ? 1 : -1;
      await ev(`(() => { ${DRAG} drag(${k}, ${dir * 9}); })()`);
      const tf = await ev(`document.querySelector('.car[data-k="${k}"]').style.transform`);
      const nums = tf.match(/-?[\d.]+/g).map(Number);
      check((car.h ? nums[0] : nums[1]) === (dir > 0 ? free[1] : free[0]) * 60 && await ev("document.querySelector('.hud .h-left').textContent") === `Moves left: ${lim - 1}`,
        `cars: a brick dragged too far stops at the next brick or the edge (${tf})`);
      await click('[data-act="undo"]');
      check(await ev(`document.querySelector('.car[data-k="${k}"]').style.transform`) !== tf, "cars: Undo puts the brick back");
      check(lim === p.fewest + 15 && await ev("document.querySelector('.hud .h-left').textContent") === `Moves left: ${lim}` && !(await ev("!!document.querySelector('[data-act=\"reset\"]')")),
        "cars Easy: a move limit too (fewest + 15); Undo gives the move back; no Reset");
    }
    await ev(`(() => { ${DRAG} const p = window.__openPuzzle; const pos = p.start.slice(); p.solution.forEach(([i, q]) => { drag(i, q - pos[i]); pos[i] = q; }); })()`);
    const ok = await waitFor("!!document.querySelector('.result')", 5000);
    check(ok && await ev("document.querySelector('.car.red')?.classList.contains('out') ?? true"), `cars ${tier}: dragging the fewest moves frees the red brick and shows "Solved!"`);
    if (ok && tier === "hell") await shot("solved-cars");
    return;
  }
  await ev(`(() => {
    const p = Puzzles.makePuzzle(${JSON.stringify(kind)}, ${JSON.stringify(tier)}, Core.makeRng(${JSON.stringify(seed)}));
    const q = (s) => document.querySelector(s);
    if (p.kind === 'grid') {
      p.cells.forEach((v, i) => { if (v) return; q('.cell[data-i="' + i + '"]').click(); q('.key[data-v="' + p.solution[i] + '"]').click(); });
    } else if (p.kind === 'light') {
      p.mirrorCells.forEach((c, k) => { if (p.start[k] !== p.solution[k]) q('[data-m="' + c + '"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    } else {
      if (document.querySelectorAll('.clues li').length !== Puzzles.clueGroups(p).length) throw new Error('clue lines do not match clueGroups');
      p.solution.forEach((row, f) => row.forEach((x, person) => { q('.lpick[data-f="' + f + '"][data-p="' + person + '"]').click(); q('.chip[data-x="' + x + '"]').click(); }));
    }
  })()`);
  const ok = await waitFor("!!document.querySelector('.result')", 5000);
  check(ok, `${kind} ${tier}: solving it shows "Solved!"`);
  if (ok && tier === "hell") await shot(`solved-${kind}`);
}

try {
  let version;
  for (let i = 0; i < 40 && !version; i++) {
    await sleep(250);
    // Port 0 = Edge picks a free port and writes it to DevToolsActivePort, so a stale Edge
    // left over from an interrupted run can never answer instead of this one.
    const portFile = join(profile, "DevToolsActivePort");
    if (!existsSync(portFile)) continue;
    const port = readFileSync(portFile, "utf8").trim().split(/\s+/)[0];
    version = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json()).catch(() => null);
  }
  cdp = new Cdp(version.webSocketDebuggerUrl);
  await cdp.ready;
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  ({ sessionId: sid } = await cdp.send("Target.attachToTarget", { targetId, flatten: true }));
  await cdp.send("Runtime.enable", {}, sid);
  await cdp.send("Page.enable", {}, sid);
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sid);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true }, sid);
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: SPEED_HOOK }, sid);
  await cdp.send("Page.navigate", { url: `http://127.0.0.1:${HTTP_PORT}/` }, sid);
  await waitFor("!!document.querySelector('#view h1')");
  // PROBE=file.js runs only that script (an async function body given ev, click, shot, sleep, waitFor, check).
  if (process.env.PROBE) {
    const AsyncFunction = (async () => {}).constructor;
    await new AsyncFunction("ev", "click", "shot", "sleep", "waitFor", "check", readFileSync(process.env.PROBE, "utf8"))(ev, click, shot, sleep, waitFor, check);
    throw PROBE_DONE;
  }
  await shot("tab-today");

  for (const t of ["play", "progress", "settings"]) {
    await click(`[data-tab="${t}"]`);
    await sleep(200);
    await shot(`tab-${t}`);
  }
  await click('[data-tab="today"]');

  // The daily workout: five games in a row.
  const daily = await ev("Core.dailyGames(Core.dateKey())");
  await click('[data-act="workout"]');
  for (let k = 0; k < daily.length; k++) {
    await waitFor("!!document.querySelector('[data-go]')");
    if (k === 0) await shot("intro");
    await playGame(daily[k]);
    // After the 5th game, close with ✕ instead of "See today's results": the day must still count.
    await click(k < daily.length - 1 ? "[data-next]" : ".quit");
  }
  check(await ev("Core.streak(Object.keys(S.workouts), Core.dateKey())") === 1, "streak is 1 even when closing after game 5");
  check(await ev("document.querySelector('[data-act=workout]').textContent.startsWith('Done')"), "Today shows the workout as done");
  await click('[data-act="workout"]');
  check(await waitFor("document.querySelector('.result h1')?.textContent === 'Workout done!'"), "the done button opens today's summary");
  await shot("workout-done");
  await click("[data-close]");

  // Next level: in Play, a real level-up (13 maths answers typed correctly) turns Done (on the
  // right) into "Next level", and it starts the new level straight away.
  await click('[data-tab="play"]');
  await click('[data-free="maths"]');
  await waitFor("!!document.querySelector('[data-go]')");
  const mathsLevel = await ev("Core.levelOf(S, 'maths')");
  await click("[data-go]");
  for (let k = 0; k < 13; k++) {
    await waitFor("!!document.querySelector('.big') && document.querySelector('.answer').textContent === ''");
    await ev(`(() => { const t = document.querySelector('.big').textContent.replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-');
      const a = String(Function('return (' + t + ')')()); for (const d of a) document.querySelector('.key[data-k="' + d + '"]').click(); })()`);
    await sleep(320);
  }
  await ev("window.__speed = 40");
  await waitFor("!!document.querySelector('.result')", 30000);
  await ev("window.__speed = 1");
  check(await ev(`(() => { const b = [...document.querySelectorAll('.result .col-btns .btn')]; return b.map((x) => x.textContent).join('|') === 'Next level (${mathsLevel + 1})|Play again|Done'
      && b.slice(1).every((x, k) => Math.round(x.getBoundingClientRect().top - b[k].getBoundingClientRect().bottom) === 26); })()`),
    "level-up result, one per line half a button apart: Next level, Play again, Done");
  await shot("next-level");
  await click("[data-nextlvl]");
  check(await waitFor(`document.querySelector('.hud .h-right')?.textContent === 'Level ${mathsLevel + 1}'`), "Next level starts the new level straight away");
  await click(".quit");

  // The other games, from Play.
  for (const g of (await ev("Core.WORKOUT_ORDER")).filter((g) => !daily.includes(g))) {
    await click('[data-tab="play"]');
    await click(`[data-free="${g}"]`);
    await waitFor("!!document.querySelector('[data-go]')");
    await playGame(g);
    await click(".quit");
  }

  // Play: pick a lower level -> practice, own level unchanged.
  await ev("S.levels.clash = 4; S.results.push({ date: Core.dateKey(), game: 'clash', level: 4, score: 1, accuracy: 0.7, mode: 'free' }); render()");
  await click('[data-tab="play"]');
  await click('[data-free="clash"]');
  await waitFor("!!document.querySelector('.levelpick')");
  check(await ev("document.querySelector('.lv-now').textContent") === "Level 4", "level picker starts at your level");
  await click('[data-lv="-1"]');
  await click('[data-lv="-1"]');
  check(await ev("document.querySelector('.lv-now').textContent") === "Level 2", "− picks an easier level");
  check(await ev("document.querySelector('[data-lv=\"1\"]').disabled") === false && await ev("document.querySelector('.lv-note').textContent.startsWith('Practice')"), "lower level is marked as practice");
  await shot("level-picker");
  await click("[data-go]");
  check(await waitFor("document.querySelector('.hud .h-right')?.textContent === 'Level 2'"), "the game runs at the picked level");
  await ev("window.__speed = 40");
  await waitFor("!!document.querySelector('.result')", 30000);
  await ev("window.__speed = 1");
  check(await ev("S.levels.clash") === 4 && await ev("S.results.at(-1).mode") === "practice", "practice kept level 4 and was saved as practice");
  check(await ev("document.querySelector('.lvl').textContent.includes('your level stays 4')"), "result says the level stays");
  check(await ev("[...document.querySelectorAll('.result .col-btns .btn')].map((b) => b.textContent).join('|')") === "Next level (3)|Play again|Done", "practice at level 2: Next level (3), Play again, Done");
  await click("[data-again]");
  check(await waitFor("document.querySelector('.lv-now')?.textContent === 'Level 2'"), "Play again keeps the picked level");
  await click(".quit");

  // Reflex: Go! from Play. One false start, then tap on every green; no timer switch here.
  await click('[data-tab="play"]');
  check(await ev("!!document.querySelector('[data-reflex=\"go\"]')") && !(await ev("Core.WORKOUT_ORDER.includes('go')")), "Play has a Reflex section with Go! (not in the workout)");
  await click('[data-reflex="go"]');
  await waitFor("!!document.querySelector('.gopad')");
  check(!(await ev("!!document.querySelector('[data-go], .intro')")) && await waitFor("document.querySelector('.gopad b').textContent.startsWith('Wait')", 3000),
    "Go!: opens straight on the game and starts, no start screen or Tap to start");
  await waitFor("!!document.querySelector('.gopad')");
  const padTap = "document.querySelector('.gopad').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))";
  await waitFor("document.querySelector('.gopad').classList.contains('wait') && document.querySelector('.gopad b').textContent.startsWith('Wait')");
  await ev(padTap);  // too soon
  check(await waitFor("document.querySelector('.gopad b').textContent === 'Too soon!'"), "Go!: tapping before green is a false start");
  await ev("window.__speed = 4");
  for (let k = 1; k < 10; k++) {
    await waitFor("document.querySelector('.gopad')?.classList.contains('go')", 20000);
    await sleep(60);  // a human-like moment (x4 page clock = 240 ms); under 100 ms counts as a guess
    await ev(padTap);
    await waitFor("!document.querySelector('.gopad') || !document.querySelector('.gopad').classList.contains('go')", 5000);
  }
  check(await waitFor("!!document.querySelector('.result')", 20000), "Go!: 10 tries end on the result screen");
  await ev("window.__speed = 1");
  const goRes = await ev("S.results.at(-1)");
  check(goRes.game === "go" && goRes.mode === "free" && goRes.score > 0 && await ev("document.querySelector('.result .score').textContent") === goRes.score + " ms"
    && await ev("document.querySelector('.result').textContent.includes('1 false start')") && await ev("S.best.go") === goRes.score,
    `Go!: result is the middle time in ms (${goRes.score} ms), with the false start, saved as best`);
  check(goRes.score >= 100, "Go!: no time under 100 ms (that would be a guess)");
  check(await ev("[...document.querySelectorAll('.result .col-btns .btn')].map((b) => b.textContent).join('|')").then((t) => /^(Play again|Next level \(\d+\))\|Done$/.test(t)), "Go!: Play again (or Next level), Done");
  await shot("reflex-go-result");
  await click("[data-close]");
  // Jump: a robot jumps each lane at the right moment (both lanes, real pointer events), then
  // stops, so a block ends the round.
  await click('[data-tab="play"]');
  await click('[data-reflex="jump"]');
  await waitFor("!!document.querySelector('.jumpcv')");
  await shot("reflex-jump-ready");
  await ev(`(() => { const cv = document.querySelector('.jumpcv'), r = cv.getBoundingClientRect();
    window.__jumps = 0; window.__bot = true;
    const tap = (lane) => cv.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height * (lane ? 0.75 : 0.25) }));
    window.__jumpWatch = (st) => { if (!window.__bot) return; st.lanes.forEach((ln, i) => {
      if (ln.air >= 0) return;
      const b = ln.blocks.find((b) => b.x + b.w > st.RX); if (!b) return;
      const mid = ((b.x + 4 - (st.RX + st.RUN)) + (b.x + b.w - 4 - st.RX)) / 2 / st.speed;
      if (mid <= 0.3) { tap(i); window.__jumps++; } }); }; })()`);
  await ev("window.__speed = 2");
  check(await waitFor("Number(document.querySelector('.hud .h-left').textContent.split(': ')[1]) >= 12", 60000), "Jump: the runners clear blocks in both lanes");
  await shot("reflex-jump-run");
  await ev("window.__bot = false");
  check(await waitFor("!!document.querySelector('.result')", 30000), "Jump: a hit ends the round");
  await ev("window.__speed = 1; window.__jumpWatch = null");
  const jr = await ev("S.results.at(-1)");
  check(jr.game === "jump" && jr.score >= 12 && await ev("document.querySelector('.result .score').textContent") === String(jr.score) && await ev("S.best.jump") === jr.score,
    `Jump: score is blocks cleared (${jr.score}), saved as best`);
  await shot("reflex-jump-result");
  await click("[data-close]");

  // Crossing: a robot holds each car coming down while a car going across is near the crossing,
  // and lets it go once it's clear (real taps on the cars). Then it stops, and a crash ends it.
  await click('[data-tab="play"]');
  await click('[data-reflex="crossing"]');
  await waitFor("!!document.querySelector('.reflexcv')");
  // A tap on the road (its far end, away from the car) holds the car on that road; again lets it go.
  await ev("window.__crossWatch = (st) => (window.__cst = st)");
  await waitFor("window.__cst?.lanes[0].cars.some((c) => c.u > 5 && c.u < window.__cst.lanes[0].stop - 60)", 8000);
  const roadTap = `(() => { const cv = document.querySelector('.reflexcv'), b = cv.getBoundingClientRect(), st = window.__cst;
    cv.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: b.left + st.box.x - 4, clientY: b.top + st.box.y + st.box.s * 0.75 })); })()`;
  await ev(roadTap);
  check(await waitFor("window.__cst.lanes[0].cars.some((c) => c.held)", 2000), "Crossing: tapping the road (not the car) holds the car on it");
  await ev(roadTap);
  check(await waitFor("!window.__cst.lanes[0].cars.some((c) => c.held)", 2000), "Crossing: tapping the road again lets it go");
  await ev(`(() => { const cv = document.querySelector('.reflexcv'); window.__bot = true;
    const tapAt = (x, y) => { const b = cv.getBoundingClientRect(); cv.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: b.left + x, clientY: b.top + y })); };
    window.__crossWatch = (st) => { if (!window.__bot) return;
      const D = st.speed * 1.6, box = st.box;
      const busy = st.lanes.filter((ln) => ln.id === 'E' || ln.id === 'W').some((ln) => ln.cars.some((c) => {
        const r = c.r; if (ln.id === 'E') return r.x <= box.x + box.s && box.x - (r.x + r.w) < D;
        return r.x + r.w >= box.x && r.x - (box.x + box.s) < D; }));
      for (const ln of st.lanes.filter((ln) => ln.id === 'S' || ln.id === 'N')) for (const c of ln.cars) {
        if (c.u > ln.stop - 1 && !c.held) continue;
        if (!c.held && busy && c.u > ln.stop - 140) tapAt(c.r.x + c.r.w / 2, c.r.y + c.r.h / 2);
        else if (c.held && !busy) tapAt(c.r.x + c.r.w / 2, c.r.y + c.r.h / 2);
      } }; })()`);
  await ev("window.__speed = 2");
  const crossOk = await waitFor("Number(document.querySelector('.hud .h-left')?.textContent.split(': ')[1]) >= 8", 90000);
  await shot("reflex-crossing-run");
  check(crossOk, "Crossing: cars get through, held at the stop line while the crossing is busy");
  await ev("window.__bot = false");
  check(await waitFor("!!document.querySelector('.result')", 90000), "Crossing: a crash ends the round");
  await ev("window.__speed = 1; window.__crossWatch = null");
  const cr = await ev("S.results.at(-1)");
  check(cr.game === "crossing" && cr.score >= 8 && await ev("document.querySelector('.result .score').textContent") === String(cr.score)
    && await ev("document.querySelector('.result p.muted').textContent") === "Cars through", `Crossing: score is cars through (${cr.score})`);
  await shot("reflex-crossing-result");
  await click("[data-close]");

  // Dodge: a robot steps to the nearest cell outside every warned line (real swipes), then
  // stands still until a bolt hits.
  await click('[data-tab="play"]');
  await click('[data-reflex="dodge"]');
  await waitFor("!!document.querySelector('.reflexcv.square')");
  const dodgeBot = `(() => { const cv = document.querySelector('.reflexcv'); window.__bot = true;
    const swipe = (dx, dy) => { const b = cv.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
      cv.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
      cv.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x + dx * 40, clientY: y + dy * 40 })); };
    window.__dodgeWatch = (st) => { if (!window.__bot) return;
      const bad = (r, c) => st.lines.some((l) => (l.axis === 'row' ? l.k === r : l.k === c));
      if (!bad(st.you.r, st.you.c)) return;
      let best = null;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (!bad(r, c)) { const d = Math.abs(r - st.you.r) + Math.abs(c - st.you.c); if (!best || d < best.d) best = { r, c, d }; }
      if (!best) return;
      if (best.r !== st.you.r) swipe(0, Math.sign(best.r - st.you.r)); else swipe(Math.sign(best.c - st.you.c), 0); }; })()`;
  await ev(dodgeBot);
  await ev("window.__speed = 2");
  const dodgeOk = await waitFor("parseInt(document.querySelector('.hud .h-left')?.textContent) >= 12", 60000);
  await shot("reflex-dodge-run");
  check(dodgeOk, "Dodge: stepping out of warned lines survives the bolts");
  check(/^\d:\d\d left$/.test(await ev("document.querySelector('.hud .h-right').textContent")) && parseFloat(await ev("document.querySelector('.timebar i').style.width")) < 100,
    "Dodge: a puzzle-style countdown (m:ss left and a shrinking bar)");
  await ev("window.__bot = false");
  check(await waitFor("!!document.querySelector('.result')", 90000), "Dodge: a bolt hit (or the countdown) ends the round");
  await ev("window.__speed = 1; window.__dodgeWatch = null");
  const dr = await ev("S.results.at(-1)");
  check(dr.game === "dodge" && dr.score >= 12 && await ev("document.querySelector('.result .score').textContent") === dr.score + " s", `Dodge: score is seconds survived (${dr.score} s)`);
  await shot("reflex-dodge-result");
  // Play again with the robot dodging all the way: the countdown runs out and that's a level-up round.
  await click("[data-again]");
  await waitFor("!!document.querySelector('.reflexcv.square')");
  const dLimit = await ev("Reflex.dodgeParams(Core.levelOf(S, 'dodge')).target");
  await ev(dodgeBot);
  await ev("window.__speed = 3");
  check(await waitFor("!!document.querySelector('.result')", 120000), "Dodge: the round ends when the countdown runs out");
  await ev("window.__speed = 1; window.__dodgeWatch = null; window.__bot = false");
  const dr2 = await ev("S.results.at(-1)");
  check(dr2.score === dLimit && dr2.accuracy === 1, `Dodge: lasting the whole countdown scores ${dLimit} s, 100% (got ${dr2.score} s)`);
  await shot("reflex-dodge-survived");
  await click("[data-close]");

  // The daily reflex card on Today: played from there, it's ticked for today.
  await click('[data-tab="today"]');
  check(!(await ev("!!document.querySelector('[data-dreflex=\"go\"] .check')")), "Today: Daily reflex card, Go! not ticked yet (Play doesn't count)");
  await click('[data-dreflex="go"]');
  await waitFor("!!document.querySelector('.gopad')");
  await ev("window.__speed = 4");
  for (let k = 0; k < 10; k++) {
    await waitFor("document.querySelector('.gopad')?.classList.contains('go')", 20000);
    await sleep(60);  // a human-like moment (x4 page clock = 240 ms); under 100 ms counts as a guess
    await ev(padTap);
    await waitFor("!document.querySelector('.gopad') || !document.querySelector('.gopad').classList.contains('go')", 5000);
  }
  await waitFor("!!document.querySelector('.result')", 20000);
  await ev("window.__speed = 1");
  check(await ev("S.results.at(-1).mode") === "reflex", "daily reflex: saved as a daily reflex game");
  await click("[data-close]");
  check(await ev("!!document.querySelector('[data-dreflex=\"go\"] .check')"), "Today: Go! ticked on the Daily reflex card");
  await shot("today-reflex");

  // Timer style "Each question": picked on the intro, each question has its own countdown,
  // the game ends after a set number, and unanswered ones count as out of time.
  await click('[data-tab="play"]');
  await click('[data-free="pattern"]');
  await waitFor("!!document.querySelector('.timerpick')");
  check(await ev("document.querySelector('[data-ts=\"round\"]').getAttribute('aria-pressed')") === "true", "timer style starts as Whole round");
  await click('[data-ts="question"]');
  check(await ev("document.querySelector('.tdesc').textContent") === "10 questions, 12 seconds each" && await ev("localStorage.getItem('dbw-timer')") === "question",
    "picking Each question updates the intro and is remembered");
  await shot("timer-style");
  await click("[data-go]");
  check(await waitFor("document.querySelector('.hud .h-left')?.textContent === 'Question 1 of 10'"), "each-question game counts its questions");
  await sleep(1500);
  const w = await ev("parseFloat(document.querySelector('.timebar i').style.width)");
  check(w > 70 && w < 95, `the bar is the question's own countdown (${Math.round(w)}% left after 1.5 of 12 s)`);
  await ev("window.__speed = 40");
  check(await waitFor("document.querySelector('.hud .h-left')?.textContent === 'Question 2 of 10'", 5000), "running out of time moves to the next question");
  check(await waitFor("!!document.querySelector('.result')", 30000), "each-question game ends after its 10 questions");
  await ev("window.__speed = 1");
  check(await ev("S.results.at(-1).accuracy") === 0 && await ev("document.querySelector('.result').textContent.includes('10 out of time')"), "unanswered questions count as out of time");
  await click(".quit");
  // Memory grid in the same style: a countdown for each answer.
  await click('[data-tab="play"]');
  await click('[data-free="grid"]');
  await waitFor("!!document.querySelector('[data-go]')");
  check(await ev("document.querySelector('.tdesc').textContent") === "a countdown for each answer", "memory grid explains its each-answer timer");
  await click("[data-go]");
  await ev("window.__speed = 40");
  check(await waitFor("!!document.querySelector('.result')", 30000) && await ev("document.querySelector('.result').textContent.includes('6 out of time')"), "memory grid: answers left too long run out of time");
  await ev("window.__speed = 1");
  await click(".quit");
  // Back to Whole round from Settings.
  await click('[data-tab="settings"]');
  check(await ev("document.querySelector('.setting .note').textContent.startsWith('Every question has its own countdown')"), "Settings explains only Each question while it's picked");
  await click('[data-ts="round"]');
  check(await ev("document.querySelector('.setting .note').textContent.startsWith('One countdown for the whole game')") && !(await ev("document.querySelector('.setting .note').textContent.includes('Every question')")), "Settings explains only Whole round after switching");
  check(await ev("localStorage.getItem('dbw-timer')") === "round" && await ev("document.querySelector('[data-ts=\"round\"]').getAttribute('aria-pressed')") === "true", "Settings switches the timer style back");
  await shot("settings-timer");

  // Puzzles count down: letting the clock run out shows Time's up, Done | Try again, and doesn't count as solved.
  await click('[data-tab="play"]');
  await click('[data-freep="pipes"]');
  await click('[data-t="easy"]');
  await waitFor("!!document.querySelector('.pipesvg')");
  check(await ev("document.querySelector('.hud .h-right').textContent") === "2:00 left", "puzzle shows its countdown (Pipe link Easy: 2:00)");
  await ev("window.__speed = 40");
  check(await waitFor("document.querySelector('.result h1')?.textContent === \"Time's up\"", 15000), "a puzzle that runs out of time shows Time's up");
  await ev("window.__speed = 1");
  check(!(await ev("S.puzzles['solved|pipes|easy']")), "Time's up: not counted as solved");
  check(await ev("[...document.querySelectorAll('.result .col-btns .btn')].map((b) => b.textContent).join('|')") === "Try again|Show|Done", "Time's up buttons, one per line: Try again, Show, Done");
  await shot("puzzle-timeup");
  // Show: the answer, then the player's board as it was when time ran out; no clock, no taps.
  await click("[data-show]");
  check(await waitFor("document.querySelectorAll('.showpart .hud .h-right').length === 2")
    && await ev("[...document.querySelectorAll('.showpart .hud .h-right')].map((e) => e.textContent).join('|')") === "Answer|Your board"
    && !(await ev("!!document.querySelector('.showpart .timebar')")), "Show: the answer, then your board, with no clock");
  check(await ev("document.querySelector('[data-part=\"answer\"] .play').textContent.includes('16 of 16 joined')"), "Show: the answer has every pipe joined");
  check(await ev("document.querySelector('[data-part=\"mine\"] .play').textContent.includes('of 16 joined')"), `Show: your board is the one left when time ran out`);
  await ev(`(() => { ${TAP} const t = document.querySelector('[data-part="mine"] [data-c="0"] .pbg'); for (const k of ['pointerdown', 'pointerup']) t.dispatchEvent(new PointerEvent(k, { bubbles: true })); })()`);
  check(await ev("document.querySelector('[data-part=\"mine\"] .h-left').textContent") === "Moves: 0", "Show: taps don't change the boards");
  check(await ev("[...document.querySelectorAll('#stage .col-btns .btn')].map((b) => b.textContent).join('|')") === "Try again|Done", "Show buttons, one per line: Try again, Done");
  await shot("puzzle-show");
  await click("[data-again]");
  check(await waitFor("!!document.querySelector('.pipesvg')") && await ev("document.querySelector('.hud .h-right').textContent") === "2:00 left", "Try again opens the puzzle again, with its clock");
  await click(".quit");

  // Car escape's Show plays the fewest moves, one after another, and the red brick drives out.
  await click('[data-tab="play"]');
  await click('[data-freep="cars"]');
  await click('[data-t="easy"]');
  await waitFor("!!document.querySelector('.carsvg')");
  await ev(`(() => { ${DRAG} drag(window.__openPuzzle.solution[0][0], window.__openPuzzle.solution[0][1] - window.__openPuzzle.start[window.__openPuzzle.solution[0][0]]); })()`);
  await ev("window.__speed = 40");
  await waitFor("document.querySelector('.result h1')?.textContent === \"Time's up\"", 15000);
  await ev("window.__speed = 1");
  await click("[data-show]");
  const fewest = await ev("window.__openPuzzle.solution.length");
  check(await waitFor(`document.querySelector('[data-part="answer"] .h-left')?.textContent === 'Move ${fewest} of ${fewest}'`, 15000)
    && await waitFor("document.querySelector('[data-part=\"answer\"] .car.red').classList.contains('out')", 3000), "cars Show: the answer plays the fewest moves and the red brick drives out");
  check(await ev("document.querySelector('[data-part=\"mine\"] .h-left').textContent") === "Moves: 0"
    && await ev("document.querySelector('[data-part=\"mine\"] .carinfo').textContent.startsWith('Fewest')"), "cars Show: your board is shown as it was");
  await shot("cars-show");
  await click("[data-close]");

  // Move limit (Medium and up): moves left count down; running out ends it like time-out.
  await click('[data-tab="play"]');
  await click('[data-freep="cars"]');
  check(await ev("document.querySelector('[data-carlimit]').checked"), "cars: Move limit tick box, on by default");
  await click('[data-t="medium"]');
  await waitFor("!!document.querySelector('.carsvg')");
  const lim = await ev("window.__openPuzzle.limit");
  check(lim === await ev("window.__openPuzzle.solution.length + 12") && await ev("document.querySelector('.hud .h-left').textContent") === `Moves left: ${lim}`
    && !(await ev("!!document.querySelector('[data-act=\"reset\"]')")), `cars Medium: ${lim} moves allowed (fewest + 12), no Reset`);
  // Wiggle a brick that can move until the moves run out.
  await ev(`(() => { ${DRAG} const p = window.__openPuzzle; const [i, q] = p.solution[0]; const d = q - p.start[i];
    for (let k = 0; k < ${lim}; k++) drag(i, k % 2 ? -d : d); })()`);
  check(await waitFor("document.querySelector('.result h1')?.textContent === 'Out of moves'", 5000)
    && await ev("[...document.querySelectorAll('.result .col-btns .btn')].map((b) => b.textContent).join('|')") === "Try again|Show|Done"
    && !(await ev("S.puzzles['solved|cars|medium']")), "cars: running out of moves ends it (Try again, Show, Done), not solved");
  await shot("cars-outofmoves");
  await click("[data-close]");
  await click('[data-tab="play"]');
  await click('[data-freep="cars"]');
  await click("[data-carlimit]");
  check(await ev("localStorage.getItem('dbw-carlimit')") === "off", "cars: unticking Move limit is remembered");
  await click('[data-t="medium"]');
  await waitFor("!!document.querySelector('.carsvg')");
  check(await ev("document.querySelector('.hud .h-left').textContent") === "Moves: 0" && await ev("!!document.querySelector('[data-act=\"reset\"]')"), "cars: with the limit off, moves just count up and Reset is back");
  await click(".quit");
  await click('[data-tab="settings"]');
  check(await ev("document.querySelector('[data-carlimit]').checked") === false, "Settings shows the same Move limit tick box");
  await click("[data-carlimit]");
  check(await ev("localStorage.getItem('dbw-carlimit')") === "on", "Settings turns the move limit back on");
  await shot("settings-carlimit");

  // Hints: 9 a day, shared by every puzzle. One hint puts one right piece in place.
  let hintsLeft = 9;
  const HINTED = { grid: ".cell.hinted", light: ".lightsvg .hinted", logic: ".lpick.hinted", pipes: ".ptile.hinted", cars: ".car.hinted" };
  for (const kind of ["grid", "light", "logic", "pipes", "cars"]) {
    await click('[data-tab="play"]');
    await click(`[data-freep="${kind}"]`);
    await click('[data-t="easy"]');
    await waitFor("!!document.querySelector('[data-hint]')");
    check(await ev("document.querySelector('[data-hint]').textContent") === `💡 Hint (${hintsLeft} left today)`, `${kind}: Hint button shows the day's ${hintsLeft} hints left`);
    await click("[data-hint]");
    hintsLeft--;
    check(await ev(`document.querySelectorAll('${HINTED[kind]}').length`) === 1 && await ev("document.querySelector('[data-hint]').textContent") === `💡 Hint (${hintsLeft} left today)`,
      `${kind}: a hint fills one piece and counts down`);
    if (kind === "pipes") {
      const i = await ev("Number(document.querySelector('.ptile.hinted').dataset.c)");
      await ev(`(() => { ${TAP} tap(${i}); })()`);
      check(await ev("document.querySelector('.hud .h-left').textContent") === "Moves: 0", "pipes: a hinted tile can't be turned");
    }
    if (kind === "light") {
      await ev("window.__layer = document.querySelector('.beamarrows')");
    }
    if (kind === "grid") {
      check(await ev("(() => { const k = [...document.querySelectorAll('.numpad .key')].at(-1).getBoundingClientRect(), h = document.querySelector('[data-hint]').getBoundingClientRect(); return h.top - k.bottom >= 66; })()"),
        "grid: Hint sits one keypad row below the keypad");
      await click("[data-hint]");
      await click("[data-hint]");
      hintsLeft -= 2;
      const bestBefore = await ev("S.puzzles['best|grid|easy'] ?? null");
      await ev(`(() => { const p = window.__openPuzzle, q = (s) => document.querySelector(s);
        p.solution.forEach((v, i) => { const c = q('.cell[data-i="' + i + '"]'); if (c.classList.contains('given') || c.textContent == v) return; c.click(); q('.key[data-v="' + v + '"]').click(); }); })()`);
      check(await waitFor("!!document.querySelector('.result')") && await ev("document.querySelector('.result').textContent.includes('Solved with 3 hints')")
        && await ev("S.puzzles['best|grid|easy'] ?? null") === bestBefore, "grid: solving after hints says so and doesn't set a fastest time");
      check(await ev("[...document.querySelectorAll('.result .col-btns .btn')].map((b) => b.textContent).join('|')") === "Next level (Medium)|Another one|Done"
        && await ev("getComputedStyle(document.querySelector('.result .col-btns')).flexDirection") === "column"
        && await ev("(() => { const b = [...document.querySelectorAll('.result .col-btns .btn')].map((x) => x.getBoundingClientRect()); return Math.round(b[1].top - b[0].bottom) === Math.round(b[0].height / 2); })()"),
        "free puzzle solved: Next level, Another one, Done, one per line, half a button apart");
      await shot("solved-with-hints");
      await click("[data-close]");
      continue;
    }
    await shot(`hint-${kind}`);
    await click(".quit");
    if (kind === "light") {
      const a = await ev("window.__layer.dataset.t");
      await sleep(400);
      check(await ev("window.__layer.dataset.t") === a, "light: closing the puzzle stops the arrows");
    }
  }
  // The last of the day's hints: then none, in any puzzle, until tomorrow.
  await click('[data-tab="play"]');
  await click('[data-freep="pipes"]');
  await click('[data-t="medium"]');
  await waitFor("!!document.querySelector('[data-hint]')");
  for (let k = hintsLeft; k > 0; k--) await click("[data-hint]");
  check(await ev("document.querySelector('[data-hint]').disabled") && await ev("document.querySelector('[data-hint]').textContent") === "No hints left today"
    && await ev("S.puzzles['hints|' + Core.dateKey()]") === 9, "all 9 of the day's hints used: the button is used up");
  await click(".quit");
  await click('[data-tab="play"]');
  await click('[data-freep="logic"]');
  await click('[data-t="easy"]');
  await waitFor("!!document.querySelector('[data-hint]')");
  check(await ev("document.querySelector('[data-hint]').disabled"), "no hints in another puzzle either: they don't refill today");
  check(await ev("Core.hintsLeft(S, Core.addDays(Core.dateKey(), 1))") === 9, "tomorrow has 9 again");
  await click(".quit");

  // At the top level, Today shows the daily workout's random level for that game.
  await click('[data-tab="today"]');
  const topGame = await ev("Core.dailyGames(Core.dateKey())[0]");
  const ownLevel = await ev(`S.levels['${topGame}'] || 1`);
  await ev(`S.levels['${topGame}'] = 10`);
  await click('[data-tab="play"]'); await click('[data-tab="today"]');
  const rl = await ev(`Core.workoutLevel(S, '${topGame}', Core.dateKey())`);
  check(rl.random && await ev("document.querySelector('.glevel').textContent") === `Level ${rl.level}random`, `top level: Today shows ${topGame}'s random level for the day (${rl.level})`);
  await shot("today-random-level");
  await ev(`S.levels['${topGame}'] = ${ownLevel}`);

  // Every daily puzzle, every tier. Hell is hidden until that puzzle's Hard is solved.
  await click('[data-tab="today"]');
  check(await ev("document.querySelectorAll('[data-tier=\"hell\"]').length") === 0, "no Hell buttons before any Hard is solved");
  await shot("today-before");
  // A Hard solved on another day opens Hell in Play, but not on Today: today's Hard comes first.
  await ev("S.puzzles['solved|pipes|hard'] = 1");
  await click('[data-tab="play"]'); await click('[data-tab="today"]');
  check(await ev("!document.querySelector('[data-daily=\"pipes\"][data-tier=\"hell\"]')"), "an earlier Hard solve doesn't open today's Hell");
  await ev("delete S.puzzles['solved|pipes|hard']");
  for (const kind of ["grid", "light", "logic", "pipes", "cars"]) {
    for (const tier of ["easy", "medium", "hard", "hell"]) {
      if (tier === "hell") check(await ev(`!!document.querySelector('[data-daily="${kind}"][data-tier="hell"]')`), `${kind}: Hell appears on Today after Hard`);
      await click(`[data-daily="${kind}"][data-tier="${tier}"]`);
      await solvePuzzle(kind, tier);
      if (tier === "hard") check(await ev(`document.querySelector('.hellnote')?.textContent.includes("Today's Hell is now open")`), `${kind}: solving today's Hard says today's Hell is open`);
      const NEXT = { easy: "Medium", medium: "Hard", hard: "Hell", hell: null }[tier];
      check(await ev("[...document.querySelectorAll('.result .col-btns .btn')].map((b) => b.textContent).join('|')") === (NEXT ? `Next level (${NEXT})|Done` : "Done"),
        `${kind} ${tier}: daily result buttons, one per line: ${NEXT ? `Next level (${NEXT}), ` : ""}Done`);
      if (kind === "grid" && tier === "easy") {
        await click("[data-nexttier]");
        check(await waitFor("document.querySelector('#stage .title')?.textContent === 'Number grid · Medium · today' && !!document.querySelector('.board')"), "Next level opens today's Medium");
        await click(".quit");
        continue;
      }
      await click("[data-close]");
    }
  }
  check(await ev("document.querySelectorAll('.tier.done').length") === 20, "all 20 daily puzzle buttons show a time");
  check(await ev("document.documentElement.scrollWidth") <= 390, "Today fits the phone width with all four tiers showing");
  await shot("today-after");

  // A free-play puzzle (new every time, so solved from the puzzle the app has open, with real taps):
  // its "Solved!" screen has Done on the left and "Another one" on the right.
  await click('[data-tab="play"]');
  await click('[data-freep="light"]');
  await click('[data-t="easy"]');
  await waitFor("!!document.querySelector('.lightsvg')");
  await ev(`(() => { const p = window.__openPuzzle;
    p.mirrorCells.forEach((c, k) => { if (p.start[k] !== p.solution[k]) document.querySelector('[data-m="' + c + '"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); }); })()`);
  check(await waitFor("!!document.querySelector('.result')"), "free-play light path can be solved");
  const freeBtns = await ev("[...document.querySelectorAll('.result .col-btns .btn')].map((b) => b.textContent).join('|')");
  check(/^Next level \((Medium|Hard|Hell)\)\|Another one\|Done$/.test(freeBtns) || freeBtns === "Another one|Done",
    "free puzzle result: Next level (when there is one), Another one, Done");
  await shot("free-puzzle-solved");
  await click("[data-again]");
  check(await waitFor("!!document.querySelector('.lightsvg')"), "Another one opens a new puzzle");
  await click(".quit");
  await click('[data-tab="today"]');
  await click('[data-tab="progress"]');
  await sleep(200);
  await shot("progress-after");

  // Activity calendar: the year grid opens on its newest weeks, today is the darkest shade
  // (workout + puzzles), a tap opens the day, and Month shows a calendar with ✓ on today.
  await ev("localStorage.removeItem('dbw-cal'); calView = 'grid'; render()");
  check(await ev("document.querySelectorAll('.ygrid i').length") === 53 * 7, "year grid: 53 weeks of squares");
  check(await ev("(() => { const g = document.querySelector('.gscroll'); return g.scrollLeft > 0 && g.scrollLeft + g.clientWidth >= g.scrollWidth - 2; })()"), "year grid opens on the newest weeks");
  check(await ev("document.querySelector('.ygrid i.today').classList.contains('l4')"), "today's square is the darkest (workout + puzzles)");
  await shot("progress-grid");
  await click(".ygrid i.today");
  check(await waitFor("!!document.querySelector('.dayview')") && await ev("document.querySelectorAll('.dayview .sumlist')[1].children.length") === 20
    && await ev("document.querySelector('.dayview').textContent.includes('Daily workout finished')"), "tapping today opens the day: workout finished, 20 daily puzzles");
  await shot("progress-day");
  await click("[data-close]");
  await click('[data-calv="month"]');
  check(await ev("localStorage.getItem('dbw-cal')") === "month" && await ev("document.querySelector('.mc.today em')?.textContent") === "✓", "Month view: today has a ✓, and the choice is remembered");
  check(await ev("document.querySelector('[data-calm=\"1\"]').disabled"), "can't go past this month");
  await shot("progress-month");
  const shownMonth = await ev("document.querySelector('.monthbar strong').textContent");
  await click('[data-calm="-1"]');
  check(await ev("document.querySelector('.monthbar strong').textContent") !== shownMonth, "‹ shows the month before");
  await click('[data-calm="1"]');
  check(await ev("[...document.querySelectorAll('.ptable')].every((t) => t.tBodies[0].rows.length === 4 && t.tBodies[0].rows[0].cells.length === 3)")
    && await ev("document.querySelectorAll('.ptable').length") === 5, "Puzzles solved: a table (Easy to Hell × Solved, Fastest) for each puzzle");
  await ev("document.querySelector('.ptable').scrollIntoView()");
  await shot("progress-ptable");

  // Saved data survives a reload.
  const before = await ev("JSON.stringify(S)");
  await cdp.send("Page.reload", {}, sid);
  await waitFor("!!document.querySelector('#view h1')");
  check(await ev("JSON.stringify(S)") === before, "progress survives a reload");
  // Save a backup: the file handed to the share sheet holds all the progress there is.
  await click('[data-tab="settings"]');
  await ev(`(() => { window.__shared = null; navigator.canShare = () => true;
    navigator.share = async ({ files }) => { window.__shared = await files[0].text(); }; })()`);
  await click('[data-act="backup"]');
  await waitFor("!!window.__shared");
  const backup = await ev(`(() => { const b = JSON.parse(window.__shared); return { app: b.app, same: JSON.stringify(b.state) === JSON.stringify(S),
    results: b.state.results.length, levels: Object.keys(b.state.levels).length, workouts: Object.keys(b.state.workouts).length, puzzles: Object.keys(b.state.puzzles).length }; })()`);
  check(backup.app === "daily-brain-workout" && backup.same && backup.results > 10 && backup.levels > 0 && backup.workouts > 0 && backup.puzzles > 20,
    `a saved backup holds all the progress (${backup.results} results, ${backup.levels} levels, ${backup.workouts} workout days, ${backup.puzzles} puzzle records)`);
  check(await waitFor("!!navigator.serviceWorker.controller", 5000), "service worker controls the page (offline ready)");
  check(await ev("caches.match('app.css').then((r) => r.text()).then((t) => t.includes('gap: 26px'))"), "the offline copy has the current app.css");

  const errors = cdp.events.filter((e) => e.sessionId === sid && (e.method === "Runtime.exceptionThrown" || (e.method === "Runtime.consoleAPICalled" && e.params.type === "error")));
  errors.forEach((e) => console.log("   ", JSON.stringify(e.params).slice(0, 300)));
  check(errors.length === 0, "no script errors");
} catch (e) {
  if (e !== PROBE_DONE) check(false, e.stack || e.message);
} finally {
  try { await Promise.race([cdp?.send("Browser.close"), sleep(2000)]); } catch {}
  await sleep(800);
  const name = profile.split(/[\\/]/).pop();
  try {
    execFileSync("powershell", ["-NoProfile", "-Command",
      `Get-CimInstance Win32_Process -Filter "name='msedge.exe'" | Where-Object { $_.CommandLine -like '*${name}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { stdio: "ignore" });
  } catch {}
  server.close();
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
