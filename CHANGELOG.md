# Changelog

## 0.6.0 - 2026-12-26
- Published to GitHub (khangNguyenTran/DailyBrainWorkout) on 2026-12-27; README has the Pages address.
- **Activity calendar on Progress, in the KhangJournal style.** A Grid | Month switch (remembered on this phone):
  - Grid: a GitHub-style year of squares (53 weeks, Monday first), opening on the newest weeks; swipe right for older ones.
  - Month: a calendar with ‹ › to change month; days with the full workout show a ✓.
  - Darker squares = more done: 1–2 things, 3 or more, the daily workout, and the darkest is the workout plus at least one daily puzzle. Blue shades, to match the app.
  - Tap a day to see its games (mode, level, score, %) and the daily puzzles solved with their times.
- **Puzzles solved is now a table for each puzzle:** rows Easy / Medium / Hard, columns Solved and Fastest.
- Tests: 45 Node tests (new: calendar dates and day shades), plus the headless-Edge drive, now 73 checks (new: the grid, a day's view, Month view, month buttons, the puzzle tables). All pass.

## 0.5.0 - 2026-12-26
- **Timer style: Whole round or Each question.** Pick it on any game's start screen or in Settings; the phone remembers it.
  - Whole round (default) works as before: one countdown for the whole game.
  - Each question: every question has its own countdown, and the game ends after a set number of questions (for example Quick count 12 × 8 s, Colour clash 20 × 4 s, Number target 5 × 45 s). Running out of time shows "Time's up" and the answer, and counts as a miss.
- **Every game now has a countdown.** Memory grid gets 120 s for its six rounds (or a countdown for each answer); Back memory's bar shows the whole run (or each letter).
- **Puzzles count down** in both styles, by difficulty: Number grid 10 / 30 / 60 min, Light path 3 / 6 / 12 min, Who has what 3 / 6 / 10 min, Pipe link 2 / 5 / 10 min. The last 30 seconds show in red. Running out shows Time's up with Done | Try again; it doesn't count as solved.
- Tests: 43 Node tests, plus the headless-Edge drive, now 65 checks (new: both timer styles, questions running out of time, Memory grid's answer timer, the Settings switch, a puzzle running out of time). All pass.

## 0.4.1 - 2026-12-26
- **What comes next: the moving gap starts at level 3.** On levels 1 and 2 the gap is always last again, so beginners only have to continue the row. From level 3 it can be anywhere in the row.
- Tests: 43 Node tests (the gap test now checks it is last on levels 1–2), plus the headless-Edge drive. All pass.

## 0.4.0 - 2026-12-26
- **What comes next: the gap moves.** The missing piece can be anywhere in the row (first, middle or last), not only at the end. The question now reads "What goes in the gap?". It works for both shape rows and number rows.
- **Light path Hard (15×15) fits the screen width,** with no sideways scrolling.
  - Cells are about 22 px wide on an iPhone, so a tap anywhere in a mirror's cell flips it, not just on the mirror itself.
  - The board uses a little more of the screen edge, and stars are drawn bigger so they're easy to see.
- Fixed: in What comes next, the shape answers sat at the left edge of their buttons; they're centred now.
- Tests: 43 Node tests (new: the gap appears at different places, including first and last, and the answer fills it), plus a headless-Edge drive with 51 checks. All pass.

## 0.3.8 - 2026-12-26
- **Quick count, more colours at high levels.** From level 6 the dots come in colours: 2 colours on levels 6–7, 3 on levels 8–9 and 4 on level 10 (blue, orange, green, purple).
  - The colour to count changes every round and is written in that colour ("Count the **GREEN** dots").
  - Every colour in the round appears at least once, and at least 2 dots are the asked colour.
- Tests: 43 Node tests, plus a headless-Edge drive with 51 checks. All pass.

## 0.3.7 - 2026-12-26
- **Back memory shows a live count while you play,** under the letter: **Caught** (green, matches you tapped), **Missed** (orange, matches that went by untapped) and **Wrong taps** (red, MATCH on a letter that wasn't a match).

## 0.3.6 - 2026-12-26
- **Number grid fixed: proper boxes.** 0.3.4 misread "3×3 / 4×4 / 5×5" as the whole grid. It now means the box size:
  - Easy 9×9: 9 boxes of 3×3, numbers 1–9, 34 starting numbers.
  - Medium 16×16: 16 boxes of 4×4, numbers 1–16, 120 starting numbers.
  - Hard 25×25: 25 boxes of 5×5, numbers 1–25, 340 starting numbers.
  - Every grid has exactly one answer and can be finished with forced moves; the size makes Medium and Hard long.
  - **Faster maker:** a full grid is built from a pattern and shuffled, and the checks use bit masks. Hard takes about 0.06 s to make.
  - **16×16 and 25×25 on a phone:** cells stay about 38 px (tappable) and the board scrolls sideways, keeping its place as you fill numbers in. The number pad (9 per row) stays pinned at the bottom of the screen.
- Tests: 43 Node tests, plus a headless-Edge drive with 50 checks. All pass.

## 0.3.5 - 2026-12-26
- **Light path Hard is 15×15** (was 20×20), with 28 mirrors and about 5–6 stars. It still has exactly one answer, and it's faster to make (about 0.05 s on average). The board still scrolls on a phone.
- Tests: 43 Node tests, plus a headless-Edge drive with 50 checks. All pass.

## 0.3.4 - 2026-12-26
- **Number grid sizes:** Easy 3×3, Medium 4×4, Hard 5×5 (were 4×4, 6×6, 9×9).
  - 3 and 5 can't be split into equal boxes, so the 3×3 and 5×5 grids have no bold boxes: each row and column has each number once. The 4×4 grid keeps its four 2×2 boxes.
  - Starting numbers: 3 on Easy, 6 on Medium, 7–9 on Hard. Every grid has exactly one answer. Easy and Medium can be finished with simple moves; Hard needs more thinking.
- Tests: 43 Node tests, plus a headless-Edge drive with 50 checks. All pass.

## 0.3.3 - 2026-12-26
- **Pipe link:** the red dots on open pipe ends are gone. The line under the board still counts them ("12 open ends").
- Tests: 43 Node tests, plus a headless-Edge drive with 50 checks. All pass.

## 0.3.2 - 2026-12-26
- **Light path, much bigger and harder:**
  - **Easy:** 8×8, 10 mirrors, 3+ stars.
  - **Medium:** 10×10, 16 mirrors, 4+ stars.
  - **Hard:** 20×20, 36 mirrors, about 6–9 stars.
  - **Still exactly one answer.** A new solver follows the beam and only branches at mirrors it reaches, instead of trying every setting (2^36 would be impossible). It agrees with the old brute-force check on 150 test boards.
  - **Smarter stars:** when a second answer exists, the next star goes on a square only the real answer lights, so the board needs fewer stars.
  - A work limit keeps puzzle making fast: a board that can't be proven within it is redone. Hard takes about half a second on a PC (about 1.6 s at worst), so a phone may take a few seconds while "Making a puzzle…" shows.
  - **20×20 on a phone:** boards bigger than 10×10 keep cells about 40 px wide (tappable) and scroll sideways inside their frame. A hint says to swipe the board.
- **Pipe link: pipes have an outline.** Each pipe is drawn with a darker edge (dark grey, or dark blue once water reaches it), with rounded end caps and joints, so pipes stand out from the tiles. Dark mode uses a light outline.
- Tests: 43 Node tests (new: the beam solver agrees with brute force), plus a headless-Edge drive with 50 checks. All pass.

## 0.3.1 - 2026-12-26
- **Light path is harder on Easy and Medium too:**
  - Easy: 5×5 with 5 mirrors and 2 stars (was 4×4, 3 mirrors).
  - Medium: 6×6 with 7 mirrors and 3 stars (was 5×5, 5 mirrors, 2 stars).
  - Hard stays 7×7 with 10 mirrors and 4 stars.
  - Every puzzle still has exactly one answer.
- Tests: 42 Node tests, plus a headless-Edge drive with 50 checks. All pass.

## 0.3.0 - 2026-12-26
- **New daily puzzle: Pipe link.** Turn the tiles so every pipe joins one network from the water source in the middle, with no open ends. It's a 4th row in Daily puzzles, Play and Progress. Features, based on the common pipe-puzzle genre:
  - **Tap** a tile to turn it 90° clockwise.
  - **Lock tiles:** hold a tile for half a second, or switch on **🔒 Lock** and tap. Locked tiles are shaded and won't turn; tap again to unlock.
  - **Water flow:** pipes joined to the source turn blue as you go; the rest stay grey.
  - **Open ends** show as red dots, with a live count ("13 of 49 joined · 40 open ends").
  - **⌫ Undo** and **Reset**, a move counter and a timer. Solved times count toward your fastest per tier.
  - **Easy 4×4, Medium 6×6, Hard 7×7 with wrap-around:** pipes can run off one edge and come back on the other (dashed border).
  - Every puzzle has **exactly one solution**, checked by a solver when it's made. Tiles have 1–3 pipes; it's solved when there are no open ends and the water reaches every tile.
- **Light path is harder on Hard:** 7×7 with 10 mirrors and 4 stars (was 6×6, 7 mirrors, 3 stars). Still exactly one answer.
- **Next level button:** in Play, when a game ends with a level-up, the result shows **Done** on the left and **Next level (N)** on the right. It starts the new level straight away, skipping the intro. Otherwise the buttons are **Done** and **Play again**, with Play again now on the right too. The daily workout keeps its **Next game** button.
- Tests: 42 Node tests (new: Pipe link trees, one solution, wrap-around, open ends), plus a headless-Edge drive with 50 checks (new: all 3 Pipe link tiers solved with real taps, Lock mode, and Next level after a real level-up). All pass.

## 0.2.3 - 2026-12-26
- **Free-play puzzles:** on the "Solved!" screen, **Another one** is now the right-hand button, with **Done** on the left.
- Test drive: new check that solves a free-play puzzle with real taps, confirms the button order, and that Another one opens a new puzzle (42 checks, all pass).

## 0.2.2 - 2026-12-26
- **Daily workout card:** each game's level now sits on the right edge of its row, apart from the skill name.
- **Number target plays differently: build a formula.** Tap numbers and signs; they line up in a formula box (for example `9 − 7 + 8`), and the answer shows on the right as you go.
  - Every number must be used once; it's solved as soon as the formula equals the target.
  - × and ÷ are worked out before + and −, and the ( ) buttons change the order. Brackets are there at every level.
  - Buttons you can't use next are greyed out: a number can't follow a number, a sign can't follow a sign, and a used number tile greys out.
  - **⌫ Undo** removes the last tap, **Clear** empties the box, and **Skip** shows one answer. If every number is used but the result is wrong, it says what your formula makes.
  - Answers are worked out exactly (fractions such as 8 ÷ 3 are kept exact), so any correct formula counts.
- Tests: 38 Node tests (new: formula rules, maths order, and that every shown answer can be tapped in), plus a headless-Edge drive with 39 checks (new: tapping a real answer into the formula box solves it). All pass.

## 0.2.1 - 2026-12-26
- **Back to the 0.1.1 layout,** at your request: streak boxes, the workout card, puzzle buttons, Play tiles and Progress cards. The 0.2.0 list layout is gone. Kept from 0.2.0:
  - **The Figtree font** (bundled, works offline).
  - **The roomier spacing:** wider page margins, bigger headings, more padding in cards and rows, taller buttons.
- **New colours: light blue.** Pale sky background, light blue icon tiles and highlights, and sky-blue buttons. Button text stays readable: 4.7:1 contrast in light mode, with dark text on the lighter blue in dark mode.
- **New icon:** white tiles on sky blue, one yellow tile.
- **Progress:** the "play on two different days to see a chart" hint shows once at the top instead of under every game.
- The test drive keeps 0.2.0's fix: Edge picks a free debugging port each run.
- Before/after screenshots (0.1.1 vs 0.2.1): `screenshots/compare.html`.
- Tests: 35 Node tests, plus a headless-Edge drive with 38 checks. All pass.

## 0.2.0 - 2026-12-26
- **New look,** redesigned with the taste skill (design-taste-frontend, "inline" direction). Only the look changed; games, puzzles, levels and saved data are the same.
  - **Puzzle-book colours:** off-white paper, graphite text, pen-blue accent, marker yellow for highlights (lit squares, level-ups, the "tap the WORD" rule), and green/red for right/wrong. Replaces the stock purple. Dark mode follows the phone.
  - **Figtree font,** bundled inside the app (works offline; licence in `docs/OFL.txt`).
  - **Today opens on the workout itself.** The 5 games are a list, and the next one shows its instructions and the Start button in place. Tap any game to read about it there; tap again to close it. Start is always on the page. The streak is one line ("2 of 5 done · 3-day streak") instead of two big boxes.
  - **Puzzles:** one row per puzzle with an Easy / Medium / Hard switch; finished ones show a tick and your time.
  - **Play, Progress and Settings** use the same rows. Progress has no more stat boxes, and its "play on two days" chart hint shows once instead of under every game.
  - **Tabs** are plain text with a line over the open tab.
  - **New icon:** graphite with paper tiles and one marker-yellow tile.
- The taste skill's browser check found no problems at 1440, 1024, 768, 390 and 320 px wide, or with reduced motion.
- Test drive: Edge now picks a free debugging port each run, so a stale Edge left by an interrupted run can't answer instead. New checks: Today's rows open and close in place, and Start stays reachable.
- Before/after screenshots: `screenshots/compare.html`.
- Tests: 35 Node tests, plus a headless-Edge drive with 42 checks. All pass.

## 0.1.1 - 2026-12-26
- **Pick a level in Play.** Each game's intro has − / + buttons to choose any level from 1 up to the highest you've ever reached. It starts at your current level.
  - **A lower level is practice:** you get a score, but your level, best score and chart don't change. The result screen says "your level stays N".
  - **A higher level you reached before** (after dropping back) counts as normal and becomes your level once the game ends.
  - **Play again** keeps the level you picked.
- The daily workout still always uses your own level.
- Tests: 35 Node tests, plus a headless-Edge drive with 39 checks. All pass.

## 0.1.0 - 2026-12-26
- First version of **Daily Brain Workout**, a phone web app (PWA). It works offline, with no ads and no account.
- **Daily workout:** 5 one-minute games a day, picked by the date and ordered easiest first, with a day streak and best streak.
- **7 games, each with levels 1–10:**
  - Quick count
  - Colour clash
  - Maths sprint (on-screen keypad that checks itself)
  - What comes next (shapes and number rows)
  - Memory grid
  - Number target (+ − × ÷, whole numbers only)
  - Back memory (1 to 4 steps back)
- **Adaptive difficulty:** levels go up at 85% and down below 60%. Timed games also get harder as you go (up to 2 levels within one game).
- **3 daily logic puzzles × Easy / Medium / Hard,** the same for everyone each day:
  - Number grid (4×4, 6×6, 9×9)
  - Light path (flip mirrors to guide a beam past the stars)
  - Who has what (logic clues)

  Each puzzle is proven to have exactly one answer. Easy and Medium number grids can always be finished with simple moves (a cell with only one possible number, or a number with only one possible place); Hard may need more. Times are saved, with your fastest per tier.
- The day counts toward the streak as soon as the 5th game ends, even if you close the app on its result screen. When done, Today's button opens the day's summary.
- Memory grid adds at most 2 squares above the level's own in one game, so a strong player can actually level up.
- **Play tab:** practise any game, or endless new puzzles at any difficulty.
- **Progress tab:** a level chart per game, best scores, and puzzles solved with fastest times.
- **Settings:** backup to a file (Share sheet on the iPhone), restore (merges, never loses data), reset (Reset, then Cancel on the right).
- Own icon: a 2×2 tile grid with one tile lit.
- Light and dark mode follow the phone.
- Tests: 33 Node tests, plus a headless-Edge drive with 32 checks at iPhone size. All pass. Not yet tried on a real iPhone.
