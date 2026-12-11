import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import ResetPasswordScreen from '../screens/ResetPasswordScreen';

// M-05 Reset password. A reset link opens it as /reset-password?token=...; without a token
// the user pastes the code from the e-mail.
export default function ResetPasswordRoute() {
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === 'string' ? params.token.trim() : '';
  // The screen is a dark scene: light status bar text while it is shown.
  const focused = useIsFocused();

  return (
    <>
      {focused ? <StatusBar style="light" /> : null}
      <ResetPasswordScreen
        // A new link while the screen is open starts the form again with that link's code
        key={token}
        initialToken={token}
        onDone={() => router.dismissTo('/login')}
        onRequestNew={() => router.dismissTo('/forgot-password')}
      />
    </>
  );
}
