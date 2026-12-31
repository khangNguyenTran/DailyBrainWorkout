# Daily Brain Workout

A brain-training web app for the phone. It's a home-screen app like KhangJournal: it works offline, with no ads, no account and no internet calls. Everything stays on the phone.

## What's in it
**Today**
- **Daily workout**: 5 one-minute games, picked by the date and ordered easiest first. Finishing all 5 counts toward your **day streak**.
- **Daily puzzles**: 5 puzzles × Easy / Medium / Hard (and Hell). After a solve the buttons are one per line: **Next level** (the next difficulty), **Another one** (Play only), **Done**. They're the same for everyone on the same day and new each day. Your time shows on the button.

**Play**: practise any game, reflex game or puzzle, any time.

**Daily reflex** (on Today, optional): one go at each reflex game. It doesn't count for the streak.

**Progress**: day streak, best streak, a level chart for each game, best scores, and puzzles solved with your fastest times.

**Settings**: timer style, Car escape's move limit, save a backup, restore one, reset.

### Reflex games (their own group, not in the daily workout)
| Game | What you do | Gets harder by |
|---|---|---|
| Go! | Tap the panel the moment it turns green; 10 tries, scored by your middle time in ms (lower is better). Tapping before green, or under 100 ms (a guess), is a false start | Longer, less predictable waits; from level 4 fake yellow/blue flashes; a faster time counts as good (500 ms at level 1 down to 338 ms at level 10) |
| Jump | Two runners, one in each half of the screen: tap a half to make its runner jump the blocks (two thumbs work). One hit ends the round; score = blocks cleared | Faster start and more speed-up, blocks closer together, wide blocks from level 5; level-up target 15 + 3 × level blocks |
| Crossing | Cars drive through a crossroads; tap a car (or anywhere on its road) before the crossing to hold it at the stop line, tap again to let it go (a held car flashes, then goes anyway). Two cars touching ends the round; score = cars through | Faster, busier traffic, less patience; two-way roads from level 5; target 15 + 3 × level cars |
| Dodge | On a 3×3 board, an arrow warns of a bolt about to sweep a row or column; swipe (or tap a cell next to you) to step out of it. One hit ends the round; a puzzle-style countdown runs for the target time, and lasting to the end is a level-up round. Score = seconds survived | Shorter warnings, faster bolts, more often; two at once from level 4; fake (dashed) arrows from level 7; target 20 + 4 × level seconds. There's always a safe cell |

Their levels move like the other games: 85% or more of the target (good tries in Go!, blocks in Jump, cars in Crossing, seconds in Dodge) moves you up, under 60% down. Rounds end by themselves, so the timer setting doesn't apply. Reflex games have no start screen and no "Tap to start": each starts the moment it opens.

### Games (levels 1–10, easy to hard)
| Game | What you do | Gets harder by |
|---|---|---|
| Quick count | Dots flash; pick how many | more dots, shorter flash; from level 6 coloured dots (2, then 3, then 4 colours): count only the colour asked |
| Colour clash | Tap the ink colour of a colour word | more colours; from level 6 the rule sometimes switches to "tap the word" |
| Maths sprint | Solve sums on a keypad (checks itself) | 1-digit + up to 2-digit ×, brackets, mixed |
| What comes next | Pick what goes in the gap (last at first; from level 3 it can be anywhere in the row) | repeating shapes, then growing, alternating and interleaved number rows |
| Memory grid | Repeat the order squares lit up (6 rounds) | bigger grid, more squares; +1 square after each right round |
| Number target | Tap numbers and signs to build a formula that makes the target (each number once; brackets allowed) | 3 numbers with + − up to 4 numbers with all four signs |
| Back memory | Tap MATCH when a letter equals the one N steps back; a live count shows caught, missed and wrong taps | N goes 1 → 4, letters come faster |

Inside a timed game it also gets harder as you go: one level up every few right answers, at most 2.

**Adaptive levels:** each game remembers your level. Score **85% or more** and it goes up one; **under 60%** and it goes down one.

