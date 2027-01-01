# Survival report (#60, part of #33)

## The answer

**Keep 7 lives, 2 back per solved word, the boss refill and clubs at 10/20/35/55/80. Decide again from PostHog data. If something changes first, make it Classic's word schedule, not lives.** Nothing here is player data: every number is **simulated** (assumed players) or **arithmetic**.

- **Recovery is the big lever.** At 1 back, most casual runs again end by level 10. At 3 back, casual runs go further, but skilled runs get 1.5 to 2 times as long and, in Classic, repeat far more words.
- **Shorter club gaps barely matter to a casual player.** Gaps of 10 change nothing before level 21. Gaps of 7 leave the median level as it is and add boss rounds.
- **Classic is the weak spot.** The simulated casual player passes level 10 in 38% of Classic runs and 67% of Adventure runs. Classic's words turn medium at level 6 (Adventure's at 11), and moving medium words to level 11 closes the gap in the simulation (72%). Whether to do that is open.

**Owner evidence (one player, not a measurement):** about level 5, then about 8, before the easing of #183, #196 and #31; level 16 afterwards. The simulated casual Adventure median went 5, then 9 after #183, 13 after #196 and 14 today (earlier figures as recorded in [game-systems](../../.claude/reference/game-systems.md): 1000 runs, seed 7, the rules and words of the time). The direction and size agree; it does not calibrate the model.

## How this was run

- Code and words: commit `51b276c` (game rules and word bank as on main `9105ed9`). All words are drafts. Classic: Filmy pool, 75 words. Adventure: 296 words, with today's adaptive and category rules (#31, #243).
- 3000 runs per row, seed 7, stopped at 200 words (a run still alive then is "alive").
- **Assumed players.** Chance per guess of hitting a letter in the answer, easy/medium/hard: casual .60/.45/.30, skilled .75/.60/.45, plus .15 for a visible clue; otherwise the most common unused letter. They use power-ups greedily. They do not read hint chips, learn words, tire or quit.
- Command: `npm run simulate:game -- --difficulty classic|adventure --preset casual|skilled --seed 7 --runs 3000 --cap 200 [--config file.json]`.
- Config files: 1 back `{"livesBackOnSolve":1}`; 3 back the same with 3. Gaps of 10: `ladder` of 50/100/200/500/1000 Cr at 10/20/30/40/50 hits, `"ladderExtension":{"gapGrowth":0}`. Gaps of 7: the same at 7/14/21/28/35.
- `--config` cannot change the word schedule. The later-medium-words rows were passed to the unmodified simulator from a throwaway script outside the repo, which replaced `CLASSIC_RULES.schedule` in memory and ran the same command; its today row matched.
- The simulator already varied the ladder and the refund. It gained three measures (with tests): where runs end, healing, and words also drawn in the previous run.

## Arithmetic: wrong guesses a club gap allows

With 7 lives the 7th wrong guess on one word always ends the run. Without power-ups, and with no refund wasted, a gap of G words (boss included) allows at most `6 + back × (G − 1)` wrong guesses. A player with no more than `back` wrong guesses on every word never drains. An average is not enough: misses of 0, 0, 0, 7 average 1.75 and lose the run, because a refund at full lives is wasted.

