import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import SignUpScreen from '../screens/SignUpScreen';

// M-01 Sign up
export default function SignUpRoute() {
  // The screen is a dark scene: light status bar text while it is shown.
  const focused = useIsFocused();

  return (
    <>
      {focused ? <StatusBar style="light" /> : null}
      <SignUpScreen
        // Replace, so Back on the next screen returns to log in, not to the filled-in form
        onRegistered={(email) => router.replace({ pathname: '/verify-email', params: { email } })}
        onGoToLogin={() => router.dismissTo('/login')}
      />
    </>
  );
}
