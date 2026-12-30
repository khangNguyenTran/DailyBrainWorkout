// Screens: Today, Play, Progress, Settings, plus the full-screen stage where games run.
const VERSION = "0.9.2";
const KEY = "dbw-state";
const { esc } = Play;

// --- saved data ----------------------------------------------------------------
function load() {
  try {
    return Core.normalize(JSON.parse(localStorage.getItem(KEY) || "null"));
  } catch {
    return Core.emptyState();
  }
}
let S = load();
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch {
    toast("Couldn't save on this device.");
  }
}

// Timer style for the games: "round" = one countdown for the whole game, "question" = one per question.
// A setting for this phone only, so it lives outside the saved progress.
const TIMER_KEY = "dbw-timer";
let timerStyle = (() => { try { return localStorage.getItem(TIMER_KEY) === "question" ? "question" : "round"; } catch { return "round"; } })();
function setTimerStyle(v) {
  timerStyle = v;
  try { localStorage.setItem(TIMER_KEY, v); } catch { /* the choice just isn't remembered */ }
}
const TIMER_LABEL = { round: "Whole round", question: "Each question" };
const timerSwitch = () => `
  <div class="seg" role="group" aria-label="Timer">
    ${Object.entries(TIMER_LABEL).map(([k, t]) => `<button data-ts="${k}" aria-pressed="${timerStyle === k}">${t}</button>`).join("")}
  </div>`;
function timerText(game) {
  const info = Games.INFO[game];
  if (timerStyle === "question") {
    if (info.each) return `${info.each.count} ${game === "target" ? "puzzles" : "questions"}, ${info.each.seconds} seconds each`;
    return game === "grid" ? "a countdown for each answer" : "a countdown for each letter";
  }
  return info.seconds ? `${info.seconds} seconds` : "a countdown for the whole run";
}

// Car escape's move limit (every difficulty): on unless turned off. Also a setting for this phone.
const CARLIMIT_KEY = "dbw-carlimit";
let carLimit = (() => { try { return localStorage.getItem(CARLIMIT_KEY) !== "off"; } catch { return true; } })();
function setCarLimit(on) {
  carLimit = on;
  try { localStorage.setItem(CARLIMIT_KEY, on ? "on" : "off"); } catch { /* not remembered */ }
}
const carLimitBox = () => `<label class="checkrow"><input type="checkbox" data-carlimit ${carLimit ? "checked" : ""}> Move limit</label>`;
const CARLIMIT_NOTE = "Each board must be solved within a set number of moves: the fewest, plus 15 on Easy, 12 on Medium, 8 on Hard or 3 on Hell. Undo gives the move back.";

const today = () => Core.dateKey();
// Workout games and reflex games share levels, results and best scores.
const gameInfo = (g) => Games.INFO[g] || Reflex.INFO[g];
const scoreText = (g, score) => (Reflex.INFO[g]?.unit === "ms" ? `${score} ms` : String(score));
const reflexDoneToday = (g) => S.results.some((r) => r.date === today() && r.game === g && r.mode === "reflex");
const workoutDays = () => Object.keys(S.workouts).filter((d) => S.workouts[d]);
const doneToday = (game) => S.results.some((r) => r.date === today() && r.game === game && r.mode === "daily");
const puzzleKey = (date, kind, tier) => `${date}|${kind}|${tier}`;
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const TIER_LABEL = { easy: "Easy", medium: "Medium", hard: "Hard", hell: "Hell" };
// Hell appears for a puzzle once its Hard has been solved.
const tiersOf = (kind) => Core.unlockedTiers(S, kind, Puzzles.TIERS);
// Today's Hell opens only once today's Hard is solved; Play's Hell stays open after any Hard solve.
const todayTiers = (kind) => Puzzles.TIERS.filter((t) => t !== "hell" || S.puzzles[puzzleKey(today(), kind, "hard")] != null);

// --- tabs --------------------------------------------------------------------------
let tab = "today";
const view = document.getElementById("view");
const stage = document.getElementById("stage");

document.getElementById("tabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tab]");
  if (!b) return;
  tab = b.dataset.tab;
  render();
  window.scrollTo(0, 0);
});

