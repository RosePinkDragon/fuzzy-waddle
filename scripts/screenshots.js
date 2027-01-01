#!/usr/bin/env node
/**
 * Screenshots the web build at 390x700 and 390x844 and lists layout problems
 * (things wider than the screen, text that doesn't fit, screens that scroll).
 * Used by the developer and ux-reviewer agents; see .claude/reference/expo-tooling.md.
 *
 *   npm run screenshots                                   # every screen in every theme
 *   npm run screenshots -- --screens game,win             # only these screens
 *   npm run screenshots -- --themes filmy,khana            # only these themes
 *   npm run screenshots -- --skip-build                   # reuse the last build in dist-test/
 *   npm run screenshots -- --out /tmp/shots               # save somewhere else
 *
 * Screens: home, game, win, flop, challenge, prompt, recovery, unsaved, replaced, cold, loading. Games are the
 * Classic run at /play/<theme>. "home" is the mode-select home in five states, once (not per theme):
 * home-first-visit (nothing played), home (returning: a saved Filmy run, a Khana best, a saved Adventure
 * run), home-resume-prompt (the Resume / Start fresh sheet over the saved Filmy card),
 * home-resume-prompt-adventure (the same over the Adventure card) and home-unsaved (storage blocked, so the
 * saving-off notice shows). They are the design/screens/Modes-Home*.png states. "game" shoots the first word (<theme>-game) and the boss round that follows it
 * (<theme>-game-boss), then the last life (<theme>-game-last-life) and, for themes whose art changes with
 * the danger stage, each stage on the way (<theme>-game-stage-6, -4 and -2 lives left). "win" is the milestone screen, which shows the theme's win scene
 * (design/screens/*Win.png). "win" and "flop" pin a two-row word, which leaves their scenes the least room. "challenge" covers its landing, game, solved and failed
 * states, plus the bad-link screen. The saved-run states: "recovery" is the recovery sheet
 * over the Classic route; "unsaved" is the game with storage blocked; "replaced" is the
 * replaced-word sheet. The difficulty picker and its Resume / New run states are gone (#169); the
 * Resume / Start fresh prompt now lives on the home (#170). Every scenario
 * starts from empty storage, because a run is resumed on reload.
 * "prompt" opens the first-share name prompt over the win, flop and challenge
 * result screens (no saved name) and checks the sheet sits inside the viewport.
 * "cold" is /play/<theme> with the app's JavaScript blocked (<theme>-cold): what the page draws itself, its
 * loop held at the start. "loading" is the same route with its saved run's read held back (<theme>-loading, and
 * <theme>-loading-reduced under reduce motion, which has no spinner). Both use their own browser contexts.
 * It builds the web export into dist-test/ with the two test switches from the
 * README: EXPO_PUBLIC_TEST_LADDER=1, so the first milestone comes after two words
 * (progress copy shows that test ladder), and EXPO_PUBLIC_TEST_HOOKS=1, so it can
 * read the current answer and tap the keyboard to win or lose. App code is untouched.
 *
 * Needs Playwright with Chromium, like scripts/render-mockups.js.
 * Exits with 1 when any screen has a problem, and 2 on bad input.
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

const { findProblems } = require('./render-mockups');

const ROOT = path.resolve(__dirname, '..');
const BUILD = path.join(ROOT, 'dist-test');
const WIDTH = 390;
const HEIGHTS = [844, 700];
const SCREENS = ['home', 'game', 'win', 'flop', 'challenge', 'prompt', 'recovery', 'unsaved', 'replaced', 'cold', 'loading'];
const SETTLE_MS = 700;
/** Themes whose game art changes with the danger stage, so each stage is shot too. */
const STAGED_THEMES = ['filmy', 'khana', 'safar', 'cricket', 'tyohar'];
/** Their game shots all use one word on two tile rows with a two-line clue: the shortest the scene gets. */
const CROP_WORDS = { filmy: 'filmy-035', khana: 'khana-062', safar: 'safar-001', cricket: 'cricket-028', tyohar: 'tyohar-001' };
/** Win and flop shots use a word on two rows, which leaves those scenes the least room. */
const WIDE_WORDS = { filmy: 'filmy-003', khana: 'khana-010', safar: 'safar-002', cricket: 'cricket-026', tyohar: 'tyohar-004' };
/** Per-wait timeout, so a broken build fails in seconds rather than minutes. */
const WAIT_MS = 10000;

