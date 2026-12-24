/**
 * Every line of copy in the app. Themed lines are Hinglish in Roman script;
 * functional UI (buttons, labels) stays in plain English. The themed lines are
 * waiting on a review by real fans, so edit freely here.
 */
import game from '@/config/game.json';
import type { ChaseScore } from '@/game/chase';
import type { CategoryId, RunMode, ThemeId } from '@/game/types';

/** The game name (Desi Hangman); change it in src/config/game.json. */
export const GAME_NAME: string = game.name;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const ui = {
  back: 'Back',
  clues: 'CLUES',
  livesLeft: (n: number) => `${n} LEFT`,
  hits: (n: number) => plural(n, 'hit', 'hits'),
  noClub: 'No club yet',
  moreTo: (n: number) => `${n} more to `,
  /** Before the club name (shown highlighted) while the word in play is a boss round. */
  bossWinFor: 'Boss round · Win for ',
  clueLocked: (powerUp: string) => `Clue locked. Use ${powerUp} to unlock it.`,
  bossCleared: 'BOSS ROUND CLEARED',
  livesRefilled: (n: number) => `Lives refilled: ${n} of ${n}`,
  plusOne: (powerUp: string, amount = 1) => `+${amount} ${powerUp}`,
  next: 'Next: ',
  hitsToGo: (n: number) => `${plural(n, 'hit', 'hits')} to go`,
  shareCard: (label: string) => `${label} · SHARE CARD`,
  shareChallenge: 'Share challenge',
  challengeThisOne: 'Challenge a friend with this one',
  /** The flop's third link. */
  goHome: 'Go to home',
  thisRun: 'THIS RUN',
  newBest: 'New best!',
  answerWas: (noun: string) => `The ${noun} was `,
  powerUpA11y: (name: string, does: string, n: number) => `${name}: ${does}, ${n} left`,
  keyA11y: (l: string, state: 'right' | 'wrong' | 'removed' | 'open') =>
    state === 'open' ? l : `${l}, ${state === 'right' ? 'in the answer' : state === 'wrong' ? 'not in the answer' : 'removed'}`,
};

/** The two run modes the app creates: both count levels. */
export type LevelMode = Extract<RunMode, 'classic' | 'adventure'>;

/**
 * Level copy for Classic and Adventure runs (#166). `category` is the category label ("FILMY") or name
 * ("Filmy"); in Adventure it is the category of the word on screen. The `*A11y` lines read the same text
 * without the middle dots, which a screen reader would announce.
 */
export const level = {
  /** Game header title. */
  title: (n: number) => `Level ${n}`,
  /** Win header title. */
  cleared: (n: number) => `Level ${n} cleared`,
  /** Win button, which replaces "Keep playing". */
  playNext: (n: number) => `Play Level ${n}`,
  /** Flop header title. */
  runOver: (n: number) => `Run over · Level ${n}`,
  /** Flop restart button's second line. */
  freshRun: 'Fresh run from Level 1',
  /** The label above the header title. */
  headerLabel: (mode: LevelMode, categoryLabel: string) => (mode === 'adventure' ? `ADVENTURE · ${categoryLabel}` : categoryLabel),
  headerLabelA11y: (mode: LevelMode, categoryName: string) => (mode === 'adventure' ? `Adventure, ${categoryName}` : categoryName),
  /** Share card footer, after the game name: "Adventure · Level 20" or "Filmy · Level 20". */
  shareFooter: (mode: LevelMode, categoryName: string, n: number) => `${mode === 'adventure' ? 'Adventure' : categoryName} · Level ${n}`,
  shareFooterA11y: (mode: LevelMode, categoryName: string, n: number) =>
    `${GAME_NAME}, ${mode === 'adventure' ? 'Adventure' : categoryName}, Level ${n}`,
  /** A level as a stat value on the flop screen (Adventure's This run and best). */
  stat: (n: number) => `Level ${n}`,
  /** The best's label: the mode's name in Adventure, the category in Classic. */
  yourBest: (mode: LevelMode, categoryLabel: string) => `YOUR BEST · ${mode === 'adventure' ? 'ADVENTURE' : categoryLabel}`,
  yourBestA11y: (mode: LevelMode, categoryName: string) => `Your best, ${mode === 'adventure' ? 'Adventure' : categoryName}`,
};

/** What each power-up slot does (same in every theme). */
export const POWER_UP_DOES = ['reveal one letter', 'get an extra clue', 'undo a wrong guess', 'remove 3 wrong letters'];

export const milestoneHeading = (clubLong: string) => `${clubLong} mein entry!`;

