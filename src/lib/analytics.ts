/**
 * Sends anonymous play events to PostHog (#264) with a plain `fetch` to capture v1. Nothing here is
 * awaited by the game, nothing is retried or queued, and every failure is ignored.
 *
 * It sends from the live website and from store release builds only. When it is off, no id is stored.
 * The challenge route reaches this module, so it must never import the run store.
 */
import { Platform } from 'react-native';

import { ANALYTICS } from '@/config/analytics';
import game from '@/config/game.json';
import type { PlayEvent } from '@/game/playEvents';
import type { CategoryId } from '@/game/types';

import { keys, load, save } from './storage';

/** How many opened challenge words are remembered, so a reload doesn't report one again. */
export const OPENED_KEPT = 50;

/** What stays on the device: a random id for this install, and challenge words already reported. */
interface Kept {
  id: string;
  opened: string[];
}

/** The capture address, or null when this build must send nothing. */
function endpoint(): string | null {
  if (!ANALYTICS.key.startsWith('phc_')) return null;
  // Development and tests, screenshot builds and preview store builds.
  if (
    __DEV__ ||
    process.env.EXPO_PUBLIC_TEST_HOOKS === '1' ||
    process.env.EXPO_PUBLIC_TEST_LADDER === '1' ||
    process.env.EXPO_PUBLIC_ANALYTICS_OFF === '1'
  ) {
    return null;
  }
  // On the web only the live site counts: not a preview deploy, a local export or a test server.
  if (Platform.OS === 'web' && (typeof window === 'undefined' || window.location?.origin !== game.webOrigin)) return null;
  return `https://${ANALYTICS.region}.i.posthog.com/i/v1/analytics/events`;
}

/** A random v4 UUID. It only has to be unlikely to repeat, and Hermes has no `crypto.randomUUID`. */
function uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : (r % 4) + 8).toString(16);
  });
}

let kept: Promise<Kept> | null = null;

/** Read once; every later change is made to this object and saved whole. */
function keptOnDevice(): Promise<Kept> {
  kept ??= load<Partial<Kept> | null>(keys.analytics, null).then((saved) => {
    const id = typeof saved?.id === 'string' ? saved.id : uuid();
    const state: Kept = { id, opened: Array.isArray(saved?.opened) ? saved.opened : [] };
    if (id !== saved?.id) void save(keys.analytics, state);
    return state;
  });
  return kept;
}

async function send(url: string, id: string, { name, facts }: PlayEvent, at: string): Promise<void> {
  await fetch(url, {
    method: 'POST',
    keepalive: true,
    credentials: 'omit',
    // The page's address can be a challenge link, which must never leave the device.
    referrerPolicy: 'no-referrer',
    headers: {
      Authorization: `Bearer ${ANALYTICS.key}`,
      'Content-Type': 'application/json',
      'PostHog-Sdk-Info': 'desi-hangman/1.0.0',
      'PostHog-Request-Id': uuid(),
      'PostHog-Attempt': '1',
      'PostHog-Request-Timestamp': new Date().toISOString(),
    },
    body: JSON.stringify({
      created_at: at,
      batch: [
        {
          event: name,
          uuid: uuid(),
          distinct_id: id,
          timestamp: at,
          options: { process_person_profile: false },
          properties: { ...facts, $geoip_disable: true },
        },
      ],
    }),
  });
}

const ignore = () => {};

/** Sends one event, if this build sends any. Returns at once. */
export function track(event: PlayEvent): void {
  const url = endpoint();
  if (!url) return;
  const at = new Date().toISOString();
  keptOnDevice()
    .then(({ id }) => send(url, id, event, at))
    .catch(ignore);
}

const openedNow = new Set<string>();

/** Reports a challenge link's word as opened, once per word. The word only stays on the device. */
export function challengeOpened(wordId: string, category: CategoryId): void {
  const url = endpoint();
  if (!url || openedNow.has(wordId)) return;
  openedNow.add(wordId);
  const at = new Date().toISOString();
  keptOnDevice()
    .then((state) => {
      if (state.opened.includes(wordId)) return undefined;
      state.opened = [...state.opened, wordId].slice(-OPENED_KEPT);
      void save(keys.analytics, state);
      return send(url, state.id, { name: 'challenge_opened', facts: { category } }, at);
    })
    .catch(ignore);
}
