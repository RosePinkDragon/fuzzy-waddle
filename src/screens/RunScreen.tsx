/**
 * The one run screen: plays the saved run of a slot (`scope`, `mode`). The routes (`/play/adventure` and
 * `/play/<theme>`) only choose the slot; none of them can start a run.
 * A run only ever begins from the home (`startNewRun`), so this screen opens what is saved, or makes the
 * first run of an empty slot, and never ends one.
 *
 * The theme comes from the slot's scope, or from the word on screen in Adventure. Keep the component's
 * `key` at `scope:mode` (never the theme) so the controller doesn't remount for each Adventure word.
 */
import { Redirect, useRouter } from 'expo-router';
import { useCallback, useEffect, type ReactNode } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { BrowserColor } from '@/components/BrowserColor';
import { LoadingState } from '@/components/LoadingState';
import { ChoiceButton, NoticeSheet, SheetLine } from '@/components/Notice';
import { TransitionLayers, ViewTransition } from '@/components/transition';
import { Txt } from '@/components/Txt';
import { loading, recovery, wordReplaced, type LevelMode } from '@/copy/strings';
import { livesLeft } from '@/game/run';
import { ladderOf } from '@/game/runSnapshot';
import type { PowerUpSlot } from '@/game/powerUps';
import type { RunScope } from '@/game/types';
import { useChallengeShare } from '@/hooks/useChallengeShare';
import { useFlopDelay } from '@/hooks/useFlopDelay';
import { useLoadingHold } from '@/hooks/useLoadingHold';
import { useRun } from '@/hooks/useRun';
import { guardTaps, tapsGuarded } from '@/lib/tapGuard';
import { themeFor } from '@/themes/themes';

import { FlopView } from './FlopView';
import { GameView } from './GameView';
import { MilestoneView } from './MilestoneView';