/** "100 Crore Club bas 2 hits door tha" split so the hit count can be highlighted. */
export const nearMiss = (clubLong: string, n: number) => ({
  before: `${clubLong} bas `,
  highlight: plural(n, 'hit', 'hits'),
  after: ' door tha',
});

export interface ThemeCopy {
  /** Label above the header title, e.g. "FILMY". */
  label: string;
  /** Name in sentences and the share card, e.g. "Filmy". */
  name: string;
  /** Home screen one-liner. */
  blurb: string;
  winStamp: string;
  flopStamp: string;
  flopLine: string;
  restart: string;
  /** Share line on the milestone screen. `{club}` is replaced with the club reached. */
  shareLine: string;
  /** Share card ticket label, e.g. "ADMIT ONE". */
  cardLabel: string;
  /** Flop screen: "The movie was ...". */
  answerNoun: string;
  /** Word shown on the lives sign before the marks (letter-style signs have none). */
  livesLabel?: string;
  /** Power-up names for slots 1 to 4. */
  powerUps: [string, string, string, string];
}

export const themeCopy: Record<ThemeId, ThemeCopy> = {
  filmy: {
    label: 'FILMY',
    name: 'Filmy',
    blurb: 'Hindi film titles',
    winStamp: 'Blockbuster!',
    flopStamp: 'Box Office Flop',
    flopLine: 'Interval se pehle hi The End.',
    restart: 'Sequel banao',
    shareLine: '{club} pahunch gaya. Tu kitne pe atka?',
    cardLabel: 'ADMIT ONE',
    answerNoun: 'movie',
    powerUps: ["Director's Cut", 'Trailer', 'Flashback', 'Censor Board'],
  },
  khana: {
    label: 'KHANA',
    name: 'Khana',
    blurb: 'Dishes, street food, mithai',
    winStamp: 'Swaad Aa Gaya!',
    flopStamp: 'Dal Jal Gayi!',
    flopLine: 'Mummy ko mat batana.',
    restart: 'Phir se banao',
    shareLine: 'Ek bhi dish nahi jali. Tera kya scene?',
    cardLabel: 'BILL',
    answerNoun: 'dish',
    livesLabel: 'SEETI',
    powerUps: ['Chakh Lo', 'Maa se Pucho', 'Aloo Daalo', 'Chhaan Lo'],
  },
  safar: {
    label: 'SAFAR',
    name: 'Safar',
    blurb: 'Cities, monuments, hill stations',
    winStamp: 'Pahunch Gaye!',
    flopStamp: 'Pul Toot Gaya!',
    flopLine: 'Agli baar bakri se door.',
    restart: 'Phir se safar',
    shareLine: 'Ek bhi train miss nahi hui. Tu bata?',
    cardLabel: 'TICKET',
    answerNoun: 'place',
    livesLabel: 'PLANKS',
    powerUps: ['Window Seat', 'Rasta Pucho', 'Chain Kheecho', 'TC Check'],
  },
  cricket: {
    label: 'CRICKET',
    name: 'Cricket',
    blurb: 'Terms, grounds, tournaments',
    winStamp: 'Chhakka!',
    flopStamp: 'All Out!',
    flopLine: 'Pitch hi kharab thi.',
    restart: 'Phir se batting',
    shareLine: 'Match jeeta, wo bhi last ball pe. Tu?',
    cardLabel: 'MATCH PASS',
    answerNoun: 'answer',
    livesLabel: 'WICKETS',
    powerUps: ['Free Hit', 'Commentary', 'DRS', 'Run Out'],
  },
  tyohar: {
    label: 'TYOHAR',
    name: 'Tyohar',
    blurb: 'Festivals',
    winStamp: 'Badhai Ho!',
    flopStamp: 'Light Chali Gayi!',
    flopLine: 'Bandar ne apni Diwali bana li.',
    restart: 'Diye phir jalao',
    shareLine: 'Saare diye jalte rahe. Tu bata?',
    cardLabel: 'GREETINGS',
    answerNoun: 'festival',
    livesLabel: 'DIYAS',
    powerUps: ['Phuljhadi', 'Dadi se Pucho', 'Diya Jalao', 'Safai'],
  },
};

/** Safar's bridge, for screen readers: the picture of a solved word (#217). */
export const crossing = {
  homePicture: 'The backpacker leaps off the bridge onto safe ground as his friends cheer and fireworks burst.',
};

/** Khana's kitchen, for screen readers: the picture of a solved word (#250). */
export const cooking = {
  servedPicture:
    'The flame is off and the cooker is open. The cook stands happy with a katori of dal, and the cat licks its own on the window sill.',
};

