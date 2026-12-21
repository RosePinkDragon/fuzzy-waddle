/**
 * What each home card says, worked out from what its slot holds. Plain TypeScript, so the text
 * (and the screen-reader label that goes with it) is tested without rendering.
 */
import { a11y, adventure, home } from '@/copy/strings';
import { levelOf, livesLeft } from '@/game/run';
import type { BestScore } from '@/game/runSnapshot';

import type { HomeCard, SlotCard } from './runController';

/** A run on a card: what the prompt and the card's state line both read from. */
export interface RunLine {
  /** "18 hits · 4 lives left" or "Level 7 · 4 lives left". */
  text: string;
  /** The same without the middle dot: "18 hits, 4 lives left". */
  spoken: string;
  /** False when the run only exists in memory (saving is off). */
  stored: boolean;
}

export interface CardView {
  /** The slot holds a run the player can resume. */
  saved: boolean;
  run: RunLine | null;
  /** The best line, or "Not played yet", when there is no run to show. */
  best: string;
  /** Screen-reader label for the whole card. */
  label: string;
}

/** The line a saved card or the prompt shows, or null when the card holds no run. */
export function runLine(h: HomeCard): RunLine | null {
  const card = h.card;
  if (card.kind !== 'saved') return null;
  const { doc } = card;
  const lives = livesLeft(doc.run, doc.rules.config);
  const stored = !card.unsaved;
  if (h.mode === 'adventure') {
    const n = levelOf(doc.run);
    return { text: adventure.run(n, lives), spoken: adventure.runSpoken(n, lives), stored };
  }
  return { text: home.classicRun(doc.run.hits, lives), spoken: home.classicRunSpoken(doc.run.hits, lives), stored };
}

function bestLine(h: HomeCard): string {
  const best: BestScore | null = h.best;
  if (h.card.kind === 'unavailable' && !best) return home.bestUnavailable;
  if (!best) return home.noBest;
  if (h.mode === 'adventure') return adventure.best(bestLevel(best));
  return home.best(best.hits, best.club != null ? home.club(best.club) : null);
}

/** The Level an Adventure best run reached: it ended on the Level after its last hit, as the flop says. */
const bestLevel = (best: BestScore) => best.hits + 1;

/** The words a screen reader says for a best: "best 23 hits, 100 Cr", "best Level 12", or "best unavailable". */
function bestSpoken(h: HomeCard): string {
  const best = h.best;
  if (!best) return h.card.kind === 'unavailable' ? a11y.homeBestUnavailable : a11y.homeNotPlayed;
  if (h.mode === 'adventure') return a11y.homeBestAdventure(bestLevel(best));
  return a11y.homeBestClassic(best.hits, best.club != null ? home.club(best.club) : null);
}

export function cardView(name: string, h: HomeCard): CardView {
  const run = runLine(h);
  const best = bestLine(h);
  let state: string;
  if (run) {
    state = a11y.homeRunSaved(run.stored, run.spoken);
    if (h.mode === 'adventure' && h.best) state = a11y.homeThenBest(state, bestSpoken(h));
  } else {
    state = bestSpoken(h);
  }
  return { saved: !!run, run, best, label: a11y.homeCard(name, state) };
}

/** True when any card's slot can't be saved (storage is off, or a run only lives in memory). */
export function savingOff(cards: readonly HomeCard[]): boolean {
  return cards.some((c) => c.card.kind === 'unavailable' || (c.card.kind === 'saved' && !!c.card.unsaved));
}

/** The chip on the Adventure card: NEW before the first run, RUN SAVED or NOT SAVED with a run. */
export function adventureChip(h: HomeCard): string | null {
  const card: SlotCard = h.card;
  if (card.kind === 'saved') return card.unsaved ? adventure.chipNotSaved : adventure.chipSaved;
  return h.best || card.kind === 'unavailable' ? null : adventure.chipNew;
}

/** The prompt's title and accessibility labels for a card with a saved run. */
export function promptText(name: string, h: HomeCard): { title: string; line: string; note: string; resume: string; fresh: string } | null {
  const run = runLine(h);
  if (!run) return null;
  return {
    title: run.stored ? home.promptTitle(name) : home.promptTitleNotSaved(name),
    line: run.text,
    note: run.stored ? home.startFreshNote : home.startFreshNoteNotSaved,
    resume: a11y.resumeRun(name, run.spoken),
    fresh: a11y.startFreshRun(name),
  };
}
