# Game systems

How a run works, and the rules that must keep holding. Read this before reviewing or changing gameplay: lives, difficulty, words, bosses, milestones, power-ups or saving. For where the code lives, see [codebase-map.md](codebase-map.md).

**Source of truth:**
- Intended rules: [BRIEF.md section 3](../../BRIEF.md#3-game-rules), plus [README "Decisions made while building"](../../README.md#decisions-made-while-building-please-check) for calls the brief left open.
- Built behaviour and every number: [`src/game/config.ts`](../../src/game/config.ts) and the modules it feeds.

This sheet names the numbers' homes instead of copying them. If code and the brief disagree, list it under Disagreements below rather than picking one.

*Last checked against `2df9783` plus #94 (2026-11-05); the Saved runs section also covers #132.*

## The run loop

`src/game/run.ts` is a pure state machine: `ready → playing → solved → ready …`, with `milestone` after a boss round and `over` when lives run out. `src/hooks/useRun.ts` drives it for runs through the run controller (below): the controller draws words, waits `SOLVED_PAUSE_MS` after a solve and saves every transition, and the hook adds the app lifecycle and the wrong-guess haptic. `src/hooks/useChallenge.ts` drives a challenge word. `useFlopDelay` holds the board for `FLOP_DELAY_MS` before the flop or challenge result screen.

| System | Rule (where the numbers live) | Code | Tests |
|---|---|---|---|
| **Hits** | Each solved word is +1 hit. A run is endless until lives run out. | `run.ts` `settleIfSolved` | `lives.test.ts`, `milestones.test.ts` |
| **Lives** | They carry over from word to word, and a wrong guess costs one. Max lives and pre-locked marks per difficulty are in `DIFFICULTY_RULES`. The sign always shows `LIVES_MARKS` marks. | `run.ts` `guess`, `difficulty.ts` `lifeMarks` | `lives.test.ts`, `difficulty.test.ts`, `gameConfigRules.test.ts` |
| **Difficulty** | Each difficulty sets lives, which clues show, and which word tiers it draws (`DIFFICULTY_RULES[d].pool`). | `difficulty.ts` | `difficulty.test.ts` |
| **Word pools** | `poolFor(theme, difficulty)`. Each theme draws only from its own category. Drafts are playable while `INCLUDE_DRAFT_WORDS` is true. | `src/data/words/index.ts` | `wordBank.test.ts` |
| **Shuffle bag** | One bag per theme and difficulty, saved between runs, with no repeats until the pool is used up. IDs that leave the pool are dropped. | `shuffleBag.ts` `drawNext` | `shuffleBag.test.ts` |
| **Milestones** | Club ladder from `CLUB_LADDER`, continued by `LADDER_EXTENSION` after the last rung. | `milestones.ts` `Ladder` | `milestones.test.ts`, `gameConfigRules.test.ts` |
| **Boss rounds** | The word that would reach the next club. It's drawn at random from the top `BOSS_CANDIDATES` by `bossScore` (harder tier, then more distinct letters, then length). | `shuffleBag.ts` `drawBoss`, `run.ts` `nextIsBoss` | `shuffleBag.test.ts`, `milestones.test.ts`, `gameConfigRules.test.ts` |
| **Boss reward** | Clearing it refills lives to the difficulty's max, gives `MILESTONE_REWARD`, and shows the milestone (win) screen. | `run.ts` `settleIfSolved` | `lives.test.ts`, `powerUps.test.ts`, `gameConfigRules.test.ts` |
| **Power-ups** | Four slots, the same in every theme (only names and icons change). Starting counts are in `START_POWER_UPS`. A slot is usable only when it would do something (`canApply`). | `powerUps.ts` | `powerUps.test.ts`, `gameConfigRules.test.ts` |
| **Answers** | Uppercase, canonical spelling. Only A–Z can be guessed. Spaces split words, and digits and punctuation are revealed automatically. | `answer.ts` | `answer.test.ts` |
| **Tiles** | Wrap at word breaks and shrink between the max and min size until the answer fits. | `tileLayout.ts` | `tileLayout.test.ts` |
| **Bests** | One per theme and difficulty: hits and club. The saved-run core (below) settles them only when a run ends (loss or abandonment), never lowers a positive best, and reads zero-only as not played. Home and the picker read them through the store (`runController.ts` `bestForTheme`, `inspectSlots`), never the old `best:` keys. A club no longer saves a best: only a loss or an abandoned run does. | `runSnapshot.ts` `settleBest`, `runController.ts` `bestOf` | `runSession.test.ts`, `runStore.test.ts` |
| **Challenges** | A link carries the word ID, never the answer. It plays one word with that word tier's rules, and lives don't matter beyond that word. | `src/app/c/[wordId].tsx`, `hooks/useChallenge.ts`, `lib/share.ts` | `share.test.ts` (links and `shareText`), `challengeRunStoreGuard.test.ts` (nothing is written) |

## Game config (simulation only)

`src/game/gameConfig.ts` makes the economy rules injectable so the balance simulator (#46) can run proposed numbers through the real game code. The live app never passes a config and always plays the defaults.

**The whitelist.** Nothing else is injectable:

| `GameConfig` field | Default comes from |
|---|---|
| `lives` (by difficulty) | `DIFFICULTY_RULES[d].lives` |
| `ladder` | `CLUB_LADDER` (never `TEST_CLUB_LADDER`, so a baseline can't pick up a build-time switch) |
| `ladderExtension` | `LADDER_EXTENSION` |
| `startPowerUps` | `START_POWER_UPS` |
| `milestoneReward` | `MILESTONE_REWARD` |
| `removeWrongCount` | `REMOVE_WRONG_COUNT` |
| `bossCandidates` | `BOSS_CANDIDATES` |

**How it works:**
- `defaultGameConfig` is built from `config.ts` and frozen. Only `config.ts` changes live numbers.
- Config is an optional last argument, like `ladder`: `maxLives`, `livesLeft`, `settleIfSolved`, `guess` and `applyPowerUp`. Where a function already takes the single value (`startRun`'s `powerUps`, `drawBoss`'s `candidates`), pass `config.startPowerUps` or `config.bossCandidates` to it.
- Pass a matching ladder and config together: `ladderFor(config)`, then `config`. `Ladder` grows lazily and is built once, so the two can drift apart if built separately.
- `rulesFor` and the hooks take no config. A saved run's screens take its `SavedRules` as an optional `rules` prop (`GameView`, `MilestoneView`, `FlopView`, and `CluePanel`'s `clues`), and `lifeMarks` takes the run's starting lives as an optional third argument. Without them (a challenge) the screens show the live values, and `lifeMarks` keeps using the live `locked` marks.
- The config is never stored on `RunState`. A saved run carries its own copy in the snapshot's `rules` (see Saved runs below).
- `mergeGameConfig(base, override)` merges `lives`, `ladderExtension` and `milestoneReward` one level deep. Arrays and numbers replace.
- `validateGameConfig(unknown)` takes parsed JSON and returns `{ ok: true, config }` or `{ ok: false, errors }` with every error and its path. It rejects: unknown keys, non-integers, negative counts, lives outside 1 to `LIVES_MARKS`, fewer than 2 rungs, hits or crore that don't strictly increase, a negative `gapGrowth` (the ladder would stop growing), `croreEvery` or `bossCandidates` or `removeWrongCount` below 1, `startPowerUps` not of length `POWER_UP_SLOTS`, and a reward slot outside the slots. A reward `amount` of 0 is allowed.
- **The simulator** (#46, `scripts/simulate/`) reaches these rules only through `bindRules(config)` in `scripts/simulate/rules.ts`, which applies `ladderFor(config)`, the config, `startPowerUps` and `bossCandidates` in one place. A test scans the other simulator files so none can call a config-taking rule directly and fall back to the live defaults. Its `drawWord` copies how `drawInto` in `src/game/runSession.ts` draws a word (boss word or next from the bag, then `beginWord`). Keep the two in step: #31 (stage pools) changing that draw also changes `drawWord`. A test in `scripts/simulate/__tests__/simulate.test.ts` reads `runSession.ts` and fails when `drawInto` stops calling the functions `drawWord` mirrors.
- The simulator models invariant 1 (a fresh `startRun` for each run) and invariant 2 (bags `carry` between runs by default, `reset` as a labelled scenario). It flags, and still runs, a `lives` value whose lives plus pre-locked marks aren't `LIVES_MARKS`.
- **Simulator calibration check (documented, not a test, so word changes don't break CI).** The player presets are assumptions, not player data. Run `npm run simulate:game -- --runs 1000 --seed 7 --theme filmy --difficulty easy --preset casual --power-ups greedy`. At the last check it printed hits p10/p50/p90 5/8/18 and 32.3% reaching club 1. The target is a median of 6 to 10 hits with 20% to 45% reaching club 1. If a word-bank change moves it outside that, retune `PRESETS` in `scripts/simulate/players.ts` with the `game-designer`. Results are sensitive to the preset: compare paired deltas, never absolute numbers, and run the other preset or policy as a sensitivity pair.
- Tests: `gameConfig.test.ts` (validator and merge) and `gameConfigRules.test.ts` (defaults match the constants, seeded runs are identical with and without the default passed, and each setting changes what it controls).
- When a new tuning value becomes injectable, add it to the type, the default, the validator and a test that shows it changes behaviour.

## Saved runs (#32; core #58, controller #93, picker and route #94, version 2 #132)

The core is pure, and `src/lib/runController.ts` (#93) is the one layer the app uses to reach it. Home, the difficulty picker and the run route (through `useRun`) all go through it. See [codebase-map.md](codebase-map.md) for the files.

- **One document per theme + mode** (`SlotDoc`, key `run:<theme>:<mode>`; a mode is a difficulty so far, and `RunMode` also names `classic`, which this build can't read or write yet): schema and rules versions, the `mode`, run identity (`runId`) and `revision`, the rules the run began under, the complete `RunState`, the matching bag, the positive best, the best at the start, and the terminal outcome. One completed write is one transition, so a restart sees either the old complete document or the new one.
- **Original rules.** `SavedRules` freezes lives, ladder and extension, starting and reward power-ups, remove count, boss candidates, clue levels, chips visibility, word tiers and how words are drawn (`draw`, today always `{ kind: 'bag' }`). Every action runs through `reduce` under `doc.rules`, so a later change to `config.ts` doesn't reach a run in progress. `currentRules()` is what a new run captures. Changing what an action does with these rules means bumping `RULES_VERSION` and appending a migration step (below): an unsupported document keeps only its best and bag, so the run in progress is replaced (visibly). Presentation reads them too (#95): the run route passes `doc.rules` to the game, milestone and flop screens, which take the lives (`lifeMarks`, `livesLeft`), ladder (`ladderOf(rules)`), clues, reward chip (`rules.config.milestoneReward`) and power-up availability (`canUse(run, slot, rules.clues)`) from it, and the picker's lives sign does the same. Pool selection reads `rules.pool` in `drawInto`. A challenge has no saved run and shows the live rules.
- **Versions and migration (#132).** `SCHEMA_VERSION` and `RULES_VERSION` are both 2. Version 2 added `mode` (the slot; equal to `difficulty` for every run so far) and `rules.draw`. `parseDoc` first runs the document through `upgradeDoc` (`src/game/runMigration.ts`, pure): a chain of steps, each from one (schema, rules version) pair to the next, that only add fields and keep `runId`, `revision`, run, bag, best and terminal as they were. The 1/1 step sets `mode = difficulty` and `draw = { kind: 'bag' }`, so a saved v1 run resumes with the same word, lives, power-ups, bag and best and shows no recovery notice. **The upgrade happens in memory:** `open` writes nothing, and the run's next action saves it as version 2 with the same `runId` and `revision + 1`, so the store's stale check works as before. Any pair with no step (1/2, 2/1, a newer version, a missing `schema`) is `unsupported`, with its best and bag salvaged; a v1 document that was corrupt is still `corrupt`. `mode: 'classic'` and a `draw` of any kind but `bag` are rejected as corrupt until the Classic slot exists. **Rollback:** an older build reads a v2 document as unsupported and replaces the run in progress (best and bag are kept). The same happens to a web tab still running the old build after a deploy: the store treats an unsupported document as nothing stored, so that tab never gets `stale`, overwrites the v2 document with a v1 one, and the two tabs can overwrite each other (a settled best can drop). This build can't fix it, and every later version bump has the same risk. To change the layout again: bump the versions and append a step. `src/game/__tests__/v1Fixtures.ts` holds schema 1 documents captured from main before this change, with the seeded draws main made from them; keep them passing.
- **Never saved: `ready`.** A transition and its draw happen together (`continue`, `newRun`, the first word), so a saved run is `playing`, `solved`, `milestone` or `over`. A saved `ready` fails validation and is recovered.
- **Exactly once.** A solve, boss reward, refill or loss changes the document once and bumps `revision`. The store rejects an action made on an old `runId` or `revision` (`stale`), and runs one operation per slot at a time. A loss or abandonment settles the best in the same write that sets `terminal`. Terminal runs never resume; only `newRun` leaves them. `newRun` settles any in-progress score, keeps the bag and best, and starts a fresh run in one write.
- **Bests.** Updated only on loss or abandonment. A zero-hit ending changes nothing and a zero-only best is stored as `null`. A best carries the club (crore) it was settled with, and the home and game-over screens name that stored club and never look the hits up in another ladder (#104). `bestToShow` picks the best for the flop screen: a stored best with at least the run's hits as stored, otherwise the run's own club. A stored `club: null` means no club was reached and is shown that way.
- **Recovery outcomes** (`runStore.ts`): `saved` (resumed, started or migrated), `recovered` (corrupt or unsupported data replaced by a fresh run), `unsaved` (read or write failed: playable, never claimed as saved), `terminal`, and `empty` (no word to play). Writes are blocked whenever a read needed for recovery failed, so an unreadable legacy best or bag is never overwritten with a blank. Legacy bag and best keys seed a slot only when it has no document.
- **Changed content.** Only a `playing` word is checked on open. If it's missing, out of the pool or has a new answer, one replacement is drawn (same boss status, saved bag and rules), word effects are cleared, and reveal, clue and remove uses are refunded (remove uses = removed letters divided by the remove count, rounded up, so a partial use counts). Undo stays spent. Hits, lives, club and other charges stay. Solved, milestone and finished stages are kept as earned history: no replay, no refund, and continuing draws the next word once.
- **Challenges** never use this core: the challenge route (`src/app/c/[wordId].tsx`) plays through `useChallenge`, which keeps local state and must not import `runStore` or `runController` (nor touch a `run:*` key), which is the structural guarantee. `challengeRunStoreGuard.test.ts` walks every module the route imports and fails if one reaches `runStore`, `runController` or `useRun`, and it renders `useChallenge` through a win and a loss to check that nothing is written to storage.
- **One shared store.** Screens use the module-level `runStore` from `src/lib/runStore.ts`. `act` only works on a slot this store has `open`ed (otherwise `stale`, so word content is always reconciled first) and re-reads storage before writing, so a second store (another web tab) gets `stale` instead of overwriting a newer run. That `stale` also makes the store forget its own run, so the caller must `open` (which adopts the stored run) before acting again. The re-read compares with the last run id and revision this store knew storage held (loaded or written successfully), so it still applies after failed writes, when the in-memory run is ahead of storage; it is skipped only after a failed read. `open` retries an unsaved run: a failed write is rewritten, unless the re-read finds another store changed the slot, in which case the stored run (or its terminal result) is resumed instead; after a failed read it prefers a stored run, or saves the in-memory one with the best merged in. A temporary read failure keeps the run the store already saved (after a stale there is none, so a read failure gives a fresh unsaved run).
- **The run controller** (`createRunController(theme, difficulty)`, plain TypeScript over the shared `runStore`; hooks wrap it with `useSyncExternalStore`). Its snapshot is `{ phase: loading | ready | empty | recoveryPending, doc, saved, notice, isNewBest }`, a new object on every change.
  - **Opens once.** `start()` is idempotent and `dispose()` only stops timers, so a StrictMode remount can't open (draw or migrate) twice.
  - **In order.** Actions (`press`, `usePower`, `keepPlaying`, `restart`) go through one queue, each sent with the document the last one returned. An action is dropped if the run changed, if `keepPlaying` isn't on a milestone, or if `restart` isn't on a terminal run. `stale` drops the queue and `open`s once; a dropped action is never retried.
  - **Solved pause.** One timer per solved `runId:revision` queues `continue`, whether the doc came from an act, the first open or a re-open. `leave()` cancels it; `return()` re-opens once (repeats are merged) and re-arms it.
  - **Lifecycle** comes from `subscribeLifecycle` in `src/lib/device.ts`: native `AppState` (`background` leaves, `active` after a leave returns, `inactive` ignored), web `visibilitychange` and `pagehide` / `pageshow` with `persisted` (never `AppState` on web). If the app is already hidden when it starts (`AppState.currentState` is `background`, or `document.visibilityState` is `hidden`), `onLeave()` is called at once.
  - **Recovery.** `start()` inspects first; corrupt or unsupported data whose notice hasn't been shown this session gives `recoveryPending` instead of opening (so the picker can show the approved notice). A `recovered` open for an unshown slot is recorded in a module registry (`pendingRecoveries`, `markRecoveryShown`). A tap goes through `tapRecoveryCard(theme, difficulty)` when the card is `recovery` **or** the slot is in `pendingRecoveries(theme)` (a slot can have a pending notice while its card shows `fresh` or `saved`, for example after `startNewRun` returned `'changed'` on bad data); every other tap navigates directly. The first tap on an unshown notice marks it shown, takes it out of the registry and returns `'show notice'`; any later tap, or a notice already shown, returns `'navigate'`. Because the helper empties the registry entry, the picker builds the notice from the card's `reason` and `best`, or from an entry it read before the tap, never from the registry afterwards. A successful action that lands on a different `runId` clears the `wordReplaced` notice.
  - **The route.** `useRun` holds one controller for the route's lifetime and makes a new one once a recovery notice has been shown (a controller that found bad data stays in `recoveryPending`). It subscribes to the lifecycle and calls `start()` in one effect, and cleans up with `off()` then `dispose()`. The run route renders nothing while `loading`, redirects to the picker on `recoveryPending` and `empty`, and shows the replaced-word sheet while `notice` is set (its Android back dismisses it). A lost run that is reopened shows its flop screen again and is never resumed. The replaced-word notice belongs to one controller, so a process death or web reload before it is dismissed loses it (accepted: the word is already replaced and the refunds are in the document).
  - **The picker** (Picker layout A, #57): a saved slot expands with Resume and New run; every other slot is a plain card. A terminal slot's card calls `startNewRun` with its finished run's id first. New run opens a sheet that says what will be saved (derived from `settleBest`, so it matches the write) and keeps the run by default; confirming calls `startNewRun`. The UI never sends `abandon`. Unsaved cards show NOT SAVED; the game shows a strip (or a header chip on compact screens). Challenges stay unsaved.
  - **Picker helpers.** `inspectSlots` maps each slot to a card (`saved` with its `unsaved` cause, `fresh` with the best and the finished run's id, `recovery`, `unavailable`). `startNewRun(theme, difficulty, seenRunId)` opens, and sends `newRun` only if the stored run is still the one the player saw; otherwise it returns `'changed'` and sends no `newRun` (the open itself may have started, migrated or recovered a run, and a recovery is recorded for the picker's notice). `runStore.inspect` reports `unsaved` on `resumable` and `terminal`.
- **Retired themes (#124).** Masala Mix was removed. Any `run:masala:*` (and legacy `best:`/`bag:`) keys left in a player's storage are never read, migrated or deleted: nothing iterates storage, and `/play/masala` redirects home like any unknown theme. Challenge links never named a theme (`/c/<wordId>`), so links shared from a Masala run still open, in the word's own category; a link naming masala shows the bad-link screen. `masalaRetired.test.tsx` and a `runStore.test.ts` case cover it.
- **Limits.** A killed process can lose an uncommitted write, and there is no multi-device sync (a second tab is only guarded by the stale re-read, which can't help while storage is unreadable).
- Tests: `runSession.test.ts` (document validation and transitions), `runMigration.test.ts` (v1 fixtures, golden draws, unsupported pairs, `upgradeDoc`), `runStore.test.ts` (storage, restarts, deferred writes), `storage.test.ts` (raw reads and writes), `runController.test.ts` (the controller, picker helpers and lifecycle), `hooks/__tests__/useRun.test.ts` (the hook over a real store: remounts, lifecycle, the solved pause, a lost run, recovery with two waiting slots, and the New run and replaced-word copy).

## Slot numbering

The brief numbers the power-up slots **1–4**, but the code indexes them **0–3**:
- `REVEAL` = 0
- `EXTRA_CLUE` = 1
- `UNDO` = 2
- `REMOVE` = 3

"+1 of the slot-1 power-up" in the brief is index `0` in code. Say which numbering you mean in reviews.

## Invariants (a change that breaks one needs owner sign-off)

1. Nothing carries from one run into the next except bests, shuffle bags and the player's name. `startRun` always resets hits, lives, power-ups and status. Resume continues the same run; New run always resets.
2. A word never repeats within a theme and difficulty until its pool is used up, even across sessions.
3. Lives never go below 0 or above the difficulty's max. Pre-locked marks never become live.
4. A boss round is the only way to enter a club, and entering a club always refills lives and grants the reward.
5. Undo gives a life back but leaves the key struck through, because the letter is still known to be wrong. Removed keys are dimmed without a strike.
6. The answer never appears in a URL, share text or scene art.
7. Spaces, digits and punctuation are never guessable and never cost a life.
8. The same rules apply in every theme. Themes change looks and names, never mechanics.

## Not built yet (open issues)

- **#31:** words get harder as a run goes on. Today every word in a run draws from the same pool, apart from bosses.
- **#33:** rebalance survival between clubs.

When reviewing these, check them against the invariants above, and against each other: #31 and #33 both change how hard it is to reach the next club.

## Testing aids

- `EXPO_PUBLIC_TEST_LADDER=1` gives a short ladder (`TEST_CLUB_LADDER`), so a milestone comes within a couple of words.
- `EXPO_PUBLIC_TEST_HOOKS=1` exposes the current answer and status on `globalThis.__HANGMAN__`.
- `npm run screenshots` uses both. Release builds refuse them (`src/lib/releaseGuard.ts`, called from `app.config.ts`).

## Disagreements

None found at the last check. Code matches BRIEF section 3 and the README decisions.
