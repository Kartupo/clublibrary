import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Modal, Pressable, StyleSheet, Text, View, type TextInstance } from 'react-native';

import { cardShadowStyle } from './Feedback';
import { colors, fontSize, fontWeight, radii, spacing } from '../theme';
import { Button } from './ui';

export type ConfirmProps = {
  title: string;
  message?: string;
  confirmLabel: string;
  // Leaving, removing and deleting cannot be undone: the button is red
  destructive?: boolean;
  busy?: boolean;
  // Why it did not work: the question stays open, to try again or to cancel
  error?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

// Asks before an action that cannot be undone. React Native's Alert does nothing on the
// web, so this is a small dialog of our own that works on every platform.
export default function ConfirmDialog({ visible, ...question }: ConfirmProps & { visible: boolean }) {
  const { busy, onCancel } = question;
  // A running request cannot be taken back, so the dialog stays until the answer is there
  const close = () => {
    if (!busy) onCancel();
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={styles.backdrop}>
        {/* Tapping outside the card cancels; screen readers use the Cancel button instead */}
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} focusable={false} />
        <ConfirmCard {...question} />
      </View>
    </Modal>
  );
}

type CardProps = ConfirmProps & {
  // Takes the place of something in a Modal that is open already. A screen reader moves into a new
  // Modal by itself, but here it must be taken to the question.
  takeFocus?: boolean;
};

// The question itself, also drawn by components/HeaderMenu inside its own Modal
export function ConfirmCard({ title, message, confirmLabel, destructive, busy, error, onConfirm, onCancel, takeFocus = false }: CardProps) {
  const titleRef = useRef<TextInstance>(null);
  useEffect(() => {
    if (!takeFocus) return;
    // A frame later, once the question is drawn. react-native-web has no such method, hence the ?.
    const frame = requestAnimationFrame(() => {
      if (titleRef.current) AccessibilityInfo.sendAccessibilityEvent?.(titleRef.current, 'focus');
    });
    return () => cancelAnimationFrame(frame);
  }, [takeFocus]);

  return (
    <View style={[styles.card, cardShadowStyle]} accessibilityViewIsModal role="alertdialog" aria-label={title}>
      <Text ref={titleRef} style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite" role="alert">
          {error}
        </Text>
      ) : null}
      <View style={styles.buttons}>
        <Button title={confirmLabel} variant={destructive ? 'danger' : 'primary'} loading={busy} onPress={onConfirm} />
        <Button title="Cancel" variant="outline" waiting={busy} onPress={onCancel} />
      </View>
    </View>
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
  error: { fontSize: fontSize.label, color: colors.error },
  buttons: { gap: spacing.sm, marginTop: spacing.sm },
});