function fail(message) {
  console.error(`screenshots: ${message}`);
  process.exit(2);
}

/** Theme ids in the app's order, read from src/themes/themes.ts. */
function themeIds() {
  const src = fs.readFileSync(path.join(ROOT, 'src/themes/themes.ts'), 'utf8');
  const m = src.match(/THEME_ORDER: ThemeId\[\] = \[([^\]]+)\]/);
  if (!m) fail('could not find THEME_ORDER in src/themes/themes.ts');
  return m[1].split(',').map((s) => s.trim().replace(/'/g, '')).filter(Boolean);
}

/** The boss round text the game screen shows, read from src/copy/strings.ts. */
function bossLabel() {
  const src = fs.readFileSync(path.join(ROOT, 'src/copy/strings.ts'), 'utf8');
  const m = src.match(/bossWinFor: '([^']+)'/);
  if (!m) fail('could not find bossWinFor in src/copy/strings.ts');
  return m[1].trim();
}

/** Every word in the bank. */
function allWords() {
  const dir = path.join(ROOT, 'src/data/words');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .flatMap((file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')));
}

function parseList(value, allowed, flag) {
  const items = (value || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!items.length) fail(`${flag} needs a comma-separated list`);
  for (const item of items) if (!allowed.includes(item)) fail(`unknown ${flag.slice(2, -1)} "${item}" (use ${allowed.join(', ')})`);
  return items;
}

function parseArgs(argv, themes) {
  const opts = { screens: SCREENS, themes, build: true, out: path.join(ROOT, 'design/build-screenshots') };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--screens') opts.screens = parseList(argv[++i], SCREENS, '--screens');
    else if (arg === '--themes') opts.themes = parseList(argv[++i], themes, '--themes');
    else if (arg === '--skip-build') opts.build = false;
    else if (arg === '--out') {
      if (!argv[i + 1]) fail('--out needs a folder');
      opts.out = path.resolve(argv[++i]);
    } else fail(`unknown option ${arg}`);
  }
  return opts;
}

function build() {
  console.log('Building the web export into dist-test/ (test ladder and hooks on)...');
  const r = spawnSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', 'dist-test'], {
    cwd: ROOT,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, EXPO_PUBLIC_TEST_LADDER: '1', EXPO_PUBLIC_TEST_HOOKS: '1', CI: '1' },
  });
  if (r.status !== 0) fail('the web export failed');
}

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
};

