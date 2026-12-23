/**
 * Argument parsing and the run-and-print flow for `npm run simulate:game`.
 * This module does no Node I/O of its own: the entry point passes it an `Io`.
 */
import { CATEGORY_IDS, poolFor } from '@/data/words';
import { ADVENTURE_RULES, CLASSIC_RULES, DIFFICULTY_ORDER } from '@/game/config';
import { defaultGameConfig } from '@/game/gameConfig';
import { adventureRules } from '@/game/runSnapshot';
import type { CategoryId, Difficulty, RunScope, ThemeId } from '@/game/types';

import { letterOrder, POLICIES, POLICY_NAMES, PRESET_NAMES, presetPlayer, type Policy, type PresetName } from './players';
import { compare, deepestClub, renderCompare, renderJson, renderText, summarize, type ReportContext } from './report';
import { bindRules, defaultCap, loadConfig, makePool, type BoundRules } from './rules';
import { simulateBatch, type BagMode } from './simulate';

export interface Io {
  /** Reads a file as text. Throws if it can't. */
  readFile(path: string): string;
  /** The checked-out revision, or null when git isn't available. */
  gitInfo(): { sha: string; dirty: boolean } | null;
  out(text: string): void;
  err(text: string): void;
}

const THEMES: readonly string[] = [...CATEGORY_IDS];
const BAG_MODES: readonly BagMode[] = ['carry', 'reset'];
/** The simulator plays the difficulties, Classic and Adventure. */
type SimMode = Difficulty | 'classic' | 'adventure';
/**
 * How Adventure picks its words: tiers by `schedule` or by `adaptive` after the calibration, or `category`, which is
 * `adaptive` with the category rule (#243). `both` compares schedule with adaptive on the same seeds.
 */
const WORD_RULES = ['schedule', 'adaptive', 'category', 'both'] as const;
type WordRule = (typeof WORD_RULES)[number];
const MODES: readonly SimMode[] = [...DIFFICULTY_ORDER, 'classic', 'adventure'];

export interface CliOptions {
  runs: number;
  seed: number;
  theme: ThemeId;
  difficulty: SimMode;
  preset: PresetName;
  powerUps: Policy['name'];
  bags: BagMode;
  /** Adventure only; null follows the live switches. */
  words: WordRule | null;
  /** Adventure only: a category the simulated player is bad at. */
  weak: CategoryId | null;
  cap: number | null;
  config: string | null;
  compare: [string, string] | null;
  json: boolean;
  help: boolean;
}

const LIMITS = { runs: [1, 100000], seed: [0, 4294967295], cap: [1, 10000] } as const;

/** The word rule a new Adventure run takes. */
function liveWords(): Exclude<WordRule, 'both'> {
  if (!ADVENTURE_RULES.adaptive.enabled) return 'schedule';
  return ADVENTURE_RULES.byCategory.enabled ? 'category' : 'adaptive';
}

export const USAGE = `Usage: npm run simulate:game -- [options]

Plays whole runs of the real game rules with a simulated player and prints the
results. The player is an assumption, not player data.

Options:
  --runs <n>          runs to simulate, ${LIMITS.runs[0]} to ${LIMITS.runs[1]} (default 1000)
  --seed <n>          seed, ${LIMITS.seed[0]} to ${LIMITS.seed[1]} (default 1)
  --theme <id>        ${THEMES.join(' | ')} (default filmy; not with adventure)
  --difficulty <d>    ${MODES.join(' | ')} (default easy; classic plays the level schedule with ${CLASSIC_RULES.rules}'s lives and clues;
                      adventure plays every category from a fresh bag each run, with ${ADVENTURE_RULES.rules}'s lives and clues)
  --preset <name>     ${PRESET_NAMES.join(' | ')} (default casual)
  --power-ups <name>  ${POLICY_NAMES.join(' | ')} (default greedy)
  --bags <mode>       ${BAG_MODES.join(' | ')} (default carry; not with adventure)
  --words <rule>      ${WORD_RULES.join(' | ')} (adventure only; default ${liveWords()}, as the game is set;
                      category is adaptive plus the category rule; both compares schedule with adaptive on the same seeds)
  --weak <category>   the player is worse at this category's words (adventure only)
  --cap <n>           word cap per run, ${LIMITS.cap[0]} to ${LIMITS.cap[1]} (default: first rung past the ladder, plus 10)
  --config <file>     simulate a proposed config (JSON) instead of the live rules
  --compare <a> <b>   compare two configs, each "current" or a JSON file, on the same seeds
  --json              print JSON instead of text
  --help              show this help

Settings a config may hold: lives, livesBackOnSolve, ladder, ladderExtension, startPowerUps,
milestoneReward, removeWrongCount, bossCandidates.
`;