/** Tyohar's mohalla, for screen readers: the picture of a solved word (#227). */
export const rescue = {
  freePicture: 'The bomb has opened into petals and a golden fountain, and the hero and the monkey jump.',
};

/**
 * The Cricket scoreboard (#127): the words on the board, then what a screen reader says for it. Waiting on a
 * review by real fans, like the themed lines.
 */
export const chase = {
  india: 'IND',
  score: ({ runs, wickets }: ChaseScore) => `${runs}/${wickets}`,
  pakistan: ({ pak }: ChaseScore) => `PAK ${pak}`,
  need: ({ need }: ChaseScore) => `NEED ${need}`,
  won: 'INDIA WINS!',
  allOut: 'ALL OUT',
  notOut: 'NOT OUT',
  /** The board's label while the chase is on. */
  boardA11y: ({ runs, wickets, need, pak }: ChaseScore) => `India ${runs} for ${wickets}, need ${need} to win. Pakistan made ${pak}.`,
  /** The picture once the last wicket has fallen (design/source/CricketFlop's label); the score follows it. */
  bowledPicture: 'The batsman sits sulking by his broken stumps as the bowler celebrates.',
  /** The picture once the word is solved (the winning six); the score follows it. */
  sixPicture: 'The batsman hits a six and jumps.',
  /** Announced when Undo overturns a wicket. */
  notOutA11y: ({ runs, wickets, need }: ChaseScore) => `Review: not out. India ${runs} for ${wickets}, need ${need}.`,
  allOutA11y: ({ runs, wickets }: ChaseScore) => `All out. India ${runs} for ${wickets}. Pakistan win.`,
  wonA11y: ({ runs, wickets }: ChaseScore) => `India win! ${runs} for ${wickets}.`,
};

export const shareLineFor = (theme: ThemeId, clubLong: string) => themeCopy[theme].shareLine.replace('{club}', clubLong);

/** Share-sheet message for a challenge link. */
export const challengeMessage = (category: CategoryId, url: string) =>
  `Ek ${themeCopy[category].name} word. Guess karke dikha! ${url}`;

export const shareMessage = (line: string, url: string) => `${line} ${url}`;

export const home = {
  tagline: 'Endless runs. Poora desi tadka.',
  best: (hits: number, club: string | null) => `Best: ${plural(hits, 'hit', 'hits')}${club ? ` · ${club}` : ''}`,
  noBest: 'Not played yet',
  /** A best's club on a card, short enough for the half-width card: "100 Cr". */
  club: (crore: number) => `${crore} Cr`,
  bestUnavailable: 'Best: unavailable',
  classicHeading: 'CLASSIC · EK CATEGORY CHUNO',
  adventureHeading: 'ADVENTURE',
  runSaved: 'Run saved',
  /** A run whose slot couldn't be written (saving is off): the card must not claim it is saved. */
  runNotSaved: 'Not saved',
  classicRun: (hits: number, lives: number) => `${plural(hits, 'hit', 'hits')} · ${plural(lives, 'life', 'lives')} left`,
  /** The same run line without the middle dot, which a screen reader would announce. */
  classicRunSpoken: (hits: number, lives: number) => `${plural(hits, 'hit', 'hits')}, ${plural(lives, 'life', 'lives')} left`,
  /** The line under the cards; `lives` is the lives every run starts with (RUN_LIVES_MARKS). */
  footnote: (lives: number) => `${lives} lives har run. Har club ek boss round.`,
  /** The bottom sheet that opens over a card with a saved run. `name` is the category or "Adventure". */
  promptTitle: (name: string) => `${name} run saved hai`,
  promptTitleNotSaved: (name: string) => `${name} run saved nahi hai`,
  resume: 'Resume',
  startFresh: 'Start fresh',
  startFreshNote: 'Start fresh ends this run. Your best stays safe.',
  /** For a run that only lives in memory: saving is off, so the best is not promised. */
  startFreshNoteNotSaved: 'Start fresh ends this run.',
};

/** The Adventure card on the home. */
export const adventure = {
  name: 'Adventure',
  blurb: 'Paanchon category mix. Har level naya scene.',
  /** `n` is the Level the best run reached: its hits plus one, as on the flop and in the game header. */
  best: (n: number) => `Best: Level ${n}`,
  run: (n: number, lives: number) => `Level ${n} · ${plural(lives, 'life', 'lives')} left`,
  runSpoken: (n: number, lives: number) => `Level ${n}, ${plural(lives, 'life', 'lives')} left`,
  chipNew: 'NEW',
  chipSaved: 'RUN SAVED',
  chipNotSaved: 'NOT SAVED',
};

/** "50 Cr Club", from a stored club's crore. */
export const clubText = (crore: number) => `${crore} Cr Club`;

