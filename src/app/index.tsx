/**
 * Home, the mode-select screen (#170): the five Classic categories and Adventure. A card tap starts or
 * continues the run at once: a slot with no saved run goes straight in (a finished run starts a new one
 * first), and a saved run opens the Resume / Start fresh prompt. Designs: design/screens/Modes-Home*.png.
 *
 * `/?play=<category>` is a challenge result's "Play a full run": it counts as one tap on that card, then the
 * parameter is cleared. A link never reaches `newRun`: a saved run only opens the prompt, and a finished run
 * just goes in (the run route shows it, and its "Run again" restarts in place).
 */
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdventureCard, ClassicCard } from '@/components/HomeCards';
import { BrandMark } from '@/components/BrandMark';
import { Notice } from '@/components/Notice';
import { ResumeSheet } from '@/components/ResumeSheet';
import { MAX_WIDTH, useScreenSize } from '@/components/Screen';
import { TransitionLayers } from '@/components/transition';
import { Txt } from '@/components/Txt';
import { adventure, GAME_NAME, home, unsaved } from '@/copy/strings';
import { RUN_LIVES_MARKS } from '@/game/config';
import { subscribeLifecycle } from '@/lib/device';
import { adventureChip, cardView, promptText, savingOff } from '@/lib/homeView';
import { guardTaps, tapsGuarded } from '@/lib/tapGuard';
import { chooseSlot, enterSlot, inspectHome, startFresh, unavailableHome, type HomeCard } from '@/lib/runController';
import { isThemeId, THEME_ORDER, THEMES } from '@/themes/themes';
import type { RunMode, RunScope, ThemeId } from '@/game/types';

const SHELL = THEMES.filmy.colors;

/** How long the guard holds after a push, in case the push never navigates. */
const HOLD_MS = 1000;

/** The Classic cards in rows: 2 + 2 + 1, the last one centred at the same size. */
const ROWS = [THEME_ORDER.slice(0, 2), THEME_ORDER.slice(2, 4), THEME_ORDER.slice(4)];

/** The category a Classic card is for; Adventure has none. */
const categoryOf = (h: HomeCard): ThemeId | null => (isThemeId(h.scope) ? h.scope : null);
const nameOf = (h: HomeCard) => {
  const id = categoryOf(h);
  return id ? THEMES[id].copy.name : adventure.name;
};

