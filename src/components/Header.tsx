import { Pressable, StyleSheet, View } from 'react-native';

import { ui } from '@/copy/strings';
import { Icon } from '@/themes/icons';

import { BrandMark } from './BrandMark';
import { useTheme } from './ThemeContext';
import { Txt } from './Txt';

interface HeaderProps {
  label: string;
  /** What a screen reader says for the label (e.g. "Adventure, Filmy" for "ADVENTURE · FILMY"). */
  labelA11y?: string;
  title: string;
  /** Club badge text, e.g. "50 Cr Club"; null shows an outlined "No club yet". */
  club?: string | null;
  onBack?: () => void;
  backLabel?: string;
  /**
   * A small status chip that takes the place of the category label (compact screens, where the
   * unsaved strip has no room). `a11yLabel` carries the full message.
   */
  status?: { text: string; a11yLabel: string };
  /** Shows the small brand mark in the right slot when there is no club badge (challenge screens). */
  mark?: boolean;
}

/** Back button, category label + title, and the club badge. */
export function Header({ label, labelA11y, title, club, onBack, backLabel = 'Back to categories', status, mark }: HeaderProps) {
  const { colors } = useTheme();
  const hasClub = club !== undefined;
  return (
    <View style={styles.row}>
      <Pressable
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        testID="header-back"
        style={[styles.back, { borderColor: colors.border, backgroundColor: colors.panel }]}
      >
        <Icon name="back" size={20} color={colors.text} strokeWidth={2.4} />
      </Pressable>
      <View style={styles.middle}>
        {status ? (
          <View
            role="status"
            accessible
            accessibilityLabel={status.a11yLabel}
            testID="header-status"
            style={[styles.status, { borderColor: colors.accent }]}
          >
            <Icon name="cloudOff" size={12} color={colors.accent} strokeWidth={2.2} />
            <Txt size={10.5} weight={800} em={0.08} color={colors.accent} lh={1.2}>
              {status.text}
            </Txt>
          </View>
        ) : (
          <Txt size={11} weight={800} em={0.14} color={colors.accent} lh={1.3} accessibilityLabel={labelA11y}>
            {label}
          </Txt>
        )}
        <Txt size={17} weight={700} color={colors.text} lh={1.2} accessibilityRole="header">
          {title}
        </Txt>
      </View>
      {hasClub ? (
        <View
          style={[
            styles.badge,
            club
              ? { backgroundColor: colors.accent, borderColor: colors.accent }
              : { backgroundColor: 'transparent', borderColor: colors.border },
          ]}
        >
          <Icon name="ticket" size={16} color={club ? colors.onAccent : colors.muted} strokeWidth={2.2} />
          <Txt size={club ? 14 : 12} weight={800} color={club ? colors.onAccent : colors.muted} lh={1.2}>
            {club ?? ui.noClub}
          </Txt>
        </View>
      ) : (
        <View style={styles.spacer}>{mark ? <BrandMark size={36} /> : null}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  middle: { alignItems: 'center', flexShrink: 1, paddingHorizontal: 6 },
  badge: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  spacer: { width: 44, alignItems: 'center', justifyContent: 'center' },
  status: {
    height: 18,
    paddingHorizontal: 8,
    marginTop: -1,
    borderRadius: 9,
    borderWidth: 1,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
