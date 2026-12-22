# Design system

How screens look and fit, and how mockups are made and checked. Read this before designing, reviewing or building a screen. For the code layout, see [codebase-map.md](codebase-map.md).

**Source of truth:**
- UI rules and copy tone: [BRIEF.md section 4](../../BRIEF.md#4-ui-rules-from-design-reviews) and [section 5](../../BRIEF.md#5-copy).
- Built colour values per theme: [`src/themes/themes.ts`](../../src/themes/themes.ts), which copies them exactly from the mockups.
- Mockups and scene art: [`design/source/*.dc.html`](../../design/source/), rendered to [`design/screens/`](../../design/screens/).
- Copy: [`src/copy/strings.ts`](../../src/copy/strings.ts).

This sheet points at values rather than copying them. List conflicts under Disagreements below.

*Last checked against `c636a30` (main, 2026-11-04).*

## Themes are config

- **Five themes:** `filmy`, `khana`, `safar`, `cricket` and `tyohar` (`THEME_ORDER` in `themes.ts`).
- **Same layout everywhere:** every screen has one layout for all five. Themes differ only in colours, scene art, the lives-sign style, icons and copy. A theme never gets its own screen.
- **Tokens:** each theme's `colors` block names the tokens screens use: `bg`, `panel`, `border`, `accent`, `text`, `muted`, `onAccent`, `chip`, `badge`, `primary`, `keyRight`, `keyWrong`, `winStamp` and `card`. Use a token. Never write a hex value in a component.
- **Flop stamp:** it's the same colour in every theme (BRIEF section 4), so it's one constant, `FLOP_STAMP` in `src/screens/FlopView.tsx`.
- **Fonts:** **Mukta** (400, 600, 700, 800) for text, and **Yatra One** for display titles and stamps (`Txt display`). Both come from `@expo-google-fonts`.

## Screens

| Screen | Mockup | Built in |
|---|---|---|
| Game (×5) | `Main`, `Khana`, `Safar`, `Cricket`, `Tyohar`. Filmy's, Safar's and Cricket's art now comes from their stage stills (below), not `Main`, `Safar` or `Cricket` | `src/screens/GameView.tsx` |
| Filmy danger stage stills (#188): `FilmyCalm`, `FilmyUneasy`, `FilmyDanger`, `FilmyLastLife`; `FilmyStages700` is the short-phone crop reference, `CharacterSheet` the hero and `FilmyMoonOptions` the moon (C was picked, #192) | One still per stage, with its loop and the changes between them (#189). `FilmyLivingMotion` has the sky's and the calm stage's motion (#192) | `src/themes/scenes/filmy/`, `src/themes/scenes/hero/` |
| Cricket danger stage stills and scoreboard (#127, #203): `CricketCalm`, `CricketUneasy`, `CricketDanger`, `CricketLastLife`; `CricketStageMotion` has the loops and changes, `CricketStages` the score rules and `CricketStages700` the short-phone crop. `CricketFailBeat` and `CricketFlop` are the bowled beat and the flop picture (#204), and `CricketDRS` the DRS review and the winning six (#205) | As Filmy, plus the board | `src/themes/scenes/cricket/` |
| Safar danger stage stills (#118, #213): `SafarCalm`, `SafarUneasy`, `SafarDanger`, `SafarLastLife`; `SafarStageMotion` has the loops and changes and `SafarStages700` the short-phone crop. Approved and **not built yet**: `SafarFailBeat` and `SafarFlop` (the fall and the flop picture) and `SafarUndoWin` (the Undo repair and the win); the win and flop screens still port `SafarWin` and `SafarLose` | As Filmy | `src/themes/scenes/safar/` |
| Danger stage cues (#116, all themes): `LastLifePulse`, `FilmyLastLife`, `FilmyFailBeat`, `FilmyStageMotion` | Last-life sign and pulse, relief and fail beat timing. Filmy's stills are #188; its loops, stage motion (`FilmyStageMotion`) and fail art (`FilmyFailBeat`) are #189 | `LivesSign`, `useBeatMotion.ts`, `GameView`, `FilmyGame.tsx`, `FilmyFail.tsx` |
| Win, the milestone screen (×5) | `Win`, `KhanaWin`, … | `src/screens/MilestoneView.tsx` |
| Flop (×5) | `Lose`, `KhanaLose`, …; Cricket's is `CricketFlop` (#204), not `CricketLose` | `src/screens/FlopView.tsx` |
| Saved-run states (×5 themes); the difficulty picker in these mockups was removed (#169) | `Resume-Picker-A` (and `-Cricket`, `-Khana`, `-Safar`, `-Tyohar`), `Resume-Picker-A-MultiSaved`, `-FirstVisit`, `-Bests`, `-Unsaved`, `Resume-NewRunConfirm`, `Resume-RecoveryNotice`, `Resume-GameUnsaved`, `Resume-WordReplaced` (`Resume-Picker-B` was not chosen) | `src/components/Notice.tsx` (the picker route is gone, #169), `GameView` (the unsaved strip) |
| Mode-select home (#170): `Modes-Home` (returning, saved runs and bests), `Modes-Home-FirstVisit`, `Modes-Home-ResumePrompt`, `Modes-Home-ResumePrompt-Adventure` (sources in `design/source/Modes-Home*.dc.html`) | 2 + 2 + 1 category cards with the last centred, the Adventure card with its decorative category strip, the 7-lives footnote, and the Resume / Start fresh bottom sheet | `src/app/index.tsx`, `src/components/HomeCards.tsx`, `src/components/ResumeSheet.tsx` |
| Challenge | **None.** Built in the same style and flagged for review ([README](../../README.md#flagged-for-design-review)). | `src/app/c/` |

## Recurring hero

One person in every theme's danger scenes (`CharacterSheet`; code in `src/themes/scenes/hero/`). Costumes change per theme and sit over the body; the head, face, build and red scarf never do.

- **Build** (`HERO`, art units of the 366×200 scene): head r 9, body 36, legs 40 (knee halfway), arms 34, hands r 4, no feet or hair. Limbs are a 4-wide cream line (`#FFF4DC`) over a 7-wide ink outline (`#1A0409`), which carries him on light grounds.
- **Scarf** (`#E0343F`): tied at the neck in every costume, lifting further as danger rises.
- **Expressions** (`HERO_LOOKS`): calm, uneasy (1 sweat drop), danger (2), last life (3) and fail (eyes shut, yelp).
- **Drawing him:** `HeroFigure` takes a pose (expression, head, hands and a limb path). Filmy's stills are ported from the mockups instead, and a test checks they match it.
- **Fate stays cartoon:** falls, splashes, soot, a big bang; never blood, injuries or a body shown after the fail beat. No words on costumes.

## Layout and fit

- **Fit:** everything fits from 390×700 to 390×844 with no scrolling. Content width is capped by `MAX_WIDTH` in `src/components/Screen.tsx`.
- **Short screens:** below `COMPACT_HEIGHT` (`Screen.tsx`), each screen tightens its gaps. See the `compact` gap in `GameView`, `MilestoneView` and `FlopView`.
- **Notices and sheets** (`src/components/Notice.tsx`): feedback never goes inside a scene. `Notice` is an inline banner (a title, a body and an optional 44×44 dismiss) or the one-line dashed game strip, with `role="status"`. `NoticeSheet` is a bottom sheet in a native `Modal` with the platform slide, a scrim and a header title; it is used for the recovery and replaced-word notices (the New run sheet went with the picker, #171). `ChoiceButton` is the 12px-radius button the sheets and the home's resume prompt share. NOT SAVED on the home is the saving-off `Notice` and a card that says "Not saved" instead of "Run saved" (there is no picker card chip); on the game it is the strip at 844px and a `Header` `status` chip on compact screens.
- **Scenes:** art is drawn at the sizes in BRIEF section 4 (`artHeight` in `SceneBox`). It's capped at that height. On short phones the game scene crops from the top; win and flop instead shrink the art and stamp together into a narrower box (#193, `SceneBox` `fit`), so nothing is cut. There's no writing inside scenes except the lives sign and Cricket's scoreboard (BRIEF section 4).
- **Stage art** (#188, #189 Filmy; #203 Cricket; #213 Safar): `calm`, `uneasy`, `danger` and `lastLife` each have a still, and `out` is the fail beat. Only opacity and transform animate, never a path, and only the current and outgoing parts are mounted. The scene's screen-reader label follows the stage (`ThemeScenes.gameLabelFor`, from each mockup's `aria-label`); for Filmy `out` keeps the last-life one, and Cricket's `out` and solved word have their own (`chase.bowledPicture`, `chase.sixPicture`). Cricket's adds the score (`chase` in `strings.ts`): the porter drops the sample score from the mockup's label.
  - **Loops:** two repeating clocks. The stage clock takes one round per stage (`MOTION.*LoopMs`); amplitudes are in `FILMY_LOOPS`. The sky clock (`MOTION.skyLoopMs`, `SKY_LOOPS` in `FilmySky.tsx`) moves the stars, sparkles and water line under every stage and the fail beat, and a stage change never restarts it. The moon never changes and is at full brightness in every stage. A loop can make several whole `cycles` in a round (each 1s or longer), start at an `offset` into its cycle, or `blink`. Loops never get louder, faster or bigger.
  - **Loop fades** animate `fillOpacity` and `strokeOpacity`, never a group's `opacity`: on Android a part-opaque group is drawn through a bitmap the size of the scene, every frame. Group `opacity` is only for the short stage crossfades. The fail beat hides and fades its frames the same way as a loop, so a hidden frame costs no bitmap. An animated group is also rendered with `fillOpacity={1} strokeOpacity={1}`, or a native group doesn't hand them to its shapes (`Moving` does this).
  - **Cricket** (#203, `CricketStageMotion`): the same player, with slower rounds (`MOTION.cricket*LoopMs`; keep them, Filmy's crocodile was found too fast) and the loops and travel in `CricketGame.tsx`. Its ground (stars, fans, flashes, flags) runs on `skyLoopMs`. At `out` the bowled beat plays, a solved word is the six and an Undo is a DRS review.
  - **Safar** (#213, `SafarStageMotion`): the same player, with `MOTION.safar*LoopMs` and the loops and travel in `safar/SafarGame.tsx`. Its valley (stars, sparkles, sun rays, clouds above and below the bridge, flags, far lights, mist, birds) runs on `valleyLoopMs` (`safar/SafarValley.tsx`), which a stage change never restarts. The toy train (#214) is on no loop: it leaves fully, waits a random 4 to 12 s and returns, at 30 units a second (`hero/runner.tsx`, `TRAIN` and `MOTION.safarTrain*`); it keeps going through stage changes, and under reduce motion it is parked where the still has it. **Nothing changes size** (owner's rule): parts only shift, turn and fade, and a test rejects a scale in any loop or change. The goat travels between uneasy, danger and last life and crossfades as it turns round after calm; the hero drops to the rope on the last life; loose planks and the two halves of the deck swing into place. At `out` the last life stays on until the fall is built.
  - **Safar's red tint** (last life) sits over the sky and the gorge but is drawn above the `Backdrop` that holds the cliffs, so its path cuts them out. **The cut-out must follow the cliff and grass outline**: change one and change the other (a test checks it).
  - **Bowled** (#204, `cricket/CricketFail.tsx`): the frames `miss`, `hit`, `land`, `dazed` and `out` of `CricketFailBeat` play over `failBeatMs` (`CRICKET_FAIL_BEAT` shares), with keyframe tracks (`BOWLED_TRACKS`) moving named parts in between. Everything moves at full size: nothing is scaled. The stumps, bails, bat, helmet and bowler are one piece of art each, from the last frame, and their tracks end at no move. The board keeps the chase's line until the ball hits, then ALL OUT. A reopened run shows the last frame still; reduce motion holds the first, then fades. The flop picture is the last frame 20 units lower, so it isn't ported, and its stamp sits in the sky (`stamp.loseAtTop`), clear of the board.
  - **DRS review** (#205, `cricket/CricketReview.tsx`): on an Undo, even one that keeps the stage, a ball track plays over the usual step down for `reliefMs`, with keys live; the stage's ball waits out of sight. The board says NOT OUT for `undoHoldMs`, or until a guess or reveal counts. Reduce motion: no track, and NOT OUT fades in over `reducedFadeMs`.
  - **Six** (#205, `cricket/CricketSix.tsx`): a solved word, from any stage, plays the frames `before`, `swing` and `jump` of `CricketDRS` over `winBeatMs` (a test keeps it within `SOLVED_PAUSE_MS`), with `SIX_TRACKS`. The board keeps the old score until the bat meets the ball. A word that was already solved shows its end, still; reduce motion fades from the first picture to the last. Boss words and challenges open their result screen at once and keep the older `CricketWin` picture.
  - **Moments** (`useSceneMoment`, for any theme): scenes get `moment` with `facts`: `undos` and `undone` for an Undo, `solvedFrom` (the counts just before) for a solve seen on screen. It is read from the counts during render, so a new word, a resumed run and a refill are never news.
  - **Scoreboard** (`cricket/Board.tsx`): drawn live with react-native-svg `Text` in `FONTS[800]` (no `fontWeight`), from `facts` alone; no facts, no board (challenge landing). It is memoed by value, so a guess redraws only the board. The wicket number pops over `MOTION.wicketPopMs` when a wicket falls (not under reduce motion). Both lines fit by Mukta's own widths (a test reads them).
  - **Drawing cost:** one moving part redraws its whole `Svg` every frame on Android. A heavy still backdrop goes in `ThemeScenes.Backdrop` (`SceneBox` draws it on its own `Svg` behind, same crop); painted-over shapes are removed from the mockup art; Cricket's moving `Svg` is held at about 100 shapes at each stage by a test. The bowled beat and the six mount every frame and go over that (tests cap them at 260 and 330); check them on a real Android phone.
  - **Changes:** while `animate` is true a step up takes `stageChangeMs` (`lastLifeChangeMs` into the last life) and a step down `reliefMs`: the parts crossfade, the crocodile's body travels, and the hero drops 5 units to his fingertips. The new loop starts after it. Without `animate` it snaps.
  - **Fail beat:** on `out` with `animate`, the frames of `FilmyFailBeat` play over `failBeatMs` (`FAIL_BEAT` shares). A reopened lost run shows the last frame still.
  - **Reduce motion:** stills with no loops, every star lit; a change is a `reducedFadeMs` fade; the fail beat holds the slip for `failHoldReducedMs`, then fades to the last frame. A stopped clock holds its amplitude at 0, so parts with an `offset` rest on their still too.
  - **For later themes** (#118, #126, #127): a theme's scene is config for two players. `scenes/hero/stages.tsx` (`useStages`, `StagedScene`) draws each stage's still by slot with its loops, crossfades and travel; `scenes/hero/frames.tsx` (`useFrames`, `FrameBeat`) plays storyboard frames on one clock, with the reduce-motion form, and can keep a `cast` on through the beat and move parts along `tracks` (a still last frame is as its tracks leave it) (`scenes/hero/tracks.tsx`; only a fading part may set its own paint, or a hidden frame's parts show). `scenes/hero/runner.tsx` (`useRunner`, `Carried`) sends a part across and off the scene and back after a random gap, all on the UI thread. Under them, `scenes/hero/motion.tsx` has the clock (`useStageLoop`; give it a stage name that never changes for an always-on clock), the change (`useStageChange`), a clock of its own for what moves under every stage (`steadyClock`) and the moving group (`Moving`, which composes a part's loop with its travel, each about its own pivot); web takes an SVG `transform`, native a `matrix`.
- **Short-screen crop** (`gameKeepTop`, Filmy, Safar and Cricket 74): art with rows to keep is never drawn so short that they are cropped; a shorter box loses the bottom (water) instead (`SceneBox` `keepHeight`). On compact screens such a theme also has smaller gaps (6px, and 8px above the keyboard), so a two-row word with a two-line clue still leaves the scene about 130px.
- **Lives sign:** top-centre in the scene, always worded "X LEFT". It moves above the scene when the scene is shorter than `SIGN_INSIDE_MIN` in `GameView.tsx`.
  - **Mark counts (#167):** a 7-life run (Classic and Adventure) shows 7 marks with none locked. A challenge keeps 9 marks, with its word tier's lives live and the rest locked (Easy 9 and none, Medium 7 and 2, Hard 5 and 4). `signMarkCount(savedLives)` in `difficulty.ts` picks the count: 7 for a saved 7-life run, otherwise 9. `lifeMarks` takes a mark count.
  - **Filmy** spells its sign with letters: `PICTURE` for 7 marks, `BOLLYWOOD` for 9 (`lives.runGroups` and `lives.groups` in `themes.ts`).
  - **Tyohar** shows one diya per mark: a missing mark is no diya, so a 7-life run shows exactly 7, with the two end spots left empty and the row centred. A challenge shows 9.
- **Last life** (#116): at 1 life the boxed sign takes a 2.5px border and puts "1 LEFT" in a filled tag, both in the `lastLife` token (the same in every theme), without changing size. On web the scene pulses once on the drop (`LAST_LIFE_PULSE` over `MOTION.pulseMs`); phones get a stronger buzz instead. Under reduce motion, web shows a still halo (`lastLife.halo`) while lives stay at 1.
- **Motion keys** (`MOTION` in `src/themes/motion.ts`): `pulseMs`, `reliefMs` (the sign fades in when Undo adds a life; `reducedFadeMs` under reduce motion), `failBeatMs` (a test keeps it within `FLOP_DELAY_MS`) and the stage keys above. Scenes get `stage` and `animate` (`SceneProps`): with `animate` false, draw the stage still.
- **Tiles:** sized between the `maxSize` and `minSize` defaults in `tileLayout.ts`. They wrap only at word breaks. `MilestoneView` passes its own `maxSize`.
- **Keyboard:** QWERTY, with `KEY_HEIGHT` in `Keyboard.tsx`.
  - Correct keys take the accent and lock.
  - Wrong keys dim, strike through and lock.
  - Removed keys dim with no strike.
- **Mode-select home** (#170, `Modes-Home*`): Filmy shell colours with the category cards in their own theme (panel, border, accent). Classic cards are `Pressable`s with `role=button`: a 44px glyph circle, the name (17/800) and one state line: "Run saved" (play triangle) over `18 hits · 4 lives left`, a best (`Best: 23 hits · 100 Cr`, short club text so it fits half width) or "Not played yet". A saved card has a 1.5px accent border. The Adventure card shows its chip (NEW, RUN SAVED, NOT SAVED), best Level, the blurb, the category strip (decorative, hidden from screen readers) and the run's Level and lives. Screen-reader labels read "Filmy: run saved, 18 hits, 4 lives left", "Khana: best 23 hits, 100 Cr", "Adventure: best Level 12". The prompt is a `ResumeSheet` bottom sheet in the card's theme (Adventure uses the Filmy shell): glyph, "<Category> run saved hai", the run line, a 44px Close, Resume (primary, 52px), Start fresh (outline, 48px) and the note that the best stays safe; the scrim and Android back close it. It fits 390x844 and 390x700 without scrolling (spacers shrink on the short phone); the home scrolls only if the saving-off notice or large text push it past the screen.
- **Brand mark** (`src/components/BrandMark.tsx`, #147): the rounded-square app icon (`assets/images/brand-mark.png`), decorative and hidden from screen readers, in brand colours rather than the category theme. It appears on Home (56px above the title, 40px on short phones), in the `Header` right slot on the challenge screens (`mark` prop, 36px, only when there is no club badge) and before the footer on the `ShareCard` (18px). It is not on the in-game screens (cramped and theme-driven) or the loading screen (which has its own splash mark).
- **Level headers** (#166): a Classic or Adventure run's header is the category label over `Level N` (`ADVENTURE · FILMY` in Adventure, the category of the word on screen); win reads `Level N cleared` with a `Play Level N+1` button, flop `Run over · Level N` with the sublabel `Fresh run from Level 1`. Copy is `level` in `strings.ts`, and the screens switch on their `runMode` prop. The dotted label, share footer and best label carry plain-text accessibility labels.
- **Order on screen:** power-ups sit right above the keyboard. On win and flop, the buttons sit at the bottom, and there's one clear main action within thumb reach.
- **Progress:** shown plainly, so players never do maths ("2 hits to go", not "8/10").

## Accessibility

- **Touch targets:** at least 44px. See the button and header styles in `Buttons.tsx` and `Header.tsx`.
- **Contrast:** at least 4.5:1 for text, and 3:1 for large text and icons. Work it out from the hex values with a quick `node -e` script; don't guess.
- **Colour:** never the only signal. Wrong keys are struck through as well as dimmed.
- **Labels:** icon-only buttons, keys, power-ups, scenes and the lives sign all have accessibility labels.
- **Results in a scene** (#204, #205): a theme's `statusFor` line (all out, India win or not out, with the score) is spoken once as it comes in, through a hidden `role="status"` line in `GameView` and, on iOS, `announceForAccessibility` (`useSceneStatus`). A result that was already there when the word was says nothing.

## Copy

- **Tone:** Hinglish in Roman script, WhatsApp tone, like a real fan rather than a translation. Functional UI (buttons, labels) stays in plain English.
- **Location:** all copy lives in `src/copy/strings.ts`. Themed lines live in `themeCopy`.
- **Review:** the lines are waiting on a review by real fans. Mark new lines for that review rather than treating them as final.

## Making and checking mockups

1. Write each screen as `design/source/<Name>.dc.html`, starting from the closest existing file and keeping its structure.
2. `node scripts/render-mockups.js design/source/<Name>.dc.html` saves `design/screens/<Name>.png` at 390×844 and lists layout problems.
3. `node scripts/render-mockups.js --height 700 --out /tmp/mockups-700 design/source/<Name>.dc.html` checks the short phone. Don't commit those renders.
4. Changed scene art goes into the app with `npm run port-scenes`. Never edit `src/themes/scenes/ported/` by hand. Only the mockups listed in `scripts/lib/portScenes.js` are ported, so add a new scene source there. A stage mockup wraps the parts that differ by stage in `<g data-part="sky|crocodile|effects|hero">` (and `cliff`; Cricket's are `stadium|ground|sky|bowler|stumps|hero|ball`, and `board`, which is drawn live and never ported), and marks what moves on its own with `data-move="name"`; neither changes anything on screen. A `data-move` element comes out wrapped in `<Move name>`. Safar's art (#212, #213) is `backdrop|valley|friends|flags|deck|rail|posts|goat|hero|lowcloud` (only calm exports `backdrop|valley|flags|posts|lowcloud`, so all four stills must match in them), plus `hole|effects` in danger and `tint|ledge|wreckL|wreckR|effects` on the last life (storyboards add `planks|bag|snap|ghost|glow|sparks|fireworks|petals`). `backdrop` holds everything still that nothing passes behind; `valley` holds what moves in the distance and the thin tops of the mountains and near ridges that cover the clouds and train, so keep those strips when the art changes. A storyboard entry ports one `frame` by its `aria-label` (`FilmyFailBeat`), or by its start when it ends in ':' (`CricketFailBeat` and `CricketDRS`, whose moving things are also marked with `data-part` and `data-move`).

## Checking built screens

`npm run screenshots` captures the web build at both sizes into `design/build-screenshots/` and lists problems. Use `--screens` and `--themes` for an everyday UI change, and the full sweep for big UI changes and releases. Compare the results with `design/screens/`. See [expo-tooling.md](expo-tooling.md#helper-commands).

## Lessons from past reviews

- Captions under scenes confuse players, because they look like clues.
- Stamps must not cover the art.
- Avoid big empty gaps.
- Keep headers compact.

## Disagreements

- **Keyboard key width vs the 44px touch-target rule.** At 390px wide, a 10-key QWERTY row makes keys about 33px wide (`keyWidth` in `Keyboard.tsx`). Since #44, each key's touch area is its full cell (key plus half of each gap, about 37px), so there are no dead gaps, but it's still under 44px wide. Height meets 44px. The brief sets only the 46px height; the 44px rule comes from the review agents. **Owner decision needed:** are keyboard keys exempt from the 44px width?
- **Mockups for challenge.** BRIEF section 2 lists it as not designed, and #40 is reconciling mockups with the built screens. The home is now designed (#162; the picker mockups of #57 are retired); until #40 lands, the built challenge screens are the reference.
