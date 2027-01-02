# Desi Hangman — v1 build brief

Indian hangman for phones: endless runs across five desi categories, with filmy humour throughout. The game is called Desi Hangman, and the name stays in one config value (`src/config/game.json`).

Design reference: the canvas at https://claude.ai/artifact/NetLvgo1qba4de5Cn2A4Eq (private until the owner shares it). Rendered PNGs of every screen are in `design/screens/`, and the mockup source files are in `design/source/`.

## 1. Stack

- **Expo (React Native) + TypeScript, Expo Router.** One codebase for iOS, Android and web. The web export is what WhatsApp challenge links open, so nobody has to install the app to accept a challenge.
- **Libraries:** `react-native-svg` for scenes, `react-native-reanimated` for animation, `expo-font` with Mukta + Yatra One (`@expo-google-fonts`), `expo-haptics`, AsyncStorage for best scores and shuffle-bag state.
- **Not in v1:** backend, accounts, ads.
- **Releases:** EAS Build + EAS Submit, triggered from GitHub. The free plan covers 15 iOS + 15 Android builds a month, and submissions are included.

## 2. Screens

| Screen | Status |
|---|---|
| Game (×5 themes) | Designed — `Main`, `Khana`, `Safar`, `Cricket`, `Tyohar` |
| Milestone win (×5) | Designed — `Win`, `KhanaWin`, … |
| Run over / flop (×5) | Designed — `Lose`, `KhanaLose`, … |
| Home (mode select) | Designed — `Modes-Home*` (#162): five Classic category cards and the Adventure card; a saved run opens a Resume / Start fresh prompt |
| Challenge landing | **Not designed** — "<name> ne challenge kiya!" then a one-word game, then "Challenge back" |

## 3. Game rules

**Runs**
- There are two run modes and no player-facing Easy, Medium or Hard. **Classic:** pick one of the five categories and play endless words from it. **Adventure:** one run over every category, where a word never has the previous word's category and the familiar categories come up more often (weights Filmy 35, Cricket 30, Khana 15, Safar 12, Tyohar 8; a starting value to tune after playing, owner's decision, 22 December 2026). Every category turns up by word 9 and twice by word 19, and once a run has finished two words of a category, one it struggles with gets easier and comes up a bit less, and one it finds easy the reverse (owner's decision, 23 December 2026). Lives carry over from word to word, and each solved word is 1 hit and the next Level.
- Moving on from a solved word wins back 2 lives, never going above the run's 7. A boss win still refills them all. (Owner's decision, 22 December 2026, which also shows the hint chips in both modes. A run saved before it keeps the rules it started with, and a challenge is unchanged.)
- Tapping a category card (or the Adventure card) on the home starts the run straight away. If that mode has a saved run, the player is asked to Resume or Start fresh. Start fresh ends the saved run and keeps its best.
- When lives hit 0 the run ends and the flop screen shows, with "Fresh run from Level 1" to start again.
- Old saves from the former Easy, Medium and Hard runs stay stored on the device with no way to open them.

**Modes**

| | Lives | Clues shown | Word pool |
|---|---|---|---|
| Classic | 7 | hint chips + clue line | the category's words: easy for Levels 1 to 10, medium for 11 to 20, hard from 21 |
| Adventure | 7 | hint chips + clue line | every category's words: easy for Levels 1 to 10, then a mix that follows how this run has been going |

The lives sign for a run shows 7 marks, none pre-locked. A challenge plays one word with the rules of that word's own tier (Easy: 9 lives, chips + clue line; Medium: 7 lives, clue line only; Hard: 5 lives, category only, clue locked) and keeps the 9-mark sign, with pre-locked marks drawn much fainter than lost ones.