**At the top level (10)** the daily workout plays that game at a random level from 1 to 10, picked by the date (Today shows it, marked "random"). It counts for the workout and streak but doesn't change your level, best score or chart.

**Choosing a level in Play:** use − / + on a game's intro to play any level from 1 up to the highest you've reached.
- A level below yours is **practice**: it's saved, but it doesn't change your level, best score or chart.
- A higher level you reached before counts as normal.
- The daily workout always uses your own level.
- After a game in Play the buttons are one per line: **Next level** (when it's open: after a level-up, or after practice below your best; it starts straight away), **Play again**, **Done**.

### Timer
Pick the style on any game's start screen or in Settings (remembered on this phone):
- **Whole round** (the default): one countdown for the whole game (60 s for most games, 90 s for Number target, 120 s for Memory grid). Answer as many as you can.
- **Each question**: every question has its own countdown and the game ends after a set number (Quick count 12 × 8 s, Colour clash 20 × 4 s, Maths sprint 15 × 10 s, What comes next 10 × 12 s, Number target 5 × 45 s, Memory grid 3 s + 1.2 s per square for each answer). Running out of time counts as a miss and shows the answer.
- Back memory moves at its own pace; its bar shows the whole run or each letter.

| Puzzle | Easy | Medium | Hard | Hell (Today: after today's Hard is solved; Play: after any Hard is solved) |
|---|---|---|---|---|
| Number grid: each row, column and bold box has each number once | 6×6 (boxes of 2 rows × 3 columns) | 9×9 | 16×16 (the board scrolls) | 25×25 (the board scrolls) |
| Light path: flip mirrors so the beam lights every star and reaches the exit (an arrow a second rides the beam to show its direction) | 8×8, 10 mirrors | 10×10, 16 mirrors | 15×15, 28 mirrors | 15×15, 32 mirrors, 7 stars |
| Who has what: work out who has which item from the clues (clues about one person are one sentence) | 3 people × 2 facts | 4 × 2 | 4 × 3 | 4 × 4 |
| Pipe link: turn tiles so every pipe joins one network from the water source, no open ends (tap = turn, hold or Lock = lock; blue = joined) | 4×4 | 6×6 | 7×7, pipes wrap around the edges | 9×9, wrapping |
| Car escape: drag the bricks along their row or column so the red brick can drive out the exit on the right; grey blocks never move | 6×6, 10–16 moves at fewest | 6×6, 18–28 | 7×7 with 1 block, 30–37 | 8×8 with 2–3 blocks, 38 or more |

Every puzzle has a **countdown** set by its difficulty, in both timer styles: Number grid 5 / 10 / 30 / 60 min, Light path 3 / 6 / 12 / 15 min, Who has what 3 / 6 / 10 / 15 min, Pipe link 2 / 5 / 10 / 15 min, Car escape 3 / 6 / 10 / 15 min (Easy / Medium / Hard / Hell). When it runs out, the result shows Time's up with Try again, Show and Done (one per line) (Show displays the solved puzzle, with your own board from when time ran out under it), and the puzzle doesn't count as solved.

**Hints: 9 a day**, shared by every puzzle (Today and Play). They don't come back until tomorrow. A hint puts one right piece in place and locks it (in Car escape it makes the next move of the shortest way out). Hinted solves count as solved but not as a fastest time.

**Car escape move limit** (a tick box on its start screen and in Settings, on by default): every board must be solved within the fewest moves plus 15 (Easy), 12 (Medium), 8 (Hard) or 3 (Hell). Moves left shows at the top; Undo gives the move back; there's no Reset. Running out ends it like Time's up.

Car escape shows the fewest moves under the board, and Show plays that shortest way out. Its boards come from a bank (300 each for Easy and Medium, 150 each for Hard and Hell) made ahead of time on the PC (`tools/make_cars.mjs`), because finding hard ones takes seconds each; a day's board is picked from it by the date and is sometimes flipped top to bottom.

Every other puzzle has **exactly one answer**. A solver checks this when the puzzle is made, and the tests check it over hundreds of puzzles. Number grids can always be finished with forced moves (a cell with only one possible number, or a number with only one place in its row, column or box); Hard and Hell are long because of their size.

### Progress
- Streak, best streak and number of workouts.
- An activity calendar (Grid | Month, like KhangJournal): darker = more done, ✓ = daily workout finished; tap a day to see what you played.
- A level chart for each game, and a Solved / Fastest table (Easy to Hell) for each puzzle.

## Install on the iPhone
The app is on GitHub Pages: **https://khangnguyentran.github.io/DailyBrainWorkout/** (code: https://github.com/khangNguyenTran/DailyBrainWorkout, Pages serves `main` / `docs`).
1. Open the address in **Safari**.
2. Tap **Share** → **Add to Home Screen**.
3. Open it from the home screen once while online. After that it works offline.

**Removing the app from the home screen deletes its data.** Save a backup first (Settings → Save a backup file). Restoring adds the backup to what's already there, so nothing is lost.

### Try it on the PC
From this folder, run `python -m http.server 8000 -d docs` and open `http://localhost:8000` in Edge. Press F12 and turn on the phone view for the real size.

## Files
| Path | What it does |
|---|---|
| `docs/index.html`, `app.css` | The page and styles: light blue colours, Figtree font; light and dark follow the phone |
| `docs/font.css`, `OFL.txt` | The bundled Figtree font and its licence (keep them together) |
| `screenshots/compare.html` | Before/after screenshots of each redesign |
| `docs/core.js` | Seeded random numbers, dates, levels, streaks, saved data, backup merge |
| `docs/games.js` | Question makers for the 7 games, all levels |
| `docs/reflex.js` | The reflex games: their rules and screens |
| `docs/puzzles.js` | The puzzle makers and their solvers |
| `docs/cars.js` | The Car escape board bank (made by `tools/make_cars.mjs`; don't edit by hand) |
| `docs/play.js` | The game and puzzle screens |
| `docs/app.js` | Tabs, the workout flow, progress, settings, backup |
| `docs/sw.js` | Offline cache: **bump `CACHE` on every change** |
| `tools/make_icons.py`, `tools/icon-source.png` | Makes the icons from the brain-lifting-weights picture (needs Pillow) |
| `tools/drive.mjs` | Plays everything in headless Edge at iPhone size |
| `tools/make_cars.mjs` | Makes the Car escape bank on all cores: `node tools/make_cars.mjs 300 [tier ...]` (naming tiers remakes only those, keeping boards that still fit) |
| `tools/snapshot.py` | Copies the current version into `versions\` (5 newest kept) |

Every random choice comes from a generator seeded with the date (and the game or puzzle), so a day's workout and puzzles are fixed. Free play seeds from the clock.

## Tests
- `node --test tests/core.test.js`, then the same for `tests/games.test.js`, `tests/puzzles.test.js` and `tests/reflex.test.js`. Give one file at a time: a folder argument fails on Node 24. They cover:
  - seeded random numbers, dates, levels, streaks and backup merge;
  - every game at every level: answers correct, choices distinct, number targets solvable;
  - every puzzle tier: exactly one answer, no wasted clues, fast enough for a phone.
- `node tools/drive.mjs [screenshot folder]` runs the app in headless Edge at iPhone size and checks:
  - all 7 games reach their result screens (with the page clock sped up);
  - all 20 puzzle tiers can be solved with real taps, Hell opens only after Hard, and every screen fits the phone width;
  - both timer styles, questions running out of time, and a puzzle running out of time;
  - the streak, saved data surviving a reload, offline mode, and no script errors.

## New version
1. Change `VERSION` in `docs/app.js` and `CACHE` in `docs/sw.js`.
2. Add an entry at the top of `CHANGELOG.md`.
3. Run the tests.
4. Run `python tools/snapshot.py`.
5. Commit and `git push`. Pages updates in a minute or two; the phone gets the new version the next time the app is opened online.
