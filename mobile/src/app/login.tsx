import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { useSession } from '../context/SessionContext';
import LoginScreen from '../screens/LoginScreen';

// M-03 Log in
export default function LoginRoute() {
  const { signIn, notice } = useSession();
  // The screen is a dark scene: light status bar text while it is shown. The newest
  // StatusBar wins, and removing it gives the root layout's dark one back.
  const focused = useIsFocused();

  return (
    <>
      {focused ? <StatusBar style="light" /> : null}
      <LoginScreen
        notice={notice}
        onLoggedIn={signIn}
        // sent=0: this log in sent no e-mail, so the screen offers to send one at once (FR-12)
        onUnverified={(email) => router.push({ pathname: '/verify-email', params: { email, sent: '0' } })}
        onForgotPassword={() => router.push('/forgot-password')}
        onGoToSignUp={() => router.push('/signup')}
      />
    </>
  );
}
