import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import type { SceneFacts } from '@/game/chase';
import { MOTION } from '@/themes/motion';

/**
 * What has just happened to the word in view, for art that plays a beat for it. It is read from the counts
 * during render, so no wrong frame shows first. Nothing here is true of a word as it comes up: a new word, a
 * resumed run or a boss refill is no news.
 */
export interface SceneMoment {
  /** Lives won back on this word (Undo), counted, so a second one plays again. */
  undos: number;
  /** The last Undo is still news: no guess or reveal has counted since, and `undoHoldMs` hasn't run out. */
  undone: boolean;
  /** The word was solved while on screen: the counts it had just before. */
  solvedFrom?: SceneFacts;
}

const NOTHING: SceneMoment = { undos: 0, undone: false };

/** The moment after the counts for the word in view went from `from` to `to`. */
function momentAfter(moment: SceneMoment, from: SceneFacts, to: SceneFacts): SceneMoment {
  const solvedFrom = to.solved && !from.solved ? from : moment.solvedFrom;
  // A solved word wins lives back too (a boss refill): that is no Undo.
  if (to.livesLost < from.livesLost && !to.solved) return { undos: moment.undos + 1, undone: true, solvedFrom };
  const counted = to.livesLost !== from.livesLost || to.openTiles !== from.openTiles;
  return { ...moment, undone: moment.undone && !counted, solvedFrom };
}

const same = (a: SceneFacts, b: SceneFacts) => (Object.keys(a) as (keyof SceneFacts)[]).every((key) => a[key] === b[key]);

export function useSceneMoment(wordKey: string, facts: SceneFacts): SceneMoment {
  const [seen, setSeen] = useState({ wordKey, facts, moment: NOTHING });
  if (seen.wordKey !== wordKey || !same(seen.facts, facts)) {
    setSeen({ wordKey, facts, moment: seen.wordKey === wordKey ? momentAfter(seen.moment, seen.facts, facts) : NOTHING });
  }

  const { undone, undos } = seen.moment;
  useEffect(() => {
    if (!undone) return;
    const over = setTimeout(() => setSeen((s) => ({ ...s, moment: { ...s.moment, undone: false } })), MOTION.undoHoldMs);
    return () => clearTimeout(over);
  }, [undone, undos]);

  return seen.moment;
}

/**
 * The number of the newest Undo for the `ms` its beat lasts, and 0 otherwise: 0 too for the count that was
 * there at mount, and once a new word takes the count back.
 */
export function useUndoBeat(undos: number, ms: number): number {
  const [seen, setSeen] = useState({ undos, playing: 0 });
  if (seen.undos !== undos) setSeen({ undos, playing: undos > seen.undos ? undos : 0 });
  useEffect(() => {
    if (!seen.playing) return;
    const done = setTimeout(() => setSeen((s) => ({ ...s, playing: 0 })), ms);
    return () => clearTimeout(done);
  }, [seen.playing, ms]);
  return seen.playing;
}

/**
 * The line to tell a screen reader about the scene: `line` once it comes up on the word in view, and '' for one
 * that was already there when the word was (a reopened lost run). The screen shows it in a live region, which
 * speaks on web and Android; iOS has none, so it is announced.
 */
export function useSceneStatus(wordKey: string, line: string | null): string {
  const [seen, setSeen] = useState({ wordKey, line, status: '' });
  if (seen.wordKey !== wordKey || seen.line !== line) {
    setSeen({ wordKey, line, status: seen.wordKey === wordKey ? (line ?? '') : '' });
  }

  useEffect(() => {
    if (seen.status && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(seen.status);
  }, [seen.status]);

  return seen.status;
}