class UsageError extends Error {}

function integer(flag: string, value: string, [min, max]: readonly [number, number]): number {
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) {
    throw new UsageError(`${flag} must be a whole number from ${min} to ${max} (got "${value}")`);
  }
  return Number(value);
}

function oneOf<T extends string>(flag: string, value: string, allowed: readonly T[]): T {
  if (!(allowed as readonly string[]).includes(value)) {
    throw new UsageError(`${flag} must be one of ${allowed.join(', ')} (got "${value}")`);
  }
  return value as T;
}

export function parseArgs(argv: readonly string[]): CliOptions {
  const o: CliOptions = {
    runs: 1000,
    seed: 1,
    theme: 'filmy',
    difficulty: 'easy',
    preset: 'casual',
    powerUps: 'greedy',
    bags: 'carry',
    words: null,
    weak: null,
    cap: null,
    config: null,
    compare: null,
    json: false,
    help: false,
  };
  const seen = new Set<string>();
  const take = (flag: string, i: number): string => {
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) throw new UsageError(`${flag} needs a value`);
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (!flag.startsWith('--')) throw new UsageError(`unexpected argument "${flag}"`);
    if (seen.has(flag)) throw new UsageError(`${flag} was given more than once`);
    seen.add(flag);
    switch (flag) {
      case '--json':
        o.json = true;
        break;
      case '--help':
        o.help = true;
        break;
      case '--compare':
        o.compare = [take(flag, i), take(flag, i + 1)];
        i += 2;
        break;
      case '--runs':
        o.runs = integer(flag, take(flag, i), LIMITS.runs);
        i += 1;
        break;
      case '--seed':
        o.seed = integer(flag, take(flag, i), LIMITS.seed);
        i += 1;
        break;
      case '--cap':
        o.cap = integer(flag, take(flag, i), LIMITS.cap);
        i += 1;
        break;
      case '--theme':
        o.theme = oneOf(flag, take(flag, i), THEMES) as ThemeId;
        i += 1;
        break;
      case '--difficulty':
        o.difficulty = oneOf(flag, take(flag, i), MODES);
        i += 1;
        break;
      case '--preset':
        o.preset = oneOf(flag, take(flag, i), PRESET_NAMES);
        i += 1;
        break;
      case '--power-ups':
        o.powerUps = oneOf(flag, take(flag, i), POLICY_NAMES);
        i += 1;
        break;
      case '--bags':
        o.bags = oneOf(flag, take(flag, i), BAG_MODES);
        i += 1;
        break;
      case '--words':
        o.words = oneOf(flag, take(flag, i), WORD_RULES);
        i += 1;
        break;
      case '--weak':
        o.weak = oneOf(flag, take(flag, i), THEMES) as CategoryId;
        i += 1;
        break;
      case '--config':
        o.config = take(flag, i);
        i += 1;
        break;
      default:
        throw new UsageError(`unknown option ${flag}`);
    }
  }
  if (o.difficulty === 'adventure') {
    if (seen.has('--theme')) throw new UsageError('--theme cannot be used with --difficulty adventure (Adventure plays every category)');
    if (seen.has('--bags')) throw new UsageError('--bags cannot be used with --difficulty adventure (every Adventure run starts from a fresh bag)');
  }
  if (o.config !== null && o.compare !== null) throw new UsageError('--config and --compare cannot be used together');
  if (o.words !== null && o.difficulty !== 'adventure') throw new UsageError('--words can only be used with --difficulty adventure');
  if (o.weak !== null && o.difficulty !== 'adventure') throw new UsageError('--weak can only be used with --difficulty adventure');
  if (o.words === 'both' && o.compare !== null) throw new UsageError('--words both and --compare cannot be used together');
  return o;
}

