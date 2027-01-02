import { StyleSheet, View } from 'react-native';

import { LinkButton, OutlineButton, PrimaryButton } from '@/components/Buttons';
import { Header } from '@/components/Header';
import { LivesSign } from '@/components/LivesSign';
import { SceneBox } from '@/components/SceneBox';
import { Screen, useScreenSize } from '@/components/Screen';
import { Segments } from '@/components/Segments';
import { Stamp } from '@/components/Stamp';
import { Txt } from '@/components/Txt';
import { challengeMessage, level, nearMiss, themeCopy, ui, type LevelMode } from '@/copy/strings';
import { displayAnswer } from '@/game/answer';
import { sceneFacts } from '@/game/chase';
import { lifeMarks } from '@/game/difficulty';
import { clubLong, clubShort, ladder } from '@/game/milestones';
import { levelOf, type RunState } from '@/game/run';
import { bestToShow, ladderOf, type SavedRules } from '@/game/runSnapshot';
import type { Word } from '@/game/types';
import type { Best } from '@/lib/storage';
import { challengeUrl } from '@/lib/share';
import type { Theme } from '@/themes/types';

export const FLOP_STAMP = '#FF5A64';

/** A theme with a long line sets its size at 390px, and it shrinks with a narrower phone to stay on one line (#225). */
export function flopLineSize(theme: Theme, contentWidth: number): number {
  return theme.flopLineSize ? Math.floor(theme.flopLineSize * Math.min(1, contentWidth / 366)) : 26;
}

/** "(1998)" for films with a year chip. */
export function answerSuffix(word: Word): string {
  const year = word.chips.find((c) => /^\d{4}$/.test(c));
  return year ? ` (${year})` : '';
}

interface FlopViewProps {
  theme: Theme;
  run: RunState;
  best: Best | null;
  isNewBest: boolean;
  onRestart: () => void;
  /** The third link, "Go to home". */
  onGoHome: () => void;
  onBack: () => void;
  share: (build: (name: string) => string) => void;
  /** The rules a saved run started under; without them the live rules apply. */
  rules?: SavedRules;
  /** The saved run's mode: "Run over · Level N" under the category, and the best's label. */
  runMode: LevelMode;
}

export function FlopView({ theme, run, best, isNewBest, onRestart, onGoHome, onBack, share, rules, runMode }: FlopViewProps) {
  const { colors, copy } = theme;
  const { compact, contentWidth } = useScreenSize();
  const word = run.current!.word;
  const rungs = rules ? ladderOf(rules) : ladder;
  const reached = rungs.reached(run.hits);
  const progress = rungs.progress(run.hits);
  const miss = nearMiss(clubLong(progress.to), progress.remaining);
  const shownBest = bestToShow(best, run.hits, reached?.crore ?? null);
  const Scene = theme.scenes.Lose;
  const facts = sceneFacts(run, rules?.config);
  const category = themeCopy[word.category];
  // Every life lost: the sign under the scene, and art that shows the lives (Tyohar's diyas).
  const marks = lifeMarks(run.difficulty, 99, rules?.config.lives[run.difficulty]);
  // Adventure counts levels in its stats; Classic keeps hits (the owner's default).
  const showLevels = runMode === 'adventure';

  return (
    <Screen theme={theme} gap={compact ? 8 : 12} scroll testID="flop-screen">
      <Header
        label={level.headerLabel(runMode, category.label)}
        labelA11y={level.headerLabelA11y(runMode, category.name)}
        title={level.runOver(levelOf(run))}
        club={reached ? clubShort(reached) : null}
        onBack={onBack}
      />
      <SceneBox
        artHeight={220}
        bg={theme.scene.lose.bg}
        border={theme.scene.lose.border}
        label={theme.scenes.loseLabelFor?.(facts) ?? theme.scenes.labels.lose}
        style={styles.scene}
        fit
        testID="flop-scene"
        overlay={<Stamp text={copy.flopStamp} color={FLOP_STAMP} bg={colors.bg} size={theme.stamp.loseSize} rotate={6} placement={theme.stamp.loseAtTop ? 'sky' : 'center'} />}
      >
        <Scene facts={facts} marks={marks} />
      </SceneBox>

      <LivesSign marks={marks} left={0} boxed={false} />

      <View style={styles.center}>
        <Txt
          display
          size={flopLineSize(theme, contentWidth)}
          lh={1.2}
          color={colors.text}
          align="center"
          // A line sized to fill its one row has no room to grow with the phone's text setting.
          maxFontSizeMultiplier={theme.flopLineSize ? 1 : undefined}
        >
          {copy.flopLine}
        </Txt>
        <Txt size={14} lh={1.35} color={colors.muted} align="center">
          {ui.answerWas(copy.answerNoun)}
          <Txt size={14} weight={800} lh={1.35} color={colors.text}>
            {displayAnswer(word.answer, word.display)}
          </Txt>
          {`${answerSuffix(word)}.`}
        </Txt>
      </View>

      <View style={styles.stats}>
        <Stat label={ui.thisRun} value={showLevels ? level.stat(levelOf(run)) : ui.hits(run.hits)} sub={reached ? clubLong(reached) : ui.noClub} theme={theme} />
        <Stat
          label={isNewBest ? ui.newBest.toUpperCase() : level.yourBest(runMode, category.label)}
          labelA11y={isNewBest ? undefined : level.yourBestA11y(runMode, category.name)}
          value={showLevels ? level.stat(shownBest.hits + 1) : ui.hits(shownBest.hits)}
          sub={shownBest.club !== null ? clubLong({ crore: shownBest.club }) : ui.noClub}
          theme={theme}
        />
      </View>

      <View style={styles.near}>
        <Txt size={13} weight={700} lh={1.3} color={colors.text}>
          {miss.before}
          <Txt size={13} weight={700} lh={1.3} color={colors.accent}>
            {miss.highlight}
          </Txt>
          {miss.after}
        </Txt>
        <View style={styles.segs}>
          <Segments total={progress.segments} filled={progress.filled} />
        </View>
      </View>

      <View style={styles.buttons}>
        <PrimaryButton label={copy.restart} sublabel={level.freshRun} onPress={onRestart} testID="restart" />
        <OutlineButton
          label={ui.challengeThisOne}
          icon="share"
          testID="share-flop"
          onPress={() => share((name) => challengeMessage(word.category, challengeUrl(word.id, name)))}
        />
        <LinkButton label={ui.goHome} onPress={onGoHome} testID="go-home" />
      </View>
    </Screen>
  );
}

function Stat({ label, labelA11y, value, sub, theme }: { label: string; labelA11y?: string; value: string; sub: string; theme: Theme }) {
  const { colors } = theme;
  return (
    <View style={[styles.stat, { backgroundColor: colors.panel, borderColor: colors.border }]}>
      <Txt size={11} weight={800} em={0.08} lh={1.3} color={colors.accent} accessibilityLabel={labelA11y}>
        {label}
      </Txt>
      <Txt display size={22} lh={1.25} color={colors.text}>
        {value}
      </Txt>
      <Txt size={12} lh={1.3} color={colors.muted}>
        {sub}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  scene: { minHeight: 110 },
  center: { gap: 4 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, borderRadius: 12, borderWidth: 1, paddingVertical: 8, paddingHorizontal: 12 },
  near: { gap: 6 },
  segs: { flexDirection: 'row' },
  buttons: { marginTop: 'auto', gap: 8 },
});