function render() {
  document.querySelectorAll("#tabs [data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
  view.innerHTML = { today: todayView, play: playView, progress: progressView, settings: settingsView }[tab]();
  // The year grid opens on its newest weeks; swipe right for older ones.
  const gs = view.querySelector(".gscroll");
  if (gs) gs.scrollLeft = gs.scrollWidth;
}

function toast(msg) {
  const t = document.createElement("div");
  t.textContent = msg;
  t.style.cssText = "position:fixed;left:50%;bottom:calc(var(--tabs-h) + 24px);transform:translateX(-50%);background:var(--text);color:var(--bg);padding:10px 16px;border-radius:12px;z-index:20;max-width:90vw";
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

// --- Today ---------------------------------------------------------------------------
function todayView() {
  const games = Core.dailyGames(today());
  const done = games.filter(doneToday).length;
  const nice = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const startLabel = done === 0 ? "Start workout" : done < games.length ? `Continue (${done} of ${games.length} done)` : "Done ✓ · see today's results";
  return `
    <h1>Today</h1>
    <p class="sub">${esc(nice)}</p>
    <div class="streak">
      <div class="pill"><b>${Core.streak(workoutDays(), today())}</b><span class="muted small">day streak</span></div>
      <div class="pill"><b>${Core.bestStreak(workoutDays())}</b><span class="muted small">best streak</span></div>
    </div>
    <section class="card">
      <h2>Daily workout</h2>
      <p class="muted small" style="margin-top:-6px">Five short games, easiest first. About 5 minutes.</p>
      <ul class="games">${games.map((g) => {
        const info = Games.INFO[g];
        const wl = Core.workoutLevel(S, g, today());
        return `<li><span class="gicon">${info.icon}</span><span class="gname">${info.name}<small>${info.skill}</small></span><span class="glevel">Level ${wl.level}${wl.random ? "<small>random</small>" : ""}</span>${doneToday(g) ? '<span class="check">✓</span>' : ""}</li>`;
      }).join("")}</ul>
      <button class="btn ${done === games.length ? "ghost" : ""}" data-act="workout">${startLabel}</button>
    </section>
    <section class="card">
      <h2>Daily puzzles</h2>
      <p class="muted small" style="margin-top:-6px">New every day. Pick a difficulty.</p>
      ${Object.entries(Puzzles.KINDS).map(([kind, k]) => `
        <div class="puz"><span class="gicon">${k.icon}</span><span class="gname">${k.name}</span>
          <span class="tiers">${todayTiers(kind).map((t) => {
            const secs = S.puzzles[puzzleKey(today(), kind, t)];
            return `<button class="tier ${t}${secs != null ? " done" : ""}" data-daily="${kind}" data-tier="${t}">${secs != null ? fmtTime(secs) : TIER_LABEL[t]}</button>`;
          }).join("")}</span>
        </div>`).join("")}
    </section>
    <section class="card">
      <h2>Daily reflex</h2>
      <p class="muted small" style="margin-top:-6px">Optional: one go at each. It doesn't count for the streak.</p>
      <ul class="games">${Reflex.LIST.map((g) => {
        const info = Reflex.INFO[g];
        return `<li><button class="rowbtn" data-dreflex="${g}"><span class="gicon">${info.icon}</span><span class="gname">${info.name}<small>${info.skill}</small></span><span class="glevel">Level ${Core.levelOf(S, g)}</span>${reflexDoneToday(g) ? '<span class="check">✓</span>' : ""}</button></li>`;
      }).join("")}</ul>
    </section>`;
}

// The Move limit tick box, in Settings and on Car escape's start screen.
document.addEventListener("change", (e) => {
  if (e.target.matches("[data-carlimit]")) setCarLimit(e.target.checked);
});

view.addEventListener("click", (e) => {
  const a = e.target.closest("[data-act]");
  const daily = e.target.closest("[data-daily]");
  const free = e.target.closest("[data-free]");
  const reflex = e.target.closest("[data-reflex]"), dreflex = e.target.closest("[data-dreflex]");
  const freeP = e.target.closest("[data-freep]");
  const calv = e.target.closest("[data-calv]"), calm = e.target.closest("[data-calm]"), day = e.target.closest("[data-day]");
  if (calv) {
    calView = calv.dataset.calv;
    try { localStorage.setItem(CAL_KEY, calView); } catch { /* not remembered */ }
    return render();
  }
  if (calm && !calm.disabled) { calMonth = Core.addMonths(calMonth, Number(calm.dataset.calm)); return render(); }
  if (day) return openDay(day.dataset.day);
  const ts = e.target.closest("[data-ts]");
  if (ts) { setTimerStyle(ts.dataset.ts); return render(); }
  if (a?.dataset.act === "workout") return startWorkout();
  if (daily) return openPuzzle(daily.dataset.daily, daily.dataset.tier, true);
  if (free) return openGame(free.dataset.free, "free");
  if (reflex) return openReflex(reflex.dataset.reflex, "free");
  if (dreflex) return openReflex(dreflex.dataset.dreflex, "reflex");
  if (freeP) return choosePuzzleTier(freeP.dataset.freep);
  if (a?.dataset.act === "backup") return saveBackup();
  if (a?.dataset.act === "restore") return document.getElementById("restore-file").click();
  if (a?.dataset.act === "reset") return confirmReset();
});

view.addEventListener("change", (e) => {
  if (e.target.id === "restore-file" && e.target.files[0]) restoreBackup(e.target.files[0]);
});

// --- the stage (full-screen games) -------------------------------------------------------
let stopCurrent = null;

function openStage(title, onQuit) {
  stage.hidden = false;
  document.body.style.overflow = "hidden";
  stage.innerHTML = `<div class="stage-in"><div class="topbar"><span class="title">${esc(title)}</span><button class="quit" aria-label="Close">✕</button></div><div class="stage-body"></div></div>`;
  stage.querySelector(".quit").onclick = () => {
    if (stopCurrent) stopCurrent();
    stopCurrent = null;
    closeStage();
    if (onQuit) onQuit();
  };
  stage.scrollTop = 0;
  return stage.querySelector(".stage-body");
}

function closeStage() {
  stage.hidden = true;
  stage.innerHTML = "";
  document.body.style.overflow = "";
  render();
}

function setTitle(t) {
  const el = stage.querySelector(".title");
  if (el) el.textContent = t;
}

// Game intro -> play -> result. `after` decides what the result screen's main button does.
// In free play, `pick.level` is the level chosen on the intro (kept for "Play again").
// `autostart` skips the intro (used by "Next level").
function runGame(body, game, mode, after, pick = null, autostart = false) {
  const info = Games.INFO[game];
  const own = Core.levelOf(S, game);
  const top = Core.topLevel(S, game);
  // At the top level the daily workout picks a random level for the day.
  const daily = mode === "daily" ? Core.workoutLevel(S, game, today()) : null;
  const random = !!daily?.random;
  if (pick && !(pick.level >= 1 && pick.level <= top)) pick.level = own;
  setTitle(info.name);
  const picker = pick ? `
    <div class="levelpick">
      <button class="key" data-lv="-1" aria-label="Easier">−</button>
      <div><b class="lv-now"></b><small class="lv-note muted"></small></div>
      <button class="key" data-lv="1" aria-label="Harder">+</button>
    </div>` : "";
  body.innerHTML = `
    <div class="intro">
      <div class="gicon">${info.icon}</div>
      <h1>${info.name}</h1>
      <p class="muted">${info.skill} · your level ${own} of 10</p>
      ${random ? `<p class="randomlvl"><b>Today: level ${daily.level}</b><small class="muted">You've reached the top level, so the daily workout picks a random level each day. It doesn't change your level or best score.</small></p>` : ""}
      ${picker}
      <div class="timerpick"><span class="muted small">Timer</span>${timerSwitch()}<small class="muted tdesc"></small></div>
      <p>${info.how}</p>
      <button class="btn" data-go>Start</button>
    </div>`;
  const showPick = () => {
    body.querySelector(".lv-now").textContent = `Level ${pick.level}`;
    body.querySelector(".lv-note").textContent = pick.level === own
      ? (top > own ? `Your level. You can pick 1 to ${top}.` : "Your level")
      : pick.level < own ? "Practice: your level stays the same" : "You reached this before: counts as normal";
    body.querySelector('[data-lv="-1"]').disabled = pick.level <= 1;
    body.querySelector('[data-lv="1"]').disabled = pick.level >= top;
  };
  const showTimer = () => {
    body.querySelectorAll("[data-ts]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.ts === timerStyle));
    body.querySelector(".tdesc").textContent = timerText(game);
  };
  showTimer();
  body.querySelector(".timerpick").onclick = (e) => {
    const b = e.target.closest("[data-ts]");
    if (!b) return;
    setTimerStyle(b.dataset.ts);
    showTimer();
  };
  if (pick) {
    showPick();
    body.querySelector(".levelpick").onclick = (e) => {
      const b = e.target.closest("[data-lv]");
      if (!b || b.disabled) return;
      pick.level = Math.max(1, Math.min(top, pick.level + Number(b.dataset.lv)));
      showPick();
    };
  }
  body.querySelector("[data-go]").onclick = () => {
    const level = pick ? pick.level : daily ? daily.level : own;
    // Below your own level it's practice; at or above (up to your best) it counts as normal.
    const playMode = pick && level < own ? "practice" : mode;
    // The daily workout is the same all day; free play is new every time.
    const seed = mode === "daily" ? `${today()}:${game}:L${level}` : `${Date.now()}:${game}`;
    stopCurrent = Play.games[game](body, {
      style: timerStyle,
      level,
      rng: Core.makeRng(seed),
      done: (res) => {
        stopCurrent = null;
        // A higher level you reached before counts as normal: it becomes your level from here.
        if (pick && level > own) S.levels[game] = level;
        const change = Core.recordResult(S, { date: today(), game, score: res.score, accuracy: res.accuracy, mode: playMode, level, random });
        if (pick) pick.level = playMode === "practice" ? level : change.after;
        // Mark the day as soon as the 5th game ends, so closing the app here still keeps the streak.
        if (mode === "daily" && Core.dailyGames(today()).every(doneToday) && !S.workouts[today()]) {
          S.workouts[today()] = true;
          finishedNow = true;
        }
        save();
        showResult(body, game, res, change, playMode, after, level, random);
      },
    });
  };
  if (autostart) body.querySelector("[data-go]").click();
}

function showResult(body, game, res, { before, after: lvl }, mode, after, played, random = false) {
  const pct = Math.round(res.accuracy * 100);
  const practice = mode === "practice" || random;
  const lvlLine = random ? `Random level ${played} · you stay at the top level (${lvl})`
    : practice ? `Practice at level ${played} · your level stays ${lvl}`
    : lvl > before ? `Level up! ${before} → ${lvl}` : lvl < before ? `Level ${before} → ${lvl} (easier next time)` : `Staying at level ${lvl}`;
  const best = !practice && S.best[game] === res.score && res.score > 0;
  body.innerHTML = `
    <div class="result">
      <p class="muted">Score</p>
      <div class="score">${res.score}</div>
      ${best ? '<p><b>New best!</b></p>' : ""}
      <p>${esc(res.line)} · ${pct}%</p>
      <span class="lvl ${!practice && lvl > before ? "up" : !practice && lvl < before ? "down" : ""}">${lvlLine}</span>
      <p class="muted small">${random ? "At the top level, the daily workout plays a random level each day. It doesn't change your level, best score or chart."
        : practice ? "Practice games don't change your level, best score or chart." : "85% or more moves you up a level; under 60% moves you down."}</p>
      <div class="col-btns">${typeof after.buttons === "function" ? after.buttons({ before, after: lvl }, mode, played) : after.buttons}</div>
    </div>`;
  after.wire(body, { before, after: lvl }, played);
}

// --- daily workout ------------------------------------------------------------------------
function startWorkout() {
  const games = Core.dailyGames(today());
  const body = openStage("Daily workout");
  const next = () => {
    const left = games.filter((g) => !doneToday(g));
    if (!left.length) return workoutSummary(body, games);
    const g = left[0];
    const n = games.indexOf(g) + 1;
    runGame(body, g, "daily", {
      buttons: `<button class="btn" data-next>${left.length > 1 ? `Next game (${n + 1} of ${games.length})` : "See today's results"}</button>`,
      wire: (b) => (b.querySelector("[data-next]").onclick = next),
    });
    setTitle(`${n} of ${games.length} · ${Games.INFO[g].name}`);
  };
  next();
}

let finishedNow = false;  // true right after today's 5th game, for the summary's wording

function workoutSummary(body, games) {
  const first = finishedNow;
  finishedNow = false;
  if (!S.workouts[today()]) {
    S.workouts[today()] = true;
    save();
  }
  const rows = games.map((g) => {
    const r = [...S.results].reverse().find((x) => x.date === today() && x.game === g && x.mode === "daily");
    return `<li><span>${Games.INFO[g].name}</span><span>${r ? r.score : "–"} · ${r?.random ? `random level ${r.level}` : `level ${Core.levelOf(S, g)}`}</span></li>`;
  }).join("");
  const st = Core.streak(workoutDays(), today());
  setTitle("Daily workout");
  body.innerHTML = `
    <div class="result">
      <h1>Workout done!</h1>
      <p class="muted">${first ? "See you tomorrow." : "Already finished today."}</p>
      <div class="score">${st}</div>
      <p>day streak</p>
      <ul class="sumlist">${rows}</ul>
      <p class="muted small">Try today's puzzles too, or practise any game in Play.</p>
      <button class="btn" data-close>Done</button>
    </div>`;
  body.querySelector("[data-close]").onclick = closeStage;
}

// --- free play -------------------------------------------------------------------------
function openGame(game, mode) {
  const body = openStage(Games.INFO[game].name);
  const pick = { level: Core.levelOf(S, game) };
  // One per line: Next level (when the level above the one just played is open: after a
  // level-up, or after practice below your best), Play again, Done.
  const nextOf = (played) => (played < Core.MAX_LEVEL && played + 1 <= Core.topLevel(S, game) ? played + 1 : null);
  const again = (autostart = false) => runGame(body, game, mode, {
    buttons: (change, m, played) => {
      const next = nextOf(played);
      return `${next ? `<button class="btn" data-nextlvl>Next level (${next})</button>` : ""}
        <button class="btn ${next ? "ghost" : ""}" data-again>Play again</button><button class="btn ghost" data-close>Done</button>`;
    },
    wire: (b, change, played) => {
      b.querySelector("[data-close]").onclick = closeStage;
      b.querySelector("[data-again]").onclick = () => again();
      const nx = b.querySelector("[data-nextlvl]");
      if (nx) nx.onclick = () => { pick.level = nextOf(played); again(true); };
    },
  }, pick, autostart);
  again();
}

function playView() {
  const tile = (attrs, icon, name, small) => `<button class="tile" ${attrs}><span class="gicon">${icon}</span><b>${name}</b><small>${small}</small></button>`;
  return `
    <h1>Play</h1>
    <p class="sub">Practise anything, any time. Each game remembers your level.</p>
    <h2>Games</h2>
    <div class="tiles">${Core.WORKOUT_ORDER.map((g) => tile(`data-free="${g}"`, Games.INFO[g].icon, Games.INFO[g].name, `Level ${Core.levelOf(S, g)}`)).join("")}</div>
    <h2>Reflex</h2>
    <div class="tiles">${Reflex.LIST.map((g) => tile(`data-reflex="${g}"`, Reflex.INFO[g].icon, Reflex.INFO[g].name, `Level ${Core.levelOf(S, g)}`)).join("")}</div>
    <h2>Puzzles</h2>
    <div class="tiles">${Object.entries(Puzzles.KINDS).map(([k, p]) => tile(`data-freep="${k}"`, p.icon, p.name, "Easy · Medium · Hard")).join("")}</div>`;
}

function choosePuzzleTier(kind) {
  const k = Puzzles.KINDS[kind];
  const body = openStage(k.name);
  body.innerHTML = `
    <div class="intro">
      <div class="gicon">${k.icon}</div>
      <h1>${k.name}</h1>
      <p>${k.how}</p>
      ${tiersOf(kind).map((t) => `<button class="btn ${t === "easy" ? "" : t === "hell" ? "hell" : "ghost"}" style="margin-top:10px" data-t="${t}">${TIER_LABEL[t]}</button>`).join("")}
      ${tiersOf(kind).includes("hell") ? "" : '<p class="muted small" style="margin-top:14px">Solve a Hard one to open Hell.</p>'}
      ${kind === "cars" ? `<div class="carlimit">${carLimitBox()}<p class="muted small">${CARLIMIT_NOTE}</p></div>` : ""}
    </div>`;
  body.onclick = (e) => {
    const t = e.target.closest("[data-t]");
    if (!t) return;
    body.onclick = null;
    startPuzzle(body, kind, t.dataset.t, false);
  };
}

// --- reflex games --------------------------------------------------------------------------
// mode "free" (Play) or "reflex" (the optional daily card). Always at your own level; no timer
// setting (rounds end by themselves).
function openReflex(game, mode) {
  const body = openStage(Reflex.INFO[game].name);
  const intro = () => {
    const info = Reflex.INFO[game], level = Core.levelOf(S, game);
    setTitle(info.name);
    body.innerHTML = `
      <div class="intro">
        <div class="gicon">${info.icon}</div>
        <h1>${info.name}</h1>
        <p class="muted">${info.skill} · your level ${level} of 10</p>
        <p>${info.how}</p>
        <button class="btn" data-go>Start</button>
      </div>`;
    body.querySelector("[data-go]").onclick = () => run(level);
  };
  const run = (level) => {
    stopCurrent = Reflex.play[game](body, {
      level,
      rng: Core.makeRng(`${Date.now()}:${game}`),
      done: (res) => {
        stopCurrent = null;
        const change = Core.recordResult(S, { date: today(), game, score: res.score, accuracy: res.accuracy, mode, level });
        save();
        reflexResult(body, game, res, change, mode, intro);
      },
    });
  };
  intro();
}

function reflexResult(body, game, res, { before, after: lvl }, mode, intro) {
  const info = Reflex.INFO[game];
  const best = S.best[game] === res.score;
  const lvlLine = lvl > before ? `Level up! ${before} → ${lvl}` : lvl < before ? `Level ${before} → ${lvl} (easier next time)` : `Staying at level ${lvl}`;
  // Daily reflex: the next one not played today, if any.
  const nextGame = mode === "reflex" ? Reflex.LIST.find((g) => g !== game && !reflexDoneToday(g)) : null;
  body.innerHTML = `
    <div class="result">
      <p class="muted">${info.unit === "ms" ? "Middle time" : "Score"}</p>
      <div class="score">${scoreText(game, res.score)}</div>
      ${best ? "<p><b>New best!</b></p>" : ""}
      <p>${esc(res.line)}</p>
      <span class="lvl ${lvl > before ? "up" : lvl < before ? "down" : ""}">${lvlLine}</span>
      <div class="col-btns">
        ${nextGame ? `<button class="btn" data-nextreflex>Next: ${Reflex.INFO[nextGame].name}</button>` : ""}
        <button class="btn ${nextGame ? "ghost" : ""}" data-again>${lvl > before ? `Next level (${lvl})` : "Play again"}</button>
        <button class="btn ghost" data-close>Done</button>
      </div>
    </div>`;
  body.querySelector("[data-close]").onclick = closeStage;
  body.querySelector("[data-again]").onclick = intro;
  const nx = body.querySelector("[data-nextreflex]");
  if (nx) nx.onclick = () => { closeStage(); openReflex(nextGame, "reflex"); };
}

// --- puzzles ------------------------------------------------------------------------------
function openPuzzle(kind, tier, daily) {
  const body = openStage(`${Puzzles.KINDS[kind].name} · ${TIER_LABEL[tier]}`);
  startPuzzle(body, kind, tier, daily);
}

function startPuzzle(body, kind, tier, daily) {
  const k = Puzzles.KINDS[kind];
  setTitle(`${k.name} · ${TIER_LABEL[tier]}${daily ? " · today" : ""}`);
  body.innerHTML = '<p class="muted" style="text-align:center;margin-top:40px">Making a puzzle…</p>';
  // Let the message paint before the (short) generation work.
  setTimeout(() => {
    const seed = daily ? `${today()}:${kind}:${tier}` : `${Date.now()}:${kind}:${tier}`;
    const puzzle = Puzzles.makePuzzle(kind, tier, Core.makeRng(seed));
    window.__openPuzzle = puzzle;  // read by the automated test only
    body.onclick = null;
    stopCurrent = Play.puzzles[kind](body, {
      puzzle,
      limit: Puzzles.TIME_LIMITS[kind][tier],
      hints: { left: () => Core.hintsLeft(S, today()), take: () => { Core.useHint(S, today()); save(); } },
      moveLimit: kind === "cars" && carLimit ? puzzle.limit : null,
      done: ({ seconds, timeUp, outOfMoves, state, hints = 0 }) => {
        stopCurrent = null;
        if (timeUp) {
          body.innerHTML = `
            <div class="result">
              <h1>${outOfMoves ? "Out of moves" : "Time's up"}</h1>
              <div class="score">${outOfMoves ? `${puzzle.limit} moves` : fmtTime(Puzzles.TIME_LIMITS[kind][tier])}</div>
              <p class="muted">${k.name} · ${TIER_LABEL[tier]}</p>
              <p class="muted small">${daily ? "Try again: it's the same puzzle all day." : "Try again with a new puzzle."}</p>
              <div class="col-btns">
                <button class="btn" data-again>Try again</button>
                <button class="btn ghost" data-show>Show</button>
                <button class="btn ghost" data-close>Done</button>
              </div>
            </div>`;
          body.querySelector("[data-close]").onclick = closeStage;
          body.querySelector("[data-again]").onclick = () => startPuzzle(body, kind, tier, daily);
          body.querySelector("[data-show]").onclick = () => showAnswer(body, kind, tier, daily, puzzle, state);
          return;
        }
        const key = puzzleKey(daily ? today() : "free", kind, tier);
        const prev = S.puzzles[key];
        if (daily) S.puzzles[key] = prev == null ? seconds : Math.min(prev, seconds);
        const solvedKey = `solved|${kind}|${tier}`;
        const hellOpens = tier === "hard" && (daily ? prev == null : !S.puzzles[solvedKey]);
        S.puzzles[solvedKey] = (S.puzzles[solvedKey] || 0) + 1;
        const bestKey = `best|${kind}|${tier}`;
        // A solve that used hints still counts as solved, but not as a fastest time.
        const best = !hints && (S.puzzles[bestKey] == null || seconds < S.puzzles[bestKey]);
        if (best) S.puzzles[bestKey] = seconds;
        save();
        // Buttons one per line: Next level (the next difficulty: today's in daily, with Hell once
        // today's Hard is solved; a new one in Play), Another one (Play only), Done.
        const tiers = daily ? todayTiers(kind) : tiersOf(kind), nextTier = tiers[tiers.indexOf(tier) + 1];
        body.innerHTML = `
          <div class="result">
            <h1>Solved!</h1>
            <div class="score">${fmtTime(seconds)}</div>
            ${best ? "<p><b>Your fastest yet!</b></p>" : ""}
            ${hints ? `<p class="muted">Solved with ${hints} ${hints === 1 ? "hint" : "hints"} · hinted solves don't count for your fastest time</p>` : ""}
            ${hellOpens ? `<p class="hellnote">🔥 ${daily ? "Today's Hell" : "Hell"} is now open for ${k.name}.</p>` : ""}
            <p class="muted">${k.name} · ${TIER_LABEL[tier]}</p>
            <div class="col-btns">
              ${nextTier ? `<button class="btn" data-nexttier>Next level (${TIER_LABEL[nextTier]})</button>` : ""}
              ${daily ? "" : `<button class="btn ${nextTier ? "ghost" : ""}" data-again>Another one</button>`}
              <button class="btn ${nextTier || !daily ? "ghost" : ""}" data-close>Done</button>
            </div>
          </div>`;
        body.querySelector("[data-close]").onclick = closeStage;
        const nextBtn = body.querySelector("[data-nexttier]");
        if (nextBtn) nextBtn.onclick = () => startPuzzle(body, kind, nextTier, daily);
        const again = body.querySelector("[data-again]");
        if (again) again.onclick = () => startPuzzle(body, kind, tier, false);
      },
    });
  }, 30);
}

// After time runs out: the answer, then the player's own board below it to compare.
function showAnswer(body, kind, tier, daily, puzzle, mine) {
  setTitle(`${Puzzles.KINDS[kind].name} · ${TIER_LABEL[tier]} · answer`);
  body.innerHTML = `
    <div class="showpart" data-part="answer"></div>
    <h2 class="showhead">Your board at the end</h2>
    <div class="showpart" data-part="mine"></div>
    <div class="col-btns">
      <button class="btn" data-again>Try again</button>
      <button class="btn ghost" data-close>Done</button>
    </div>`;
  const run = (part, state, label) => Play.puzzles[kind](body.querySelector(`[data-part="${part}"]`), { puzzle, show: { state, label }, done: () => {} });
  const stops = [run("answer", puzzle.solution, "Answer"), run("mine", mine, "Your board")];
  stopCurrent = () => stops.forEach((f) => f());
  body.querySelector("[data-close]").onclick = closeStage;
  body.querySelector("[data-again]").onclick = () => { stopCurrent(); stopCurrent = null; startPuzzle(body, kind, tier, daily); };
}

// --- Progress ---------------------------------------------------------------------------------
// Activity calendar: a year grid (GitHub style) or a month calendar, like KhangJournal.
// The Grid | Month choice is remembered on this phone; the month shown resets to this month.
const CAL_KEY = "dbw-cal";
let calView = (() => { try { return localStorage.getItem(CAL_KEY) === "month" ? "month" : "grid"; } catch { return "grid"; } })();
let calMonth = today().slice(0, 7);
const GRID_WEEKS = 53;
const shade = (d) => `l${Core.dayLevel(Core.dayActivity(S, d))}`;
const monthName = (m, style = "long") => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1).toLocaleString("en-GB", { month: style, ...(style === "long" ? { year: "numeric" } : {}) });

function yearGrid() {
  const t = today();
  let months = "", cells = "";
  Core.gridColumns(t, GRID_WEEKS).forEach((col, i) => {
    const first = col.find((d) => d.endsWith("-01"));
    months += `<span>${first ? monthName(first.slice(0, 7), "short") : i === 0 ? monthName(col[0].slice(0, 7), "short") : ""}</span>`;
    for (const d of col) {
      cells += d > t ? '<i class="fut"></i>' : `<i class="${shade(d)}${d === t ? " today" : ""}" data-day="${d}"></i>`;
    }
  });
  return `<div class="gridbox"><div class="gdays"><span></span><span>M</span><span></span><span>W</span><span></span><span>F</span><span></span><span>S</span></div>
    <div class="gscroll"><div class="gmonths">${months}</div><div class="ygrid">${cells}</div></div></div>`;
}

function monthCalendar() {
  const m = calMonth, t = today();
  let html = ["M", "T", "W", "T", "F", "S", "S"].map((d) => `<b>${d}</b>`).join("")
    + "<span></span>".repeat(Core.weekday(m + "-01") - 1);
  for (let i = 1; i <= Core.daysInMonth(m); i++) {
    const d = `${m}-${String(i).padStart(2, "0")}`;
    const cls = d > t ? "fut" : shade(d);
    html += `<div class="mc ${cls}${d === t ? " today" : ""}"${d <= t ? ` data-day="${d}"` : ""}><span>${i}</span>${S.workouts[d] ? "<em>✓</em>" : ""}</div>`;
  }
  return `<div class="monthbar"><button class="key" data-calm="-1" aria-label="Previous month">‹</button>
    <strong>${monthName(m)}</strong><button class="key" data-calm="1" aria-label="Next month"${m >= t.slice(0, 7) ? " disabled" : ""}>›</button></div>
    <div class="mcal">${html}</div>`;
}

function calendarCard() {
  const legend = `<div class="legend-row small muted"><span>Less</span>${[0, 1, 2, 3, 4].map((l) => `<i class="l${l}"></i>`).join("")}<span>More</span></div>
    <p class="muted small" style="margin:6px 0 0">Darker = more done. The darkest days have the full workout plus a puzzle. Tap a day to see it.</p>`;
  return `
    <section class="card">
      <div class="seg" role="group" aria-label="Calendar view" style="margin-bottom:12px">
        ${["grid", "month"].map((v) => `<button data-calv="${v}" aria-pressed="${calView === v}">${v === "grid" ? "Grid" : "Month"}</button>`).join("")}
      </div>
      ${calView === "grid" ? yearGrid() : monthCalendar()}
      ${legend}
    </section>`;
}

// One day: the games played and the daily puzzles solved.
function openDay(d) {
  const [y, m, dd] = d.split("-").map(Number);
  const label = new Date(y, m - 1, dd).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const body = openStage(label);
  const a = Core.dayActivity(S, d);
  const MODE = { daily: "workout", free: "free play", practice: "practice", reflex: "daily reflex" };
  const games = a.games.map((r) => `<li><span>${gameInfo(r.game)?.name || esc(r.game)} <small class="muted">${MODE[r.mode] || ""} · level ${r.level}</small></span><span>${scoreText(r.game, r.score)} · ${Math.round(r.accuracy * 100)}%</span></li>`).join("");
  const puzzles = a.puzzles.map((p) => `<li><span>${Puzzles.KINDS[p.kind]?.name || esc(p.kind)} <small class="muted">${TIER_LABEL[p.tier] || ""}</small></span><span>${fmtTime(p.seconds)}</span></li>`).join("");
  body.innerHTML = `
    <div class="dayview">
      <p class="muted">${a.workout ? "✓ Daily workout finished" : "Daily workout not finished"}</p>
      <h2>Games</h2>
      ${games ? `<ul class="sumlist">${games}</ul>` : '<p class="muted">No games played.</p>'}
      <h2>Daily puzzles solved</h2>
      ${puzzles ? `<ul class="sumlist">${puzzles}</ul>` : '<p class="muted">None.</p>'}
      <div class="row-btns"><button class="btn" data-close>Done</button></div>
    </div>`;
  body.querySelector("[data-close]").onclick = closeStage;
}

function chart(points) {
  if (points.length < 2) return "";
  const pts = points.slice(-30);
  const W = 300, H = 90, L = 18, B = 14;
  const x = (i) => L + (i * (W - L - 4)) / (pts.length - 1);
  const y = (lvl) => H - B - ((lvl - 1) * (H - B - 6)) / 9;
  const grid = [1, 5, 10].map((l) => `<line class="grid" x1="${L}" x2="${W}" y1="${y(l)}" y2="${y(l)}"/><text x="0" y="${y(l) + 3}">${l}</text>`).join("");
  const line = pts.map((p, i) => `${x(i).toFixed(1)},${y(p.level).toFixed(1)}`).join(" ");
  const dots = pts.map((p, i) => `<circle class="pt" cx="${x(i).toFixed(1)}" cy="${y(p.level).toFixed(1)}" r="3"/>`).join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${grid}<polyline class="ln" points="${line}"/>${dots}
    <text x="${L}" y="${H - 2}">${esc(pts[0].date.slice(5))}</text><text x="${W - 30}" y="${H - 2}">${esc(pts[pts.length - 1].date.slice(5))}</text></svg>`;
}

function progressView() {
  const days = workoutDays();
  const played = (g) => S.results.filter((r) => r.game === g).length;
  const solved = (kind, t) => S.puzzles[`solved|${kind}|${t}`] || 0;
  const bestT = (kind, t) => S.puzzles[`best|${kind}|${t}`];
  return `
    <h1>Progress</h1>
    <p class="sub">Levels go from 1 (easiest) to 10.${Core.WORKOUT_ORDER.some((g) => Core.levelHistory(S, g).length >= 2) ? "" : " A level chart appears under a game once you've played it on two different days."}</p>
    <div class="streak">
      <div class="pill"><b>${Core.streak(days, today())}</b><span class="muted small">day streak</span></div>
      <div class="pill"><b>${Core.bestStreak(days)}</b><span class="muted small">best streak</span></div>
      <div class="pill"><b>${days.length}</b><span class="muted small">workouts</span></div>
    </div>
    ${calendarCard()}
    ${Core.WORKOUT_ORDER.map((g) => `
      <section class="card">
        <div class="stat-row"><b>${Games.INFO[g].icon} ${Games.INFO[g].name}</b><span>Level ${Core.levelOf(S, g)}</span></div>
        <div class="stat-row muted small"><span>Played ${played(g) === 1 ? "once" : `${played(g)} times`}</span><span>Best score ${S.best[g] ?? "–"}</span></div>
        ${played(g) ? chart(Core.levelHistory(S, g)) : ""}
      </section>`).join("")}
    <h2 class="sechead">Reflex</h2>
    ${Reflex.LIST.map((g) => `
      <section class="card">
        <div class="stat-row"><b>${Reflex.INFO[g].icon} ${Reflex.INFO[g].name}</b><span>Level ${Core.levelOf(S, g)}</span></div>
        <div class="stat-row muted small"><span>Played ${played(g) === 1 ? "once" : `${played(g)} times`}</span><span>Best ${S.best[g] != null ? scoreText(g, S.best[g]) : "–"}</span></div>
        ${played(g) ? chart(Core.levelHistory(S, g)) : ""}
      </section>`).join("")}
    <section class="card">
      <h2>Puzzles solved</h2>
      ${Object.entries(Puzzles.KINDS).map(([kind, k]) => `
        <table class="ptable">
          <caption>${k.name}</caption>
          <thead><tr><th></th><th>Solved</th><th>Fastest</th></tr></thead>
          <tbody>${tiersOf(kind).map((t) => `<tr><th>${TIER_LABEL[t]}</th><td>${solved(kind, t)}</td><td>${bestT(kind, t) != null ? fmtTime(bestT(kind, t)) : "–"}</td></tr>`).join("")}</tbody>
        </table>`).join("")}
    </section>`;
}

// --- Settings ---------------------------------------------------------------------------------
function settingsView() {
  const offline = navigator.serviceWorker?.controller ? "yes" : "not yet (open it once more)";
  return `
    <h1>Settings</h1>
    <p class="sub">Everything stays on this phone. No account, no ads, no internet needed.</p>
    <section class="card setting">
      <h2>Timer</h2>
      ${timerSwitch()}
      <p class="note">${timerStyle === "question"
        ? "Every question has its own countdown, and the game ends after a set number of questions. Running out of time counts as a miss."
        : "One countdown for the whole game: answer as many as you can before it ends."} Puzzles always have a countdown set by how hard they are.</p>
    </section>
    <section class="card setting">
      <h2>Car escape</h2>
      ${carLimitBox()}
      <p class="note">${CARLIMIT_NOTE}</p>
    </section>
    <section class="card setting">
      <h2>Backup</h2>
      <button class="btn" data-act="backup">Save a backup file</button>
      <button class="btn ghost" data-act="restore">Restore from a backup</button>
      <input type="file" id="restore-file" accept="application/json,.json" hidden>
      <p class="note">Save a backup before removing the app from your home screen: removing it deletes its data. Restoring adds the backup to what's here; nothing is lost.</p>
    </section>
    <section class="card setting">
      <h2>Start over</h2>
      <button class="btn bad" data-act="reset">Reset all progress</button>
    </section>
    <section class="card">
      <div class="stat-row"><span>Version</span><span>${VERSION}</span></div>
      <div class="stat-row"><span>Works offline</span><span>${offline}</span></div>
    </section>`;
}

async function saveBackup() {
  const data = JSON.stringify({ app: "daily-brain-workout", version: VERSION, saved: new Date().toISOString(), state: S }, null, 1);
  const name = `brain-workout-backup-${today()}.json`;
  const file = new File([data], name, { type: "application/json" });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return;
    }
  } catch (err) {
    if (err && err.name === "AbortError") return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function restoreBackup(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data || data.app !== "daily-brain-workout" || !data.state) throw new Error("not a backup");
      S = Core.merge(S, data.state);
      save();
      render();
      toast("Backup restored.");
    } catch {
      toast("That file isn't a Brain Workout backup.");
    }
  };
  reader.readAsText(file);
}

function confirmReset() {
  const body = openStage("Reset");
  body.innerHTML = `
    <div class="intro">
      <h1>Reset all progress?</h1>
      <p>This deletes your levels, scores, streak and puzzle times on this phone. A saved backup file can bring them back.</p>
      <div class="row-btns"><button class="btn bad" data-yes>Reset</button><button class="btn ghost" data-no>Cancel</button></div>
    </div>`;
  body.querySelector("[data-yes]").onclick = () => {
    S = Core.emptyState();
    save();
    closeStage();
    toast("Progress reset.");
  };
  body.querySelector("[data-no]").onclick = closeStage;
}

// --- start --------------------------------------------------------------------------------------
// Coming back to the app on a new day shows the new day's workout.
let shownDay = today();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && today() !== shownDay && stage.hidden) {
    shownDay = today();
    render();
  }
});

render();

if ("serviceWorker" in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js");
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadController && stage.hidden) location.reload();
  });
}
