import { Image } from 'react-native';

/**
 * The Desi Hangman app icon as a small rounded-square mark. Decorative: the game name is always in the
 * text next to it, so it is hidden from screen readers. Brand colours, not the category theme.
 */
export function BrandMark({ size = 56 }: { size?: number }) {
  return (
    <Image
      source={require('../../assets/images/brand-mark.png')}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      testID="brand-mark"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.22) }}
    />
  );
}
