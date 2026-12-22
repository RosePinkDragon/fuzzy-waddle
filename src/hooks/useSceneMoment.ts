import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/**
 * The line to tell a screen reader about the scene: `line` once it comes up on the word in view, and '' for one
 * that was already there when the word was (a reopened lost run). The screen shows it in a live region, which
 * speaks on web and Android; iOS has none, so it is announced.
 */
export function useSceneMoment(wordKey: string, line: string | null): string {
  const [seen, setSeen] = useState({ wordKey, line, moment: '' });
  if (seen.wordKey !== wordKey || seen.line !== line) {
    setSeen({ wordKey, line, moment: seen.wordKey === wordKey ? (line ?? '') : '' });
  }

  useEffect(() => {
    if (seen.moment && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(seen.moment);
  }, [seen.moment]);

  return seen.moment;
}
