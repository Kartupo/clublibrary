import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import ForgotPasswordScreen from '../screens/ForgotPasswordScreen';

// M-04 Forgot password
export default function ForgotPasswordRoute() {
  // The screen is a dark scene: light status bar text while it is shown.
  const focused = useIsFocused();

  return (
    <>
      {focused ? <StatusBar style="light" /> : null}
      <ForgotPasswordScreen
        onHaveToken={() => router.push('/reset-password')}
        onBack={() => router.dismissTo('/login')}
      />
    </>
  );
}