| Back | Today: gaps of 10, 10, 15, 20, 25 | Gaps of 10 | Gaps of 7 |
|---|---|---|---|
| 0 (before #183) | 6 in every gap | 6 | 6 |
| 1 | 15, 15, 20, 25, 30 | 15 | 12 |
| 2 (today) | 24, 24, 34, 44, 54 | 24 | 18 |
| 3 | 33, 33, 48, 63, 78 | 33 | 24 |

## Classic (simulated, Filmy)

Run length in words is the level reached. "Boss wins" is per run, and each gives one Reveal. "Refund wasted" is the share lost because lives were full. Clubs need fewer hits on the shorter ladders.

| Player | Rules | Level reached p10 / p50 / p90 | Runs ending at level 1-5 / 6-10 / 11-20 / 21-35 / 36-55 / 56+ (%) | Lost on 1st boss | Reach 50 / 200 / 1000 Cr (%) | Boss wins | Refund wasted | Seen last run |
|---|---|---|---|---|---|---|---|---|
| casual | Today (2 back) | 7 / 10 / 18 | 1 / 61 / 36 / 2 / 0 / 0 | 23% | 38 / 0 / 0 | 0.4 | 35% | 3% |
| casual | 1 back | 6 / 8 / 10 | 6 / 86 / 8 / 0 / 0 / 0 | 14% | 8 / 0 / 0 | 0.1 | 29% | 2% |
| casual | 3 back | 8 / 14 / 22 | 1 / 41 / 45 / 12 / 0 / 0 | 22% | 58 / 0 / 0 | 0.7 | 44% | 4% |
| casual | Gaps of 10 | 7 / 10 / 18 | 1 / 61 / 36 / 2 / 0 / 0 | 23% | 38 / 0 / 0 | 0.4 | 35% | 3% |
| casual | Gaps of 7 | 7 / 10 / 18 | 2 / 50 / 44 / 4 / 0 / 0 | 31% | 62 / 2 / 0 | 0.8 | 37% | 3% |
| skilled | Today (2 back) | 10 / 24 / 61 | 0 / 14 / 30 / 25 / 19 / 12 | 10% | 86 / 32 / 2 | 1.9 | 50% | 23% |
| skilled | 1 back | 9 / 16 / 25 | 0 / 32 / 52 / 15 / 1 / 0 | 21% | 68 / 1 / 0 | 0.9 | 41% | 4% |
| skilled | 3 back | 16 / 51 / 122 | 0 / 7 / 17 / 17 / 14 / 43 (+1 alive) | 6% | 93 / 59 / 17 | 3.1 | 60% | 52% |
| skilled | Gaps of 10 | 10 / 25 / 66 | 0 / 12 / 30 / 23 / 17 / 17 | 10% | 88 / 38 / 20 | 2.6 | 50% | 26% |
| skilled | Gaps of 7 | 12 / 27 / 71 | 0 / 9 / 27 / 23 / 18 / 23 | 7% | 93 / 59 / 41 | 4.6 | 50% | 32% |

## Adventure (simulated)

| Player | Rules | Level reached p10 / p50 / p90 | Runs ending at level 1-5 / 6-10 / 11-20 / 21-35 / 36-55 / 56+ (%) | Lost on 1st boss | Reach 50 / 200 / 1000 Cr (%) | Boss wins | Refund wasted | Seen last run |
|---|---|---|---|---|---|---|---|---|
| casual | Today (2 back) | 10 / 14 / 23 | 2 / 31 / 55 / 11 / 1 / 0 | 27% | 67 / 1 / 0 | 0.8 | 32% | 8% |
| casual | 1 back | 6 / 10 / 16 | 7 / 63 / 29 / 0 / 0 / 0 | 38% | 30 / 0 / 0 | 0.3 | 23% | 7% |
| casual | 3 back | 10 / 19 / 34 | 1 / 22 / 43 / 27 / 6 / 1 | 20% | 78 / 7 / 0 | 1.2 | 42% | 9% |
| casual | Gaps of 10 | 10 / 14 / 23 | 2 / 31 / 55 / 11 / 1 / 0 | 27% | 67 / 2 / 0 | 0.8 | 33% | 8% |
| casual | Gaps of 7 | 7 / 14 / 21 | 2 / 26 / 54 / 17 / 1 / 0 | 24% | 72 / 10 / 1 | 1.1 | 36% | 8% |
| skilled | Today (2 back) | 14 / 31 / 63 | 0 / 6 / 24 / 34 / 23 / 14 | 6% | 94 / 37 / 3 | 2.2 | 40% | 14% |
| skilled | 1 back | 12 / 19 / 31 | 0 / 8 / 63 / 26 / 3 / 0 | 8% | 92 / 3 / 0 | 1.2 | 38% | 9% |
| skilled | 3 back | 17 / 48 / 118 | 0 / 6 / 12 / 22 / 21 / 37 (+3 alive) | 6% | 94 / 61 / 23 | 3.2 | 50% | 25% |
| skilled | Gaps of 10 | 14 / 30 / 65 | 0 / 6 / 24 / 31 / 23 / 16 | 6% | 94 / 44 / 18 | 2.9 | 41% | 15% |
| skilled | Gaps of 7 | 14 / 28 / 66 | 0 / 5 / 22 / 39 / 18 / 16 | 5% | 95 / 65 / 35 | 4.3 | 44% | 15% |

## Classic with medium words later (simulated, Filmy, 2 back)

| Player | Medium / hard from level | Level reached p10 / p50 / p90 | Reach 50 / 100 / 1000 Cr (%) | Seen last run |
|---|---|---|---|---|
| casual | 6 / 16 (today) | 7 / 10 / 18 | 38 / 2 / 0 | 3% |
| casual | 11 / 16 | 10 / 14 / 19 | 72 / 4 / 0 | 7% |
| casual | 11 / 21 (as Adventure) | 10 / 14 / 20 | 72 / 9 / 0 | 8% |
| skilled | 6 / 16 (today) | 10 / 24 / 61 | 86 / 57 / 2 | 23% |
| skilled | 11 / 16 | 15 / 24 / 61 | 95 / 58 / 2 | 25% |
| skilled | 11 / 21 | 16 / 28 / 58 | 94 / 77 / 2 | 26% |

- **It shows in every category.** Casual runs reaching 50 Cr, today then 11 / 21: Khana 49% to 84%, Safar 47% to 80%, Cricket 25% to 68%, Tyohar 53% to 89%. Filmy with seed 11: 72%. Filmy without power-ups: 26% to 62%.
- **It helps casual players more than 3 back** (72% against 58% reaching 50 Cr) and barely stretches skilled runs (median level 28, against 51 at 3 back).
- **11 / 21 is the better of the two.** With 11 / 16, hard words arrive five levels after medium ones.
- **Cost: more easy words repeat between runs.** Tyohar has only 18, and its casual share seen last run goes from 12% to 44%. Cricket's goes from 5% to 16%.

## What else the runs show (simulated)

- **The level-10 boss ends many casual runs.** In Adventure it takes 27 of the 33 runs in 100 that end by level 10, so lives alone may not be the fix there.
- **Power-ups matter.** With none used, casual runs passing level 10 fall from 38% to 26% (Classic) and 67% to 48% (Adventure). The assumed player spends the one Extra Clue and one Undo in nearly every run, and earns under one extra Reveal on average.
- **Repeats.** Adventure never repeats inside a run. In Classic, skilled players can use up the 75 Filmy words: 1.5 repeats a run on average today, 10 at 3 back. Tyohar (41 words) and Safar (54) already average 21 and 29.
- **Categories differ.** Casual Classic runs ending by level 10 today: Tyohar 47%, Khana 51%, Safar 53%, Filmy 62%, Cricket 75%.
- **Noise.** Seed 11 on today's, 1-back and gaps-of-10 rules stayed within 3 points of seed 7.
- **Clubs and bests.** Shorter gaps make every club cheaper: skilled runs reaching 1000 Cr rise from 2-3% to 18-20% with gaps of 10. Old bests keep their stored club but would no longer compare with new ones.

## Decision criteria (proposed; the owner sets them)

Read each mode separately.

- Take each player's **first 10 runs** only, so one keen player cannot decide it. A "player" is an install, not a person.
- **Counted run:** it has a `game_started`, and it either won the level-10 boss or was lost by level 10. Report runs abandoned or left open before that separately, with their last level.
- **Enough data:** at least 100 counted runs from at least 10 players. Arithmetic: at 100 independent runs a 50% share is still uncertain by about 10 points, and one player's runs are not independent.

| Share of counted runs | Keep today's rules | Change | Simulated casual today (Classic / Adventure) |
|---|---|---|---|
| Won the level-10 boss | 50% or more | under 35% | 38% / 67% |
| Lost by level 5 | 10% or less | over 20% | 1% / 2% |
| Passed level 55 | 20% or less | over 20%: do not ease | 0% / 0% |

Show Classic by category beside its total: the simulated level-10 pass rate runs from 25% (Cricket) to 53% (Tyohar).

Between "keep" and "change", collect more until the **review date**. On that date, with fewer than 100 counted runs or 10 players, report "not enough data" and the owner decides with the [#68](https://github.com/RosePinkDragon/fuzzy-waddle/issues/68) pilot. Otherwise decide from what exists plus the pilot. Also look at whether players start again after losing; agree a target once there is a first figure.

**If a change is needed** (one at a time, sizes are estimates):

| What the data shows | Try | Size |
|---|---|---|
| Nothing crosses a "change" line | Nothing | 0 lines |
| Classic fails, Adventure passes | Classic's medium words from level 11, hard from 21 (simulated above) | S: one config line, tests, BRIEF |
| Adventure losses cluster on the level-10 boss | An easier first boss (not simulated) | S to M: new rule for saved runs, tests |
| Both fail, mostly on ordinary words | 3 back | S: one constant, tests, BRIEF and README; about 5-8 files |
| Players who pass level 20 keep stopping between clubs | Gaps of 10 | M: ladder, tests, BRIEF; decide on old bests |

A run in progress keeps its saved rules, so any change reaches new runs only.

## PostHog events (#264) that confirm or overturn this

| Question | Events and fields (`src/game/playEvents.ts`) |
|---|---|
| Where runs end | `run_ended` with `outcome: lost`: `mode`, `level`. `game_started` counts the runs. |
| Passing level 10, the first boss | `word_finished` with `boss: true`, `level: 10`: `won` |
| Are players draining? | `word_finished`: `wrong − undone` per word by `level` and `difficulty`. Above 2 on average drains; below 2 does not prove a run is safe. |
| Wasted healing | Not sent. Rebuild lives per run from `wrong`, `undone`, `won`, `boss` in order. |
| Power-up use | `word_finished`: `reveals`, `clues`, `removes`, `undone` |
| Stopping without losing | Last `word_finished` level with nothing later. `run_ended` `abandoned` is sent only when a new run replaces it. |
| Playing again, minutes per run | `game_started` after a loss; event times |
| Word repeats, hard words | `word_finished.word_id` |

Limits: events come only from the live site and release builds; there is no run id (group by player, mode and, for Classic, category, in time order); failed sends are lost; the owner's own play cannot be separated. Use only runs that have a `game_started`, so that older saved rules are left out. Events carry no rules version: compare before and after a change by date and `game_started`.

## Open owner decisions (not decided)

1. **Move Classic to medium from 11 and hard from 21 now, or wait for PostHog?** The evidence is simulated only, but the effect is large and shows in every category. The game designer leans towards now, as its own issue.
2. **The review date.** Proposed: six weeks after the first live event.

## Still open

No human playtest has happened. The pilot in [#68](https://github.com/RosePinkDragon/fuzzy-waddle/issues/68) (6 to 8 casual testers, production ladder, no test hooks) stays open; record level reached, why they stopped, power-up understanding and whether they played again. PostHog shows what happened, not whether it felt fair.
