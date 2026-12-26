/**
 * Small AsyncStorage wrapper (localStorage on web). `load` and `save` swallow
 * failures: losing a saved bag or best score must never break a game.
 * `readRaw` and `writeRaw` report failures instead, for the run store, which
 * must tell the UI when a run is not saved.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Difficulty, RunMode, RunScope, ThemeId } from '@/game/types';

const PREFIX = 'hangman:v1:';

export const keys = {
  bag: (theme: ThemeId, d: Difficulty) => `bag:${theme}:${d}`,
  best: (theme: ThemeId, d: Difficulty) => `best:${theme}:${d}`,
  /** The authoritative saved session for one theme + mode (see `runStore`). Only the difficulties have legacy `bag` and `best` keys. */
  run: (scope: RunScope, mode: RunMode) => `run:${scope}:${mode}`,
  playerName: 'playerName',
  /** The install's random analytics id and the challenge words already reported (see `analytics`). */
  analytics: 'analytics',
};

/** Best score for one theme + difficulty: hits and the club reached (crore), if any. */
export interface Best {
  hits: number;
  club: number | null;
}

export async function load<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(PREFIX + key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export async function save(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable (private mode): keep playing.
  }
}

/** A read that says whether storage answered: `raw` is null only when the key is really absent. */
export type RawRead = { ok: true; raw: string | null } | { ok: false };

/** Test builds only: holds a read back by the page's own delay, so a slow load can be screenshotted (#113). */
async function testReadDelay(): Promise<void> {
  if (process.env.EXPO_PUBLIC_TEST_HOOKS !== '1') return;
  const ms = (globalThis as Record<string, unknown>).__HANGMAN_READ_DELAY_MS__;
  if (typeof ms === 'number') await new Promise((done) => setTimeout(done, ms));
}

/** Like `load`, but tells a missing key apart from a failed read. Parsing is the caller's job. */
export async function readRaw(key: string): Promise<RawRead> {
  try {
    await testReadDelay();
    return { ok: true, raw: await AsyncStorage.getItem(PREFIX + key) };
  } catch {
    return { ok: false };
  }
}

/** Like `save`, but reports whether the write completed. */
export async function writeRaw(key: string, raw: string): Promise<boolean> {
  try {
    await AsyncStorage.setItem(PREFIX + key, raw);
    return true;
  } catch {
    return false;
  }
}
