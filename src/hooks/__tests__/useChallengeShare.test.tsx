import { StyleSheet, Pressable } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/components/ThemeContext';
import { namePrompt } from '@/copy/strings';
import type { ThemeId } from '@/game/types';
import { track } from '@/lib/analytics';
import { shareText } from '@/lib/share';
import { load, save } from '@/lib/storage';
import { THEMES } from '@/themes/themes';

import { useChallengeShare } from '../useChallengeShare';

jest.mock('@/lib/storage', () => ({
  keys: { playerName: 'playerName' },
  load: jest.fn(() => Promise.resolve('')),
  save: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/lib/share', () => ({ shareText: jest.fn(() => Promise.resolve('shared')) }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));

// The first render on a cold cache loads the whole component graph.
jest.setTimeout(30000);

const THEME_IDS: ThemeId[] = ['filmy', 'khana', 'safar', 'cricket', 'tyohar'];

/** Mounts the hook the way the run route does: a share button, with the prompt beside it. */
function Harness({ themeId, build }: { themeId: ThemeId; build: (name: string) => string }) {
  const { share, prompt } = useChallengeShare(THEMES[themeId]);
  return (
    <>
      <Pressable testID="open" onPress={() => share(build)} />
      {prompt}
    </>
  );
}

const defaultBuild = (n: string) => `msg:${n}`;

/** Renders the harness (optionally inside another theme) and opens the prompt. */
async function openPrompt(themeId: ThemeId, opts: { around?: ThemeId; build?: (name: string) => string } = {}) {
  const harness = <Harness themeId={themeId} build={opts.build ?? defaultBuild} />;
  await render(opts.around ? <ThemeProvider value={THEMES[opts.around]}>{harness}</ThemeProvider> : harness);
  await fireEvent.press(screen.getByTestId('open'));
  expect(screen.getByTestId('name-prompt')).toBeTruthy();
}

const input = () => screen.getByPlaceholderText(namePrompt.placeholder);
const shareButton = () => screen.getByRole('button', { name: namePrompt.share });
const flat = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) ?? {};

beforeEach(() => jest.clearAllMocks());

describe.each(THEME_IDS)('name prompt in %s', (id) => {
  const { colors } = THEMES[id];

  const expectThemed = () => {
    expect(flat(screen.getByTestId('name-prompt'))).toMatchObject({ backgroundColor: colors.panel, borderColor: colors.border });
    expect(flat(input())).toMatchObject({ backgroundColor: colors.text, color: colors.bg });
    expect(input().props.placeholderTextColor).toBe(colors.card.foot);
    expect(flat(shareButton())).toMatchObject({ backgroundColor: colors.primary.bg });
  };

  it('uses the active theme with no ThemeProvider above it', async () => {
    await openPrompt(id);
    expectThemed();
  });

  it('ignores a different theme around it', async () => {
    await openPrompt(id, { around: id === 'filmy' ? 'khana' : 'filmy' });
    expectThemed();
  });
});

describe('submit and cancel', () => {
  it('submitting a trimmed name saves it and shares exactly the built message', async () => {
    const build = jest.fn((n: string) => `challenge from ${n}`);
    await openPrompt('khana', { build });

    await fireEvent.changeText(input(), '  Ravi  ');
    await fireEvent.press(shareButton());

    expect(save).toHaveBeenCalledWith('playerName', 'Ravi');
    expect(build).toHaveBeenCalledTimes(1);
    expect(build).toHaveBeenCalledWith('Ravi');
    expect(shareText).toHaveBeenCalledTimes(1);
    expect(shareText).toHaveBeenCalledWith('challenge from Ravi');
    expect(screen.queryByTestId('name-prompt')).toBeNull();
  });

  it('cancelling never shares or saves', async () => {
    await openPrompt('safar');

    await fireEvent.press(screen.getByRole('button', { name: namePrompt.cancel }));

    expect(shareText).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(screen.queryByTestId('name-prompt')).toBeNull();
  });

  it('a blank name cannot be submitted', async () => {
    await openPrompt('cricket');

    await fireEvent.changeText(input(), '   ');
    await fireEvent.press(shareButton());

    expect(shareText).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByTestId('name-prompt')).toBeTruthy();
  });
});

describe('reporting a sent challenge (#264)', () => {
  const sent = (category: ThemeId) => [[{ name: 'challenge_sent', facts: { category } }]];

  it('reports once, with the category only, after sharing from the name prompt', async () => {
    await openPrompt('khana');
    await fireEvent.changeText(input(), 'Ravi');
    await fireEvent.press(shareButton());
    expect(jest.mocked(track).mock.calls).toEqual(sent('khana'));
  });

  it.each([
    ['shared', 1],
    ['fallback', 1],
    ['cancelled', 0],
    ['failed', 0],
  ] as const)('with a saved name, a share that is %s reports %d', async (result, times) => {
    jest.mocked(load).mockResolvedValueOnce('Ravi');
    jest.mocked(shareText).mockResolvedValueOnce(result);
    await render(<Harness themeId="safar" build={defaultBuild} />);
    await act(async () => {
      await fireEvent.press(screen.getByTestId('open'));
    });
    expect(shareText).toHaveBeenCalledTimes(1);
    expect(jest.mocked(track).mock.calls).toEqual(times ? sent('safar') : []);
  });

  it('reports nothing for a cancelled name prompt', async () => {
    await openPrompt('filmy');
    await fireEvent.press(screen.getByRole('button', { name: namePrompt.cancel }));
    expect(track).not.toHaveBeenCalled();
  });
});
