/**
 * Route layout for the run screens (#169): Classic is `play/[theme].tsx` (`/play/<theme>`), Adventure is the
 * static `play/adventure.tsx`, and nothing else lives under `play/`. The difficulty picker and the
 * `[difficulty]` route are gone, so an old link (`/play/filmy/easy`, a bookmark, `/play/filmy/classic`)
 * matches nothing and `+not-found` takes it home. It must never open or write an old difficulty slot.
 *
 * These mount the real Classic and Adventure routes and the real `+not-found` with a stub home. The run
 * screen is a stub that opens its slot in the real run store (on the mocked AsyncStorage), so the stored
 * `run:filmy:easy|medium` bytes show whether any route reached an old slot.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { screen, waitFor } from '@testing-library/react-native';
import * as fs from 'fs';
import { renderRouter } from 'expo-router/testing-library';
import * as path from 'path';
import { Text } from 'react-native';

import NotFound from '@/app/+not-found';
import AdventureRoute from '@/app/play/adventure';
import ClassicRoute from '@/app/play/[theme]';
import { keys } from '@/lib/storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// The run screen stands in as "open the slot this route chose", which is all these routes decide.
jest.mock('@/screens/RunScreen', () => {
  const { useEffect } = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  return {
    RunScreen: ({ scope, mode }: { scope: string; mode: string }) => {
      useEffect(() => {
        void jest.requireActual('@/lib/runStore').runStore.open(scope, mode);
      }, [scope, mode]);
      return <Text testID="run-screen">{`RUN ${scope}:${mode}`}</Text>;
    },
  };
});

// The themes come in with the routes, and Filmy's scene animates. `expo-router/testing-library` swaps the
// repo's Reanimated stand-in for one that loads as `{}` here, and no scene is drawn, so it is stubbed.
jest.mock('@/themes/scenes/filmy/FilmyGame', () => ({ FilmyGame: () => null, filmyGameLabel: () => '' }));
jest.mock('@/themes/scenes/cricket/CricketGame', () => ({
  CricketGame: () => null,
  cricketGameLabel: () => '',
  cricketLoseLabel: () => '',
  cricketStatus: () => null,
}));
jest.mock('@/themes/scenes/cricket/CricketFail', () => ({ CricketFlop: () => null }));
jest.mock('@/themes/scenes/cricket/CricketGround', () => ({ CricketStadium: () => null }));
jest.mock('@/themes/scenes/khana/KhanaGame', () => ({ KhanaGame: () => null, KhanaBackdrop: () => null, khanaGameLabel: () => '' }));
jest.mock('@/themes/scenes/khana/KhanaFail', () => ({ KhanaFlop: () => null }));
jest.mock('@/themes/scenes/safar/SafarGame', () => ({ SafarGame: () => null, safarGameLabel: () => '' }));
jest.mock('@/themes/scenes/safar/SafarFail', () => ({ SafarFlop: () => null }));
jest.mock('@/themes/scenes/safar/SafarValley', () => ({ SafarBackdrop: () => null }));
jest.mock('@/themes/scenes/tyohar/TyoharGame', () => ({ TyoharGame: () => null, tyoharGameLabel: () => '' }));
jest.mock('@/themes/scenes/tyohar/Mohalla', () => ({ TyoharBackdrop: () => null }));
jest.mock('@/themes/scenes/tyohar/TyoharFail', () => ({ TyoharFlop: () => null }));
jest.mock('@/themes/scenes/tyohar/Fireworks', () => ({ TyoharSky: () => null }));

jest.setTimeout(40000);

const layout = {
  index: () => <Text>HOME</Text>,
  '+not-found': NotFound,
  'play/adventure': AdventureRoute,
  'play/[theme]': ClassicRoute,
};

/** What a player who ran the old difficulties has stored: opaque bytes the app must leave alone. */
const OLD: Record<string, string> = {
  [`hangman:v1:${keys.run('filmy', 'easy')}`]: '{"old":"easy","bytes":[1,2,3]}',
  [`hangman:v1:${keys.run('filmy', 'medium')}`]: '{"old":"medium","bytes":[4,5,6]}',
  // The legacy per-difficulty keys: only an old difficulty slot ever reads them to seed itself.
  [`hangman:v1:${keys.best('filmy', 'easy')}`]: '{"hits":7,"club":null}',
  [`hangman:v1:${keys.bag('filmy', 'easy')}`]: '{"remaining":["filmy-001"],"last":"filmy-002"}',
};

