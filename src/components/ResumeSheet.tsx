/**
 * The home's Resume / Start fresh prompt (#170): a bottom sheet over a card with a saved run. The
 * scrim and the platform back button close it, and so does the 44px Close. Start fresh needs no second
 * confirmation: the sheet already says it ends the run and that the best stays safe.
 * Designs: design/screens/Modes-Home-ResumePrompt*.png.
 */
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { a11y, home } from '@/copy/strings';
import { Icon } from '@/themes/icons';
import { GlyphImage } from '@/themes/glyphs';
import type { ThemeId } from '@/game/types';
import type { Theme } from '@/themes/types';

import { ChoiceButton } from './Notice';
import { MAX_WIDTH } from './Screen';
import { ThemeProvider } from './ThemeContext';
import { Txt } from './Txt';

interface ResumeSheetProps {
  theme: Theme;
  visible: boolean;
  /** The category whose glyph leads the title; Adventure has none. */
  glyph: ThemeId | null;
  title: string;
  /** "18 hits · 4 lives left" or "Level 7 · 4 lives left". */
  line: string;
  /** The line under the buttons: what Start fresh does. */
  note: string;
  resumeLabel: string;
  freshLabel: string;
  /** Close, the scrim and Android back. Changes nothing. */
  onClose: () => void;
  onResume: () => void;
  onStartFresh: () => void;
  /** A choice is running: the buttons, Close and the scrim are off so a second tap does nothing. */
  busy: boolean;
}

export function ResumeSheet({ theme, visible, glyph, title, line, note, resumeLabel, freshLabel, onClose, onResume, onStartFresh, busy }: ResumeSheetProps) {
  const insets = useSafeAreaInsets();
  const { colors } = theme;
  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <ThemeProvider value={theme}>
        <View style={styles.root}>
          <Pressable style={styles.scrim} onPress={onClose} disabled={busy} accessible={false} testID="resume-scrim" />
          <View
            accessibilityViewIsModal
            testID="resume-sheet"
            style={[styles.sheet, { backgroundColor: colors.panel, borderTopColor: colors.accent, paddingBottom: 20 + insets.bottom }]}
          >
            <View style={styles.head}>
              {glyph && (
                <View style={[styles.glyph, { backgroundColor: colors.bg, borderColor: colors.accent }]}>
                  <GlyphImage id={glyph} size={32} />
                </View>
              )}
              <View style={styles.titles}>
                <Txt display size={24} lh={1.2} color={colors.text} accessibilityRole="header">
                  {title}
                </Txt>
                <Txt size={15} weight={700} lh={1.35} color={colors.text}>
                  {line}
                </Txt>
              </View>
              <Pressable onPress={onClose} disabled={busy} accessibilityRole="button" accessibilityLabel={a11y.close} testID="resume-close" style={styles.close}>
                <Icon name="close" size={20} color={colors.text} strokeWidth={2.4} />
              </Pressable>
            </View>
            <ChoiceButton
              label={home.resume}
              variant="primary"
              height={52}
              icon="play"
              iconFilled
              disabled={busy}
              accessibilityLabel={resumeLabel}
              testID="resume-run"
              onPress={onResume}
              style={styles.resume}
            />
            <ChoiceButton label={home.startFresh} variant="outline" disabled={busy} accessibilityLabel={freshLabel} testID="start-fresh" onPress={onStartFresh} />
            <Txt size={12} lh={1.35} color={colors.muted} align="center">
              {note}
            </Txt>
          </View>
        </View>
      </ThemeProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.62)' },
  sheet: {
    width: '100%',
    maxWidth: MAX_WIDTH,
    paddingTop: 18,
    paddingHorizontal: 16,
    gap: 10,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1.5,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  glyph: { width: 48, height: 48, borderRadius: 24, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  titles: { flex: 1, paddingTop: 2 },
  close: { width: 44, height: 44, marginTop: -8, marginRight: -8, alignItems: 'center', justifyContent: 'center' },
  resume: { marginTop: 4 },
});
