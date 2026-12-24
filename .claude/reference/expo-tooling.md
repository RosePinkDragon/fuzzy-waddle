# Expo and tooling

Platform versions, the helper commands, testing, building and the usual snags. Read this before touching Expo or React Native APIs, dependencies, scripts, CI or releases. For the code layout, see [codebase-map.md](codebase-map.md).

**Source of truth:**
- Platform rules: [`AGENTS.md`](../../AGENTS.md) and the Expo docs for the installed SDK. Never answer Expo questions from memory.
- Exact versions: [`package.json`](../../package.json). Config: [`app.config.ts`](../../app.config.ts) and [`eas.json`](../../eas.json).
- Pipelines: [`.github/workflows/`](../../.github/workflows/). Release plan: [BRIEF.md section 8](../../BRIEF.md#8-release-pipeline-needs-accounts-first).

*Last checked against `05b4774` plus #46 and #73 (2026-11-05); the navigation and web bundle notes are from #257.*

## Versions

- **SDK:** read the major version of `expo` in `package.json` (the SDK was 58 at the last check). React Native, React, Reanimated and TypeScript versions are there too.
- **Docs:** `https://docs.expo.dev/versions/v<major>.0.0/`. The index of corrections to common mistakes is `https://docs.expo.dev/llms.txt`.
- **Adding a dependency:** use `npx expo install <package>`, never `npm install`, so you get the SDK-compatible version. Prefer Expo modules over third-party ones.
- **Pinned dev tools:** `tsx` (runs the simulator) and `@types/node` are dev dependencies pinned to an exact version, which `expo install` can't do for dev dependencies. Add this kind with `npm install -D --save-exact <package>@<version>` and check there's no `^` in `package.json`. `expo install` puts them under `dependencies`.
- **Native folders:** `ios/` and `android/` are generated (Continuous Native Generation). Configure native behaviour in `app.config.ts`, never by hand.
- **Web:** a single-page app (`web.output: 'single'`). WhatsApp challenge links open it.
- **One web bundle** (#257): async routes, on by default on web since SDK 58, are off (`asyncRoutes: { web: false }` on the `expo-router` plugin). A split route suspends on its first visit and React holds the empty fallback for about 300 ms, so the arriving screen misses its transition.
- **Navigation is the JS stack** (`expo-router/js-stack`, #257), not the native one: it keeps both screens of a move mounted and gives their progress. Its default animation is off on web, so the options name `animation: 'default'`. On a move back, react-native-web's `box-none` wrappers would give the closing card its taps again: the `#root [aria-hidden='true'] *` rule in `public/index.html` stops that.

## Helper commands

| Command | Does | When |
|---|---|---|
| `npm run verify` | Lint, typecheck, unit tests (`--ci`), then the web export. Stops at the first failure. | Before every push that opens or updates a PR |
| `npm run verify:quick` | The same without the web export | While iterating |
| `npm run screenshots` | Builds into `dist-test/` with the test ladder and test hooks, then screenshots each screen at 390×700 and 390×844 into `design/build-screenshots/`. Lists overflow, clipped text and scrolling. Exits 1 on problems. | After UI changes. `--screens game` also shoots the first boss round (`<theme>-game-boss`, the second word on the test ladder) and the last life; for themes with stage art (`STAGED_THEMES`, now Filmy, Safar, Cricket and Tyohar) it shoots 6, 4 and 2 lives left too (`<theme>-game-stage-6`, `-4`, `-2`). `--screens prompt` opens the first-share name prompt over win, flop and challenge result (`<theme>-prompt-win`, `-flop`, `-challenge`). |
| `npm run screenshots -- --screens game,win --themes filmy` | Only the screens and themes affected. Screens: `home`, `game`, `win`, `flop`, `challenge`, `prompt`, and the saved-run states `recovery` (the sheet over `/play/<theme>`), `unsaved` (storage blocked, in its own browser context) and `replaced`. Games are the Classic run at `/play/<theme>`. `home` is the mode-select home in five states, shot once rather than per theme: `home-first-visit`, `home` (returning, with a Khana best, a saved Filmy run and a saved Adventure run), `home-resume-prompt` (the Resume / Start fresh sheet over Filmy), `home-resume-prompt-adventure` and `home-unsaved` (the saving-off notice). `cold` is `/play/<theme>` with the app's JavaScript blocked (`<theme>-cold`), and `loading` the same route with its saved run's read held back (`<theme>-loading`, `<theme>-loading-reduced` under reduce motion). The picker's `difficulty` and `resume` screens were removed with the picker (#169). Every scenario starts from empty storage, because a run is resumed on reload. | Everyday UI PRs |
| `npm run screenshots -- --skip-build` | Reuses the last `dist-test/` build | When re-running quickly |
| `npm run words:check` | The word-bank tests, then a report: tier counts per category (flags any under 5), answers repeated across categories, and the `draft` list. Exits 1 on problems. | When words change, and before a release |
| `node scripts/render-mockups.js` | Renders `design/source/*.dc.html` to PNGs and lists layout problems | Making or reviewing mockups |
| `npm run port-scenes` | Ports scene SVGs from the mockups listed in `scripts/lib/portScenes.js` into `src/themes/scenes/ported/`, removing files that no longer belong. Nothing is written if any mockup fails. | After changing scene art |
| `npm run issue:brief -- <n>` | Prints a brief of an issue in at most 150 lines (`--max-lines`, at least 40): title, labels, user story, criteria, priority, estimate, linked issues and PRs, file paths, and **[Role]** and owner comments newest first with links. Says what it cut and how to get it back: `--full` prints everything uncut (every comment, in full), and `--comment <id>` prints one comment in full; the brief shows each comment's id. The acceptance criteria are trimmed last. `--json` prints the same trimmed content as JSON, plus `cut` and `textLines`; the line limit applies to the text, not the pretty-printed JSON. Read only: GETs through `gh api` (REST). | Briefing an agent on an issue instead of handing it the whole thread |
| `npm run words:sources -- Diwali 'Holi' Q10434` (or `--file <list>`, one title per line) | Fetches Wikipedia intro extracts (20 titles per request, redirects followed) and Wikidata labels, aliases (English and Hindi) and sitelinks (50 IDs per request), one request at a time with a delay, backing off on 429 and 5xx and honouring `Retry-After`. Saves each source to `.cache/word-sources/` (git-ignored) with its URL, revision ID and fetch time, and reuses it on later runs. Single-quote titles, never double-quote them. A positional argument is always a title or Q-id; only `--file` reads a list. A redirect to a section is flagged, because the text is the page intro. `--refresh` fetches again, `--show` prints the text and aliases, `--no-wikidata` skips Wikidata, `--delay <ms>` changes the pause. Lists titles it couldn't fetch as "not fetched" with the reason, and exits 1 if there are any. Never invents content. | Gathering facts on Wikipedia or Wikidata for word and content research, instead of many single page calls. Use WebFetch for other sites and for pages it can't fetch. |
| `npm run simulate:game -- --runs 1000 --seed 7 --theme filmy --difficulty easy --preset casual --power-ups greedy` | Plays whole runs of the real rules with a simulated player and prints lost vs capped runs, club survival, boss rounds, power-ups and repeats. Every report opens with **ASSUMPTIONS — NOT PLAYER DATA** and lists the player model, policy, bag mode, cap, seed, git SHA and config. `--compare current proposed.json` runs two configs on the same seeds and prints deltas. `--difficulty classic` plays the Classic level schedule (`CLASSIC_RULES`) with Medium's lives and clues and adds the tier mix by level band (1-5, 6-15, 16+) and the off-schedule draws in levels 1-5; the report for easy, medium and hard doesn't change. `--difficulty adventure` (#157) plays Adventure: every category's words, a fresh bag each run, `ADVENTURE_RULES`' calibration then schedule and its category rule, Medium's lives and clues. The header reads `Theme: all (Adventure)` and records the calibration and schedule; the report adds the tier mix by level band (one per schedule step: 1-10, 11-20, 21+), back-to-back category draws (count and share) and categories per run (mean and median). `--theme` and `--bags` with it are a usage error. `--config <file>`, `--json`, `--cap`, `--bags reset` and `--help` also exist. Exits 1 with a reason on a bad flag, file or config. | Comparing balance changes (for example #33), and for the `game-designer` |

**The simulator** lives in `scripts/simulate/` and runs under `tsx` (pinned), not Jest. `scripts/simulate-game.ts` is the only file with Node I/O. A proposed config may hold only the settings in the [game config whitelist](game-systems.md#game-config-simulation-only), and the game's own validator checks it. The player presets are assumptions with a documented calibration check (see [game-systems.md](game-systems.md#game-config-simulation-only)), so compare paired deltas and run a sensitivity pair before drawing conclusions. Reports print a `Config changes:` line, and the JSON header carries the full validated config. A change to `drawInto` in `src/game/runSession.ts` also needs `drawWord` in `scripts/simulate/rules.ts` updated. The Adventure run loop keeps its history through the same exported `recordOf` (via `BoundRules.recordOf`) and `noteCompleted` as `reduce`, and calls `drawWord` with the run's rule and that history; a test plays one seed through both. The Classic start-of-run bag check is shared code (`startingBag` in `shuffleBag.ts`), called by both `startDoc` and `simulateRun`.

`words:check` can't judge facts, Hinglish or cultural accuracy, so a person still reviews those. `screenshots` finds layout faults, not design quality, so a person or the UX reviewer still compares the images with `design/screens/`.

## Tests

- Jest with the `jest-expo` preset. Files match `**/__tests__/**/*.test.ts(x)`, and `@/` maps to `src/` (both set in `package.json`).
- Hook tests use `@testing-library/react-native` (a dev dependency, 14.x; its `test-renderer` peer comes with `jest-expo`). In v14 `renderHook` and `act` are async: `await renderHook(...)` and `await act(async () => ...)`. Mock AsyncStorage as `src/lib/__tests__/runStore.test.ts` does. Logic that can live in plain TypeScript (like `runController`) is tested directly instead, with Jest fake timers.
- The simulator's tests (`scripts/simulate/__tests__/`) run in the same Jest run. They cover the run loop, players, report and CLI through a fake `Io`.
- `words:sources` keeps its parsing, backoff, batching and cache logic in `scripts/lib/wordSources.js`, tested in `scripts/__tests__/wordSources.test.ts` with a fake `fetch`, `sleep` and clock (no live network, no waiting). `scripts/words-sources.js` is the only file with file and network I/O.
- Game logic gets unit tests through public functions. Every bug fix adds a regression test.
- Screens have no snapshot tests. Use `npm run screenshots`. Component-level tests (for example `useChallengeShare.test.tsx`, `src/screens/__tests__/` and `src/components/__tests__/motion.test.tsx`) use `@testing-library/react-native` (dev dependency) and mock storage, sharing and routing.
- **Reanimated in Jest:** `__mocks__/react-native-reanimated.ts` replaces it for every test, with no `jest.mock` call needed. `withTiming` keeps an end callback, so a test finishes or cancels it by hand. `Animated.View` is a plain `View`, so an `entering` prop lands on the rendered element, and `ZoomIn` and `FadeIn` are chainable recorders (`kind`, `ms`, `reduceMotionV`). The official `react-native-reanimated/mock` doesn't load here, even with `react-native-worklets/src/mock`. Don't add an inline Reanimated mock to a test.
- **Reduce motion in tests:** mock `@/hooks/useReduceMotion` (`useReduceMotion: () => mockReduced`) for components, or build a source with `createReducedMotionSource` over a fake env for the source and hook. The jest preset's `AccessibilityInfo` mock reports "off".

## Test switches (build time only)

- `EXPO_PUBLIC_TEST_LADDER=1`: short club ladder (`TEST_CLUB_LADDER` in `src/game/config.ts`).
- `EXPO_PUBLIC_TEST_HOOKS=1`: puts the current answer and run status on `globalThis.__HANGMAN__` (`exposeRunForTests` in `src/lib/device.ts`, used by `useChallenge`; the legacy `useRun` keeps its own copy until #94). It also lets a page hold saved-run reads back by setting `globalThis.__HANGMAN_READ_DELAY_MS__` (`src/lib/storage.ts`, #113).

Release builds refuse both. `app.config.ts` calls `src/lib/releaseGuard.ts`, which fails a build when `RELEASE_BUILD=1` or the EAS profile is `preview` or `production` and either switch is set. `vercel.json`'s build command sets `RELEASE_BUILD=1`, so the deployed web bundle gets the same guard.

## CI and PR rules

- **`ci.yml`** runs on every PR and push to main: `npm ci`, lint, typecheck, tests, the web export, and a simulator smoke run (`simulate:game`, text and `--json`, which proves `tsx` and the `@/` alias work in CI). The Node version is set there, and its token is read-only.
  - On a PR, its "Decide what to run" step lists the changed files and skips steps they can't affect. If the PR changes only `*.md` files (outside `src/` and `assets/`), `LICENSE`, `design/` (except `.ts`/`.tsx`, which tsc checks), `.claude/`, `.vscode/`, `commitlint.config.mjs`, issue and PR templates, or workflows other than `ci.yml`, nothing runs. If it also changes `__tests__/` (outside `src/app/`), `scripts/` or `eslint.config.js`, everything runs except the web export. Everything runs for any other file, `ci.yml` itself, a push to main, or when the file listing fails.
  - The job always runs and reports as `check`, even when its steps are skipped, so don't move this to workflow-level `paths` filters (a required check would wait forever).
  - When you add a new kind of file that can't affect the app, add it to the list in that step. Until then it runs everything, which is safe.
- **Lint:** `npm run lint` covers `src`, `scripts` and `app.config.ts`. `eslint.config.js` gives `scripts/**/*.js` the Node globals. The TypeScript simulator files are linted and type-checked with the rest.
- **`pr-rules.yml`** checks three things and reports the PR size:
  - the branch is `type/<issue>-short-name`
  - the description says `Closes #<issue>` for that issue
  - the title and every commit pass commitlint (`commitlint.config.mjs`)
  - the size report (not a check): one concern and a reviewable size, about 500 changed lines, not counting `package-lock.json`, `design/` and deleted files. It warns above about 800 lines or 30 files and never fails.
- Main is protected. The owner merges with a merge commit (no squash), so every commit message matters.

## Building and releasing

- **Release pipeline:** `release.yml` is written but switched off until the store accounts exist. It runs only when started by hand, and only if `vars.RELEASES_ENABLED == 'true'`. The file's header lists what it needs. It covers store builds only.
- **EAS profiles** in `eas.json` are `preview` (Play internal testing and TestFlight) and `production`. Run the CLI as `npx eas-cli@latest <command>`.
- **Placeholders:** the name and bundle IDs are placeholders in `src/config/game.json`. `webOrigin` is the live Vercel address.
- **Web hosting:** Vercel's Git integration deploys every merge to main to production and every PR to a preview. `vercel.json` sets the build (`RELEASE_BUILD=1 npx expo export -p web`, output `dist`) and rewrites all paths to the single-page app. `release.yml` has no web job. `src/config/__tests__/vercelConfig.test.ts` checks the file and `webOrigin`. The page head lives in `public/index.html` (Expo's single-page template; `src/app/+html.tsx` is not used in `single` output): description, home-screen icon and link-preview tags, with the card at `public/og-image.png` (1200x630) and `public/apple-touch-icon.png`. Expo fills in the title and language, and appends `theme-color` from `web.themeColor` in `app.config.ts` (don't add that meta to the template), so `src/config/__tests__/webHead.test.ts` keeps the written-out name, tagline and origin in step with `game.json` and `strings.ts`. **Cold start** (#113): the template also draws the hero beside `#root`, with its scarf loop in CSS, and an inline script gives a `/play/<theme>` link that theme's `bg` from a list of ids written out there (the same test holds the drawing to `HeroFigure` and the colours to `themes.ts`, so a new theme or a change to the hero needs the template too). **Browser bar colour** (#194): the template's html/body background and `web.themeColor` are Filmy's `bg` for the first paint (the same test checks both); `BrowserColor.web.tsx` takes a play link's colour from the address as its starting point. After that `src/components/BrowserColor.web.tsx` sets html, body and `theme-color` to the focused screen's `bg` (recent Safari tints its glass toolbar from the background; older Safari and Chrome on Android read the meta). `Screen` and `RunScreen`'s placeholders mount it; a screen without it, like the home, shows Filmy's. The project is set up in the Vercel dashboard (owner step), and preview access is a Vercel project setting.

## Snags

- **GitHub API:** GraphQL is blocked in Claude's cloud sessions, so `gh issue view` and `gh pr view` fail. Use REST: `gh api repos/RosePinkDragon/fuzzy-waddle/issues/<n>`.
- **Playwright** isn't a project dependency, because the cloud sessions bring their own. On your own machine, run `npm i --no-save playwright && npx playwright install chromium`.
- **`dist-test/`** is git-ignored, so screenshot builds never get committed by accident.
- **Sharing on web:** it uses the Web Share API where the browser has it. A cancel (`AbortError`) or any other failure stops without opening a tab. Only a browser without Web Share opens WhatsApp's share link (`src/lib/share.ts`).

## Disagreements

None found at the last check.
