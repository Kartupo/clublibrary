import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type TextInputInstance,
} from 'react-native';

import { errorMessage } from '../api/client';
import { passwordProblem, resetPassword } from '../api/auth';
import AuthCard from '../components/AuthCard';
import { Logo } from '../components/Logo';
import { Button, TextField, TextLink } from '../components/ui';
import WelcomeScene from '../components/WelcomeScene';
import { useAnnouncement } from '../hooks/useAnnouncement';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { fontSize, fontWeight, scene, spacing } from '../theme';

type Props = {
  // The code from the reset link (/reset-password?token=...); empty when the user types it
  initialToken?: string;
  onDone: () => void;
  onRequestNew: () => void;
};

type Errors = Partial<Record<'token' | 'password' | 'confirm', string>>;

// M-05 Reset password (FR-18, FR-19), drawn like the web's reset-password page
// (frontend/app/reset-password): a frosted glass card on the moving welcome scene.
export default function ResetPasswordScreen({ initialToken = '', onDone, onRequestNew }: Props) {
  const insets = useSafeInsets();
  const passwordInput = useRef<TextInputInstance>(null);
  const confirmInput = useRef<TextInputInstance>(null);
  // With a code from the link the code field is not shown
  const fromLink = initialToken.trim() !== '';
  const [token, setToken] = useState(fromLink ? initialToken.trim() : '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const [doneMessage, setDoneMessage] = useState('');
  const [loading, setLoading] = useState(false);
  useAnnouncement(formError || doneMessage);

  // Same password rules as sign up (FR-05), new password entered twice (FR-18)
  function validate(): Errors {
    const next: Errors = {};
    if (!token.trim()) next.token = 'Paste the reset code from the e-mail';
    const problem = passwordProblem(password);
    if (problem) next.password = problem;
    if (confirm !== password) next.confirm = 'Passwords do not match';
    return next;
  }

  async function handleSubmit() {
    // The keyboard's "go" key can fire again while the first request is on its way
    if (loading) return;
    const next = validate();
    setErrors(next);
    setFormError('');
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    try {
      const res = await resetPassword({ token: token.trim(), password });
      setDoneMessage(res.message || 'Your password has been updated.');
    } catch (err) {
      // FR-19: an invalid, old (30 min) or already used code is rejected
      setFormError(errorMessage(err, 'Could not update the password. Try again.'));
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
                Choose a new password
              </Text>

              {doneMessage ? (
                <>
                  <Text style={styles.doneMessage} accessibilityLiveRegion="polite">
                    {doneMessage}
                  </Text>
                  <Button title="Log in" variant="sand" onPress={onDone} />
                </>
              ) : (
                <>
                  <Text style={styles.subtitle}>
                    {fromLink
                      ? 'Enter your new password twice.'
                      : 'Paste the code from your reset e-mail. It is valid for 30 minutes.'}
                  </Text>

                  {/* The code field is only shown when the screen was opened without a link */}
                  {fromLink ? null : (
                    <TextField
                      variant="glass"
                      label="Reset code"
                      value={token}
                      onChangeText={setToken}
                      error={errors.token}
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="one-time-code"
                      textContentType="oneTimeCode"
                      returnKeyType="next"
                      submitBehavior="submit"
                      onSubmitEditing={() => passwordInput.current?.focus()}
                    />
                  )}
                  <TextField
                    ref={passwordInput}
                    variant="glass"
                    label="New password"
                    value={password}
                    onChangeText={setPassword}
                    error={errors.password}
                    hint="At least 8 characters"
                    secureTextEntry
                    autoComplete="new-password"
                    textContentType="newPassword"
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => confirmInput.current?.focus()}
                  />
                  <TextField
                    ref={confirmInput}
                    variant="glass"
                    label="Confirm new password"
                    value={confirm}
                    onChangeText={setConfirm}
                    error={errors.confirm}
                    secureTextEntry
                    autoComplete="new-password"
                    textContentType="newPassword"
                    returnKeyType="go"
                    onSubmitEditing={handleSubmit}
                  />

                  {formError ? (
                    <Text style={styles.formError} role="alert" accessibilityLiveRegion="polite">
                      {formError}
                    </Text>
                  ) : null}

                  <Button title="Update password" variant="sand" onPress={handleSubmit} loading={loading} />

                  <View style={styles.links}>
                    <TextLink tone="light" title="Request a new link" onPress={onRequestNew} />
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
  title: { fontSize: fontSize.headline, fontWeight: fontWeight.heavy, letterSpacing: -0.4, color: scene.text },
  subtitle: { fontSize: fontSize.subtitle, color: scene.textMuted, marginTop: 4, marginBottom: 20, ...textShadow },
  formError: { color: scene.error, fontSize: fontSize.label, marginBottom: 12, ...textShadow },
  doneMessage: {
    color: scene.success,
    fontSize: fontSize.body,
    lineHeight: 22,
    marginTop: 8,
    marginBottom: 20,
    ...textShadow,
  },
  // Each link is 48 px tall to touch, so the links need no gap between them
  links: { alignItems: 'flex-start', marginTop: spacing.xs },
});
