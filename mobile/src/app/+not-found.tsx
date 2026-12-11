import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { LogoMark } from '../components/Logo';
import { Button } from '../components/ui';
import { colors, contentMaxWidth, fontSize, fontWeight, spacing } from '../theme';

// A link to a screen the app does not have. "/" opens Home, or log in when logged out.
export default function NotFoundScreen() {
  return (
    <View style={styles.screen}>
      <View style={styles.content}>
        <LogoMark size={56} />
        <Text style={styles.title} accessibilityRole="header">
          Page not found
        </Text>
        <Text style={styles.message}>This link does not lead to a screen in Clublibrary.</Text>
        <Button title="Go to the start page" onPress={() => router.replace('/')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: spacing.lg, backgroundColor: colors.background },
  content: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', gap: spacing.md },
  title: { fontSize: fontSize.title, fontWeight: fontWeight.bold, color: colors.text },
  message: { fontSize: fontSize.subtitle, color: colors.muted },
});
