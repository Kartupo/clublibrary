import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { colors } from '../../theme';

// Every screen in this folder needs a logged-in user: the root layout guards the whole
// group (FR-35), so a new screen added here is protected without extra code. Screens
// that open over the tabs (club page, event detail, post, ...) go next to (tabs).
//
// Every screen here starts with the teal header (components/TabHeader, ScreenHeader), so the
// status bar is light for the whole group; the log-in screens outside it keep their own.
export default function AppLayout() {
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
    </>
  );
}
