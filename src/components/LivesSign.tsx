import { StyleSheet, View, type ViewStyle } from 'react-native';

import { ui } from '@/copy/strings';
import type { LifeMark } from '@/game/difficulty';
import type { LivesStyle, MarkStyle } from '@/themes/types';

import { useTheme } from './ThemeContext';
import { Txt } from './Txt';

interface LivesSignProps {
  marks: LifeMark[];
  left: number;
  /** Boxed sign (in or above the scene) or bare row (flop screen). */
  boxed?: boolean;
  /** The last-life look of the boxed sign: a thicker border and "X LEFT" in a filled tag (#116). */
  lastLife?: boolean;
  /** A still glow around the last-life sign, standing in for the web pulse under reduce motion. */
  halo?: boolean;
}

function Letter({ ch, mark, style }: { ch: string; mark: LifeMark; style: Extract<LivesStyle, { kind: 'letters' }> }) {
  const color = mark === 'live' ? style.live : mark === 'used' ? style.used : style.locked;
  return (
    <View testID="life-mark">
      <Txt display size={style.fontSize} lh={1.4} color={color}>
        {ch}
      </Txt>
      {mark === 'used' && <View style={[styles.strike, { backgroundColor: style.strike }]} />}
    </View>
  );
}

function markStyle(s: MarkStyle): ViewStyle {
  return {
    backgroundColor: s.fill ?? 'transparent',
    borderWidth: s.border ? (s.borderWidth ?? 1) : 0,
    borderColor: s.border,
    borderStyle: s.dashed ? 'dashed' : 'solid',
    transform: s.rotate ? [{ rotate: `${s.rotate}deg` }] : undefined,
  };
}

/**
 * The lives sign: one mark per entry in `marks` (nine, or seven for a run; pre-locked ones faint) and "X LEFT".
 * Its look comes from the theme's `lives` config.
 */
export function LivesSign({ marks, left, boxed = true, lastLife = false, halo = false }: LivesSignProps) {
  const theme = useTheme();
  const { colors, lives, copy } = theme;
  const a11y = `${ui.livesLeft(left)}${marks.some((m) => m === 'locked') ? `, ${marks.filter((m) => m === 'locked').length} locked` : ''}`;

  let body: React.ReactNode;
  if (lives.kind === 'letters') {
    // A run's seven marks spell the run word (PICTURE); the nine-mark challenge sign spells the long one.
    const groups = marks.length === lives.runGroups.join('').length ? lives.runGroups : lives.groups;
    // Index of each group's first mark, e.g. DESI starts at 0 and MASTI at 4.
    const starts = groups.map((_, gi) => groups.slice(0, gi).join('').length);
    body = (
      <View style={[styles.row, { gap: groups.length > 1 ? 8 : 4 }]}>
        {groups.map((g, gi) => (
          <View key={g} style={[styles.row, { gap: groups.length > 1 ? 2 : 4 }]}>
            {g.split('').map((ch, ci) => (
              <Letter key={ci} ch={ch} mark={marks[starts[gi] + ci] ?? 'live'} style={lives} />
            ))}
          </View>
        ))}
      </View>
    );
  } else {
    body = (
      <View style={[styles.row, { gap: lives.gap }]}>
        {copy.livesLabel && (
          <Txt size={11} weight={800} em={0.08} color={colors.accent} lh={1.2} style={{ marginRight: 4 - lives.gap / 2 }}>
            {copy.livesLabel}
          </Txt>
        )}
        {marks.map((m, i) => (
          <View
            key={i}
            testID="life-mark"
            style={[
              { width: lives.width, height: lives.height, borderRadius: lives.radius },
              markStyle(m === 'live' ? lives.live : m === 'used' ? lives.used : lives.locked),
            ]}
          />
        ))}
      </View>
    );
  }

  const letters = lives.kind === 'letters';
  const last = boxed && lastLife;
  const gap = { marginLeft: letters && lives.groups.length > 1 ? 8 : 6 };
  const count = (color: string, lh: number) => (
    <Txt size={11} weight={800} em={0.06} color={color} lh={lh} style={last ? undefined : gap}>
      {ui.livesLeft(left)}
    </Txt>
  );

  return (
    <View
      accessible
      accessibilityLabel={a11y}
      testID={last ? 'lives-sign-last' : 'lives-sign'}
      style={[
        styles.row,
        boxed && styles.box,
        boxed && {
          backgroundColor: colors.bg,
          borderColor: colors.accent,
          paddingVertical: letters ? 2 : 5,
        },
        // One less padding for the one more border, so the sign keeps its size.
        last && { ...styles.boxLast, borderColor: colors.lastLife.bg, paddingVertical: letters ? 1 : 4 },
        last && halo && { boxShadow: `0 0 0 4px ${colors.lastLife.halo}` },
      ]}
    >
      {body}
      {last ? (
        <View style={[styles.tag, gap, !letters && styles.tagTight, { backgroundColor: colors.lastLife.bg }]} testID="last-life-tag">
          {count(colors.lastLife.text, 1.6)}
        </View>
      ) : (
        count(colors.text, 1.2)
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  box: { borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 10, alignSelf: 'center' },
  boxLast: { borderWidth: 2.5, paddingHorizontal: 9 },
  tag: { borderRadius: 6, paddingHorizontal: 7 },
  // A marks sign is shorter than the tag, so the tag takes no extra height there.
  tagTight: { marginVertical: -3 },
  strike: { position: 'absolute', left: -1, right: -1, top: '52%', height: 2, borderRadius: 1 },
});
