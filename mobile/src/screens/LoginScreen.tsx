import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type TextInputInstance,
} from 'react-native';

import { ApiError, errorMessage } from '../api/client';
import { isUniversityEmail, login, User } from '../api/auth';
import ApiStatus from '../components/ApiStatus';
import AuthCard from '../components/AuthCard';
import { Logo } from '../components/Logo';
import { Button, TextField, TextLink } from '../components/ui';
import WelcomeScene from '../components/WelcomeScene';
import { useAnnouncement } from '../hooks/useAnnouncement';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { fontSize, fontWeight, radii, scene, spacing } from '../theme';

type Props = {
  onLoggedIn: (user: User) => void;
  onUnverified: (email: string) => void;
  onForgotPassword: () => void;
  onGoToSignUp: () => void;
  // Why the user is back here without logging out (e.g. the session ended on another device)
  notice?: string | null;
};

type Errors = Partial<Record<'email' | 'password', string>>;

// M-03 Log in (FR-12 to FR-14), drawn like the web's log in page (frontend/app/login):
// a frosted glass card on the moving welcome scene, with the same messages as the web form.
export default function LoginScreen({ onLoggedIn, onUnverified, onForgotPassword, onGoToSignUp, notice }: Props) {
  const insets = useSafeInsets();
  const passwordInput = useRef<TextInputInstance>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);
  useAnnouncement(formError);

  function validate(): Errors {
    const next: Errors = {};
    // FR-02: only university addresses (the server checks again)
    if (!isUniversityEmail(email)) next.email = 'Use your @itu.edu.tr e-mail address';
    if (!password) next.password = 'Enter your password';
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
      const { user } = await login({ email: email.trim().toLowerCase(), password });
      onLoggedIn(user);
    } catch (err) {
      // FR-12: an unverified account goes to the e-mail check, where it can ask for a new link
      if (err instanceof ApiError && err.status === 403) {
        onUnverified(email.trim().toLowerCase());
      } else {
        // FR-14: the server sends one message for a wrong e-mail or a wrong password
        setFormError(errorMessage(err, 'Could not log in. Try again.'));
      }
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
                Log in
              </Text>
              <Text style={styles.subtitle}>Welcome back to Clublibrary.</Text>
              {notice ? (
                <Text style={styles.notice} accessibilityLiveRegion="polite">
                  {notice}
                </Text>
              ) : null}

              <TextField
                variant="glass"
                label="University e-mail"
                value={email}
                onChangeText={setEmail}
                error={errors.email}
                placeholder="name@itu.edu.tr"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                // Lets password managers fill in a saved log in
                autoComplete="email"
                textContentType="username"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => passwordInput.current?.focus()}
              />
              <TextField
                ref={passwordInput}
                variant="glass"
                label="Password"
                labelAside={<TextLink inline tone="light" title="Forgot password?" onPress={onForgotPassword} />}
                value={password}
                onChangeText={setPassword}
                error={errors.password}
                secureTextEntry
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={handleSubmit}
              />

              {formError ? (
                <Text style={styles.formError} role="alert" accessibilityLiveRegion="polite">
                  {formError}
                </Text>
              ) : null}

              <Button title="Log in" variant="sand" onPress={handleSubmit} loading={loading} />

              <View style={styles.signUpRow}>
                <Text style={styles.signUpText}>No account?</Text>
                <TextLink tone="light" title="Sign up" onPress={onGoToSignUp} />
              </View>
            </AuthCard>
          </View>

          <ApiStatus tone="dark" />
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
  notice: {
    marginTop: -6,
    marginBottom: 16,
    padding: 10,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    color: scene.text,
    fontSize: fontSize.subtitle,
  },
  formError: { color: scene.error, fontSize: fontSize.label, marginBottom: 12, ...textShadow },
  signUpRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.xs },
  signUpText: { fontSize: fontSize.subtitle, color: scene.textMuted, ...textShadow },
});
