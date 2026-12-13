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
import { isUniversityEmail, passwordProblem, register } from '../api/auth';
import AuthCard from '../components/AuthCard';
import { Logo } from '../components/Logo';
import { Button, TextField, TextLink } from '../components/ui';
import WelcomeScene from '../components/WelcomeScene';
import { useAnnouncement } from '../hooks/useAnnouncement';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { fontSize, fontWeight, scene, spacing } from '../theme';

type Props = {
  onRegistered: (email: string) => void;
  onGoToLogin: () => void;
};

type Errors = Partial<Record<'name' | 'email' | 'password' | 'confirm', string>>;

// M-01 Sign up (FR-01 to FR-07), drawn like the web's sign up page (frontend/app/signup):
// a frosted glass card on the moving welcome scene, matching LoginScreen.
export default function SignUpScreen({ onRegistered, onGoToLogin }: Props) {
  const insets = useSafeInsets();
  const emailInput = useRef<TextInputInstance>(null);
  const passwordInput = useRef<TextInputInstance>(null);
  const confirmInput = useRef<TextInputInstance>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);
  useAnnouncement(formError);

  function validate(): Errors {
    const next: Errors = {};
    if (!name.trim()) next.name = 'Enter your name';
    if (!isUniversityEmail(email)) next.email = 'Use your @itu.edu.tr e-mail address';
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

    const cleanEmail = email.trim().toLowerCase();
    setLoading(true);
    try {
      await register({ name: name.trim(), email: cleanEmail, password });
      onRegistered(cleanEmail);
    } catch (err) {
      setFormError(errorMessage(err, 'Could not create account. Try again.'));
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
                Create account
              </Text>
              <Text style={styles.subtitle}>Sign up with your university e-mail address.</Text>

              <TextField
                variant="glass"
                label="Full name"
                value={name}
                onChangeText={setName}
                error={errors.name}
                autoCapitalize="words"
                autoComplete="name"
                textContentType="name"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => emailInput.current?.focus()}
              />
              <TextField
                ref={emailInput}
                variant="glass"
                label="University e-mail"
                value={email}
                onChangeText={setEmail}
                error={errors.email}
                placeholder="name@itu.edu.tr"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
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
                label="Confirm password"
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

              <Button title="Sign up" variant="sand" onPress={handleSubmit} loading={loading} />

              <View style={styles.loginRow}>
                <Text style={styles.loginText}>Already have an account?</Text>
                <TextLink tone="light" title="Log in" onPress={onGoToLogin} />
              </View>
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
  loginRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: spacing.xs },
  loginText: { fontSize: fontSize.subtitle, color: scene.textMuted, ...textShadow },
});
