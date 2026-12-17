import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { SessionProvider, useSession } from '../context/SessionContext';
import { colors } from '../theme';

// Keep the splash screen up until the saved session has been read, so the app opens
// straight on the right screen instead of flashing a loading screen first
SplashScreen.preventAutoHideAsync().catch(() => {
  // Already hidden, e.g. after a fast refresh in development
});

// A screen that fails to draw shows "Something went wrong" with a retry button
// instead of closing the app
export { ErrorBoundary } from 'expo-router';

export default function RootLayout() {
  return (
    <SessionProvider>
      {/* Dark status bar text for the light screens (docs/design/StyleGuide.md). It comes first,
          so a screen with a dark background (log in) can override it with its own StatusBar. */}
      <StatusBar style="dark" />
      <RootNavigator />
    </SessionProvider>
  );
}

// Logged-out users can open only the log in, sign up, e-mail check and password reset
// screens; everything in (app) needs a logged-in user (FR-35). When the session starts or
// ends, the guards swap the screens and drop the old ones from the history, so Back
// cannot return to them.
function RootNavigator() {
  const { user, isRestoring } = useSession();

  useEffect(() => {
    if (!isRestoring) SplashScreen.hide();
  }, [isRestoring]);

  if (isRestoring) {
    return (
      <View style={styles.loading} accessible accessibilityLabel="Loading" accessibilityState={{ busy: true }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const signedIn = user !== null;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Protected guard={signedIn} redirectTo="login">
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" />
        <Stack.Screen name="signup" />
        <Stack.Screen name="verify-email" />
        <Stack.Screen name="forgot-password" />
        <Stack.Screen name="reset-password" />
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
});
