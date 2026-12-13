import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fontSize, fontWeight, radii, spacing } from '../theme';
import { SheetCard } from './BottomSheet';
import { ConfirmCard, type ConfirmProps } from './ConfirmDialog';
import { Button, DecorativeIcon, type FeatherIconName } from './ui';

export type MenuAction = {
  label: string;
  icon: FeatherIconName;
  onPress: () => void;
  // Deleting or leaving: the row is red
  destructive?: boolean;
};

type Props = {
  // What a screen reader says for the three dots, e.g. "Event options"
  label: string;
  actions: MenuAction[];
  // A line under the actions, e.g. why one of them is missing
  note?: string;
  // The question one of the actions asks first; null while nothing is asked
  confirm?: ConfirmProps | null;
};

// The three dots at the right end of the header of an event, a post and a club: what the Captain,
// the Managers or a member can do with it, in a sheet at the bottom of the screen. Looks like the
// Save button of the forms (the sand Button). The question before deleting or leaving is drawn in
// the same Modal: iOS cannot open a second one while the first is still closing.
export default function HeaderMenu({ label, actions, note, confirm = null }: Props) {
  const [open, setOpen] = useState(false);
  // What is shown: the question, the actions, or nothing. The last one stays drawn while the Modal
  // fades away.
  const current = confirm ?? (open ? 'actions' : null);
  const [last, setLast] = useState<ConfirmProps | 'actions' | null>(null);
  if (current !== null && current !== last) setLast(current);
  const shown = current ?? last;
  const question = shown === 'actions' ? null : shown;

  function close() {
    if (!confirm) setOpen(false);
    // A running request cannot be taken back, so its question stays until the answer is there
    else if (!confirm.busy) confirm.onCancel();
  }

  return (
    <>
      <Button title={label} variant="sand" icon="more-horizontal" iconOnly onPress={() => setOpen(true)} />
      <Modal visible={current !== null} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
        <View style={[styles.backdrop, question && styles.backdropConfirm]}>
          {/* Tapping outside closes; screen readers use the Cancel button instead */}
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} focusable={false} />
          {question ? (
            <ConfirmCard {...question} takeFocus />
          ) : (
            <SheetCard label={label}>
              {actions.map((action) => {
                const color = action.destructive ? colors.error : colors.text;
                return (
                  <Pressable
                    key={action.label}
                    accessibilityRole="button"
                    accessibilityLabel={action.label}
                    onPress={() => {
                      setOpen(false);
                      action.onPress();
                    }}
                    style={({ pressed }) => [styles.action, pressed && styles.pressed]}
                  >
                    <DecorativeIcon name={action.icon} size={20} color={color} />
                    <Text style={[styles.actionText, { color }]}>{action.label}</Text>
                  </Pressable>
                );
              })}
              {note ? <Text style={styles.note}>{note}</Text> : null}
              <View style={styles.cancel}>
                <Button title="Cancel" variant="outline" onPress={() => setOpen(false)} />
              </View>
            </SheetCard>
          )}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  // The same dimming as the app's dialogs (ConfirmDialog)
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 42, 40, 0.55)' },
  backdropConfirm: { justifyContent: 'center', padding: spacing.lg },
  action: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: spacing.sm, borderRadius: radii.control },
  actionText: { flexShrink: 1, fontSize: fontSize.body, fontWeight: fontWeight.semibold },
  note: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, fontSize: fontSize.label, lineHeight: 20, color: colors.muted },
  cancel: { marginTop: spacing.sm },
  pressed: { backgroundColor: colors.background },
});
