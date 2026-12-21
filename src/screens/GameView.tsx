import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { CluePanel } from '@/components/CluePanel';
import { Header } from '@/components/Header';
import { Keyboard, type KeyState } from '@/components/Keyboard';
import { LivesSign } from '@/components/LivesSign';
import { PowerUpBar } from '@/components/PowerUpBar';
import { ProgressRow } from '@/components/ProgressRow';
import { SceneBox } from '@/components/SceneBox';
import { Screen, useScreenSize } from '@/components/Screen';
import { Tiles } from '@/components/Tiles';
import { Notice } from '@/components/Notice';
import { DIFFICULTY_LABEL, challenge, level, themeCopy, ui, unsaved } from '@/copy/strings';
import { lettersOf } from '@/game/answer';
import { lifeMarks } from '@/game/difficulty';
import { clubShort, ladder, progressLabel } from '@/game/milestones';
import type { PowerUpSlot } from '@/game/powerUps';
import { isLevelMode, levelOf, livesLeft, type RunState } from '@/game/run';
import { ladderOf, type SavedRules } from '@/game/runSnapshot';
import type { RunMode } from '@/game/types';
import type { Theme } from '@/themes/types';

/** Below this scene height the lives sign moves above the scene so it does not cover the hero. */
export const SIGN_INSIDE_MIN = 170;

interface GameViewProps {
  theme: Theme;
  run: RunState;
  mode: 'run' | 'challenge';
  onPress: (letter: string) => void;
  onPower: (slot: PowerUpSlot) => void;
  powerEnabled: boolean[];
  onBack: () => void;
  /** False when the run only exists in memory: a strip (or a header chip on compact screens) says so. */
  saved?: boolean;
  /** The rules a saved run started under. Without them (a challenge) the live rules apply. */
  rules?: SavedRules;
  /** The saved run's mode. Classic and Adventure show "Level N"; a difficulty (or none) keeps the hits header. */
  runMode?: RunMode;
}

export function GameView({ theme, run, mode, onPress, onPower, powerEnabled, onBack, saved = true, rules, runMode }: GameViewProps) {
  const { contentWidth, compact } = useScreenSize();
  const [sceneHeight, setSceneHeight] = useState(200);
  const play = run.current!;
  const answer = play.word.answer;
  const marks = lifeMarks(run.difficulty, run.livesLost, rules?.config.lives[run.difficulty]);
  const left = livesLeft(run, rules?.config);
  const rungs = rules ? ladderOf(rules) : ladder;
  const signAbove = sceneHeight < SIGN_INSIDE_MIN;
  const playing = run.status === 'playing';

  const shown = new Set(run.status === 'solved' ? lettersOf(answer) : play.correct);
  const inAnswer = lettersOf(answer);
  const stateOf = (l: string): KeyState => {
    if (play.correct.includes(l)) return 'right';
    if (play.wrong.includes(l)) return 'wrong';
    if (play.removed.includes(l)) return 'removed';
    return 'open';
  };

  // Physical keyboards (web, tablets with keyboards).
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[a-z]$/i.test(e.key)) onPress(e.key.toUpperCase());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onPress]);

  const reached = rungs.reached(run.hits);
  const Scene = theme.scenes.Game;
  const sign = <LivesSign marks={marks} left={left} />;
  const levels = isLevelMode(runMode) ? runMode : null;
  // In Adventure the header names the category of the word on screen.
  const category = themeCopy[play.word.category];

  return (
    <Screen theme={theme} gap={compact ? 8 : 12} testID="game-screen">
      {mode === 'run' ? (
        <Header
          label={levels ? level.headerLabel(levels, category.label) : theme.copy.label}
          labelA11y={levels ? level.headerLabelA11y(levels, category.name) : undefined}
          title={levels ? level.title(levelOf(run)) : `${DIFFICULTY_LABEL[run.difficulty]} · ${ui.hits(run.hits)}`}
          club={reached ? clubShort(reached) : null}
          onBack={onBack}
          status={!saved && compact ? { text: unsaved.gameChip, a11yLabel: unsaved.gameStrip } : undefined}
        />
      ) : (
        <Header mark label={challenge.label} title={`${theme.copy.name} · ${challenge.oneWord}`} onBack={onBack} backLabel={challenge.home} />
      )}
      {mode === 'run' && <ProgressRow progress={rungs.progress(run.hits)} label={progressLabel(run, rungs)} />}
      {mode === 'run' && !saved && !compact && (
        <Notice variant="strip" icon="cloudOff" title={unsaved.gameStripTitle} body={unsaved.gameStripBody} testID="unsaved-strip" />
      )}

      <View
        style={styles.sceneRegion}
        onLayout={(e: LayoutChangeEvent) => setSceneHeight(Math.round(e.nativeEvent.layout.height))}
      >
        {signAbove && sign}
        <SceneBox
          artHeight={200}
          bg={theme.scene.game.bg}
          border={theme.scene.game.border}
          label={theme.scenes.labels.game}
          testID="game-scene"
          overlay={signAbove ? null : <View style={styles.signInside}>{sign}</View>}
        >
          <Scene marks={marks} />
        </SceneBox>
      </View>

      <Tiles answer={answer} shown={shown} maxWidth={contentWidth} maxHeight={compact ? 104 : 160} />

      <CluePanel word={play.word} difficulty={run.difficulty} cluesRevealed={play.cluesRevealed} clues={rules?.clues} />

      <View style={styles.bottom}>
        <PowerUpBar counts={run.powerUps} enabled={playing ? powerEnabled : [false, false, false, false]} onUse={onPower} />
        <Keyboard
          stateOf={(l) => {
            const s = stateOf(l);
            // When the word is solved, the answer letters light up even if not guessed.
            return run.status === 'solved' && s === 'open' && inAnswer.has(l) ? 'right' : s;
          }}
          onPress={onPress}
          width={contentWidth}
          disabled={!playing}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sceneRegion: { flex: 1, minHeight: 64, maxHeight: 200, gap: 6 },
  signInside: { position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center' },
  bottom: { marginTop: 'auto', gap: 12 },
});
