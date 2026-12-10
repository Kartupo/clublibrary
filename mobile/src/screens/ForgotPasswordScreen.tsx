import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '../api/client';
import { forgotPassword, isUniversityEmail } from '../api/auth';
import AuthCard from '../components/AuthCard';
import { Logo } from '../components/Logo';
import { Button, TextField, TextLink } from '../components/ui';
import WelcomeScene from '../components/WelcomeScene';
import { useAnnouncement } from '../hooks/useAnnouncement';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { scene, spacing } from '../theme';

type Props = {
  onHaveToken: () => void;
  onBack: () => void;
};

// M-04 Forgot password (FR-16, FR-17), drawn like the web's forgot-password page
// (frontend/app/forgot-password): a frosted glass card on the moving welcome scene.
export default function ForgotPasswordScreen({ onHaveToken, onBack }: Props) {
  const insets = useSafeInsets();
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [formError, setFormError] = useState('');
  const [sentMessage, setSentMessage] = useState('');
  const [loading, setLoading] = useState(false);
  useAnnouncement(formError || sentMessage);

  async function handleSubmit() {
    // The keyboard's "send" key can fire again while the first request is on its way
    if (loading) return;
    setFormError('');
    if (!isUniversityEmail(email)) {
      setFieldError('Use your @itu.edu.tr e-mail address');
      return;
    }
    setFieldError('');
    setLoading(true);
    try {
      // FR-16, FR-17: the answer is the same whether or not the address has an account
      const res = await forgotPassword(email.trim().toLowerCase());
      setSentMessage(res.message);
    } catch (err) {
      setFormError(errorMessage(err, 'Could not send reset link. Try again.'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.screen}>
      <WelcomeScene />
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.md },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <Logo size={30} tone="dark" />

          <View style={styles.middle}>
            <AuthCard>
              <Text style={styles.title} accessibilityRole="header">
                Reset password
              </Text>
              <Text style={styles.subtitle}>
                Enter your university e-mail address and we will send you a reset link.
              </Text>

              {sentMessage ? (
                <>
                  <Text style={styles.sentMessage} accessibilityLiveRegion="polite">
                    {sentMessage}
                  </Text>
                  <Text style={styles.sentHint}>
                    The link is valid for 30 minutes. Open it from your e-mail, or paste the code from the e-mail on
                    the next screen.
                  </Text>
                  <Button title="I have a reset code" variant="sand" onPress={onHaveToken} />
                  <View style={styles.links}>
                    <TextLink tone="light" title="Back to log in" onPress={onBack} />
                  </View>
                </>
              ) : (
                <>
                  <TextField
                    variant="glass"
                    label="University e-mail"
                    value={email}
                    onChangeText={setEmail}
                    error={fieldError}
                    placeholder="name@itu.edu.tr"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    autoComplete="email"
                    textContentType="emailAddress"
                    returnKeyType="send"
                    onSubmitEditing={handleSubmit}
                  />

                  {formError ? (
                    <Text style={styles.formError} role="alert" accessibilityLiveRegion="polite">
                      {formError}
                    </Text>
                  ) : null}

                  <Button title="Send reset link" variant="sand" onPress={handleSubmit} loading={loading} />

                  <View style={styles.links}>
                    <TextLink tone="light" title="I have a reset code" onPress={onHaveToken} />
                    <TextLink tone="light" title="Back to log in" onPress={onBack} />
                  </View>
                </>
              )}
            </AuthCard>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: spacing.md },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.lg },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4, color: scene.text },
  subtitle: { fontSize: 15, color: scene.textMuted, marginTop: 4, marginBottom: 20, ...textShadow },
  formError: { color: scene.error, fontSize: 14, marginBottom: 12, ...textShadow },
  sentMessage: { color: scene.success, fontSize: 16, lineHeight: 22, marginBottom: 12, ...textShadow },
  sentHint: { color: scene.textMuted, fontSize: 15, lineHeight: 22, marginBottom: 20, ...textShadow },
  // Each link is 48 px tall to touch, so the links need no gap between them
  links: { alignItems: 'flex-start', marginTop: spacing.xs },
});