interface Side {
  source: string | null;
  rules: BoundRules;
}

/** `current` is the live rules; anything else is a JSON file checked by the game's own validator. */
function loadSide(source: string, io: Io): Side {
  if (source === 'current') return { source: null, rules: bindRules(defaultGameConfig) };
  let text: string;
  try {
    text = io.readFile(source);
  } catch (e) {
    throw new UsageError(`${source}: cannot read the file (${(e as Error).message})`);
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (e) {
    throw new UsageError(`${source}: not valid JSON (${(e as Error).message})`);
  }
  const loaded = loadConfig(json);
  if (!loaded.ok) throw new UsageError(loaded.errors.map((m) => `${source}: ${m}`).join('\n'));
  return { source, rules: bindRules(loaded.config) };
}

/** Runs the CLI. Returns the exit code: 0 on success, 1 on a usage or config problem. */
export function runCli(argv: readonly string[], io: Io): number {
  try {
    const o = parseArgs(argv);
    if (o.help) {
      io.out(USAGE);
      return 0;
    }
    const sources = o.compare ?? [o.config ?? 'current'];
    let sides = sources.map((s) => loadSide(s, io));
    // Classic plays Medium's lives and clues over every word tier, on the schedule. `--theme` already accepts categories only.
    // Adventure does the same over every category's words, as `startDoc` sets it up (its saved rules name the tiers and the draw).
    const rule = o.words ?? liveWords();
    const rulesFor = (words: Exclude<WordRule, 'both'>) =>
      o.difficulty === 'adventure' ? adventureRules(undefined, words !== 'schedule', words === 'category') : null;
    const draws = (rule === 'both' ? (['schedule', 'adaptive'] as const) : [rule]).map((words) => {
      const draw = rulesFor(words)?.draw;
      return draw?.kind === 'adventure' ? draw : null;
    });
    // `both` is one config played under each later rule; otherwise every side plays the same rule.
    if (rule === 'both' && draws[0]) sides = [sides[0], sides[0]];
    const saved = rulesFor('schedule');
    const difficulty: Difficulty = o.difficulty === 'adventure' ? ADVENTURE_RULES.rules : o.difficulty === 'classic' ? CLASSIC_RULES.rules : o.difficulty;
    const schedule = o.difficulty === 'classic' ? CLASSIC_RULES.schedule : null;
    const scope: RunScope = saved ? 'adventure' : o.theme;
    const words = saved ? poolFor(scope, difficulty, saved.pool) : schedule ? poolFor(scope, difficulty, DIFFICULTY_ORDER) : poolFor(scope, difficulty);
    if (!words.length) throw new UsageError(`no words to draw for ${scope} ${o.difficulty}`);
    const pool = makePool(words);
    const player = presetPlayer(o.preset, letterOrder(words), o.weak ?? undefined);
    const cap = o.cap ?? Math.max(...sides.map((s) => defaultCap(s.rules)));
    const git = io.gitInfo();
    const gitSha = git ? `${git.sha}${git.dirty ? '+dirty' : ''}` : 'unknown';

    const results = sides.map((side, i) =>
      simulateBatch({
        rules: side.rules,
        theme: scope,
        difficulty,
        schedule,
        adventure: draws[i] ?? draws[0],
        runs: o.runs,
        seed: o.seed,
        cap,
        bags: saved ? 'reset' : o.bags,
        player,
        policy: POLICIES[o.powerUps],
        pool,
      }),
    );
    // A comparison shows both sides' club rows to the same depth, so a club one side never reaches reads 0.0%.
    const clubDepth = Math.max(...results.map(deepestClub));
    const summaries = results.map((result, i) => {
      const ctx: ReportContext = { gitSha, configSource: sides[i].source, capSource: o.cap === null ? 'default' : '--cap', clubDepth };
      return summarize(result, ctx);
    });

    if (summaries.length === 2) {
      const comparison = compare(summaries[0], summaries[1]);
      io.out(o.json ? renderJson(comparison) : renderCompare(comparison));
    } else {
      io.out(o.json ? renderJson(summaries[0]) : renderText(summaries[0]));
    }
    return 0;
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    io.err(`simulate:game: ${e.message}\nRun with --help for usage.\n`);
    return 1;
  }
}