export default function Home() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { compact } = useScreenSize();
  const params = useLocalSearchParams<{ play?: string | string[] }>();
  const play = Array.isArray(params.play) ? params.play[0] : params.play;

  const [cards, setCards] = useState<HomeCard[] | null>(null);
  // The card whose prompt is open, by slot: its text is read from the latest cards, so a refresh updates it.
  const [promptSlot, setPromptSlot] = useState<{ scope: RunScope; mode: RunMode } | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  /** Set once a choice has navigated: the guard stays on until the home is focused again. */
  const navigated = useRef(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadSeq = useRef(0);
  const handledPlay = useRef<string | null>(null);
  // The open prompt follows the latest cards; if its run is gone, there is nothing to ask about.
  const promptCard = promptSlot ? cards?.find((c) => c.scope === promptSlot.scope && c.mode === promptSlot.mode) : undefined;
  const prompt = promptCard?.card.kind === 'saved' ? promptCard : null;

  const refresh = useCallback(async () => {
    const seq = (loadSeq.current += 1);
    // A store that throws must not leave a home with no cards, and so no way in.
    const found = await inspectHome().catch(() => unavailableHome());
    if (seq === loadSeq.current) setCards(found);
    return found;
  }, []);

  /** Lets the next tap through: at the end of a choice, when the home is focused again, or after a timeout. */
  const release = useCallback(() => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    navigated.current = false;
    busyRef.current = false;
    setBusy(false);
  }, []);
  useEffect(
    () => () => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      // Coming back from a run (or first showing): the guard from the last navigation is over.
      if (navigated.current) release();
      void refresh();
      // Coming back to the app can mean another tab or a restart changed what is saved.
      const off = subscribeLifecycle({ onLeave: () => undefined, onReturn: () => void refresh() });
      return () => {
        loadSeq.current += 1;
        off();
      };
    }, [refresh, release]),
  );

  /**
   * Goes into a run. The push returns at once but the screen changes later, so the guard stays on after it:
   * a second quick tap must not push again. It is released when the home is focused again, or after a
   * second in case the push never navigates.
   */
  const go = (h: HomeCard) => {
    navigated.current = true;
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(release, HOLD_MS);
    // Every way from here into a run. A double tap's second half must not land on its board (#258, #262).
    guardTaps();
    router.push(h.mode === 'adventure' ? '/play/adventure' : `/play/${h.scope}`);
  };

  /** Runs one choice at a time, so a second tap can't start anything while the first is finishing. */
  const exclusive = async (job: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await job();
    } finally {
      if (!navigated.current) release();
    }
  };

  /** A card was tapped: `enterSlot` decides. A `'changed'` slot closes the prompt and refreshes, never navigates. */
  const tap = (h: HomeCard, fromLink = false) =>
    exclusive(async () => {
      // A link must never reach `newRun`: it asks about a saved run and otherwise just goes in.
      const entry = fromLink ? (chooseSlot(h.card).kind === 'prompt' ? 'prompt' : 'navigate') : await enterSlot(h.scope, h.mode, h.card);
      if (entry === 'prompt') {
        // The sheet comes up under the finger: a double tap must not end the run with "Start fresh" (#262).
        guardTaps();
        setPromptSlot({ scope: h.scope, mode: h.mode });
      } else if (entry === 'navigate') go(h);
      else {
        setPromptSlot(null);
        await refresh();
      }
    });

  const resume = () =>
    exclusive(async () => {
      if (!prompt) return;
      setPromptSlot(null);
      go(prompt);
    });

  const startFreshRun = () =>
    exclusive(async () => {
      if (!prompt || prompt.card.kind !== 'saved') return;
      const seen = prompt;
      const out = await startFresh(seen.scope, seen.mode, prompt.card.doc.runId);
      setPromptSlot(null);
      if (out === 'navigate') go(seen);
      else await refresh();
    });

  /** Close, the scrim and Android back. Ignored while a choice is running, so it can't hide its result. */
  const closePrompt = () => {
    if (!busyRef.current) setPromptSlot(null);
  };

  // `?play=<category>`: one tap on that card, then the parameter is cleared. The cards are read again first:
  // this home may have been on screen already (`dismissTo`), holding cards from before the run changed.
  useEffect(() => {
    if (!play || handledPlay.current === play) return;
    handledPlay.current = play;
    router.setParams({ play: undefined });
    if (!isThemeId(play)) return;
    void refresh().then((found) => {
      const target = found.find((c) => c.scope === play && c.mode === 'classic');
      if (target) void tap(target, true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play]);
  useEffect(() => {
    if (!play) handledPlay.current = null;
  }, [play]);

  const byKey = (scope: string) => cards?.find((c) => c.scope === scope);
  const adv = byKey('adventure');
  const shown = prompt ? promptText(nameOf(prompt), prompt) : null;
  const promptCategory = prompt ? categoryOf(prompt) : null;

  return (
    <>
      <TransitionLayers color={SHELL.bg} testID="home-screen" contentStyle={styles.outer}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.content,
            { paddingTop: insets.top + (compact ? 10 : 16), paddingBottom: insets.bottom + (compact ? 10 : 14), gap: compact ? 7 : 10 },
          ]}
        >
          <View style={[styles.hero, { paddingTop: compact ? 6 : 20 }]}>
            <View style={{ marginBottom: compact ? 2 : 4 }}>
              <BrandMark size={compact ? 40 : 56} />
            </View>
            <Txt display size={compact ? 28 : 34} lh={1.15} color={SHELL.accent} align="center" accessibilityRole="header">
              {GAME_NAME}
            </Txt>
            <Txt size={14} lh={1.35} color={SHELL.muted} align="center">
              {home.tagline}
            </Txt>
          </View>
          {cards && savingOff(cards) && (
            <Notice icon="cloudOff" title={unsaved.homeTitle} body={unsaved.homeBody} compact={compact} testID="saving-off-notice" />
          )}
          <View style={[styles.spacer, compact && styles.spacerCompact]} />
          <Txt size={11} weight={800} em={0.14} lh={1.3} color={SHELL.accent} style={styles.heading}>
            {home.classicHeading}
          </Txt>
          <View style={[styles.grid, { gap: compact ? 7 : 8 }]}>
            {cards &&
              ROWS.map((row, i) => (
                <View key={i} style={[styles.row, { gap: compact ? 7 : 8 }]}>
                  {row.map((id) => {
                    const h = byKey(id);
                    return h ? <ClassicCard key={id} id={id} view={cardView(THEMES[id].copy.name, h)} compact={compact} disabled={busy} onPress={() => void tap(h)} /> : null;
                  })}
                </View>
              ))}
          </View>
          <View style={[styles.spacer, compact && styles.spacerCompact]} />
          <Txt size={11} weight={800} em={0.14} lh={1.3} color={SHELL.accent} style={styles.heading}>
            {home.adventureHeading}
          </Txt>
          {adv && <AdventureCard view={cardView(adventure.name, adv)} chip={adventureChip(adv)} compact={compact} disabled={busy} onPress={() => void tap(adv)} />}
          <View style={[styles.spacer, compact && styles.spacerCompact]} />
          <Txt size={12} lh={1.35} color={SHELL.muted} align="center">
            {home.footnote(RUN_LIVES_MARKS)}
          </Txt>
        </ScrollView>
      </TransitionLayers>
      {prompt && shown && (
        <ResumeSheet
          theme={promptCategory ? THEMES[promptCategory] : THEMES.filmy}
          visible
          glyph={promptCategory}
          title={shown.title}
          line={shown.line}
          note={shown.note}
          resumeLabel={shown.resume}
          freshLabel={shown.fresh}
          busy={busy}
          onClose={closePrompt}
          onResume={() => void resume()}
          onStartFresh={() => {
            if (!tapsGuarded()) void startFreshRun();
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  outer: { alignItems: 'center' },
  scroll: { width: '100%', maxWidth: MAX_WIDTH },
  // flexGrow lets the spacers use a tall screen's spare room, up to their cap; a short one scrolls.
  content: { flexGrow: 1, paddingHorizontal: 12 },
  hero: { alignItems: 'center', gap: 2 },
  spacer: { flexGrow: 1, flexShrink: 1, flexBasis: 0, maxHeight: 36 },
  spacerCompact: { maxHeight: 6 },
  heading: { marginTop: 2 },
  grid: { alignItems: 'stretch' },
  row: { flexDirection: 'row', justifyContent: 'center' },
});
