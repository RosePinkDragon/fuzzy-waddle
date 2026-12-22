# Codebase map

Where things live and where a change goes. Read this before planning or building code. For game rules, read [game-systems.md](game-systems.md). For screens and tokens, read [design-system.md](design-system.md).

**Source of truth:** the code itself, and the folder tour in [README "How the code is laid out"](../../README.md#how-the-code-is-laid-out). This sheet adds where-to-change guidance. It doesn't repeat that tour.

*Last checked against `2df9783` plus #94 (2026-11-05); the `runController` and `useRun` rows also cover #165, and the routes and `src/screens/` rows #168.*

## Boundaries

| Folder | Holds | Rule |
|---|---|---|
| `src/game/` | Pure TypeScript game logic | No React imports. Every change has unit tests in `src/game/__tests__/`. |
| `src/game/config.ts` | Every tuning number | Change numbers here, never inline in logic or screens. |
| `src/game/gameConfig.ts` | The injectable `GameConfig`, its frozen default and its validator, for the simulator | No numbers of its own: defaults come from `config.ts`. Must not import `run` or `powerUps`. Hooks and screens never pass a config. See [game-systems.md](game-systems.md). |
| `src/game/adventure.ts` | Adventure's pure helpers (#141): the tier hook (`tierWeights`, `pickTier`), the per-word `WordRecord`s and `Assessment` a run keeps (`recordOf`, `noteCompleted`, `previousCategory`) and the `AdventureDraw` rule type. The draw itself is `drawAdventure` in `shuffleBag.ts`; `ADVENTURE_RULES` is in `config.ts` | `reduce` calls `recordOf` and `noteCompleted` to write one record per finished word; `drawInto` calls `tierWeights`, `previousCategory` and `drawAdventure`. To change the Adventure draw or records, change `adventure.ts` / `drawAdventure`, `adventureRules()` in `runSnapshot.ts` (and its validator) and the mirror `drawWord` in `scripts/simulate/rules.ts` together. #31 adds a rule variant and a branch in `tierWeights`, nothing else. Keep the RNG use of `drawAdventure` stable: one `pickTier` call per non-boss word (golden draws in `adventureRun.test.ts`). |
| `src/game/runSnapshot.ts`, `runSession.ts`, `runMigration.ts` | The saved-run core (#58): the `SlotDoc` schema, validation and frozen `SavedRules`; the pure reducer for guesses, power-ups, continue, abandon, New run and content migration; and `upgradeDoc`, the chain of steps that brings an older saved document up to the current version in memory (#132; today 1/1, then 2/2, then 2/3) | Injected RNG, ids and word bank. `runMigration.ts` only adds fields and never validates. The slot key is `run:<scope>:<mode>`: a category with a difficulty or `classic`, or `adventure` with `adventure` (`isSlot`). An Adventure document (`assessment`, `rules.draw.kind: 'adventure'`) is started by `startDoc` from an empty bag (#125). See "Saved runs" in [game-systems.md](game-systems.md). |
| `src/data/words/` | One JSON bank per category, the loader `index.ts`, and the validation test | New entries stay `draft`. See [README "Adding or editing words"](../../README.md#adding-or-editing-words). |
| `scripts/simulate/` | The game-balance simulator behind `npm run simulate:game`: `rules.ts`, `players.ts`, `simulate.ts`, `report.ts`, `cli.ts` and tests. Run by `tsx` from `scripts/simulate-game.ts`. | No React, and nothing in `src/` imports it. Only `rules.ts` calls a rule that takes a config or ladder (`recordOf` included); everything else gets `BoundRules`. No `Math.random` or clock. See [game-systems.md](game-systems.md). |
| `src/lib/` | Platform helpers: `storage.ts` (AsyncStorage, `localStorage` on web), `runStore.ts` (the serialized saved-run store; screens share its exported `runStore`), `runController.ts` (the one way the app reads and changes a saved run, on any `(RunScope, RunMode)` slot: queue, solved timer, recovery registry keyed by scope and mode, slot helpers (`cardOf`, `bestOf`, `startNewRun`), and the home's `inspectHome`, `unavailableHome`, `chooseSlot`, `enterSlot` and `startFresh` (#165, #170); no React), `homeView.ts` (#170: pure text for each home card and the prompt: state lines, screen-reader labels, the Adventure chip, `savingOff`), `device.ts` (`subscribeLifecycle`, `wrongHaptic`, `exposeRunForTests`), `reducedMotion.ts` (#112: the app's one reduce-motion source over `AccessibilityInfo`, with a single listener for the app's life), `share.ts`, and `releaseGuard.ts` (stops release builds that set test switches) | `load` and `save` swallow failures, so a game never breaks. `runStore` uses `readRaw` and `writeRaw` and returns explicit outcomes instead. |
| `src/hooks/` | `useRun.ts` wraps `runController` for the run screen, for any `(RunScope, RunMode)` (`useSyncExternalStore`, the lifecycle, haptics, test hooks, and `acknowledgeRecovery()` for the recovery sheet, #168). `useChallenge.ts` plays one challenge word in local state and never reaches `runStore`, `runController` or storage. `useChallengeShare.tsx` handles the name prompt and share; it takes the theme explicitly, because the run route renders the prompt outside its `Screen` theme. `useFlopDelay.ts` holds the board before the result screen. `useReduceMotion.ts` (#112) is the live reduce-motion boolean (`useSyncExternalStore` over `reducedMotion`); it isn't named `useReducedMotion` on purpose, so nothing auto-imports Reanimated's start-up-only hook. | Keep game rules out of hooks. Call `src/game`. |
| `src/app/` | Expo Router routes only | Non-route code goes elsewhere (see `AGENTS.md`). |
| `src/screens/` | `RunScreen` (#168: the one run screen for a `(scope, mode)` slot, with the replaced-word and recovery sheets; the run routes only choose the slot), `GameView`, `MilestoneView` (the win screen) and `FlopView` | `GameView` is shared by run and challenge routes (`mode="run"` takes a required `runMode`, a challenge takes none); `MilestoneView` and `FlopView` are run-only and take a required `runMode` (`LevelMode`), so they always show levels. There is no difficulty copy or branch left (#171). A route never starts a run: `startNewRun` stays a home action. |
| `src/components/` | Shared UI: `Screen`, `Header`, `SceneBox`, `Tiles`, `Keyboard`, `PowerUpBar`, `CluePanel`, `LivesSign`, `Stamp`, `ShareCard`, `WebAnalytics` (#163: native renders nothing; the `.web.tsx` file mounts Vercel Analytics, so native never loads `@vercel/analytics`), `BrandMark` (#147: the decorative app-icon mark; Home, challenge `Header` via its `mark` prop, and the share card only, never in-game), `NamePrompt`, `Notice` (the `Notice` banner and strip, the `NoticeSheet` bottom sheet, `SheetLine` and `ChoiceButton`), `HomeCards` (#170: the Classic category card and the Adventure card, drawing only), `ResumeSheet` (#170: the home's Resume / Start fresh bottom sheet), `motion.ts` (#112: the tile and stamp `entering` builders, normal and reduced, and `timing(ms)` for later `withTiming` calls) and others | Theme comes from `ThemeContext` or props, never hard-coded per theme. |
| `src/themes/` | `themes.ts` (five themes as config), `motion.ts` (`MOTION`, every animation duration; no React), `scenes/`, `icons.tsx`, `glyphs.tsx` | `scenes/ported/` is generated. Don't edit it by hand. |
| `src/copy/strings.ts` | Every line of copy, including themed lines | No copy in components. |
| `src/config/game.json` | Game name (Desi Hangman), web origin (live Vercel address), bundle IDs (placeholders) | Read by `app.config.ts` and `strings.ts`. Brand art sources are in `design/brand/`; app icon, favicon and splash mark are in `assets/images/`; web preview files are in `public/`. |

## Routes

| Path | File | Shows |
|---|---|---|
| `/` | `src/app/index.tsx` | The mode-select home (#170): five Classic category cards (2 + 2 + 1, the last centred) and the Adventure card, each with its own slot's state from `inspectHome` (a saved run, the best, or "Not played yet"). A card tap goes through `enterSlot`: no saved run pushes `/play/<theme>` or `/play/adventure` (a finished run starts its new run first), a saved run opens the `ResumeSheet` (Resume pushes, Start fresh calls `startFresh` then pushes, Close, the scrim and Android back change nothing, and a `'changed'` result refreshes without pushing). One busy guard covers every choice and holds after a navigation until the home is focused again (1 s fallback). The open prompt reads its text from the latest cards, and Close and the scrim are off while a choice runs. `?play=<category>` (the challenge result's "Play a full run") is validated with `isThemeId`, acts as one tap on that card, then is cleared with `setParams`; it never reaches `newRun` (a saved run opens the prompt, a finished run just goes in). Slots that can't be saved show the saving-off `Notice`; a store that throws shows `unavailableHome()` so the cards still go in. Old difficulty slots are never read, so a Classic card shows its own best only (`bestForTheme` and `inspectSlots` are gone). |
| `/play/[theme]` | `src/app/play/[theme].tsx` | Classic for one category (`run:<theme>:classic`) through `RunScreen`. An unknown theme goes home. There is no picker and no nested route: `/play/<theme>/easy`, `/play/<theme>/classic` and any deeper path match nothing, so `+not-found` sends them home without opening a slot (`runRouteLayout.test.tsx` keeps the old `run:<theme>:easy|medium|hard` bytes unchanged). |
| `/play/adventure` | `src/app/play/adventure.tsx` | Adventure (`run:adventure:adventure`) through `RunScreen`. The theme follows `run.current.word.category`; the component key is `adventure:adventure`, never the theme. A static route wins over `[theme]` (`runRouteLayout.test.tsx`). |
| `/c/[wordId]?from=` | `src/app/c/[wordId].tsx` | Challenge: landing, one-word game (`useChallenge`), result, or bad link. It must not reach `runStore`, `runController` or `useRun`. |

The web build is a single-page app (`web.output: 'single'` in `app.config.ts`), so every path serves `index.html`.

## Where a change goes

| To change… | Touch |
|---|---|
| Lives, pools, ladder, power-up counts, boss pick size | `src/game/config.ts`, plus tests in `src/game/__tests__/` |
| How a guess, a solve, a boss round or a power-up works | `src/game/run.ts` or `powerUps.ts`, plus tests |
| Let the simulator override a new tuning value | `src/game/gameConfig.ts` (type, default, validator) plus the function that reads it, then wire it in `scripts/simulate/rules.ts` `bindRules` with a test that it changes the report |
| The simulated player, power-up policies or report | `scripts/simulate/players.ts` or `report.ts`, plus their tests. Keep `drawWord` in `rules.ts` in step with `drawInto` in `src/game/runSession.ts`. |
| What a saved run holds, or how it migrates | `src/game/runSnapshot.ts` and `runSession.ts` (bump `SCHEMA_VERSION` or `RULES_VERSION` when the layout or the meaning of the rules changes, and append a step to `src/game/runMigration.ts`; keep the captured `v1Fixtures.ts` and `v2Fixtures.ts` passing), and `src/lib/runStore.ts` for ordering and outcomes |
| What else gets saved between sessions | `src/lib/storage.ts` keys (the player's name; run documents are `run:*`). Anything about a saved run goes through `src/lib/runController.ts`. |
| A theme's colours, lives sign or power-up names | `src/themes/themes.ts` and `src/copy/strings.ts` (`themeCopy`) |
| A scene's art | `design/source/<Screen>.dc.html`, then `npm run port-scenes` |
| A new category | The five steps in [README "Adding a category"](../../README.md#adding-a-category). No new screens. |
| An animation or its timing | The duration in `src/themes/motion.ts`, the `entering` builder in `src/components/motion.ts`, and read `useReduceMotion` so there is a reduced form. Never a number in a component, and never Reanimated's `useReducedMotion`. A guard test fails on either. |
| A screen's layout | `src/screens/` or `src/app/`, with shared parts in `src/components/` |
| Copy | `src/copy/strings.ts` only |
| CI or PR checks | `.github/workflows/ci.yml`, `pr-rules.yml` and `commitlint.config.mjs` |
| Helper commands | `package.json` scripts and `scripts/`. See [expo-tooling.md](expo-tooling.md). |
| Agents, skills and these sheets | `.claude/agents/`, `.claude/skills/` and `.claude/reference/`; word research sources in `.claude/research/<issue>-sources.md` |

## Tests

- Jest with the `jest-expo` preset. Tests sit in `__tests__/` folders next to the code (`testMatch` in `package.json`).
- `src/game/__tests__/helpers.ts` builds runs and words for tests.
- `src/data/words/__tests__/wordBank.test.ts` validates every word: format, IDs, duplicates, giveaways and phone fit.
- `src/lib/__tests__/` covers challenge links and `shareText` behaviour (`share`), the storage wrapper, the saved-run store (`runStore`, with an in-memory storage that can fail or hold writes), the release guard and its wiring into `app.config.ts`, `runController` (the controller, `cardOf`, the home helpers and `subscribeLifecycle`, with fake timers and an in-memory storage), `homeView` (card text and labels), and `challengeRunStoreGuard` (the challenge route's import graph never reaches `runStore`, `runController` or `useRun`, and `useChallenge` rendered through a win and a loss writes nothing).
- `src/game/__tests__/runSession.test.ts` covers the saved-run document and reducer. `helpers.ts` also holds a small fixed word bank (`bankContent`, `testEnv`).
- `scripts/simulate/__tests__/` covers the simulator: run loop and golden runs, players and policies, the report, and the CLI through a fake `Io`. They run in Jest; the CLI itself runs under `tsx`.
- Hook tests use `@testing-library/react-native` `renderHook` (see [expo-tooling.md](expo-tooling.md)): `src/hooks/__tests__/useRun.test.ts` mounts `useRun` over a real `runStore` on an in-memory storage, and "restarts the app" by mounting again over a new store. `src/hooks/__tests__/useChallengeShare.test.tsx` (#39) renders the name prompt to check its theme, submit and cancel.
- `src/screens/__tests__/home.test.tsx` (#170) mounts the real home over a real store on an in-memory storage: card states and labels, the prompt (Resume, Start fresh, Close, scrim, Android back, a changed slot), one `newRun` and one navigation for two quick taps, `?play=`, each card's own best with old difficulty slots untouched, and the saving-off notice.
- `src/screens/__tests__/runRoutes.test.tsx` (#168) mounts the Adventure and Classic routes over a real store (Adventure's theme following each word with one controller, the recovery sheet once, the empty pool, back, "Go to home", and a URL that can't start a run); `runRouteLayout.test.tsx` checks the file layout in Expo Router. `src/screens/__tests__/runLoading.test.tsx` (#107) renders the run route while its saved run loads, to check the themed placeholder. `src/themes/__tests__/backdrop.test.ts` covers `themeIdForPath` and `backdropForPath`, which the root layout uses to paint its backdrop in the URL's theme (Filmy for any other path).
- `__mocks__/react-native-reanimated.ts` (#112) is the Jest stand-in for Reanimated, picked up automatically. `src/lib/__tests__/reducedMotion.test.ts` covers the reduce-motion source and hook, `src/components/__tests__/motion.test.tsx` the reduced and normal tile and stamp, and `src/themes/__tests__/motion.test.ts` the `MOTION` values and the guard (no numeric-literal durations in UI code, no Reanimated `useReducedMotion`).
- There are no snapshot tests. Screens are checked with `npm run screenshots`.

## Sizing a change

A PR is one concern of a reviewable size: about 500 changed lines, with a reason in the description over about 800 lines or 30 files (see `CLAUDE.md`). `package-lock.json`, `design/` and deleted files don't count. A theme-wide UI change often touches `themes.ts`, `strings.ts`, one or two components and a screen. A new mechanic touches `config.ts`, `run.ts` or `powerUps.ts`, their tests, `useRun.ts` and usually a component.

## Disagreements

None found at the last check.
