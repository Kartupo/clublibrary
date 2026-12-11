import { Redirect, router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { isUniversityEmail } from '../api/auth';
import VerifyEmailScreen from '../screens/VerifyEmailScreen';

// M-02 Verify e-mail, opened with the address the link was sent to (?email=...).
// ?sent=0 means no e-mail was sent just now: the user was refused at log in (FR-12).
export default function VerifyEmailRoute() {
  const params = useLocalSearchParams<{ email?: string; sent?: string }>();
  const email = typeof params.email === 'string' ? params.email : '';
  // The screen is a dark scene: light status bar text while it is shown.
  const focused = useIsFocused();

  // Without a university address there is nothing to show or resend, e.g. when opened from a
  // stale link; a link from outside the app must not put its own text on the screen either
  if (!isUniversityEmail(email)) return <Redirect href="/login" />;

  return (
    <>
      {focused ? <StatusBar style="light" /> : null}
      <VerifyEmailScreen
        email={email}
        emailSent={params.sent !== '0'}
        onGoToLogin={() => router.dismissTo('/login')}
        onChangeEmail={() => router.replace('/signup')}
      />
    </>
  );
}
