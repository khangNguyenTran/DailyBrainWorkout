// The game and puzzle screens. Each runner draws into `el`, calls done({score, accuracy, line})
// when it ends, and returns a stop() function that clears its timers (used when the player quits).
(function (root) {
  const G = root.Games, P = root.Puzzles;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Timers that can all be cleared at once.
  function makeClock() {
    const ids = new Set(), loops = new Set();
    return {
      // Calls fn on every screen frame until clear().
      loop(fn) {
        const token = {};
        loops.add(token);
        const step = () => { if (!loops.has(token)) return; fn(); requestAnimationFrame(step); };
        requestAnimationFrame(step);
      },
      after(ms, fn) {
        const id = setTimeout(() => { ids.delete(id); fn(); }, ms);
        ids.add(id);
        return id;
      },
      every(ms, fn) {
        const id = setInterval(fn, ms);
        ids.add(id);
        return id;
      },
      cancel(id) { clearTimeout(id); clearInterval(id); ids.delete(id); },
      clear() { ids.forEach((id) => { clearTimeout(id); clearInterval(id); }); ids.clear(); loops.clear(); },
    };
  }

  // A countdown bar. Calls onEnd once when time runs out; stop() halts it early.
  function countdown(clock, bar, seconds, onEnd) {
    const end = performance.now() + seconds * 1000;
    let over = false, id = null;
    const tick = () => {
      const left = Math.max(0, end - performance.now());
      if (bar) bar.style.width = `${(left / (seconds * 1000)) * 100}%`;
      if (left <= 0 && !over) {
        over = true;
        clock.cancel(id);
        onEnd();
      }
    };
    id = clock.every(100, tick);
    tick();
    return { get over() { return over; }, stop() { clock.cancel(id); } };
  }

  // Timer styles: "round" = one countdown for the whole game, "question" = one per question.
  const eachQ = (opts) => opts.style === "question";

  const frame = (seconds) => `
    ${seconds ? '<div class="timebar"><i></i></div>' : ""}
    <div class="hud"><span class="h-left"></span><span class="h-right"></span></div>
    <div class="play"></div>`;

  // Short flash on the play area for right/wrong.
  function flash(el, good) {
    el.classList.remove("flash-good", "flash-bad");
    void el.offsetWidth;
    el.classList.add(good ? "flash-good" : "flash-bad");
  }

  // Easy to hard inside one game: every `per` right answers, one level harder (at most +2).
  const ramp = (level, correct, per) => Math.min(10, level + Math.min(2, Math.floor(correct / per)));

  // ------------------------------------------------------------------------
  // Timed question games share one loop: ask, wait for a tap, score, repeat.
  // ------------------------------------------------------------------------
  // In the "question" style each question has its own countdown (opts.each = {seconds, count})
  // and the game ends after `count` questions; running out of time counts as a miss.
  function questionLoop(el, { level, rng, done, seconds, per, minAnswers, ask, wrongCost = 0, style, each }) {
    const perQ = style === "question";
    const clock = makeClock();
    el.innerHTML = frame(true);
    const play = el.querySelector(".play");
    const bar = el.querySelector(".timebar i");
    const hudL = el.querySelector(".h-left"), hudR = el.querySelector(".h-right");
    let correct = 0, wrong = 0, late = 0, asked = 0, busy = false, qTimer = null;
    const hud = () => {
      hudL.textContent = perQ ? `Question ${asked} of ${each.count}` : `Right: ${correct}`;
      hudR.textContent = `Level ${ramp(level, correct, per)}`;
    };
    const finish = () => {
      clock.clear();
      const attempts = correct + wrong + late;
      done({
        score: Math.max(0, correct * 10 - wrong * wrongCost),
        accuracy: perQ ? correct / each.count : attempts ? (correct / Math.max(attempts, minAnswers)) : 0,
        line: `${correct} right, ${wrong} wrong${late ? `, ${late} out of time` : ""}`,
      });
    };
    const timer = perQ ? null : countdown(clock, bar, seconds, () => { if (!busy) finish(); });
    const next = () => {
      if (perQ ? asked >= each.count : timer.over) return finish();
      asked++;
      hud();
      busy = false;
      const reveal = ask(play, ramp(level, correct, per), (good) => {
        if (busy) return;
        busy = true;
        qTimer?.stop();
        good ? correct++ : wrong++;
        flash(play, good);
        clock.after(good ? 250 : 650, next);
      }, clock);
      if (perQ) {
        qTimer = countdown(clock, bar, each.seconds, () => {
          if (busy) return;
          busy = true;
          late++;
          if (reveal) reveal();
          play.insertAdjacentHTML("afterbegin", '<div class="timeup">Time\'s up</div>');
          flash(play, false);
          clock.after(900, next);
        });
      }
    };
    next();
    return () => clock.clear();
  }

  // --- Quick count -------------------------------------------------------------
  function count(el, opts) {
    return questionLoop(el, {
      ...opts, seconds: G.INFO.count.seconds, each: G.INFO.count.each, per: 5, minAnswers: 10,
      ask(play, lvl, answer, clock) {
        const q = G.countQuestion(lvl, opts.rng);
        play.innerHTML = `
          <div class="ask">Get ready…</div>
          <div class="dotbox"></div>
          <div class="choices"></div>`;
        const box = play.querySelector(".dotbox");
        let gone = false;
        clock.after(500, () => {
          if (gone) return;
          box.innerHTML = q.dots.map((d) => `<i class="dot${q.ask === "all" ? "" : ` c-${d.color}`}" style="left:${(d.x * 100).toFixed(1)}%;top:${(d.y * 100).toFixed(1)}%"></i>`).join("");
          const colourWord = `<b class="ink-${q.ask}">${q.ask.toUpperCase()}</b>`;
          play.querySelector(".ask").innerHTML = q.ask === "all" ? "Count the dots" : `Count the ${colourWord} dots`;
          const shownAt = performance.now();
          // Hide after the flash time, measured on the next frames for accuracy.
          const hide = () => {
            if (gone) return;
            if (performance.now() - shownAt < q.flashMs) return requestAnimationFrame(hide);
            box.innerHTML = "";
            play.querySelector(".ask").innerHTML = q.ask === "all" ? "How many dots?" : `How many ${colourWord} dots?`;
            const ch = play.querySelector(".choices");
            ch.innerHTML = q.choices.map((c) => `<button class="choice" data-v="${c}">${c}</button>`).join("");
            ch.onclick = (e) => {
              const b = e.target.closest(".choice");
              if (!b) return;
              const good = Number(b.dataset.v) === q.answer;
              b.classList.add(good ? "good" : "bad");
              if (!good) ch.querySelector(`[data-v="${q.answer}"]`).classList.add("good");
              ch.onclick = null;
              answer(good);
            };
          };
          requestAnimationFrame(hide);
        });
        // Out of time: show the answer and stop taps.
        return () => {
          gone = true;
          box.innerHTML = "";
          const ch = play.querySelector(".choices");
          ch.onclick = null;
          const right = ch.querySelector(`[data-v="${q.answer}"]`);
          if (right) right.classList.add("good");
          else play.querySelector(".ask").textContent = `There were ${q.answer}`;
        };
      },
    });
  }

  // --- Colour clash -------------------------------------------------------------
  function clash(el, opts) {
    return questionLoop(el, {
      ...opts, seconds: G.INFO.clash.seconds, each: G.INFO.clash.each, per: 6, minAnswers: 18, wrongCost: 5,
      ask(play, lvl, answer) {
        const q = G.clashQuestion(lvl, opts.rng);
        const order = opts.rng.shuffle(q.options);
        play.innerHTML = `
          <div class="rule ${q.rule}">${q.rule === "ink" ? "Tap the INK colour" : "Tap the WORD"}</div>
          <div class="cword ink-${q.ink}">${q.word}</div>
          <div class="choices">${order.map((c) => `<button class="choice cname" data-v="${c}">${c}</button>`).join("")}</div>`;
        const ch = play.querySelector(".choices");
        ch.onclick = (e) => {
          const b = e.target.closest(".choice");
          if (!b) return;
          const good = b.dataset.v === q.answer;
          b.classList.add(good ? "good" : "bad");
          ch.onclick = null;
          answer(good);
        };
        return () => {
          ch.onclick = null;
          ch.querySelector(`[data-v="${q.answer}"]`).classList.add("good");
        };
      },
    });
  }

  // --- Maths sprint -------------------------------------------------------------
  function maths(el, opts) {
    return questionLoop(el, {
      ...opts, seconds: G.INFO.maths.seconds, each: G.INFO.maths.each, per: 6, minAnswers: 12,
      ask(play, lvl, answer) {
        const q = G.mathsQuestion(lvl, opts.rng);
        const want = String(q.answer);
        let typed = "";
        play.innerHTML = `
          <div class="big">${q.text}</div>
          <div class="answer"></div>
          <div class="keypad">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="key" data-k="${n}">${n}</button>`).join("")}
            <button class="key" data-k="del">⌫</button><button class="key" data-k="0">0</button><button class="key" data-k="skip">Skip</button>
          </div>`;
        const out = play.querySelector(".answer");
        play.querySelector(".keypad").onclick = (e) => {
          const k = e.target.closest(".key")?.dataset.k;
          if (!k) return;
          if (k === "del") typed = typed.slice(0, -1);
          else if (k === "skip") {
            out.textContent = want;
            play.querySelector(".keypad").onclick = null;
            return answer(false);
          } else if (typed.length < 6) typed += k;
          out.textContent = typed;
          // Checks itself once enough digits are typed, so there's no Enter key.
          if (typed.length >= want.length) {
            const good = typed === want;
            if (!good) out.innerHTML = `<s>${esc(typed)}</s> ${want}`;
            play.querySelector(".keypad").onclick = null;
            answer(good);
          }
        };
        return () => {
          play.querySelector(".keypad").onclick = null;
          out.innerHTML = typed ? `<s>${esc(typed)}</s> ${want}` : want;
        };
      },
    });
  }

  // --- What comes next ------------------------------------------------------------
  const SHAPE_SVG = {
    circle: '<circle cx="15" cy="15" r="12"/>',
    triangle: '<polygon points="15,3 28,27 2,27"/>',
    square: '<rect x="4" y="4" width="22" height="22" rx="2"/>',
    diamond: '<polygon points="15,2 28,15 15,28 2,15"/>',
    star: '<polygon points="15,2 18.5,11 28,11 20.5,17 23.5,27 15,21 6.5,27 9.5,17 2,11 11.5,11"/>',
  };
  const shapeHtml = (it) => it.t === "num" ? esc(it.v)
    : `<svg class="shape" viewBox="0 0 30 30" style="fill:var(--c-${it.color})">${SHAPE_SVG[it.shape]}</svg>`;

  function pattern(el, opts) {
    return questionLoop(el, {
      ...opts, seconds: G.INFO.pattern.seconds, each: G.INFO.pattern.each, per: 4, minAnswers: 8,
      ask(play, lvl, answer) {
        const q = G.patternQuestion(lvl, opts.rng);
        play.innerHTML = `
          <div class="ask">What goes in the gap?</div>
          <div class="seq">${q.items.map((it) => it.t === "gap" ? '<span class="it q">?</span>' : `<span class="it">${shapeHtml(it)}</span>`).join("")}</div>
          <div class="choices">${q.options.map((o) => `<button class="choice" data-v="${esc(o.key)}">${shapeHtml(o)}</button>`).join("")}</div>`;
        const ch = play.querySelector(".choices");
        ch.onclick = (e) => {
          const b = e.target.closest(".choice");
          if (!b) return;
          const good = b.dataset.v === q.answer;
          b.classList.add(good ? "good" : "bad");
          if (!good) [...ch.children].find((c) => c.dataset.v === q.answer)?.classList.add("good");
          ch.onclick = null;
          answer(good);
        };
        return () => {
          ch.onclick = null;
          [...ch.children].find((c) => c.dataset.v === q.answer)?.classList.add("good");
        };
      },
    });
  }

  // --- Memory grid ------------------------------------------------------------------
  // Round style: one countdown for all six rounds. Question style: a countdown for each answer.
  function grid(el, opts) {
    const { level, rng, done } = opts;
    const perQ = eachQ(opts);
    const clock = makeClock();
    const ROUNDS = 6;
    el.innerHTML = frame(true);
    const play = el.querySelector(".play");
    const bar = el.querySelector(".timebar i");
    const hudL = el.querySelector(".h-left"), hudR = el.querySelector(".h-right");
    let round = 0, right = 0, extra = 0, score = 0, late = 0, ended = false, turnTimer = null;
    const finish = () => {
      if (ended) return;
      ended = true;
      clock.clear();
      done({ score, accuracy: right / ROUNDS, line: `${right} of ${ROUNDS} rounds right${late ? `, ${late} out of time` : ""}` });
    };
    if (!perQ) countdown(clock, bar, G.INFO.grid.seconds, finish);

    const nextRound = () => {
      if (round >= ROUNDS) return finish();
      round++;
      if (perQ) bar.style.width = "100%";
      const r = G.gridRound(level, rng, extra);
      hudL.textContent = `Round ${round} of ${ROUNDS}`;
      hudR.textContent = `${r.cells.length} squares`;
      play.innerHTML = `<div class="ask">Watch…</div><div class="mgrid" style="grid-template-columns:repeat(${r.size},1fr)">${
        Array.from({ length: r.size * r.size }, (_, i) => `<button class="mcell" data-i="${i}"></button>`).join("")}</div>`;
      const cells = play.querySelectorAll(".mcell");
      let k = 0;
      const show = () => {
        if (k > 0) cells[r.cells[k - 1]].classList.remove("lit");
        if (k === r.cells.length) return clock.after(200, yourTurn);
        cells[r.cells[k]].classList.add("lit");
        k++;
        clock.after(r.showMs, show);
      };
      clock.after(600, show);

      const yourTurn = () => {
        play.querySelector(".ask").textContent = "Your turn: tap them in order";
        let pos = 0;
        // A wrong tap or running out of time: show the rest, one square fewer next round.
        const miss = (c) => {
          play.querySelector(".mgrid").onclick = null;
          turnTimer?.stop();
          if (c) c.classList.add("miss");
          r.cells.slice(pos).forEach((ci) => cells[ci].classList.add("lit"));
          extra = Math.max(-1, extra - 1);
          flash(play, false);
          clock.after(1200, nextRound);
        };
        if (perQ) {
          turnTimer = countdown(clock, bar, G.gridAnswerSeconds(r.cells.length), () => {
            late++;
            play.querySelector(".ask").textContent = "Time's up";
            miss(null);
          });
        }
        play.querySelector(".mgrid").onclick = (e) => {
          const c = e.target.closest(".mcell");
          if (!c) return;
          const i = Number(c.dataset.i);
          if (i === r.cells[pos]) {
            c.classList.add("ok");
            pos++;
            if (pos === r.cells.length) {
              play.querySelector(".mgrid").onclick = null;
              turnTimer?.stop();
              right++;
              score += r.cells.length * 10;
              extra = Math.min(2, extra + 1);  // at most 2 squares more than the level's own
              flash(play, true);
              clock.after(600, nextRound);
            }
          } else miss(c);
        };
      };
    };
    nextRound();
    return () => clock.clear();
  }

  // --- Number target ----------------------------------------------------------------
  // Tap numbers and signs; they line up in the formula box, with the answer shown as you go.
  const OP_SIGN = { "+": "+", "-": "−", "*": "×", "/": "÷" };
  const fracText = (f) => (f.d === 1 ? String(f.n) : `${f.n}/${f.d}`);
  const tokHtml = (tk) => tk.t === "num" ? `<span class="ftok n">${tk.v}</span>`
    : tk.t === "op" ? `<span class="ftok o">${OP_SIGN[tk.v]}</span>` : `<span class="ftok p">${tk.t}</span>`;

  function target(el, opts) {
    const { level, rng, done } = opts;
    const perQ = eachQ(opts), each = G.INFO.target.each;
    const clock = makeClock();
    el.innerHTML = frame(true);
    const play = el.querySelector(".play");
    const bar = el.querySelector(".timebar i");
    const hudL = el.querySelector(".h-left"), hudR = el.querySelector(".h-right");
    let solved = 0, skipped = 0, late = 0, asked = 0, busy = false, qTimer = null;
    const finish = () => {
      clock.clear();
      done({
        score: solved * 20,
        accuracy: perQ ? solved / each.count : solved / Math.max(solved + skipped, 4),
        line: `${solved} solved, ${skipped} skipped${late ? `, ${late} out of time` : ""}`,
      });
    };
    const timer = perQ ? null : countdown(clock, bar, G.INFO.target.seconds, () => { if (!busy) finish(); });

    const nextPuzzle = () => {
      if (perQ ? asked >= each.count : timer.over) return finish();
      asked++;
      busy = false;
      const lvl = ramp(level, solved, 3);
      const q = G.targetQuestion(lvl, rng);
      hudL.textContent = perQ ? `Puzzle ${asked} of ${each.count}` : `Solved: ${solved}`;
      hudR.textContent = `Level ${lvl}`;
      const tiles = q.numbers.map((v, id) => ({ v, id }));
      let tokens = [];

      const draw = (msg = "") => {
        const used = new Set(tokens.filter((t) => t.t === "num").map((t) => t.id));
        const val = G.evalFormula(tokens);
        const off = (ok) => (ok ? "" : "disabled");
        play.innerHTML = `
          <div class="target">Make<b>${q.target}</b></div>
          <div class="formula${tokens.length ? "" : " empty"}" aria-live="polite">
            <div class="ftokens">${tokens.length ? tokens.map(tokHtml).join("") : "Tap numbers and signs to build your formula"}</div>
            <div class="fvalue">${val ? `= ${fracText(val)}` : ""}</div>
          </div>
          <div class="ntiles">${tiles.map((t) => `<button class="ntile" data-id="${t.id}" ${off(!used.has(t.id) && G.canAdd(tokens, "num"))}>${t.v}</button>`).join("")}</div>
          <div class="ops">
            ${[...q.ops].map((o) => `<button class="op" data-op="${o}" ${off(G.canAdd(tokens, "op"))}>${OP_SIGN[o]}</button>`).join("")}
            <button class="op" data-par="(" ${off(G.canAdd(tokens, "("))}>(</button><button class="op" data-par=")" ${off(G.canAdd(tokens, ")"))}>)</button>
          </div>
          <div class="solution">${esc(msg)}</div>
          <div class="row-btns">
            <button class="btn ghost" data-act="undo" ${off(tokens.length)}>⌫ Undo</button>
            <button class="btn ghost" data-act="clear" ${off(tokens.length)}>Clear</button>
            <button class="btn ghost" data-act="skip">Skip</button>
          </div>`;
      };

      // After each tap: solved when every number is used and the formula equals the target.
      const afterTap = () => {
        const usedAll = tokens.filter((t) => t.t === "num").length === tiles.length;
        const val = G.evalFormula(tokens);
        if (usedAll && val && val.d === 1 && val.n === q.target) {
          draw();
          solved++;
          busy = true;
          qTimer?.stop();
          flash(play, true);
          return clock.after(600, nextPuzzle);
        }
        if (usedAll && val) return draw(`That makes ${fracText(val)}, not ${q.target}. Undo or clear to try again.`);
        if (usedAll && G.canAdd(tokens, ")")) return draw("Close the bracket to finish.");
        draw();
      };

      draw();
      if (perQ) {
        qTimer = countdown(clock, bar, each.seconds, () => {
          if (busy) return;
          late++;
          busy = true;
          draw(`Time's up. One way: ${q.solution} = ${q.target}`);
          flash(play, false);
          clock.after(2400, nextPuzzle);
        });
      }
      play.onclick = (e) => {
        if (busy) return;
        const b = e.target.closest("button");
        if (!b || b.disabled) return;
        if (b.dataset.id !== undefined) {
          const t = tiles[Number(b.dataset.id)];
          tokens = [...tokens, { t: "num", v: t.v, id: t.id }];
          return afterTap();
        }
        if (b.dataset.op) { tokens = [...tokens, { t: "op", v: b.dataset.op }]; return afterTap(); }
        if (b.dataset.par) { tokens = [...tokens, { t: b.dataset.par }]; return afterTap(); }
        const act = b.dataset.act;
        if (act === "undo") { tokens = tokens.slice(0, -1); return draw(); }
        if (act === "clear") { tokens = []; return draw(); }
        if (act === "skip") {
          skipped++;
          busy = true;
          qTimer?.stop();
          draw(`One way: ${q.solution} = ${q.target}`);
          flash(play, false);
          clock.after(2400, nextPuzzle);
        }
      };
    };
    nextPuzzle();
    return () => clock.clear();
  }

  // --- Back memory ---------------------------------------------------------------------
  // The letters come at a fixed pace, so the bar shows the whole run (round style)
  // or each letter's time to answer (question style).
  function back(el, opts) {
    const { level, rng, done } = opts;
    const perQ = eachQ(opts);
    const clock = makeClock();
    const s = G.backSequence(level, rng);
    el.innerHTML = frame(true);
    const play = el.querySelector(".play");
    const bar = el.querySelector(".timebar i");
    let letterTimer = null;
    if (!perQ) countdown(clock, bar, (800 + s.letters.length * s.stepMs) / 1000, () => {});
    const hudL = el.querySelector(".h-left"), hudR = el.querySelector(".h-right");
    hudR.textContent = `${s.n}-back`;
    const pressed = new Array(s.letters.length).fill(false);
    let i = -1, caught = 0, missed = 0, wrong = 0;
    play.innerHTML = `
      <div class="ask">Tap MATCH if the letter is the same as ${s.n === 1 ? "the one before" : `the one ${s.n} steps back`}</div>
      <div class="letter"></div>
      <div class="backstat" aria-live="polite">
        <span class="ok">Caught <b data-k="caught">0</b></span>
        <span class="miss">Missed <b data-k="missed">0</b></span>
        <span class="bad">Wrong taps <b data-k="wrong">0</b></span>
      </div>
      <button class="btn match">MATCH</button>`;
    const letter = play.querySelector(".letter"), btn = play.querySelector(".match");
    // The running count under the letter: matches caught, matches missed, taps on a non-match.
    const stat = () => {
      play.querySelector('[data-k="caught"]').textContent = caught;
      play.querySelector('[data-k="missed"]').textContent = missed;
      play.querySelector('[data-k="wrong"]').textContent = wrong;
    };
    btn.onclick = () => {
      if (i < s.n || pressed[i]) return;
      pressed[i] = true;
      s.targets[i] ? caught++ : wrong++;
      stat();
      flash(play, s.targets[i]);
    };
    const step = () => {
      // A missed match shows red, and counts, as the next letter comes in.
      if (i >= s.n && s.targets[i] && !pressed[i]) { missed++; stat(); flash(play, false); }
      i++;
      if (i >= s.letters.length) {
        clock.clear();
        const r = G.backAccuracy(s.targets, pressed, s.n);
        return done({ score: r.score, accuracy: r.accuracy, line: `${r.hit} matches caught, ${r.miss} missed, ${r.fa} wrong taps` });
      }
      hudL.textContent = `${i + 1} of ${s.letters.length}`;
      letter.textContent = s.letters[i];
      if (perQ) {
        letterTimer?.stop();
        letterTimer = countdown(clock, bar, s.stepMs / 1000, () => {});
      }
      clock.after(s.stepMs * 0.75, () => (letter.textContent = ""));
      clock.after(s.stepMs, step);
    };
    clock.after(800, step);
    return () => clock.clear();
  }

  // =====================================================================================
  // Puzzles: a countdown set by the difficulty (opts.limit seconds). Solving reports the
  // seconds taken; running out of time reports {timeUp: true}.
  // =====================================================================================
  // The Hint button under a puzzle. opts.hints = {left(), take()}: the day's hints, shared by
  // every puzzle. give() puts one right piece in place (and locks it), or returns false when
  // there's nothing left to give. off() disables it once the puzzle ends.
  function hintButton(el, opts, give) {
    if (opts.show) return { used: () => 0, off() {} };
    const pool = opts.hints;
    let used = 0, ended = false;
    el.insertAdjacentHTML("beforeend", '<div class="hintbar"><button class="btn ghost" data-hint></button></div>');
    const btn = el.querySelector("[data-hint]");
    const show = () => {
      const left = pool.left();
      btn.textContent = left ? `💡 Hint (${left} left today)` : "No hints left today";
      btn.disabled = !left || ended;
    };
    btn.onclick = () => {
      if (!pool.left() || ended || give() === false) return;
      pool.take();
      used++;
      show();
    };
    show();
    return { used: () => used, off() { ended = true; show(); } };
  }

  // opts.show = {state, label}: a finished board shown after time ran out (the answer, or the
  // player's own board), with no clock and no taps; big boards can still be scrolled.
  // snapshot() = the player's board, handed over as done({timeUp, state}) when time runs out.
  function stopwatch(clock, el, { limit, done, show }, snapshot) {
    const start = performance.now();
    const text = el.querySelector(".h-right");
    if (show) {
      el.classList.add("showing");
      text.textContent = show.label;
      el.querySelector(".timebar").remove();
      for (const t of ["click", "pointerdown", "pointerup"]) el.addEventListener(t, (e) => e.stopPropagation(), true);
      return () => 0;
    }
    const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    const tick = () => {
      const left = Math.max(0, Math.ceil(limit - (performance.now() - start) / 1000));
      text.textContent = `${fmt(left)} left`;
      text.classList.toggle("low", left <= 30);
    };
    clock.every(500, tick);
    tick();
    countdown(clock, el.querySelector(".timebar i"), limit, () => {
      clock.clear();
      el.querySelector(".play").style.pointerEvents = "none";
      el.querySelector("[data-hint]")?.setAttribute("disabled", "");
      el.querySelector(".play").insertAdjacentHTML("afterbegin", `<div class="timeup">Time's up</div>`);
      const state = snapshot();
      clock.after(1200, () => done({ timeUp: true, state }));
    });
    return () => Math.round((performance.now() - start) / 1000);
  }

  // --- Number grid --------------------------------------------------------------------
  function numberGrid(el, opts) {
    const { puzzle, done } = opts;
    const clock = makeClock();
    const { n, br, bc } = puzzle;
    const spec = { n, br, bc };
    const cells = (opts.show ? opts.show.state : puzzle.cells).slice();
    const given = puzzle.cells.map(Boolean);
    const hinted = new Set();
    let sel = opts.show ? -1 : given.indexOf(false);
    el.innerHTML = frame(true);
    const play = el.querySelector(".play");
    const elapsed = stopwatch(clock, el, opts, () => cells.slice());
    el.querySelector(".h-left").textContent = `${n}×${n}`;
    const peers = P.peersOf(n, br, bc);

    const big = n > 9;  // 16x16 and 25x25 keep tappable cells and scroll sideways
    const draw = () => {
      const bad = P.gridConflicts(cells, spec);
      const scrollX = play.querySelector(".boardwrap")?.scrollLeft || 0;
      play.innerHTML = `
        <div class="boardwrap"><div class="board n${n}" style="grid-template-columns:repeat(${n},1fr)${big ? `;width:${n * 38}px;max-width:none` : ""}">${cells.map((v, i) => {
          const r = Math.floor(i / n), c = i % n;
          const cls = ["cell", given[i] && "given", hinted.has(i) && "hinted", i === sel && "sel", sel >= 0 && peers[sel].includes(i) && "peer", !opts.show && bad.has(i) && "conf", opts.show && !given[i] && v && v !== puzzle.solution[i] && "wrong",
            br > 1 && (c + 1) % bc === 0 && c < n - 1 && "br", br > 1 && (r + 1) % br === 0 && r < n - 1 && "bb"].filter(Boolean).join(" ");
          return `<button class="${cls}" data-i="${i}">${v || ""}</button>`;
        }).join("")}</div></div>
        ${big ? '<p class="muted small" style="text-align:center;margin:0 0 8px">Swipe the board to see all of it.</p>' : ""}
        <div class="numpad${big ? " big" : ""}" style="grid-template-columns:repeat(${big ? 9 : Math.min(n + 1, 5)},1fr)">
          ${Array.from({ length: n }, (_, k) => `<button class="key" data-v="${k + 1}">${k + 1}</button>`).join("")}
          <button class="key" data-v="0">⌫</button>
        </div>`;
      // Redrawing replaces the board, so put the sideways scroll back where it was.
      const wrap = play.querySelector(".boardwrap");
      if (wrap) wrap.scrollLeft = scrollX;
    };
    draw();
    play.onclick = (e) => {
      const c = e.target.closest(".cell"), k = e.target.closest(".key");
      if (c) {
        const i = Number(c.dataset.i);
        if (!given[i]) sel = i;
        return draw();
      }
      if (k && sel >= 0 && !given[sel]) {
        cells[sel] = Number(k.dataset.v);
        draw();
        checkDone();
      }
    };
    const checkDone = () => {
      if (!cells.every((v, i) => v === puzzle.solution[i])) return;
      hint.off();
      play.onclick = null;
      clock.clear();
      const secs = elapsed();
      clock.after(400, () => done({ seconds: secs, hints: hint.used() }));
    };
    // Hint: the selected cell if it's empty or wrong, else a wrong number, else an empty cell.
    const hint = hintButton(el, opts, () => {
      const open = cells.map((v, i) => i).filter((i) => !given[i] && cells[i] !== puzzle.solution[i]);
      if (!open.length) return false;
      const wrongs = open.filter((i) => cells[i]);
      const i = open.includes(sel) ? sel : wrongs.length ? wrongs[0] : open[Math.floor(Math.random() * open.length)];
      cells[i] = puzzle.solution[i];
      given[i] = true;
      hinted.add(i);
      sel = i;
      draw();
      checkDone();
    });
    return () => clock.clear();
  }

  // --- Light path ------------------------------------------------------------------------
  function lightPath(el, opts) {
    const { puzzle, done } = opts;
    const clock = makeClock();
    const { n, source, exit } = puzzle;
    const state = new Map(puzzle.mirrorCells.map((c, k) => [c, (opts.show ? opts.show.state : puzzle.start)[k]]));
    const hinted = new Set();
    let moves = 0, pts = [];
    el.innerHTML = frame(true);
    const play = el.querySelector(".play");
    const elapsed = stopwatch(clock, el, opts, () => puzzle.mirrorCells.map((c) => state.get(c)));
    const S = 60, PAD = 30, W = n * S + PAD * 2;
    const cx = (c) => PAD + c * S + S / 2, cy = (r) => PAD + r * S + S / 2;
    // The picture is made once: board below, arrows in the middle, stars on top. A tap redraws
    // the board and stars only, so the arrows never restart.
    play.innerHTML = `
      <div class="${n > 10 ? "boardwide" : ""}"><svg class="lightsvg" viewBox="0 0 ${W} ${W}"><g class="lb"></g><g class="beamarrows"></g><g class="lt"></g></svg></div>
      <p class="muted small" style="text-align:center">Tap a mirror to flip it. Light every ★ and reach the green circle.</p>`;
    const lb = play.querySelector(".lb"), lt = play.querySelector(".lt"), layer = play.querySelector(".beamarrows");

    const draw = () => {
      el.querySelector(".h-left").textContent = `Moves: ${moves}`;
      const { path, exit: out } = P.traceBeam(n, source, state);
      const hitSet = new Set(path);
      pts = [[cx(source.c), cy(source.r)], ...path.map((i) => [cx(i % n), cy(Math.floor(i / n))])];
      if (out) pts.push([cx(Math.max(-0.5, Math.min(n - 0.5, out.c))), cy(Math.max(-0.5, Math.min(n - 0.5, out.r)))]);
      const exitHit = out && out.r === exit.r && out.c === exit.c;
      const grid = [];
      for (let k = 0; k <= n; k++) {
        grid.push(`<line x1="${PAD}" y1="${PAD + k * S}" x2="${PAD + n * S}" y2="${PAD + k * S}" stroke="var(--line)"/>`);
        grid.push(`<line x1="${PAD + k * S}" y1="${PAD}" x2="${PAD + k * S}" y2="${PAD + n * S}" stroke="var(--line)"/>`);
      }
      const mirrors = puzzle.mirrorCells.map((i) => {
        const x = cx(i % n), y = cy(Math.floor(i / n)), d = S * 0.32;
        const line = state.get(i) === 0
          ? `<line class="mir" x1="${x - d}" y1="${y + d}" x2="${x + d}" y2="${y - d}"/>`
          : `<line class="mir" x1="${x - d}" y1="${y - d}" x2="${x + d}" y2="${y + d}"/>`;
        return `<g data-m="${i}"${hinted.has(i) ? ' class="hinted"' : ""}><rect class="hit" x="${x - S / 2}" y="${y - S / 2}" width="${S}" height="${S}"/><rect class="slot" x="${x - S / 2 + 3}" y="${y - S / 2 + 3}" width="${S - 6}" height="${S - 6}" rx="8"/>${line}</g>`;
      }).join("");
      const stars = puzzle.stars.map((i) =>
        `<text class="star ${hitSet.has(i) ? "hit" : ""}" x="${cx(i % n)}" y="${cy(Math.floor(i / n)) + (n > 10 ? 15 : 9)}" text-anchor="middle"${n > 10 ? ' style="font-size:44px"' : ""}>★</text>`).join("");
      const ex = cx(Math.max(-0.5, Math.min(n - 0.5, exit.c))), ey = cy(Math.max(-0.5, Math.min(n - 0.5, exit.r)));
      lb.innerHTML = `
          <rect class="bg" x="${PAD}" y="${PAD}" width="${n * S}" height="${n * S}" rx="6"/>
          ${grid.join("")}
          ${mirrors}
          <polyline class="beam" points="${pts.map((p) => p.join(",")).join(" ")}"/>`;
      lt.innerHTML = `
          ${stars}
          <polygon class="src" points="${PAD - 26},${cy(source.r) - 10} ${PAD - 6},${cy(source.r)} ${PAD - 26},${cy(source.r) + 10}"/>
          <circle class="exit ${exitHit ? "hit" : ""}" cx="${ex}" cy="${ey}" r="11"/>`;
    };

    // Arrows: one leaves the source every second and rides the beam at 4 cells a second.
    // Positions come from the time since the puzzle opened, so after a flip each arrow carries
    // on from where it was along the new beam (and goes if the beam is now shorter).
    const SPEED = 4 * S, t0 = performance.now(), size = n > 10 ? 2.4 : 1.5;
    const arrowShape = `M${-8 * size},${-7 * size} L${4 * size},0 L${-8 * size},${7 * size} Z`;
    const pool = [];
    const moveArrows = () => {
      const t = (performance.now() - t0) / 1000;
      layer.dataset.t = t.toFixed(3);
      const lens = [];
      let total = 0;
      for (let i = 1; i < pts.length; i++) { lens.push(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); total += lens[i - 1]; }
      const ds = [];
      for (let d = (t % 1) * SPEED; d <= Math.min(total, t * SPEED); d += SPEED) ds.push(d);
      while (pool.length < ds.length) {
        const a = document.createElementNS("http://www.w3.org/2000/svg", "path");
        a.setAttribute("class", "barrow");
        a.setAttribute("d", arrowShape);
        layer.appendChild(a);
        pool.push(a);
      }
      pool.forEach((a, k) => {
        if (k >= ds.length) return a.setAttribute("visibility", "hidden");
        let d = ds[k], seg = 0;
        while (seg < lens.length - 1 && d > lens[seg]) d -= lens[seg++];
        const [x0, y0] = pts[seg], [x1, y1] = pts[seg + 1], f = lens[seg] ? d / lens[seg] : 0;
        const deg = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI;
        a.setAttribute("transform", `translate(${(x0 + (x1 - x0) * f).toFixed(1)},${(y0 + (y1 - y0) * f).toFixed(1)}) rotate(${deg.toFixed(0)})`);
        a.setAttribute("visibility", "visible");
        a.dataset.d = ds[k].toFixed(0);
      });
    };
    if (!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches)) clock.loop(moveArrows);

    draw();
    play.onclick = (e) => {
      const g = e.target.closest("[data-m]");
      if (!g) return;
      const i = Number(g.dataset.m);
      if (hinted.has(i)) return;
      state.set(i, 1 - state.get(i));
      moves++;
      draw();
      checkDone();
    };
    const checkDone = () => {
      if (!P.lightSolved(puzzle, state)) return;
      hint.off();
      play.onclick = null;
      clock.clear();
      const secs = elapsed();
      clock.after(700, () => done({ seconds: secs, moves, hints: hint.used() }));
    };
    // Hint: the first wrong mirror along the beam, else any wrong mirror.
    const hint = hintButton(el, opts, () => {
      const right = (c) => state.get(c) === puzzle.solution[puzzle.mirrorCells.indexOf(c)];
      const onBeam = P.traceBeam(n, source, state).path.filter((c) => state.has(c) && !right(c));
      const i = onBeam[0] ?? puzzle.mirrorCells.find((c) => !right(c));
      if (i === undefined) return false;
      state.set(i, 1 - state.get(i));
      hinted.add(i);
      draw();
      checkDone();
    });
    return () => clock.clear();
  }

  // --- Who has what -------------------------------------------------------------------------
  function whoHasWhat(el, opts) {
    const { puzzle, done } = opts;
    const clock = makeClock();
    const people = puzzle.names.length, facts = puzzle.cats.length;
    const guess = opts.show ? opts.show.state.map((row) => row.slice()) : Array.from({ length: facts }, () => new Array(people).fill(-1));
    const used = new Set();  // crossed-off lines (index into groups)
    const groups = P.clueGroups(puzzle);
    let sel = null;  // {f, p}
    let checked = !!opts.show;  // the player's board shows its wrong answers in red
    const hinted = new Set();     // "f:p" boxes filled by a hint (locked)
    el.innerHTML = frame(true);
    const play = el.querySelector(".play");
    const elapsed = stopwatch(clock, el, opts, () => guess.map((row) => row.slice()));
    el.querySelector(".h-left").textContent = `${people} people`;

    const draw = () => {
      const wrong = (f, p) => checked && guess[f][p] !== -1 && guess[f][p] !== puzzle.solution[f][p];
      play.innerHTML = `
        <table class="ltable">
          <tr><th></th>${puzzle.cats.map((c) => `<th>${esc(c.label)}</th>`).join("")}</tr>
          ${puzzle.names.map((name, p) => `<tr><td>${esc(name)}</td>${puzzle.cats.map((c, f) => {
            const v = guess[f][p];
            const cls = ["lpick", v === -1 && "empty", hinted.has(`${f}:${p}`) && "hinted", sel && sel.f === f && sel.p === p && "sel", wrong(f, p) && "wrong"].filter(Boolean).join(" ");
            return `<td><button class="${cls}" data-f="${f}" data-p="${p}">${v === -1 ? "?" : esc(c.items[v])}</button></td>`;
          }).join("")}</tr>`).join("")}
        </table>
        <div class="picker">${sel ? puzzle.cats[sel.f].items.map((it, x) => `<button class="chip" data-x="${x}">${esc(it)}</button>`).join("") + '<button class="chip" data-x="-1">clear</button>'
          : '<span class="muted small">Tap a ? to choose. Tap a clue to cross it off.</span>'}</div>
        <h2>Clues</h2>
        <ol class="clues">${groups.map((g, k) => `<li data-k="${k}" class="${used.has(k) ? "used" : ""}">${esc(g.text)}</li>`).join("")}</ol>
        <div class="row-btns"><button class="btn ghost" data-act="check">Check</button></div>
        <p class="solution"></p>`;
    };
    draw();
    play.onclick = (e) => {
      const cell = e.target.closest(".lpick"), chip = e.target.closest(".chip"), clue = e.target.closest(".clues li");
      const act = e.target.closest("[data-act]");
      if (cell) {
        if (hinted.has(`${cell.dataset.f}:${cell.dataset.p}`)) return;
        sel = { f: Number(cell.dataset.f), p: Number(cell.dataset.p) };
        return draw();
      }
      if (chip && sel) {
        const x = Number(chip.dataset.x);
        // A hint's item stays where the hint put it.
        if (x >= 0 && guess[sel.f].some((v, p) => v === x && hinted.has(`${sel.f}:${p}`))) return;
        place(sel.f, sel.p, x);
        sel = null;
        checked = false;
        draw();
        checkDone();
        return;
      }
      if (clue) {
        const k = Number(clue.dataset.k);
        used.has(k) ? used.delete(k) : used.add(k);
        return draw();
      }
      if (act) {
        checked = true;
        draw();
        const wrongN = guess.reduce((n, row, f) => n + row.filter((v, p) => v !== -1 && v !== puzzle.solution[f][p]).length, 0);
        const empty = guess.reduce((n, row) => n + row.filter((v) => v === -1).length, 0);
        play.querySelector(".solution").textContent = wrongN
          ? `${wrongN} ${wrongN === 1 ? "answer is" : "answers are"} wrong (shown in red).`
          : empty ? `All correct so far. ${empty} left to fill.` : "";
      }
    };
    // Each item belongs to one person: picking it again moves it here.
    const place = (f, p, x) => {
      if (x >= 0) guess[f].forEach((v, q) => { if (v === x) guess[f][q] = -1; });
      guess[f][p] = x;
    };
    const checkDone = () => {
      if (!guess.every((row, f) => row.every((v, p) => v === puzzle.solution[f][p]))) return;
      hint.off();
      play.onclick = null;
      clock.clear();
      const secs = elapsed();
      clock.after(400, () => done({ seconds: secs, hints: hint.used() }));
    };
    // Hint: the selected box if it's empty or wrong, else a wrong one, else an empty one.
    const hint = hintButton(el, opts, () => {
      const open = [];
      guess.forEach((row, f) => row.forEach((v, p) => { if (v !== puzzle.solution[f][p]) open.push({ f, p, v }); }));
      if (!open.length) return false;
      const pick = open.find((o) => sel && o.f === sel.f && o.p === sel.p) || open.find((o) => o.v !== -1) || open[0];
      place(pick.f, pick.p, puzzle.solution[pick.f][pick.p]);
      hinted.add(`${pick.f}:${pick.p}`);
      sel = null;
      draw();
      checkDone();
    });
    return () => clock.clear();
  }

  // --- Pipe link ---------------------------------------------------------------------------
  // Tap a tile to turn it clockwise; hold it (or tap in Lock mode) to lock it. Pipes joined to
  // the source fill with water; a red dot marks a pipe end that leads nowhere.
  function pipeLink(el, opts) {
    const { puzzle, done } = opts;
    const clock = makeClock();
    const { n, wrap, source } = puzzle;
    let masks = (opts.show ? opts.show.state : puzzle.start).slice();
    const locked = new Set();
    const hinted = new Set();  // tiles a hint turned into place: locked for good
    const history = [];
    let moves = 0, lockMode = false, over = false;
    el.innerHTML = frame(true);
    const play = el.querySelector(".play");
    const elapsed = stopwatch(clock, el, opts, () => masks.slice());
    const S = 60, W = n * S;
    const ARM = { 1: [0, -1], 2: [1, 0], 4: [0, 1], 8: [-1, 0] };

    const draw = () => {
      el.querySelector(".h-left").textContent = `Moves: ${moves}`;
      const { reached, leaks } = P.pipeFlow(masks, puzzle);
      const cells = masks.map((m, i) => {
        const x = (i % n) * S, y = Math.floor(i / n) * S, cx = x + S / 2, cy = y + S / 2;
        const wet = reached.has(i);
        const arms = [1, 2, 4, 8].filter((b) => m & b)
          .map((b) => `<line x1="${cx}" y1="${cy}" x2="${cx + ARM[b][0] * S / 2}" y2="${cy + ARM[b][1] * S / 2}"/>`).join("");
        // Each pipe is drawn twice: a wide dark outline, then the narrower pipe colour on top.
        const end = P.armCount(m) === 1;
        const outline = `<g class="ol">${arms}<circle cx="${cx}" cy="${cy}" r="${end ? 13 : 9}"/></g>`;
        const fill = `<g class="in">${arms}<circle cx="${cx}" cy="${cy}" r="${end ? 9.5 : 5.5}"/>${end ? `<circle class="hole" cx="${cx}" cy="${cy}" r="4.5"/>` : ""}</g>`;
        const pump = i === source ? `<circle class="pump" cx="${cx}" cy="${cy}" r="14"/>` : "";
        return `<g class="ptile${wet ? " wet" : ""}${locked.has(i) ? " locked" : ""}${hinted.has(i) ? " hinted" : ""}" data-c="${i}">
          <rect class="pbg" x="${x + 1}" y="${y + 1}" width="${S - 2}" height="${S - 2}" rx="6"/>
          <g class="pipe">${outline}${fill}</g>${pump}</g>`;
      }).join("");
      play.innerHTML = `
        <svg class="pipesvg${wrap ? " wrap" : ""}" viewBox="-2 -2 ${W + 4} ${W + 4}">${cells}</svg>
        <p class="muted small" style="text-align:center;margin:0 0 10px">${reached.size} of ${masks.length} joined · ${leaks.length} open ${leaks.length === 1 ? "end" : "ends"}${wrap ? " · pipes wrap around the edges" : ""}</p>
        <div class="row-btns">
          <button class="btn ghost" data-act="undo" ${history.length ? "" : "disabled"}>⌫ Undo</button>
          <button class="btn ghost" data-act="reset" ${moves ? "" : "disabled"}>Reset</button>
          <button class="btn ${lockMode ? "" : "ghost"}" data-act="lock" aria-pressed="${lockMode}">🔒 Lock${lockMode ? ": on" : ""}</button>
        </div>`;
    };

    const toggleLock = (i) => { if (hinted.has(i)) return; locked.has(i) ? locked.delete(i) : locked.add(i); draw(); };
    // Undo and Reset never take back a hint's tiles.
    const keepHints = () => { hinted.forEach((i) => { masks[i] = puzzle.solution[i]; locked.add(i); }); };
    const rotate = (i) => {
      if (locked.has(i)) return;
      history.push(masks);
      masks = masks.slice();
      masks[i] = P.turn(masks[i], 1);
      moves++;
      draw();
      checkDone();
    };
    const checkDone = () => {
      if (!P.pipesSolved(masks, puzzle)) return;
      over = true;
      hint.off();
      clock.clear();
      const secs = elapsed();
      clock.after(700, () => done({ seconds: secs, moves, hints: hint.used() }));
    };

    draw();
    // A short tap turns (or locks, in Lock mode); holding for half a second locks.
    let press = null;
    play.addEventListener("pointerdown", (e) => {
      const g = e.target.closest("[data-c]");
      if (!g || over) return;
      const i = Number(g.dataset.c);
      press = { i, held: false, timer: setTimeout(() => { press.held = true; toggleLock(i); }, 500) };
    });
    const release = (e) => {
      if (!press) return;
      clearTimeout(press.timer);
      const g = e.target.closest && e.target.closest("[data-c]");
      if (!press.held && g && Number(g.dataset.c) === press.i && !over) lockMode ? toggleLock(press.i) : rotate(press.i);
      press = null;
    };
    play.addEventListener("pointerup", release);
    play.addEventListener("pointercancel", () => { if (press) clearTimeout(press.timer); press = null; });
    play.addEventListener("contextmenu", (e) => e.preventDefault());
    play.addEventListener("click", (e) => {
      const b = e.target.closest("[data-act]");
      if (!b || b.disabled || over) return;
      if (b.dataset.act === "undo" && history.length) { masks = history.pop().slice(); moves++; }
      if (b.dataset.act === "reset") { history.push(masks); masks = puzzle.start.slice(); locked.clear(); moves = 0; history.length = 0; }
      if (b.dataset.act === "lock") lockMode = !lockMode;
      keepHints();
      draw();
    });
    // Hint: a wrong tile the water already reaches, else any wrong tile.
    const hint = hintButton(el, opts, () => {
      if (over) return false;
      const { reached } = P.pipeFlow(masks, puzzle);
      const wrong = masks.map((m, i) => i).filter((i) => masks[i] !== puzzle.solution[i]);
      if (!wrong.length) return false;
      const i = wrong.find((k) => reached.has(k)) ?? wrong[0];
      masks = masks.slice();
      hinted.add(i);
      keepHints();
      draw();
      checkDone();
    });
    return () => clock.clear();
  }

  // --- Car escape ---------------------------------------------------------------------------
  // Drag a brick along its own row or column; it stops at the next brick or the edge and
  // snaps to a cell when let go. Once the red brick reaches the exit it drives out. Grey
  // blocks never move. opts.moveLimit = the most moves allowed (Undo gives one back), or null.
  function carEscape(el, opts) {
    const { puzzle, done } = opts;
    const clock = makeClock();
    const { n, cars, exitRow, blocks = [] } = puzzle;
    const limit = opts.show ? null : opts.moveLimit;
    const show = opts.show;
    const playback = show && Array.isArray(show.state);  // the answer: the fewest moves, played in turn
    let pos = show && !playback ? show.state.pos.slice() : puzzle.start.slice();
    const history = [];
    let moves = 0, over = false, hinted = -1;
    el.innerHTML = frame(true);
    const play = el.querySelector(".play");
    const elapsed = stopwatch(clock, el, opts, () => ({ pos: pos.slice() }));
    const S = 60, W = n * S, PAD = 6;
    const fewest = puzzle.solution.length;

    play.innerHTML = `
      <svg class="carsvg" viewBox="-8 -8 ${W + 40} ${W + 16}">
        <rect class="clot" x="-6" y="-6" width="${W + 12}" height="${W + 12}" rx="12"/>
        ${Array.from({ length: n * n }, (_, i) => `<rect class="ccell" x="${(i % n) * S + 3}" y="${Math.floor(i / n) * S + 3}" width="${S - 6}" height="${S - 6}" rx="6"/>`).join("")}
        <rect class="cexit" x="${W}" y="${exitRow * S + 4}" width="12" height="${S - 8}"/>
        <path class="cexitarrow" d="M ${W + 16} ${exitRow * S + 20} l 10 10 l -10 10"/>
        ${blocks.map((x) => `<g class="cblock"><rect x="${(x % n) * S + 3}" y="${Math.floor(x / n) * S + 3}" width="${S - 6}" height="${S - 6}" rx="6"/>
          <path d="M ${(x % n) * S + 16} ${Math.floor(x / n) * S + 16} l 28 28 M ${(x % n) * S + 44} ${Math.floor(x / n) * S + 16} l -28 28"/></g>`).join("")}
        <g class="cars">${cars.map((car, i) => `<g class="car${i === 0 ? " red" : ` c${i % 6}`}" data-k="${i}">
          <rect x="${PAD / 2}" y="${PAD / 2}" width="${(car.h ? car.len : 1) * S - PAD}" height="${(car.h ? 1 : car.len) * S - PAD}" rx="10"/>
          ${i === 0 ? `<path class="carrow" d="M ${S * 2 - 26} ${S / 2 - 9} l 9 9 l -9 9"/>` : ""}</g>`).join("")}</g>
      </svg>
      <p class="muted small carinfo" style="text-align:center;margin:0 0 10px"></p>
      ${show ? "" : `<div class="row-btns">
        <button class="btn ghost" data-act="undo" disabled>⌫ Undo</button>
        ${limit ? "" : '<button class="btn ghost" data-act="reset" disabled>Reset</button>'}
      </div>`}`;
    const svg = play.querySelector("svg");
    const g = [...svg.querySelectorAll(".car")];
    const place = (i, at, slide = true) => {
      const car = cars[i];
      g[i].style.transition = slide ? "" : "none";
      g[i].style.transform = car.h ? `translate(${at * S}px, ${car.r * S}px)` : `translate(${car.c * S}px, ${at * S}px)`;
    };
    const info = play.querySelector(".carinfo");
    const draw = () => {
      cars.forEach((_, i) => { place(i, pos[i]); g[i].classList.toggle("hinted", i === hinted); });
      const hud = el.querySelector(".h-left");
      hud.textContent = limit ? `Moves left: ${limit - moves}` : `Moves: ${moves}`;
      hud.classList.toggle("low", !!limit && limit - moves <= 3);
      info.textContent = `Fewest moves: ${fewest}${limit ? ` · limit ${limit}` : ""}`;
      const u = play.querySelector('[data-act="undo"]'), r = play.querySelector('[data-act="reset"]');
      if (u) u.disabled = !history.length || over;
      if (r) r.disabled = !moves || over;
    };
    // How far brick i can slide each way from where it is.
    const range = (i) => {
      const occ = new Array(n * n).fill(false);
      blocks.forEach((x) => { occ[x] = true; });
      cars.forEach((car, k) => { if (k !== i) P.carCells(car, pos[k], n).forEach((x) => { occ[x] = true; }); });
      const car = cars[i], at = (q) => (car.h ? car.r * n + q : q * n + car.c);
      let lo = pos[i], hi = pos[i];
      while (lo > 0 && !occ[at(lo - 1)]) lo--;
      while (hi + car.len < n && !occ[at(hi + car.len)]) hi++;
      return [lo, hi];
    };
    const moveTo = (i, q) => {
      history.push(pos);
      pos = pos.slice();
      pos[i] = q;
      moves++;
      hinted = -1;
      draw();
      checkDone();
      checkLimit();
    };
    // Out of moves: ends like running out of time (done({timeUp, outOfMoves, state})).
    const checkLimit = () => {
      if (over || !limit || moves < limit) return;
      over = true;
      hint.off();
      clock.clear();
      play.style.pointerEvents = "none";
      play.insertAdjacentHTML("afterbegin", `<div class="timeup">Out of moves</div>`);
      const state = { pos: pos.slice() };
      clock.after(1200, () => done({ timeUp: true, outOfMoves: true, state }));
    };
    const driveOut = () => {
      g[0].style.transition = "transform 0.5s ease-in";
      g[0].style.transform = `translate(${W + 24}px, ${exitRow * S}px)`;
      g[0].classList.add("out");
    };
    const checkDone = () => {
      if (!P.carsSolved(puzzle, pos)) return;
      over = true;
      hint.off();
      clock.clear();
      const secs = elapsed();
      draw();
      driveOut();
      clock.after(900, () => done({ seconds: secs, moves, hints: hint.used() }));
    };
    draw();

    if (playback) {
      // Plays the fewest moves from the start, one every 0.7 s, then starts over.
      const run = (k) => {
        if (k === 0) { pos = puzzle.start.slice(); draw(); g[0].classList.remove("out"); }
        el.querySelector(".h-left").textContent = `Move ${k} of ${fewest}`;
        if (k === fewest) { driveOut(); return clock.after(2000, () => run(0)); }
        clock.after(k === 0 ? 1000 : 700, () => { const [i, q] = show.state[k]; pos = pos.slice(); pos[i] = q; draw(); run(k + 1); });
      };
      run(0);
      return () => clock.clear();
    }
    if (show) return () => clock.clear();

    // Dragging: the brick follows the finger along its line, within the free space.
    let drag = null;
    const unit = () => (W + 40) / svg.getBoundingClientRect().width;  // board units per screen pixel
    svg.addEventListener("pointerdown", (e) => {
      const b = e.target.closest("[data-k]");
      if (!b || over) return;
      const i = Number(b.dataset.k);
      drag = { i, x: e.clientX, y: e.clientY, from: pos[i], at: pos[i], lim: range(i) };
      try { svg.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
      g[i].classList.add("drag");
      e.preventDefault();
    });
    svg.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const car = cars[drag.i];
      const d = ((car.h ? e.clientX - drag.x : e.clientY - drag.y) * unit()) / S;
      drag.at = Math.max(drag.lim[0], Math.min(drag.lim[1], drag.from + d));
      place(drag.i, drag.at, false);
    });
    const release = () => {
      if (!drag) return;
      const { i, from } = drag;
      const q = Math.round(drag.at);
      g[i].classList.remove("drag");
      drag = null;
      if (q !== from && !over) moveTo(i, q);
      else place(i, pos[i]);
    };
    svg.addEventListener("pointerup", release);
    svg.addEventListener("pointercancel", release);
    play.addEventListener("click", (e) => {
      const b = e.target.closest("[data-act]");
      if (!b || b.disabled || over) return;
      if (b.dataset.act === "undo" && history.length) { pos = history.pop(); moves--; }  // Undo gives the move back
      if (b.dataset.act === "reset") { history.length = 0; pos = puzzle.start.slice(); moves = 0; }
      hinted = -1;
      draw();
      checkLimit();
    });
    // Hint: makes the next move of the fewest from here (and marks that brick in gold).
    const hint = hintButton(el, opts, () => {
      if (over) return false;
      const path = P.solveCars(puzzle, pos);
      if (!path || !path.length) return false;
      const [i, q] = path[0];
      moveTo(i, q);
      if (!over) { hinted = i; draw(); }
    });
    return () => clock.clear();
  }

  const api = {
    esc,
    games: { count, clash, maths, pattern, grid, target, back },
    puzzles: { grid: numberGrid, light: lightPath, logic: whoHasWhat, pipes: pipeLink, cars: carEscape },
  };
  root.Play = api;
})(this);