export const recovery = {
  title: (mode: LevelMode) => `Last ${mode === 'classic' ? 'Classic' : 'Adventure'} run khul nahi paaya`,
  /** The bests line is left out when no best survived, so it never promises something that isn't there. */
  body: (hasBest: boolean) =>
    `It couldn't be restored safely, so it has ended.${hasBest ? ' Your bests stay as they were.' : ''}`,
  /** The run route's notice sheet button: the next run opens behind it. */
  cta: 'Play on',
};

export const unsaved = {
  homeTitle: 'Saving is off on this device',
  homeBody: "Play on, but closing the app loses your run. Bests won't be kept.",
  gameStripTitle: 'Not saved:',
  gameStripBody: 'closing the app ends this run.',
  /** The strip's full text, and the compact chip's accessibility label. */
  gameStrip: 'Not saved: closing the app ends this run.',
  gameChip: 'NOT SAVED',
};

export const wordReplaced = {
  title: 'Naya word aa gaya',
  body1: 'Purana word gaya, yeh lo naya.',
  body2: (hits: number, lives: number, club: number | null) => {
    const h = plural(hits, 'hit', 'hits');
    const l = plural(lives, 'life', 'lives');
    return club ? `Your ${h}, ${l} and ${clubText(club)} are kept.` : `Your ${h} and ${l} are kept.`;
  },
  refund: (count: number, powerUp: string) => `GOT BACK: ${count} ${powerUp.toUpperCase()}`,
  cta: 'Play on',
  /** One "GOT BACK" chip per refunded power-up (reveal is slot 0, clue slot 1, remove slot 3). */
  refunds: (refunds: { reveal: number; clue: number; remove: number }, names: readonly string[]): string[] =>
    ([
      [refunds.reveal, names[0]],
      [refunds.clue, names[1]],
      [refunds.remove, names[3]],
    ] as const)
      .filter(([count]) => count > 0)
      .map(([count, name]) => wordReplaced.refund(count, name)),
};

export const a11y = {
  dismiss: 'Dismiss',
  close: 'Close',
  /** A home card: "Filmy: run saved, 18 hits, 4 lives left", "Khana: best 23 hits, 100 Cr", "Safar: not played yet". */
  homeCard: (name: string, state: string) => `${name}: ${state}`,
  homeRunSaved: (saved: boolean, detail: string) => `${saved ? 'run saved' : 'run not saved'}, ${detail}`,
  /** "best 23 hits, 100 Cr" (Classic). */
  homeBestClassic: (hits: number, club: string | null) => `best ${plural(hits, 'hit', 'hits')}${club ? `, ${club}` : ''}`,
  /** "best Level 12" (Adventure). */
  homeBestAdventure: (n: number) => `best Level ${n}`,
  /** The best after a saved run in one label: "run saved, Level 7, 4 lives left. Best Level 12". */
  homeThenBest: (state: string, best: string) => `${state}. ${best.charAt(0).toUpperCase()}${best.slice(1)}`,
  homeNotPlayed: 'not played yet',
  homeBestUnavailable: 'best unavailable',
  /** "Resume Filmy run: 18 hits, 4 lives left", "Resume Adventure run: Level 7, 4 lives left". */
  resumeRun: (name: string, detail: string) => `Resume ${name} run: ${detail}`,
  startFreshRun: (name: string) => `Start a fresh ${name} run`,
};

/** Under the hero while something slow loads (#113). For the fan review. */
export const loading = {
  run: 'Loading your run',
};

export const challenge = {
  from: (name: string) => `${name} ne challenge kiya!`,
  anonymous: 'Tujhe challenge mila hai!',
  intro: (categoryName: string) => `Ek word, ${categoryName} se. Dekhte hain kitna jaanta hai.`,
  accept: 'Accept challenge',
  solvedTitle: 'Ho gaya!',
  solvedLine: (name?: string) => (name ? `${name} ko bata de, tu bhi kam nahi.` : 'Ek dum sahi. Ab kisi aur ko challenge kar.'),
  failedTitle: 'Arre yaar!',
  failedLine: 'Agli baar pakka.',
  challengeBack: 'Challenge back',
  fullRun: 'Play a full run',
  badLinkTitle: 'Ye link toot gaya.',
  badLinkLine: "We couldn't find that challenge. Play a run instead?",
  home: 'Go to home',
  label: 'CHALLENGE',
  oneWord: 'One word',
};

export const namePrompt = {
  title: 'Your name',
  help: (example: string) => `Your friend will see "${example}".`,
  placeholder: 'Naam',
  share: 'Share',
  cancel: 'Cancel',
};
