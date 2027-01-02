import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewInstance, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Theme } from '@/themes/types';

import { BrowserColor } from './BrowserColor';
import { ThemeProvider } from './ThemeContext';
import { TransitionLayers } from './transition';

/** Widest the layout gets (web on desktop shows a phone-width column). */
export const MAX_WIDTH = 430;

/** Below this height the layout tightens its gaps so everything still fits. */
export const COMPACT_HEIGHT = 780;

/** The page's bottom padding, and so how far content can run over before it cuts anything. */
const PAD_BOTTOM = 20;

export function useScreenSize() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const w = Math.min(width, MAX_WIDTH);
  const h = height - insets.top - insets.bottom;
  return { width: w, height: h, contentWidth: w - 24, compact: h < COMPACT_HEIGHT };
}

interface ScreenProps {
  theme: Theme;
  children: ReactNode;
  /** Gap between blocks (mockups: 12 on game and flop, 8 on win). */
  gap?: number;
  /** The page scrolls when it would otherwise cut something off, so every button can be reached (#275). */
  scroll?: boolean;
  testID?: string;
}

/**
 * Full-height themed column: safe areas, 14/12/20 padding as in the mockups,
 * and a phone-width cap on wide screens.
 */
export function Screen({ theme, children, gap = 12, scroll = false, testID }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const padding = { paddingTop: insets.top + 14, paddingBottom: insets.bottom + PAD_BOTTOM, gap };
  return (
    <ThemeProvider value={theme}>
      <BrowserColor color={theme.colors.bg} transition={theme.transition} />
      <TransitionLayers color={theme.colors.bg} transition={theme.transition} testID={testID} contentStyle={styles.outer}>
        {scroll ? (
          <ScrollColumn testID={testID && `${testID}-scroll`} contentStyle={[styles.column, styles.scrollColumn, padding]}>
            {children}
          </ScrollColumn>
        ) : (
          <View style={[styles.column, styles.fixedColumn, padding]}>{children}</View>
        )}
      </TransitionLayers>
    </ThemeProvider>
  );
}

/** The column in a scroller that is still whenever only bottom padding would be out of view. */
function ScrollColumn({ children, contentStyle, testID }: { children: ReactNode; contentStyle: StyleProp<ViewStyle>; testID?: string }) {
  const ref = useRef<ScrollViewInstance>(null);
  const [view, setView] = useState<number | null>(null);
  const [content, setContent] = useState<number | null>(null);
  // Able to scroll until both are measured.
  const scrolls = view === null || content === null || content - view > PAD_BOTTOM;

  // A page that stops scrolling (a resized window) must not stay part of the way down.
  useEffect(() => {
    if (!scrolls) ref.current?.scrollTo({ y: 0, animated: false });
  }, [scrolls]);

  return (
    <ScrollView
      ref={ref}
      testID={testID}
      style={[styles.scroller, !scrolls && styles.still]}
      contentContainerStyle={contentStyle}
      // Web stays "enabled": react-native-web's off also sets `touch-action: none`, so a zoomed page couldn't be panned.
      scrollEnabled={Platform.OS === 'web' || scrolls}
      alwaysBounceVertical={false}
      onLayout={(e) => setView(e.nativeEvent.layout.height)}
      onContentSizeChange={(_, height) => setContent(height)}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  outer: { alignItems: 'center' },
  column: { width: '100%', maxWidth: MAX_WIDTH, paddingHorizontal: 12, overflow: 'hidden' },
  fixedColumn: { flex: 1 },
  scrollColumn: { flexGrow: 1, alignSelf: 'center' },
  scroller: { width: '100%' },
  // Native is stopped by `scrollEnabled`.
  still: Platform.OS === 'web' ? ({ overflowY: 'hidden' } as ViewStyle) : {},
});