export function RunScreen({ scope, mode }: { scope: RunScope; mode: LevelMode }) {
  const router = useRouter();
  const game = useRun(scope, mode);
  const { run, doc } = game;
  // A slow load shows the loading state, which stays its minimum even once the run is there (#113).
  const slow = useLoadingHold(game.phase === 'loading');
  const word = slow ? undefined : run?.current?.word;
  // Adventure has no theme of its own: the screen wears the category of the word on screen (Filmy until one loads,
  // and as long as the loading state shows, so that it keeps one set of colours).
  const category = scope === 'adventure' ? (word?.category ?? 'filmy') : scope;
  const theme = themeFor(category);
  // Filmy standing in for an Adventure word not loaded yet must not pass for a match with the screen left.
  const known = scope !== 'adventure' || !!word;
  // The placeholders are what the move arrives at first, so they carry the theme's own transition too.
  const transition = known ? theme.transition : undefined;
  const { share, prompt } = useChallengeShare(theme);

  // Hold the game screen briefly when the last life goes, then show the flop.
  const showFlop = useFlopDelay(run?.status === 'over', category);

  const home = () => router.dismissTo('/');
  // A double tap on a button that opens a board must not reach that board (#258, #262).
  const { press: guess, usePower: spend } = game;
  const press = useCallback(
    (letter: string) => {
      if (!tapsGuarded()) void guess(letter);
    },
    [guess],
  );
  const power = useCallback(
    (slot: PowerUpSlot) => {
      if (!tapsGuarded()) void spend(slot);
    },
    [spend],
  );
  /** For a button that puts a board under the finger. */
  const opensBoard = (action: () => unknown) => () => {
    guardTaps();
    void action();
  };
  const keepPlaying = opensBoard(game.keepPlaying);
  const restart = opensBoard(game.restart);
  const acknowledgeRecovery = opensBoard(game.acknowledgeRecovery);
  const dismissNotice = opensBoard(game.dismissNotice);

  // Android back with nothing behind this screen (a cold link into a run) goes home instead of exiting the app.
  // With history it falls through to the stack, and a sheet's own Modal handles back before this does.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) return false;
      router.dismissTo('/');
      return true;
    });
    return () => sub.remove();
  }, [router]);

  // With no word to play there is nothing to open.
  if (game.phase === 'empty') return <Redirect href="/" />;

  // Which view of the run is on screen; each move between two of them is a transition (#258). Null is the bare
  // background, which the stack's own move carries. Sheets and prompts are modals, so they stay outside it.
  let view: string | null = null;
  let content: ReactNode;
  let sheet: ReactNode = null;

  if (slow) {
    // A view of its own, so the run moves in from it as from any other.
    view = 'loading';
    content = (
      <TransitionLayers color={theme.colors.bg} known={known} transition={transition} testID="run-loading">
        <BrowserColor color={theme.colors.bg} transition={transition} />
        <LoadingState theme={theme} label={loading.run} />
      </TransitionLayers>
    );
  } else if (game.phase === 'recoveryPending') {
    // Bad data waits for its notice, shown here over the theme's own background. Its button opens the next run.
    content = (
      <TransitionLayers color={theme.colors.bg} known={known} transition={transition} testID="run-recovery">
        <BrowserColor color={theme.colors.bg} transition={transition} />
      </TransitionLayers>
    );
    sheet = (
      <NoticeSheet
        theme={theme}
        visible
        onRequestClose={acknowledgeRecovery}
        title={recovery.title(mode)}
        icon="warning"
        testID="recovery-sheet"
      >
        <SheetLine text={recovery.body(!!game.recovery?.best)} />
        <ChoiceButton label={recovery.cta} variant="primary" height={52} onPress={acknowledgeRecovery} testID="recovery-ok" />
      </NoticeSheet>
    );
  } else if (game.phase === 'loading' || !run?.current || !doc) {
    // Hold the theme's own background while the saved run loads, so the stack's backdrop never shows through.
    content = (
      <TransitionLayers color={theme.colors.bg} known={known} transition={transition} testID="run-loading">
        <BrowserColor color={theme.colors.bg} transition={transition} />
      </TransitionLayers>
    );
  } else if (run.status === 'milestone') {
    view = 'milestone';
    content = (
      <MilestoneView theme={theme} run={run} rules={doc.rules} runMode={mode} onKeepPlaying={keepPlaying} onBack={home} share={share} />
    );
  } else if (run.status === 'over' && showFlop) {
    view = 'flop';
    content = (
      <FlopView
        theme={theme}
        run={run}
        rules={doc.rules}
        runMode={mode}
        best={game.best}
        isNewBest={game.isNewBest}
        onRestart={restart}
        onGoHome={home}
        onBack={home}
        share={share}
      />
    );
  } else {
    // One game view per category: a new Adventure category is a new theme to move into.
    view = `game:${category}`;
    content = (
      <GameView
        theme={theme}
        run={run}
        rules={doc.rules}
        runMode={mode}
        mode="run"
        onPress={press}
        onPower={power}
        powerEnabled={game.powerEnabled}
        onBack={home}
        saved={game.saved}
        beat={game.beat}
      />
    );
    const migration = game.notice?.migration;
    const club = ladderOf(doc.rules).reached(run.hits);
    sheet = (
      <NoticeSheet
        theme={theme}
        visible={!!migration}
        onRequestClose={dismissNotice}
        title={wordReplaced.title}
        icon="swap"
        testID="word-replaced"
      >
        <View style={styles.lines}>
          <SheetLine text={wordReplaced.body1} />
          <SheetLine text={wordReplaced.body2(run.hits, livesLeft(run, doc.rules.config), club?.crore ?? null)} />
        </View>
        <View style={styles.chips}>
          {migration &&
            wordReplaced.refunds(migration.refunds, theme.copy.powerUps).map((text) => (
              <View key={text} style={[styles.chip, { backgroundColor: theme.colors.chip.bg }]}>
                <Txt size={12} weight={800} em={0.08} lh={1.3} color={theme.colors.chip.text}>
                  {text}
                </Txt>
              </View>
            ))}
        </View>
        <ChoiceButton label={wordReplaced.cta} variant="primary" height={52} onPress={dismissNotice} testID="word-replaced-ok" />
      </NoticeSheet>
    );
  }

  return (
    <>
      {/* The flop's picture is the one the fail beat ended on, so the two never show at once. */}
      <ViewTransition view={view} color={theme.colors.bg} transition={transition} apart={view === 'flop'}>
        {content}
      </ViewTransition>
      {sheet}
      {prompt}
    </>
  );
}

const styles = StyleSheet.create({
  lines: { gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
});
