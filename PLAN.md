# Daily Brain Workout: plan

A phone web app (PWA) like KhangJournal. It's a static site in `docs\`, works offline, and opens from the iPhone home screen. It has no ads, no account and no internet calls. All data stays on the phone, with a backup file you can save.

## Screens
- **Today**
  - **Daily workout**: 5 one-minute games picked from the 7 below by today's date, ordered easy to hard.
  - **Daily puzzles**: 3 logic puzzle types × Easy / Medium / Hard.
  - Your streak.
- **Play**: any game or puzzle, any time (free practice).
- **Progress**: streak, best streak, a level chart per game, and best scores.
- **Settings**: save/restore a backup, reset, version.

## Games (idea 1 = workout, idea 3 = number, idea 4 = memory)
| Game | Skill | Easy → hard |
|---|---|---|
| Quick count | counting at a glance | 3–5 dots shown for 1.2 s → 12–20 dots in 2 colours for 0.4 s, "how many blue?" |
| Colour clash | attention | 3 colours, pick the ink → 6 colours, and the rule switches between ink and word |
| Maths sprint | mental maths | 1-digit + → 2-digit ×, three-number sums with brackets |
| What comes next | patterns | repeating shapes → interleaved and growing number sequences |
| Memory grid | short-term memory | 3×3, 3 squares → 5×5, 9+ squares |
| Number target | arithmetic reasoning | reach 10 with 3 numbers using + − → 4 numbers with + − × ÷ |
| Back memory | working memory | same as 1 step back → 4 steps back, faster |

## Daily puzzles (idea 2)
| Puzzle | Easy | Medium | Hard |
|---|---|---|---|
| Number grid (each row, column and box has each number once) | 4×4 | 6×6 | 9×9 |
| Light path (turn mirrors so the beam hits every star) | 4×4, few mirrors | 5×5 | 6×6, many mirrors |
| Who has what (logic grid with clues) | 3 people × 2 facts | 4 × 2 | 4 × 3 |

Every puzzle has exactly one answer; a solver proves it when the puzzle is made.

## Difficulty
- **Easy to hard inside every game:** levels 1–10.
- **Adaptive:** each game remembers your level. If you score 85% or more, it goes up one; below 60%, it goes down one. The daily workout uses your own level, so it's personal.
- **Daily puzzles have fixed difficulty** (Easy / Medium / Hard). They're the same for everyone on the same day, because they're made from the date.

## Rules
- Every random choice comes from a seeded generator (the local date plus the game), never Math.random. So a day's workout and puzzles are fixed.
- Streak = consecutive days with the daily workout finished. Puzzles are counted separately.
- Original names and visuals; no copying any app's games, names or share format.
- Storage: localStorage, one JSON value; Settings has backup and restore.

## Tests
- `node --test` per file on the pure logic: seeded RNG, levels, streak, every generator at every level.
- The puzzle solvers prove exactly one answer across many seeds.
- Drive in headless Edge at phone width.
