/**
 * The cards on the mode-select home (#170): a Classic category card and the Adventure card. They only
 * draw what they are given; `lib/homeView` decides the text and `app/index.tsx` decides what a tap does.
 * Designs: design/screens/Modes-Home*.png.
 */
import { Pressable, StyleSheet, View } from 'react-native';

import { adventure as adventureCopy, home } from '@/copy/strings';
import type { CardView } from '@/lib/homeView';
import { GlyphImage } from '@/themes/glyphs';
import { Icon } from '@/themes/icons';
import { THEMES } from '@/themes/themes';
import type { ThemeId } from '@/game/types';

import { useTheme } from './ThemeContext';
import { Txt } from './Txt';

/** The Adventure card's decorative strip, in the order the mockups draw it. */
const STRIP: ThemeId[] = ['safar', 'filmy', 'cricket', 'tyohar', 'khana'];

interface ClassicCardProps {
  id: ThemeId;
  view: CardView;
  compact: boolean;
  disabled: boolean;
  onPress: () => void;
}

/** One Classic category: icon, name and one state line (a saved run, the best, or "Not played yet"). */
export function ClassicCard({ id, view, compact, disabled, onPress }: ClassicCardProps) {
  const t = THEMES[id];
  const c = t.colors;
  return (
    <Pressable
      testID={`category-${id}`}
      accessibilityRole="button"
      accessibilityLabel={view.label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.classic,
        compact && styles.classicCompact,
        { backgroundColor: c.panel, borderColor: view.saved ? c.accent : c.border, borderWidth: view.saved ? 1.5 : 1, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <View style={[styles.glyph, { backgroundColor: c.bg, borderColor: c.accent }]}>
        <GlyphImage id={id} size={30} />
      </View>
      <View style={styles.classicText}>
        <Txt size={17} weight={800} lh={1.2} color={c.text}>
          {t.copy.name}
        </Txt>
        {view.run && (
          <View style={styles.state}>
            <Icon name="play" size={11} color={c.accent} strokeWidth={1.5} filled />
            <Txt size={12} weight={800} lh={1.3} color={c.text}>
              {view.run.stored ? home.runSaved : home.runNotSaved}
            </Txt>
          </View>
        )}
        <Txt size={11.5} weight={700} lh={1.3} color={view.run ? c.muted : c.accent}>
          {view.run ? view.run.text : view.best}
        </Txt>
      </View>
    </Pressable>
  );
}

interface AdventureCardProps {
  view: CardView;
  /** NEW, RUN SAVED or NOT SAVED, or none. */
  chip: string | null;
  compact: boolean;
  disabled: boolean;
  onPress: () => void;
}

/** The Adventure card: name, chip, best Level, the blurb, a decorative category strip, and the saved run. */
export function AdventureCard({ view, chip, compact, disabled, onPress }: AdventureCardProps) {
  const { colors: c } = useTheme();
  // A saved run with no hits yet has no best to show.
  const status = view.saved && view.best === home.noBest ? null : view.best;
  return (
    <Pressable
      testID="category-adventure"
      accessibilityRole="button"
      accessibilityLabel={view.label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.adventure,
        compact && styles.adventureCompact,
        { backgroundColor: c.panel, borderColor: view.saved ? c.accent : c.border, borderWidth: view.saved ? 1.5 : 1, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <View style={styles.adventureTop}>
        <Txt display size={24} lh={1.15} color={c.text}>
          {adventureCopy.name}
        </Txt>
        {chip && (
          <View style={[styles.chip, { backgroundColor: c.chip.bg }]}>
            <Txt size={10.5} weight={800} em={0.08} lh={1.3} color={c.chip.text}>
              {chip}
            </Txt>
          </View>
        )}
        {status && (
          <Txt size={12} weight={700} lh={1.3} color={c.accent} align="right" style={styles.status}>
            {status}
          </Txt>
        )}
      </View>
      <Txt size={14} lh={1.3} color={c.muted}>
        {adventureCopy.blurb}
      </Txt>
      <View testID="adventure-strip" style={styles.strip} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        {STRIP.flatMap((id, i) => [
          ...(i > 0
            ? [
                <View key={`${id}-arrow`} style={styles.arrow}>
                  <Icon name="back" size={14} color={c.muted} strokeWidth={2.6} />
                </View>,
              ]
            : []),
          <View key={id} style={[styles.tile, compact && styles.tileCompact, { backgroundColor: THEMES[id].colors.panel, borderColor: THEMES[id].colors.accent }]}>
            <GlyphImage id={id} size={30} />
          </View>,
        ])}
      </View>
      {view.run && (
        <Txt size={14} weight={700} lh={1.3} color={c.text}>
          {view.run.text}
        </Txt>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  classic: { width: '48.9%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, minHeight: 74 },
  classicCompact: { paddingVertical: 8, minHeight: 60 },
  glyph: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  classicText: { flex: 1, minWidth: 0 },
  state: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  adventure: { width: '100%', gap: 8, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14 },
  adventureCompact: { gap: 6, paddingVertical: 10 },
  adventureTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: 8 },
  status: { flex: 1 },
  // Tiles keep their size; the arrows between them take the leftover width, as in the mockups.
  strip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { transform: [{ scaleX: -1 }] },
  tile: { width: 54, height: 40, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  tileCompact: { height: 34 },
});
