import { useContext } from 'react';
import { SafeAreaInsetsContext, type EdgeInsets } from 'react-native-safe-area-context';

const NO_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

// The safe area of the screen (notch, status bar, home indicator). Unlike
// useSafeAreaInsets it does not throw outside a SafeAreaProvider (e.g. a screen
// rendered on its own in a test); it reports no insets there instead.
export function useSafeInsets(): EdgeInsets {
  return useContext(SafeAreaInsetsContext) ?? NO_INSETS;
}