beforeEach(async () => {
  await AsyncStorage.clear();
  for (const [key, raw] of Object.entries(OLD)) await AsyncStorage.setItem(key, raw);
});

describe('the files under play/', () => {
  it('are the Classic route and the Adventure route only', () => {
    const dir = path.resolve(__dirname, '../../app/play');
    expect([...fs.readdirSync(dir)].sort()).toEqual(['[theme].tsx', 'adventure.tsx']);
  });
});

describe('an old difficulty or Classic-folder link', () => {
  it.each(['/play/filmy/easy', '/play/filmy/medium', '/play/filmy/hard', '/play/filmy/classic', '/play/nope/easy', '/play/filmy/easy/extra'])(
    '%s goes home and leaves the stored difficulty runs unchanged',
    async (url) => {
      await renderRouter(layout, { initialUrl: url });
      await waitFor(() => expect(screen.getByText('HOME')).toBeTruthy());
      for (const [key, raw] of Object.entries(OLD)) expect(await AsyncStorage.getItem(key)).toBe(raw);
      // Nothing else was written for a path that opens no slot.
      expect([...(await AsyncStorage.getAllKeys())].sort()).toEqual(Object.keys(OLD).sort());
    },
  );

  it('plays Classic at /play/<theme> and still leaves the difficulty runs unchanged', async () => {
    await renderRouter(layout, { initialUrl: '/play/filmy' });
    await waitFor(() => expect(screen.getByText('RUN filmy:classic')).toBeTruthy());
    expect(screen.queryByText('HOME')).toBeNull();
    await waitFor(async () => expect(await AsyncStorage.getItem(`hangman:v1:${keys.run('filmy', 'classic')}`)).not.toBeNull());
    for (const [key, raw] of Object.entries(OLD)) expect(await AsyncStorage.getItem(key)).toBe(raw);
    expect(await AsyncStorage.getItem(`hangman:v1:${keys.run('filmy', 'classic')}`)).not.toBeNull();
  });

  it('a query string never chooses the mode: /play/filmy?difficulty=easy opens only filmy:classic', async () => {
    await renderRouter(layout, { initialUrl: '/play/filmy?difficulty=easy' });
    await waitFor(() => expect(screen.getByText('RUN filmy:classic')).toBeTruthy());
    await waitFor(async () => expect(await AsyncStorage.getItem(`hangman:v1:${keys.run('filmy', 'classic')}`)).not.toBeNull());
    for (const [key, raw] of Object.entries(OLD)) expect(await AsyncStorage.getItem(key)).toBe(raw);
    expect([...(await AsyncStorage.getAllKeys())].sort()).toEqual([...Object.keys(OLD), `hangman:v1:${keys.run('filmy', 'classic')}`].sort());
  });

  it('an unknown theme goes home, and /play/adventure is Adventure, not a theme', async () => {
    await renderRouter(layout, { initialUrl: '/play/masala' });
    await waitFor(() => expect(screen.getByText('HOME')).toBeTruthy());
    await screen.unmount();
    await renderRouter(layout, { initialUrl: '/play/adventure' });
    await waitFor(() => expect(screen.getByText('RUN adventure:adventure')).toBeTruthy());
    await waitFor(async () => expect(await AsyncStorage.getItem(`hangman:v1:${keys.run('adventure', 'adventure')}`)).not.toBeNull());
  });
});
