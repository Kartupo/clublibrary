import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '../api/client';
import { resendVerification } from '../api/auth';
import AuthCard from '../components/AuthCard';
import { Logo } from '../components/Logo';
import { Button, TextLink } from '../components/ui';
import WelcomeScene from '../components/WelcomeScene';
import { useAnnouncement } from '../hooks/useAnnouncement';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { fontSize, fontWeight, scene, spacing } from '../theme';

const RESEND_COOLDOWN_SECONDS = 30; // FR-11

type Props = {
  email: string;
  // false when the user comes from a log in that was refused (FR-12): no e-mail was sent
  // just now, so the text does not claim one and the resend button is ready at once
  emailSent?: boolean;
  onGoToLogin: () => void;
  onChangeEmail: () => void;
};

// M-02 Verify e-mail (FR-07, FR-09 to FR-12), drawn like the web's check-your-e-mail page
// (frontend/app/verify-email): a frosted glass card on the moving welcome scene.
export default function VerifyEmailScreen({ email, emailSent = true, onGoToLogin, onChangeEmail }: Props) {
  const insets = useSafeInsets();
  const [sent, setSent] = useState(emailSent);
  const [cooldown, setCooldown] = useState(emailSent ? RESEND_COOLDOWN_SECONDS : 0);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useAnnouncement(error || message);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function handleResend() {
    if (loading) return;
    setLoading(true);
    setMessage('');
    setError('');
    try {
      const res = await resendVerification(email);
      setMessage(res.message);
      setSent(true);
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      // e.g. "try again later" from the server (FR-11)
      setError(errorMessage(err, 'Could not send the e-mail. Try again.'));
    } finally {
      setLoading(false);
    }
  }

  const resendTitle = sent ? 'Resend e-mail' : 'Send verification e-mail';

  return (
    <View style={styles.screen}>
      <WelcomeScene />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.md },
        ]}
      >
        <Logo size={30} tone="dark" />

        <View style={styles.middle}>
          <AuthCard>
            <Text style={styles.title} accessibilityRole="header">
              {sent ? 'Check your e-mail' : 'Verify your e-mail'}
            </Text>
            {sent ? (
              <Text style={styles.body}>
                We sent a verification link to <Text style={styles.email}>{email}</Text>. Open it to activate your
                account. The link is valid for 24 hours.
              </Text>
            ) : (
              <Text style={styles.body}>
                <Text style={styles.email}>{email}</Text> is not verified yet. Open the link in the e-mail we sent
                when you signed up, or ask for a new one below. A link is valid for 24 hours.
              </Text>
            )}

            {message ? (
              <Text style={styles.success} accessibilityLiveRegion="polite">
                {message}
              </Text>
            ) : null}
            {error ? (
              <Text style={styles.error} role="alert" accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}

            <Button
              title={cooldown > 0 ? `${resendTitle} (${cooldown}s)` : resendTitle}
              variant="sand"
              onPress={handleResend}
              loading={loading}
              disabled={cooldown > 0}
            />

            <View style={styles.links}>
              <TextLink tone="light" title="I have verified, log in" onPress={onGoToLogin} />
              <TextLink tone="light" title="Use a different e-mail" onPress={onChangeEmail} />
            </View>
          </AuthCard>
        </View>
      </ScrollView>
    </View>
  );
}

// Light-on-glass text, like the web's .auth-card
const textShadow = {
  textShadowColor: 'rgba(0, 0, 0, 0.35)',
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 3,
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: scene.background },
  content: { flexGrow: 1, paddingHorizontal: spacing.md },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.lg },
  title: { fontSize: fontSize.headline, fontWeight: fontWeight.heavy, letterSpacing: -0.4, color: scene.text, marginBottom: 8 },
  body: { fontSize: fontSize.subtitle, lineHeight: 22, color: scene.textMuted, marginBottom: 20, ...textShadow },
  email: { color: scene.text, fontWeight: fontWeight.semibold },
  success: { color: scene.success, fontSize: fontSize.subtitle, lineHeight: 21, marginBottom: 12, ...textShadow },
  error: { color: scene.error, fontSize: fontSize.label, marginBottom: 12, ...textShadow },
  // Each link is 48 px tall to touch, so the links need no gap between them
  links: { alignItems: 'flex-start', marginTop: spacing.xs },
});
