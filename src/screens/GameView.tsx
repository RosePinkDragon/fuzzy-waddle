import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated from 'react-native-reanimated';

import { CluePanel } from '@/components/CluePanel';
import { Header } from '@/components/Header';
import { Keyboard, type KeyState } from '@/components/Keyboard';
import { LivesSign } from '@/components/LivesSign';
import { PowerUpBar } from '@/components/PowerUpBar';
import { ProgressRow } from '@/components/ProgressRow';
import { SceneBox } from '@/components/SceneBox';
import { Screen, useScreenSize } from '@/components/Screen';
import { Tiles } from '@/components/Tiles';
import { useViewLeaving } from '@/components/transition';
import { Txt } from '@/components/Txt';
import { Notice } from '@/components/Notice';
import { useBeatMotion, useSceneAnimate } from '@/components/useBeatMotion';
import { useSceneMoment, useSceneStatus } from '@/hooks/useSceneMoment';
import { challenge, level, themeCopy, unsaved, type LevelMode } from '@/copy/strings';
import { lettersOf } from '@/game/answer';
import { sceneFacts } from '@/game/chase';
import { dangerStage } from '@/game/danger';
import { lifeMarks } from '@/game/difficulty';
import { clubShort, ladder, progressLabel } from '@/game/milestones';
import type { PowerUpSlot } from '@/game/powerUps';
import { levelOf, livesLeft, maxLives, type RunState } from '@/game/run';
import { ladderOf, type SavedRules } from '@/game/runSnapshot';
import type { Beat } from '@/hooks/useBeat';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import type { Theme } from '@/themes/types';

/** Below this scene height the lives sign moves above the scene so it does not cover the hero. */
export const SIGN_INSIDE_MIN = 170;

interface GameViewBaseProps {
  theme: Theme;
  run: RunState;
  onPress: (letter: string) => void;
  onPower: (slot: PowerUpSlot) => void;
  powerEnabled: boolean[];
  onBack: () => void;
  /** False when the run only exists in memory: a strip (or a header chip on compact screens) says so. */
  saved?: boolean;
  /** The rules a saved run started under. Without them (a challenge) the live rules apply. */
  rules?: SavedRules;
  /** The beat of the player's last action (`useRun`, `useChallenge`). */
  beat?: Beat | null;
}

/** A saved run names its mode (the header counts levels); a challenge is one word and has no mode. */
type GameViewProps = GameViewBaseProps & ({ mode: 'run'; runMode: LevelMode } | { mode: 'challenge'; runMode?: undefined });

export function GameView({ theme, run, mode, onPress, onPower, powerEnabled, onBack, saved = true, rules, runMode, beat = null }: GameViewProps) {
  const { contentWidth, compact } = useScreenSize();
  const [sceneHeight, setSceneHeight] = useState(200);
  const play = run.current!;
  const answer = play.word.answer;
  const marks = lifeMarks(run.difficulty, run.livesLost, rules?.config.lives[run.difficulty]);
  const left = livesLeft(run, rules?.config);
  // The stage reads lives only, so it holds through the solved pause and never hints at the answer.
  const stage = dangerStage(left, maxLives(run, rules?.config));
  const lastLife = stage === 'lastLife';
  // The level tells apart the same word drawn twice, and holds still through the solved pause.
  const wordKey = `${levelOf(run)}:${play.word.id}`;
  const animate = useSceneAnimate(wordKey, left);
  const reduced = useReduceMotion();
  const { sceneStyle, signStyle } = useBeatMotion(beat, reduced, stage === 'out' && theme.scenes.failUnzoomed);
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

  // Physical keyboards (web, tablets with keyboards). A board on its way out stops listening.
  const leaving = useViewLeaving();
  useEffect(() => {
    if (leaving || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[a-z]$/i.test(e.key)) onPress(e.key.toUpperCase());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onPress, leaving]);

  const reached = rungs.reached(run.hits);
  const Scene = theme.scenes.Game;
  const Backdrop = theme.scenes.Backdrop;
  const Sky = theme.scenes.Sky;
  // Always there: the run has a word on screen.
  const facts = sceneFacts(run, rules?.config)!;
  const moment = useSceneMoment(wordKey, facts);
  const status = useSceneStatus(wordKey, theme.scenes.statusFor?.(facts, moment) ?? null);
  const keepTop = theme.scenes.gameKeepTop;
  // The box is the content width less its border; the art is 366 wide.
  const keepHeight =
    keepTop === undefined ? undefined : ((200 - keepTop) * (contentWidth - 2 * (theme.scene.game.border?.width ?? 0))) / 366;
  // On a short screen, art with rows to keep also takes space from the gaps: it needs about 130px.
  const tight = compact && keepTop !== undefined;
  const sign = (
    <Animated.View style={signStyle}>
      <LivesSign marks={marks} left={left} lastLife={lastLife} halo={reduced && Platform.OS === 'web'} />
    </Animated.View>
  );
  // In Adventure the header names the category of the word on screen.
  const category = themeCopy[play.word.category];

  return (
    <Screen theme={theme} gap={tight ? 6 : compact ? 8 : 12} testID="game-screen">
      {mode === 'run' ? (
        <Header
          label={level.headerLabel(runMode, category.label)}
          labelA11y={level.headerLabelA11y(runMode, category.name)}
          title={level.title(levelOf(run))}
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

      <Animated.View
        testID="scene-region"
        style={[styles.sceneRegion, sceneStyle]}
        onLayout={(e: LayoutChangeEvent) => setSceneHeight(Math.round(e.nativeEvent.layout.height))}
      >
        {signAbove && sign}
        <SceneBox
          artHeight={200}
          bg={theme.scene.game.bg}
          border={theme.scene.game.border}
          label={theme.scenes.gameLabelFor?.(stage, facts) ?? theme.scenes.labels.game}
          testID="game-scene"
          keepHeight={keepHeight}
          backdrop={Backdrop && <Backdrop />}
          sky={Sky && <Sky stage={stage} animate={animate} facts={facts} moment={moment} />}
          overlay={signAbove ? null : <View style={styles.signInside}>{sign}</View>}
        >
          <Scene marks={marks} stage={stage} animate={animate} facts={facts} moment={moment} />
        </SceneBox>
      </Animated.View>

      <Tiles answer={answer} shown={shown} maxWidth={contentWidth} maxHeight={compact ? 104 : 160} />

      <CluePanel word={play.word} difficulty={run.difficulty} cluesRevealed={play.cluesRevealed} clues={rules?.clues} />

      <View style={[styles.bottom, tight && styles.bottomTight]}>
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

      {/* Out of the layout and out of sight, and always there: a live region must exist before it has anything to say. */}
      <View role="status" accessibilityLiveRegion="polite" style={styles.status} testID="scene-status">
        <Txt size={1} color={theme.colors.text}>
          {status}
        </Txt>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sceneRegion: { flex: 1, minHeight: 64, maxHeight: 200, gap: 6 },
  signInside: { position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center' },
  bottom: { marginTop: 'auto', gap: 12 },
  bottomTight: { gap: 8 },
  status: { position: 'absolute', width: 1, height: 1, overflow: 'hidden' },
});