**Lives by theme** (the challenge sign; runs show 7 marks, and Filmy's sign then spells PICTURE)

| Theme | Lives |
|---|---|
| Filmy | letters of BOLLYWOOD |
| Khana | 9 cooker whistles |
| Safar | 9 planks |
| Cricket | 9 wickets |
| Tyohar | 9 diyas |

**Milestones**
- Clubs come at a set number of hits: 50 Cr Club (10), 100 Cr (20), 200 Cr (35), 500 Cr (55), 1000 Cr (80). Keep the ladder in config and continue it sensibly after 1000.
- The word that reaches a club is a **boss round**: a longer or harder word. Winning it shows the milestone screen, refills lives to the run's maximum and gives +1 of the slot-1 power-up. Losing it ends the run.

**Power-ups**
- Four slots, and each slot does the same thing in every theme. Only the name and icon change.
- Each run starts with 2 of slot 1 and 1 of each of the others. These numbers live in config.

| Slot | Does | Filmy | Khana | Safar | Cricket | Tyohar |
|---|---|---|---|---|---|---|
| 1 | Reveal a letter | Director's Cut | Chakh Lo | Window Seat | Free Hit | Phuljhadi |
| 2 | Extra clue | Trailer | Maa se Pucho | Rasta Pucho | Commentary | Dadi se Pucho |
| 3 | Undo a wrong guess | Flashback | Aloo Daalo | Chain Kheecho | DRS | Diya Jalao |
| 4 | Remove 3 wrong letters | Censor Board | Chhaan Lo | TC Check | Run Out | Safai |

**Randomness:** keep one shuffle bag per category in Classic, so no word repeats until the pool is used up, and save it between runs. An Adventure run starts from a fresh bag every time (no repeats inside a run).

**Best scores:** save one per Classic category and one for Adventure: hits and club (Adventure shows its best as a Level).

**Flop screen:** shows the answer, this run vs your best, and a near-miss bar ("100 Crore Club bas 2 hits door tha").

## 4. UI rules (from design reviews)

- **No writing inside scene animations**, except the lives sign, the result words on the win and flop art (WIN or the milestone words, and the flop words), and in Cricket the scoreboard: team names, numbers and the chase's result (IND, PAK, the score, NEED, NOT OUT, ALL OUT, INDIA WINS!). The first reviewer found captions confusing because they looked like clues, so no other text goes on a scene. (Owner's decision, 1 January 2027, #40.)
- **Lives sign:** on the game screen, top-centre inside the scene, always worded "X LEFT". If the scene is shorter than about 170px, move the sign above the scene so it doesn't cover the hero. On the flop screen it sits below the scene, as in the flop mockups. (Owner's decision, 1 January 2027, #40.)
- **Scene size:** the art is drawn at 366×200 (game, win) and 366×220 (flop). Cap the scene at that height and let it shrink on short phones, cropping from the top.
- **Tiles:** 38px max. Wrap at word breaks, and shrink tiles (min ~26px) when a single word won't fit on one line.
- **Answers:** stored in uppercase with one canonical spelling. Spaces, numbers and punctuation are revealed automatically.
- **Keyboard:** QWERTY with 46px keys. Correct keys turn the accent colour and lock; wrong keys go dim, struck through, and lock. Wrong guesses give a short haptic.
- **Layout:** power-ups sit right above the keyboard. On win and flop screens, the buttons sit at the bottom.
- **Screen fit:** with normal text, everything must fit from 700px to 844px tall without scrolling. On a shorter screen, or with larger text or zoom, the win, flop and challenge result screens scroll when they don't fit, so every button can be reached. (Owner's decision, 2 January 2027, #275.)

**Theme colours** (exact values are in `design/source/`)

| Theme | Background | Panel | Border | Accent | Text |
|---|---|---|---|---|---|
| Filmy | #2A0710 | #3A0B15 | #7A2633 | #F2B33D / #F28C28 | #FFF4DC |
| Khana | #2B1606 | #3D200B | #6B3A16 | #F2B705 | #FFF4DC |
| Safar | #0F1E3D | #1A2C55 | #2F4A80 | #F5A524 | #F4F1E8 |
| Cricket | #0B2A1A | #12402A | #1F6B45 | #E9F07A (correct keys #1F7A45) | #F4F1E8 |
| Tyohar | #2A0E3A | #3B1652 | #6A2C8C | #FF9F1C | #FFF4E6 |

Flop stamps use #FF5A64.

## 5. Copy

Write in Hinglish, WhatsApp tone, in Roman script. Keep functional UI (buttons, labels) in plain English.

| Theme | Win stamp | Flop stamp | Flop line | Restart button | Share line |
|---|---|---|---|---|---|
| Filmy | Blockbuster! | Box Office Flop | Interval se pehle hi The End. | Sequel banao | 100 Crore Club pahunch gaya. Tu kitne pe atka? |
| Khana | Swaad Aa Gaya! | Dal Jal Gayi! | Mummy ko mat batana. | Phir se banao | Ek bhi dish nahi jali. Tera kya scene? |
| Safar | Pahunch Gaye! | Pul Toot Gaya! | Agli baar bakri se door. | Phir se safar | Ek bhi train miss nahi hui. Tu bata? |
| Cricket | Chhakka! | All Out! | Pitch hi kharab thi. | Phir se batting | Match jeeta, wo bhi last ball pe. Tu? |
| Tyohar | Badhai Ho! | Light Chali Gayi! | Bandar ne apni Diwali bana li. | Diye phir jalao | Saare diye jalte rahe. Tu bata? |

The milestone heading is "{Club} mein entry!". Keep all copy in one strings file so it's easy to swap. The lines are waiting on a review by real fans.

## 6. Word bank

- **Format:** JSON per category. Each entry has `id`, `answer`, `difficulty` (easy/medium/hard), `chips` (0–2 short facts), `clue` (one friendly Hinglish line), `extraClue` (shown by the slot-2 power-up), and `status` (`draft` | `approved`).
- **First pass:** draft about 30 entries per category, all marked `draft`. She will edit and approve them.
- **Categories:**
  - Filmy: Hindi film titles
  - Khana: dishes, street food, sweets
  - Safar: cities, monuments, hill stations
  - Cricket: terms, grounds, tournaments; no player names for now
  - Tyohar: festivals
- **Content limits:** facts and titles only. No posters, stills or actor photos, at most a few words of real dialogue, and no brand names in jokes.

## 7. Challenge links

- The link is `https://<domain>/c/<wordId>?from=<name>`. It carries the word ID, never the answer.
- Share through the native share sheet, using the share line plus the link.
- The link opens the web build (universal and app links come later).

## 8. Release pipeline (needs accounts first)

- **Every PR:** lint, typecheck, unit tests, web export.
- **Merge to main:** deploy web; EAS build to Play internal testing and TestFlight.
- **Release tag + manual approval:** EAS Submit to production.
- **Secrets:** `EXPO_TOKEN` in GitHub. The Play service-account key and App Store Connect API key are stored in EAS.
- **Store rules:** Android must target API 36; iOS must be built with Xcode 26. Current Expo SDK and EAS build images handle both.
- **Owner setup:**
  - A Google Play account ($25 once). New personal accounts need a closed test with at least 12 testers for 14 days in a row before going live.
  - An Apple Developer account (₹8,700/yr).
  - An Expo account (free).
  - Bundle IDs, once the name is chosen.

## 9. Not in v1

Online multiplayer, party games (Dumb Charades, Who Am I, etc.), daily puzzle, ads, accounts, Devanagari mode, regional cinema packs, leaderboards. Sound effects are a nice-to-have.

## 10. Open decisions

- **Bundle ID prefix:** the name is Desi Hangman; the bundle IDs can't change once on the stores.
- **Account owner:** whose name the store accounts go under.
- **Web domain.**

## 11. Done for the first build

1. The app runs on web and in Expo Go. All five themes work end to end: home → endless run (Classic or Adventure) → milestone → flop → restart, plus the challenge-link flow.
2. Screens closely match `design/screens/`. The home follows the #162 mockups; the challenge landing follows the same style and is flagged for review.
3. Unit tests cover lives, difficulty, the milestone ladder, shuffle bag, auto-reveal and power-ups.
4. Draft word bank, about 30 words per category.
5. `eas.json` and app config with placeholder IDs. A CI workflow runs lint, test and web export; the release workflow is written but switched off until the accounts exist.
6. A README covering how to run it, how to add words, and what's left.
