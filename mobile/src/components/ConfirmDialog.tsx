import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { cardShadowStyle } from './Feedback';
import { colors, fontSize, fontWeight, radii, spacing } from '../theme';
import { Button } from './ui';

type Props = {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  // Leaving, removing and deleting cannot be undone: the button is red
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

// Asks before an action that cannot be undone. React Native's Alert does nothing on the
// web, so this is a small dialog of our own that works on every platform.
export default function ConfirmDialog({ visible, title, message, confirmLabel, destructive, busy, onConfirm, onCancel }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.backdrop}>
        {/* Tapping outside the card cancels; screen readers use the Cancel button instead */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessible={false} />
        <View style={[styles.card, cardShadowStyle]} accessibilityViewIsModal role="alertdialog" aria-label={title}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          <View style={styles.buttons}>
            <Button title={confirmLabel} variant={destructive ? 'danger' : 'primary'} loading={busy} onPress={onConfirm} />
            <Button title="Cancel" variant="outline" disabled={busy} onPress={onCancel} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(15, 42, 40, 0.55)',
  },
  card: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  title: { fontSize: fontSize.lead, fontWeight: fontWeight.heavy, color: colors.text },
  message: { fontSize: fontSize.subtitle, lineHeight: 22, color: colors.muted },
  buttons: { gap: spacing.sm, marginTop: spacing.sm },
});
