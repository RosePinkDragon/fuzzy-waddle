/**
 * Challenge landing (/c/<wordId>?from=<name>): "<name> ne challenge kiya!",
 * then a one-word game, then "Challenge back". Not designed in the mockups;
 * built in the same visual language and flagged for design review.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { BrowserColor } from '@/components/BrowserColor';
import { LinkButton, OutlineButton, PrimaryButton } from '@/components/Buttons';
import { CategoryChip, Chip } from '@/components/Chip';
import { Header } from '@/components/Header';
import { SceneBox } from '@/components/SceneBox';
import { Screen, useScreenSize } from '@/components/Screen';
import { Stamp } from '@/components/Stamp';
import { Tiles } from '@/components/Tiles';
import { TransitionLayers, ViewTransition } from '@/components/transition';
import { Txt } from '@/components/Txt';
import { GAME_NAME, challenge, challengeMessage } from '@/copy/strings';
import { challengePool, wordById } from '@/data/words';
import { displayAnswer } from '@/game/answer';
import { sceneFacts } from '@/game/chase';
import { lifeMarks } from '@/game/difficulty';
import { pick } from '@/game/rng';
import type { Word } from '@/game/types';
import { useChallengeShare } from '@/hooks/useChallengeShare';
import { useChallenge } from '@/hooks/useChallenge';
import { useFlopDelay } from '@/hooks/useFlopDelay';
import { challengeOpened } from '@/lib/analytics';
import { challengeUrl } from '@/lib/share';
import { guardTaps, tapsGuarded } from '@/lib/tapGuard';
import { FLOP_STAMP } from '@/screens/FlopView';
import { GameView } from '@/screens/GameView';
import { wordFacts } from '@/screens/MilestoneView';
import { THEMES } from '@/themes/themes';

export default function ChallengeRoute() {
  const { wordId, from } = useLocalSearchParams<{ wordId: string; from?: string }>();
  const word = wordId ? wordById(wordId) : undefined;
  const name = typeof from === 'string' ? from.trim().slice(0, 24) : '';
  if (!word) return <BadLink />;
  return <Challenge key={word.id} word={word} from={name} />;
}

function Challenge({ word, from }: { word: Word; from: string }) {
  const router = useRouter();
  const theme = THEMES[word.category];
  const { colors, copy } = theme;
  const [accepted, setAccepted] = useState(false);
  // The challenge plays with the rules of the word's own difficulty tier.
  const game = useChallenge(word);
  const { share, prompt } = useChallengeShare(theme);
  const { contentWidth } = useScreenSize();
  // A loss holds the game screen briefly; a win shows its result straight away.
  const flopReady = useFlopDelay(game.run.status === 'over', word.category);
  const home = () => router.dismissTo('/');
  // Once per word, however often this mounts: only the category is sent.
  useEffect(() => challengeOpened(word.id, word.category), [word.id, word.category]);
  const Scene = theme.scenes.Game;
  const Backdrop = theme.scenes.Backdrop;
  const Sky = theme.scenes.Sky;

  // A double tap on "Accept challenge" must not reach the board it brought up (#262).
  const accept = () => {
    guardTaps();
    setAccepted(true);
  };

  const challengeBack = () => {
    const others = challengePool(word.category).filter((w) => w.id !== word.id);
    const next = pick(others.length ? others : [word], Math.random);
    share((me) => challengeMessage(word.category, challengeUrl(next.id, me)));
  };

  const { run } = game;
  // Never nothing: that would leave another theme's colour showing (#113).
  if (!run.current) {
    return (
      <TransitionLayers color={colors.bg} transition={theme.transition} testID="challenge-loading">
        <BrowserColor color={colors.bg} transition={theme.transition} />
      </TransitionLayers>
    );
  }
  const done = run.status === 'solved' || (run.status === 'over' && flopReady);
  const won = run.status === 'solved';
  // The challenge's steps: each move between two of them is a transition (#258).
  const step = !accepted ? 'landing' : done ? 'result' : 'game';
  let content: ReactNode;

  if (step === 'landing') {
    content = (
      <Screen theme={theme} testID="challenge-landing">
        <Header mark label={GAME_NAME.toUpperCase()} title={copy.name} onBack={home} backLabel={challenge.home} />
        <SceneBox artHeight={200} bg={theme.scene.game.bg} border={theme.scene.game.border} label={theme.scenes.labels.game} backdrop={Backdrop && <Backdrop />} sky={Sky && <Sky />} style={styles.scene}>
          <Scene marks={lifeMarks(word.difficulty, 0)} stage="calm" animate={false} />
        </SceneBox>
        <View style={[styles.card, { backgroundColor: colors.panel, borderColor: colors.border }]}>
          <Txt size={11} weight={800} em={0.14} lh={1.3} color={colors.accent}>
            {challenge.label}
          </Txt>
          <Txt display size={26} lh={1.2} color={colors.text} accessibilityRole="header">
            {from ? challenge.from(from) : challenge.anonymous}
          </Txt>
          <Txt size={15} lh={1.35} color={colors.muted}>
            {challenge.intro(copy.name)}
          </Txt>
          <View style={styles.chips}>
            <CategoryChip category={word.category} />
            <Chip text={challenge.oneWord} />
          </View>
        </View>
        <View style={styles.buttons}>
          <PrimaryButton label={challenge.accept} onPress={accept} testID="accept-challenge" />
          <LinkButton label={challenge.home} onPress={home} />
        </View>
      </Screen>
    );
  } else if (step === 'game') {
    content = (
      <GameView
        theme={theme}
        run={run}
        mode="challenge"
        onPress={(letter) => {
          if (!tapsGuarded()) game.press(letter);
        }}
        onPower={(slot) => {
          if (!tapsGuarded()) game.usePower(slot);
        }}
        powerEnabled={game.powerEnabled}
        onBack={home}
        beat={game.beat}
      />
    );
  } else {
    const { Win, Lose } = theme.scenes;
    const facts = sceneFacts(run);
    content = (
      <Screen theme={theme} scroll testID="challenge-result">
        <Header mark label={challenge.label} title={`${copy.name} · ${challenge.oneWord}`} onBack={home} backLabel={challenge.home} />
        <SceneBox
          artHeight={won ? 200 : 220}
          bg={won ? theme.scene.win.bg : theme.scene.lose.bg}
          border={won ? theme.scene.win.border : theme.scene.lose.border}
          label={won ? theme.scenes.labels.win : (theme.scenes.loseLabelFor?.(facts) ?? theme.scenes.labels.lose)}
          style={styles.resultScene}
          overlay={
            <Stamp
              text={won ? copy.winStamp : copy.flopStamp}
              color={won ? colors.winStamp : FLOP_STAMP}
              bg={colors.bg}
              size={won ? theme.stamp.winSize : theme.stamp.loseSize}
              rotate={won ? theme.stamp.winRotate : 6}
              placement={won ? 'bottom' : theme.stamp.loseAtTop ? 'sky' : 'center'}
            />
          }
        >
          {won ? <Win /> : <Lose facts={facts} marks={lifeMarks(run.difficulty, run.livesLost)} />}
        </SceneBox>
        <View style={styles.word}>
          <Tiles answer={word.answer} shown="all" maxWidth={contentWidth} maxSize={34} aspect={42 / 34} lineGap={6} />
          <Txt size={13} lh={1.4} color={colors.muted}>
            {wordFacts(word)}
          </Txt>
        </View>
        <View style={styles.center}>
          <Txt display size={26} lh={1.2} color={colors.text} align="center">
            {won ? challenge.solvedTitle : challenge.failedTitle}
          </Txt>
          <Txt size={14} lh={1.35} color={colors.muted} align="center">
            {won ? challenge.solvedLine(from || undefined) : `${displayAnswer(word.answer, word.display)}. ${challenge.failedLine}`}
          </Txt>
        </View>
        <View style={styles.buttons}>
          <PrimaryButton label={challenge.challengeBack} icon="share" onPress={challengeBack} testID="challenge-back" />
          <OutlineButton label={challenge.fullRun} onPress={() => router.dismissTo(`/?play=${word.category}`)} testID="full-run" />
          <LinkButton label={challenge.home} onPress={home} />
        </View>
      </Screen>
    );
  }

  return (
    <>
      {/* A lost word's picture is the one the fail beat ended on, so the two never show at once. */}
      <ViewTransition view={step} color={colors.bg} transition={theme.transition} apart={step === 'result' && !won}>
        {content}
      </ViewTransition>
      {prompt}
    </>
  );
}

function BadLink() {
  const router = useRouter();
  const theme = THEMES.filmy;
  return (
    <Screen theme={theme} testID="challenge-bad-link">
      <Header mark label={GAME_NAME.toUpperCase()} title={challenge.label} onBack={() => router.dismissTo('/')} backLabel={challenge.home} />
      <View style={styles.badBody}>
        <Txt display size={26} lh={1.2} color={theme.colors.text} align="center">
          {challenge.badLinkTitle}
        </Txt>
        <Txt size={15} lh={1.35} color={theme.colors.muted} align="center">
          {challenge.badLinkLine}
        </Txt>
      </View>
      <View style={styles.buttons}>
        <PrimaryButton label={challenge.home} onPress={() => router.dismissTo('/')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scene: { minHeight: 120 },
  resultScene: { minHeight: 100 },
  card: { borderRadius: 14, borderWidth: 1, paddingVertical: 14, paddingHorizontal: 16, gap: 6 },
  chips: { flexDirection: 'row', gap: 6, marginTop: 4 },
  word: { alignItems: 'center', gap: 6 },
  center: { gap: 4 },
  buttons: { marginTop: 'auto', gap: 8 },
  badBody: { flex: 1, justifyContent: 'center', gap: 10 },
});
