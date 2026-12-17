import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { useSafeInsets } from '../hooks/useSafeInsets';
import { colors, contentMaxWidth, radii, spacing } from '../theme';

type CardProps = {
  // Names the sheet for screen readers
  label: string;
  // Space between its parts
  gap?: number;
  children: ReactNode;
};

// A white sheet at the bottom of the screen, in reach of a thumb. It stays below the top of the
// screen; put what can grow in a ScrollView with flexShrink: 1.
export function SheetCard({ label, gap = spacing.xs, children }: CardProps) {
  const insets = useSafeInsets();
  return (
    <View style={[styles.sheet, { gap, paddingBottom: insets.bottom + spacing.md }]} accessibilityViewIsModal role="dialog" aria-label={label}>
      <View style={styles.handle} />
      {children}
    </View>
  );
}

type Props = CardProps & { visible: boolean; onClose: () => void };

// The sheet over the dimmed screen. Tapping outside or the back button closes it. (HeaderMenu
// draws a SheetCard in a Modal of its own, which it shares with its question.)
export default function BottomSheet({ visible, onClose, ...card }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        {/* Screen readers use the sheet's own button instead */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} focusable={false} />
        <SheetCard {...card} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // The same dimming as the app's dialogs (ConfirmDialog)
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 42, 40, 0.55)' },
  sheet: {
    width: '100%',
    maxWidth: contentMaxWidth,
    maxHeight: '88%',
    alignSelf: 'center',
    paddingTop: 10,
    paddingHorizontal: spacing.md,
    borderTopLeftRadius: radii.large,
    borderTopRightRadius: radii.large,
    backgroundColor: colors.surface,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, marginBottom: spacing.sm, borderRadius: radii.pill, backgroundColor: colors.sand },
});
