import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg from 'react-native-svg';

import type { Border } from '@/themes/types';

interface SceneBoxProps {
  /** Height the art is drawn at (200 for game and win, 220 for flop). */
  artHeight: 200 | 220;
  bg: string;
  border?: Border;
  label: string;
  children: ReactNode;
  /** Art that never moves, drawn on its own `Svg` behind `children`, so it isn't redrawn with them. */
  backdrop?: ReactNode;
  /** Art that moves on its own, on a third `Svg` between `backdrop` and `children`. */
  sky?: ReactNode;
  /** Absolutely positioned things on top of the art (lives sign, stamps). */
  overlay?: ReactNode;
  /** The art is never drawn shorter than this many px, so a shorter box loses its bottom, not its top. */
  keepHeight?: number;
  /** A box too short for the whole art shrinks the art and overlay together, instead of cropping the top. */
  fit?: boolean;
  /** How far, at full size, a shrunk box raises the overlay: a tilted bottom stamp's corner then stays inside. */
  shortLift?: number;
  style?: ViewStyle;
  testID?: string;
}

/**
 * A scene: art drawn at 366 x artHeight, scaled to the box width and cropped
 * from the top when the box is shorter (SVG "xMidYMax slice"). With `fit`, a short
 * box gets narrower instead, so the whole picture stays in view.
 */
export function SceneBox({ artHeight, bg, border, label, children, backdrop, sky, overlay, keepHeight, fit, shortLift = 0, style, testID }: SceneBoxProps) {
  // The room the screen leaves for the scene, measured only when the scene has to fit in it.
  const [room, setRoom] = useState<{ width: number; height: number } | null>(null);
  const short = fit && room ? shortFit(room, artHeight, border?.width ?? 0) : null;
  const crop = { width: '100%', height: '100%', viewBox: `0 0 366 ${artHeight}`, preserveAspectRatio: 'xMidYMax slice' } as const;
  const picture = (
    <Svg {...crop} accessibilityRole="image" accessibilityLabel={label}>
      {children}
    </Svg>
  );
  const behind = (art: ReactNode, id: string) =>
    art ? (
      <View style={StyleSheet.absoluteFill} aria-hidden testID={id}>
        <Svg {...crop}>{art}</Svg>
      </View>
    ) : null;
  const art =
    backdrop || sky ? (
      <>
        {behind(backdrop, 'scene-backdrop')}
        {behind(sky, 'scene-sky')}
        <View style={StyleSheet.absoluteFill}>{picture}</View>
      </>
    ) : (
      picture
    );
  const box = (
    <View
      testID={fit && testID ? `${testID}-box` : testID}
      style={[
        styles.box,
        { backgroundColor: bg, maxHeight: artHeight },
        border && { borderWidth: border.width, borderColor: border.color, borderStyle: border.style ?? 'solid' },
        !fit && style,
        short && { alignSelf: 'center', width: short.width },
      ]}
    >
      {keepHeight === undefined ? (
        art
      ) : (
        // Taller than its box when the box is short: `top` wins over `bottom`, and the box clips the rest.
        <View style={[StyleSheet.absoluteFill, { minHeight: keepHeight }]}>{art}</View>
      )}
      {fit ? (
        // Always there, so a stamp isn't mounted again (replaying its entrance) once the box is measured.
        <View
          testID={testID && `${testID}-overlay`}
          pointerEvents="none"
          style={
            short
              ? [styles.scaled, short.overlay, { top: -shortLift * short.scale, transform: [{ scale: short.scale }] }]
              : StyleSheet.absoluteFill
          }
        >
          {overlay}
        </View>
      ) : (
        overlay
      )}
    </View>
  );
  if (!fit) return box;
  return (
    <View testID={testID} style={[styles.room, { maxHeight: artHeight }, style]} onLayout={(e) => setRoom(e.nativeEvent.layout)}>
      {box}
    </View>
  );
}

/**
 * For a box too short to show all the art: the full-height picture scaled down by
 * `scale`, as the box's outer width and the size the overlay is laid out at before
 * scaling. Null when the box is tall enough, so it draws as it always did.
 */
function shortFit(room: { width: number; height: number }, artHeight: number, borderWidth: number) {
  const width = room.width - 2 * borderWidth;
  const height = room.height - 2 * borderWidth;
  const full = Math.min((width * artHeight) / 366, artHeight - 2 * borderWidth);
  // Half a pixel of slack for layout rounding.
  if (width <= 0 || height <= 0 || height >= full - 0.5) return null;
  const scale = height / full;
  return { scale, width: width * scale + 2 * borderWidth, overlay: { width, height: full } };
}

const styles = StyleSheet.create({
  // A basis of 0 px, not `flex: 1`'s 0%: in a page that scrolls, web would size the scene to its full art.
  room: { flex: 1, flexBasis: 0 },
  box: { flex: 1, flexBasis: 0, borderRadius: 14, overflow: 'hidden' },
  scaled: { position: 'absolute', left: 0, transformOrigin: 'top left' },
});
