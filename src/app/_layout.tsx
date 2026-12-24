import { Mukta_400Regular, Mukta_600SemiBold, Mukta_700Bold, Mukta_800ExtraBold } from '@expo-google-fonts/mukta';
import { YatraOne_400Regular } from '@expo-google-fonts/yatra-one';
import { useFonts } from 'expo-font';
import { usePathname } from 'expo-router';
import { Stack } from 'expo-router/js-stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { TransitionLayers, transitionStackOptions, ViewTransition } from '@/components/transition';
import { FONTS } from '@/components/Txt';
import { WebAnalytics } from '@/components/WebAnalytics';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { COLD_VIEW, leaveColdStart } from '@/lib/coldStart';
import { moveStore, transitionFor } from '@/lib/transition';
import { backdropForPath } from '@/themes/themes';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [loaded, error] = useFonts({
    [FONTS[400]]: Mukta_400Regular,
    [FONTS[600]]: Mukta_600SemiBold,
    [FONTS[700]]: Mukta_700Bold,
    [FONTS[800]]: Mukta_800ExtraBold,
    [FONTS.display]: YatraOne_400Regular,
  });
  const ready = loaded || !!error;
  // Frames this layout paints itself take the colour of the theme in the URL, so a themed screen never flashes Filmy.
  const backdrop = backdropForPath(usePathname());
  const reduced = useReduceMotion();

  useEffect(() => {
    if (!ready) return;
    SplashScreen.hideAsync().catch(() => undefined);
    // Gone by the time the first screen's background is in.
    leaveColdStart(transitionFor(undefined, reduced).betweenThemes.swapMs);
  }, [ready, reduced]);

  return (
    // The first screen moves in from the cold start (#113). `apart`: a link's theme swaps from Filmy in one frame.
    <ViewTransition view={ready ? 'app' : COLD_VIEW} color={backdrop} apart>
      {ready ? (
        <SafeAreaProvider>
          <StatusBar style="light" />
          <View style={{ flex: 1, backgroundColor: backdrop }}>
            {/* The JS stack keeps both screens of a move mounted; `Screen` draws the move (#257). */}
            <Stack screenOptions={transitionStackOptions(reduced)} screenListeners={{ transitionEnd: moveStore.settle }}>
              {/* Going home is always a move back, even where there is no home to pop to. */}
              <Stack.Screen name="index" options={{ animationTypeForReplace: 'pop' }} />
            </Stack>
          </View>
          <WebAnalytics />
        </SafeAreaProvider>
      ) : (
        <TransitionLayers color={backdrop} testID="cold-start" />
      )}
    </ViewTransition>
  );
}