/** Serves dist-test/ as a single-page app: unknown paths get index.html. */
function serve() {
  const server = http.createServer((req, res) => {
    let url;
    try {
      url = decodeURIComponent(req.url.split('?')[0]);
    } catch {
      url = '/';
    }
    let file = path.join(BUILD, url);
    if (!file.startsWith(BUILD + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      file = path.join(BUILD, 'index.html');
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file)
      .on('error', () => res.end())
      .pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

function loadPlaywright() {
  try {
    return require('playwright');
  } catch {
    return fail('Playwright not found. Run `npm i --no-save playwright && npx playwright install chromium`.');
  }
}

// Runs in the page: lists scroll containers whose content is taller than they are.
function findScrollers() {
  const out = [];
  for (const el of document.querySelectorAll('#root *')) {
    const s = getComputedStyle(el);
    const scrolls = /(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1;
    if (scrolls && el.clientHeight > 0) out.push(`scrolls: ${el.scrollHeight}px of content in ${el.clientHeight}px`);
  }
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const byTestId = (id) => `[data-testid="${id}"]`;

class Shooter {
  constructor(page, height, opts, origin, words) {
    Object.assign(this, { page, height, opts, origin, words });
    this.failed = 0;
  }

  async open(route, testId) {
    await this.page.goto(this.origin + route);
    await this.page.waitForSelector(byTestId(testId));
    await this.settle();
  }

  async settle() {
    await this.page.evaluate(() => document.fonts.ready);
    await sleep(SETTLE_MS);
  }

  async shot(name, extra = [], root = '#root', options = {}) {
    const png = path.join(this.opts.out, `${name}-${this.height}.png`);
    const shown = png.startsWith(ROOT + path.sep) ? path.relative(ROOT, png) : png;
    const problems = [
      ...(await this.page.evaluate(findProblems, root)),
      ...(await this.page.evaluate(findScrollers)),
      ...extra,
    ];
    await this.page.screenshot({ path: png, ...options });
    if (problems.length) this.failed++;
    this.report(problems.length ? 'PROBLEMS' : 'ok', name, shown, problems);
  }

  report(status, name, shown, problems = []) {
    console.log(`${status.padEnd(8)}  ${name}  ${WIDTH}x${this.height}  ${shown}`);
    for (const p of [...new Set(problems)]) console.log(`    ${p}`);
  }

  /** Runs one step; a failure is reported against it, and the sweep carries on. */
  async attempt(name, fn) {
    try {
      await fn();
    } catch (err) {
      this.failed++;
      this.report('PROBLEMS', name, '(no screenshot)', [`couldn't finish: ${err.message.split('\n')[0]}`]);
    }
  }

  /**
   * Waits for a word to be in play with the keyboard taking guesses, then
   * returns its answer from the test hook.
   */
  async currentAnswer(previous) {
    for (let tries = 0; tries < 60; tries++) {
      const hook = await this.page.evaluate(() => globalThis.__HANGMAN__ || null);
      const ready = await this.page
        .locator(byTestId('key-A'))
        .getAttribute('aria-disabled')
        .catch(() => 'true');
      if (!hook && tries > 10) throw new Error('no test hook: build with EXPO_PUBLIC_TEST_HOOKS=1');
      if (hook && hook.status === 'playing' && hook.answer !== previous && ready !== 'true') return hook.answer;
      await sleep(200);
    }
    throw new Error('no word came into play');
  }

  async press(letters) {
    for (const l of letters) {
      const key = this.page.locator(byTestId(`key-${l}`));
      if ((await key.getAttribute('aria-disabled')) === 'true') continue;
      await key.click();
    }
  }

  async solve(answer) {
    await this.press([...new Set(answer.replace(/[^A-Z]/g, ''))]);
  }

  /** Guesses wrong letters until the given screen shows. */
  async lose(answer, doneTestId) {
    const wrong = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].filter((l) => !answer.includes(l));
    for (const l of wrong) {
      if ((await this.page.locator(byTestId(doneTestId)).count()) > 0) break;
      const key = this.page.locator(byTestId(`key-${l}`));
      if ((await key.count()) === 0) break;
      if ((await key.getAttribute('aria-disabled')) === 'true') continue;
      await key.click();
    }
    await this.page.waitForSelector(byTestId(doneTestId));
    await this.settle();
  }

  /** Clears saved runs (they are resumed on reload), then leaves the page on a fresh load. */
  async freshStorage() {
    await this.page.goto(this.origin + '/');
    await this.page.evaluate(() => localStorage.clear());
  }

  async tap(testId) {
    await this.page.click(byTestId(testId));
  }

  /** Taps a card or button and waits for the screen it leads to. */
  async tapTo(testId, screenTestId) {
    await this.tap(testId);
    await this.page.waitForSelector(byTestId(screenTestId));
    await this.settle();
  }

  /** Solves the current word, waits for the next one (past the milestone screen if it shows) and returns its answer. */
  async solveAndNext(answer) {
    await this.solve(answer);
    const milestone = await this.page
      .waitForSelector(`${byTestId('milestone-screen')}, ${byTestId('key-A')}`, { timeout: 3000 })
      .catch(() => null);
    if (milestone && (await this.page.locator(byTestId('milestone-screen')).count()) > 0) {
      await this.tap('keep-playing');
      await this.page.waitForSelector(byTestId('game-screen'));
    }
    return this.currentAnswer(answer);
  }

  /** One wrong letter, so the run has lost a life. */
  async wrongOnce(answer) {
    const letter = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((l) => !answer.includes(l));
    await this.page.locator(byTestId(`key-${letter}`)).click();
    await this.settle();
  }

  /** The home's cards are drawn once their slots are read; the testids exist from the first frame. */
  async openHome() {
    await this.open('/', 'home-screen');
    await this.page.waitForSelector(byTestId('category-adventure'));
    await this.settle();
  }

  /** Opens a card's prompt, checks the sheet sits inside the viewport, shoots it and closes it again. */
  async promptOver(cardTestId, name) {
    await this.tap(cardTestId);
    await this.page.waitForSelector(byTestId('resume-sheet'));
    await this.settle();
    const fits = await this.page.evaluate(() => {
      const r = document.querySelector('[data-testid="resume-sheet"]').getBoundingClientRect();
      return r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight;
    });
    await this.shot(name, fits ? [] : ['the Resume sheet is clipped by the viewport']);
    await this.tap('resume-close');
    await this.page.waitForSelector(byTestId('resume-sheet'), { state: 'detached' });
  }

  /**
   * The mode-select home: a first visit, then a returning player (a Khana run that ended with one hit, so
   * it shows a best; a saved Filmy run with a hit and a life lost; a saved Adventure run), then the prompt
   * over the saved Filmy card and over the Adventure card.
   */
  async home() {
    await this.attempt('home-first-visit', async () => {
      await this.freshStorage();
      await this.openHome();
      await this.shot('home-first-visit');
    });
    await this.attempt('home', async () => {
      await this.freshStorage();
      await this.open('/play/khana', 'game-screen');
      const first = await this.currentAnswer();
      await this.solve(first);
      await this.lose(await this.currentAnswer(first), 'flop-screen');
      for (const route of ['/play/filmy', '/play/adventure']) {
        await this.open(route, 'game-screen');
        const one = await this.currentAnswer();
        await this.wrongOnce(await this.solveAndNext(one));
      }
      await this.openHome();
      await this.shot('home');
      await this.promptOver('category-filmy', 'home-resume-prompt');
      await this.promptOver('category-adventure', 'home-resume-prompt-adventure');
    });
  }

  async run(theme, want) {
    if (want.has('game') || want.has('win')) {
      await this.freshStorage();
      await this.open(`/play/${theme}`, 'game-screen');
      await this.currentAnswer();
      if (want.has('game') && STAGED_THEMES.includes(theme)) {
        await this.pinWord(theme);
      }
      const first = await this.currentAnswer();
      await this.settle();
      if (want.has('game')) await this.shot(`${theme}-game`);
      // With the test ladder the second word is the first boss round.
      await this.solve(first);
      await this.currentAnswer(first);
      await this.settle();
      if (want.has('game')) {
        const seen = await this.page.locator(byTestId('game-screen')).innerText();
        const label = bossLabel();
        await this.shot(`${theme}-game-boss`, seen.includes(label) ? [] : [`not a boss round: no "${label}" on screen`]);
      }
      if (want.has('win')) {
        // The win screen is the milestone screen; the test ladder puts it after two words.
        await this.pinWord(theme, WIDE_WORDS[theme]);
        await this.solve(await this.currentAnswer());
        await this.page.waitForSelector(byTestId('milestone-screen'));
        await this.settle();
        await this.shot(`${theme}-win`);
      }
    }
    if (want.has('game')) {
      await this.attempt(`${theme}-game-last-life`, async () => {
        await this.freshStorage();
        await this.open(`/play/${theme}`, 'game-screen');
        await this.currentAnswer();
        await this.pinWord(theme);
        const answer = await this.currentAnswer();
        const wrong = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].filter((l) => !answer.includes(l));
        // Of Classic's seven lives: calm at 6, uneasy at 4 and danger at 2.
        let missed = 0;
        for (const misses of STAGED_THEMES.includes(theme) ? [1, 3, 5] : []) {
          await this.press(wrong.slice(missed, misses));
          missed = misses;
          await this.settle();
          await this.shot(`${theme}-game-stage-${7 - misses}`);
        }
        // Six misses leave one life.
        await this.press(wrong.slice(missed, 6));
        await this.page.waitForSelector(byTestId('lives-sign-last'));
        await this.settle();
        await this.shot(`${theme}-game-last-life`);
      });
    }
    if (want.has('flop')) {
      await this.freshStorage();
      await this.open(`/play/${theme}`, 'game-screen');
      await this.currentAnswer();
      await this.pinWord(theme, WIDE_WORDS[theme]);
      await this.lose(await this.currentAnswer(), 'flop-screen');
      await this.shot(`${theme}-flop`);
    }
    if (want.has('challenge')) await this.challenge(theme);
    if (want.has('recovery')) await this.recovery(theme);
    if (want.has('replaced')) await this.replaced(theme);
    if (want.has('prompt')) await this.prompts(theme);
  }

  /** Swaps the word in play for the theme's crop word (or `id`), in the saved run, and reloads. */
  async pinWord(theme, id = CROP_WORDS[theme]) {
    const word = this.words.find((w) => w.id === id);
    if (!word) return;
    await this.page.evaluate(
      ({ key, word }) => {
        const doc = JSON.parse(localStorage.getItem(key));
        const old = doc.run.current.word.id;
        doc.bag.remaining = doc.bag.remaining.map((id) => (id === word.id ? old : id));
        doc.bag.last = word.id;
        doc.run.current.word = word;
        localStorage.setItem(key, JSON.stringify(doc));
      },
      { key: `hangman:v1:run:${theme}:classic`, word: { ...word, category: theme } },
    );
    await this.open(`/play/${theme}`, 'game-screen');
    const playing = await this.currentAnswer();
    if (playing !== word.answer) throw new Error(`expected ${word.answer} in play, got ${playing}`);
  }

  /** A saved Classic run that can't be read: the run route shows the recovery sheet. */
  async recovery(theme) {
    await this.freshStorage();
    await this.page.evaluate((key) => localStorage.setItem(key, '{"schema":999}'), `hangman:v1:run:${theme}:classic`);
    await this.open(`/play/${theme}`, 'run-recovery');
    await this.page.waitForSelector(byTestId('recovery-sheet'));
    await this.settle();
    await this.shot(`${theme}-recovery`);
  }

  /** A saved word that left the word bank: the game opens with the replaced-word sheet. */
  async replaced(theme) {
    await this.freshStorage();
    await this.open(`/play/${theme}`, 'game-screen');
    await this.currentAnswer();
    await this.tap('powerup-0');
    await this.settle();
    await this.page.evaluate((t) => {
      const key = `hangman:v1:run:${t}:classic`;
      const doc = JSON.parse(localStorage.getItem(key));
      const id = doc.run.current.word.id;
      doc.run.current.word.id = `${t}-gone`;
      if (doc.bag && doc.bag.last === id) doc.bag.last = `${t}-gone`;
      localStorage.setItem(key, JSON.stringify(doc));
    }, theme);
    await this.page.goto(this.origin + `/play/${theme}`);
    await this.page.waitForSelector(byTestId('word-replaced'));
    await this.settle();
    await this.shot(`${theme}-word-replaced`);
  }

  /** Storage that throws, so runs are playable but never saved. The context is made by the caller. */
  async unsaved(theme) {
    await this.open(`/play/${theme}`, 'game-screen');
    await this.wrongOnce(await this.currentAnswer());
    await this.shot(`${theme}-unsaved-game`);
  }

  /** Taps a share button, then screenshots the name prompt that opens over the screen. */
  async promptShot(name, shareTestId) {
    await this.page.click(byTestId(shareTestId));
    await this.page.waitForSelector(byTestId('name-prompt'));
    await this.settle();
    const fits = await this.page.evaluate(() => {
      const r = document.querySelector('[data-testid="name-prompt"]').getBoundingClientRect();
      return r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight;
    });
    await this.shot(name, fits ? [] : ['name prompt is clipped by the viewport']);
  }

  /** The first-share name prompt over the win, flop and challenge result screens. */
  async prompts(theme) {
    await this.attempt(`${theme}-prompt-win`, async () => {
      await this.freshStorage();
      await this.open(`/play/${theme}`, 'game-screen');
      const first = await this.currentAnswer();
      await this.solve(first);
      await this.solve(await this.currentAnswer(first));
      await this.page.waitForSelector(byTestId('milestone-screen'));
      await this.settle();
      await this.promptShot(`${theme}-prompt-win`, 'share-win');
    });
    await this.attempt(`${theme}-prompt-flop`, async () => {
      await this.freshStorage();
      await this.open(`/play/${theme}`, 'game-screen');
      await this.lose(await this.currentAnswer(), 'flop-screen');
      await this.promptShot(`${theme}-prompt-flop`, 'share-flop');
    });
    const word = this.words.find((w) => w.id.startsWith(`${theme}-`) && w.difficulty === 'easy');
    if (!word) {
      this.report('skipped', `${theme}-prompt-challenge`, `(${theme} has no words of its own, so no challenge links)`);
      return;
    }
    await this.attempt(`${theme}-prompt-challenge`, async () => {
      await this.freshStorage();
      await this.open(`/c/${word.id}`, 'challenge-landing');
      await this.page.click(byTestId('accept-challenge'));
      await this.page.waitForSelector(byTestId('game-screen'));
      await this.currentAnswer();
      // The board ignores taps for a moment after Accept (#262).
      await this.settle();
      await this.solve(word.answer);
      await this.page.waitForSelector(byTestId('challenge-result'));
      await this.settle();
      await this.promptShot(`${theme}-prompt-challenge`, 'challenge-back');
    });
  }

  async challenge(theme) {
    const word = this.words.find((w) => w.id.startsWith(`${theme}-`) && w.difficulty === 'easy');
    if (!word) {
      this.report('skipped', `${theme}-challenge`, `(${theme} has no words of its own, so no challenge links)`);
      return;
    }
    const accept = async () => {
      await this.open(`/c/${word.id}`, 'challenge-landing');
      await this.page.click(byTestId('accept-challenge'));
      await this.page.waitForSelector(byTestId('game-screen'));
      await this.currentAnswer();
      await this.settle();
    };
    await this.open(`/c/${word.id}`, 'challenge-landing');
    await this.shot(`${theme}-challenge-landing`);
    await accept();
    await this.shot(`${theme}-challenge-game`);
    await this.solve(word.answer);
    await this.page.waitForSelector(byTestId('challenge-result'));
    await this.settle();
    await this.shot(`${theme}-challenge-solved`);
    await accept();
    await this.lose(word.answer, 'challenge-result');
    await this.shot(`${theme}-challenge-failed`);
  }
}

/**
 * The two states that are gone once the app is up: the page before its JavaScript (blocked here), and a
 * saved run that is slow to read (held back through the test hook).
 */
async function runLoading(browser, height, opts, origin, words, want) {
  let failed = 0;
  const each = async (contextOptions, prepare, shoot) => {
    const context = await browser.newContext({ viewport: { width: WIDTH, height }, deviceScaleFactor: 1, ...contextOptions });
    await prepare(context);
    const page = await context.newPage();
    page.setDefaultTimeout(WAIT_MS);
    const shooter = new Shooter(page, height, opts, origin, words);
    try {
      for (const theme of opts.themes) await shoot(shooter, theme);
    } finally {
      failed += shooter.failed;
      await context.close();
    }
  };
  if (want.has('cold')) {
    await each(
      {},
      (context) => context.route('**/*.js', (route) => route.abort()),
      (shooter, theme) =>
        shooter.attempt(`${theme}-cold`, async () => {
          await shooter.page.goto(`${origin}/play/${theme}`);
          await shooter.page.waitForSelector('#cold-start svg');
          // The scarf's loop is held at its start, so the picture doesn't change from run to run.
          await shooter.shot(`${theme}-cold`, [], '#cold-start', { animations: 'disabled' });
        }),
    );
  }
  if (want.has('loading')) {
    for (const [suffix, reducedMotion] of [['loading', 'no-preference'], ['loading-reduced', 'reduce']]) {
      await each(
        { reducedMotion },
        (context) => context.addInitScript(() => (globalThis.__HANGMAN_READ_DELAY_MS__ = 60000)),
        (shooter, theme) =>
          shooter.attempt(`${theme}-${suffix}`, async () => {
            await shooter.open(`/play/${theme}`, 'loading-state');
            const spinners = await shooter.page.locator(byTestId('spinner')).count();
            const expected = reducedMotion === 'reduce' ? 0 : 1;
            await shooter.shot(`${theme}-${suffix}`, spinners === expected ? [] : [`${spinners} spinners, not ${expected}`]);
          }),
      );
    }
  }
  return failed;
}

/** The unsaved states need storage that throws, so they get their own browser context. */
async function runUnsaved(browser, height, opts, origin, words, want) {
  const context = await browser.newContext({ viewport: { width: WIDTH, height }, deviceScaleFactor: 1 });
  await context.addInitScript(() => {
    const blocked = (key) => String(key).startsWith('hangman:v1:');
    const { getItem, setItem } = Storage.prototype;
    Storage.prototype.getItem = function (key) {
      if (blocked(key)) throw new Error('storage blocked');
      return getItem.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      if (blocked(key)) throw new Error('storage blocked');
      return setItem.call(this, key, value);
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(WAIT_MS);
  const shooter = new Shooter(page, height, opts, origin, words);
  try {
    if (want.has('unsaved')) for (const theme of opts.themes) await shooter.attempt(`${theme}-unsaved`, () => shooter.unsaved(theme));
    // The home says saving is off (its slots can't be read), whichever themes were asked for.
    if (want.has('home')) {
      await shooter.attempt('home-unsaved', async () => {
        await shooter.openHome();
        await shooter.page.waitForSelector(byTestId('saving-off-notice'));
        await shooter.shot('home-unsaved');
      });
    }
  } finally {
    await context.close();
  }
  return shooter.failed;
}

async function main() {
  const themes = themeIds();
  const opts = parseArgs(process.argv.slice(2), themes);
  if (opts.build) build();
  else if (!fs.existsSync(path.join(BUILD, 'index.html'))) fail('no build in dist-test/; run without --skip-build');
  fs.mkdirSync(opts.out, { recursive: true });

  const { chromium } = loadPlaywright();
  const words = allWords();
  const want = new Set(opts.screens);
  const server = await serve();
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  let failed = 0;
  try {
    for (const height of HEIGHTS) {
      // A fresh context per height, so saved bests and names don't leak between runs.
      const context = await browser.newContext({ viewport: { width: WIDTH, height }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      page.setDefaultTimeout(WAIT_MS);
      const shooter = new Shooter(page, height, opts, origin, words);
      try {
        if (want.has('home')) await shooter.home();
        for (const theme of opts.themes) await shooter.attempt(theme, () => shooter.run(theme, want));
        if (want.has('challenge')) {
          await shooter.attempt('challenge-bad-link', async () => {
            await shooter.open('/c/not-a-word', 'challenge-bad-link');
            await shooter.shot('challenge-bad-link');
          });
        }
      } finally {
        failed += shooter.failed;
        await context.close();
      }
      failed += await runLoading(browser, height, opts, origin, words, want);
      if (want.has('unsaved') || want.has('home')) failed += await runUnsaved(browser, height, opts, origin, words, want);
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log(failed ? `\n${failed} screen(s) with problems.` : '\nAll screens look fine.');
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
