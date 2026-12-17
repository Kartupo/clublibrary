import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { dayKey, formatDayHeading, keyToDate, spokenDay } from '../display';
import { colors, fontSize, fontWeight, radii, spacing } from '../theme';
import MonthCalendar from './MonthCalendar';
import { Button, DecorativeIcon } from './ui';

type Props = {
  label: string;
  // A day key, "2026-12-15", or null when not chosen yet
  value: string | null;
  onChange: (key: string) => void;
  // Days before this one cannot be chosen
  minKey?: string;
  error?: string;
};

// A date chosen on a month calendar (the same one as the Calendar tab), so it works the
// same on iOS, Android and the web without a native date picker.
export default function DateField({ label, value, onChange, minKey, error }: Props) {
  const [open, setOpen] = useState(false);
  const start = keyToDate(value ?? minKey ?? dayKey(new Date()));
  const [month, setMonth] = useState({ year: start.getFullYear(), month: start.getMonth() });
  const minDate = minKey ? keyToDate(minKey) : null;

  function show() {
    const shown = keyToDate(value ?? minKey ?? dayKey(new Date()));
    setMonth({ year: shown.getFullYear(), month: shown.getMonth() });
    setOpen(true);
  }

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? spokenDay(value) : 'not chosen'}`}
        accessibilityHint="Opens a calendar"
        onPress={show}
        style={({ pressed }) => [styles.input, error ? styles.inputError : null, pressed && styles.pressed]}
      >
        <DecorativeIcon name="calendar" color={colors.muted} />
        <Text style={value ? styles.value : styles.placeholder}>{value ? formatDayHeading(value) : 'Choose a date'}</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} accessible={false} />
          <View style={styles.sheet} accessibilityViewIsModal>
            <MonthCalendar
              year={month.year}
              month={month.month}
              selectedKey={value}
              minKey={minKey}
              minMonth={minDate ? { year: minDate.getFullYear(), month: minDate.getMonth() } : undefined}
              onChangeMonth={(year, next) => setMonth({ year, month: next })}
              onSelect={(key) => {
                onChange(key);
                setOpen(false);
              }}
            />
            <Button title="Cancel" variant="outline" onPress={() => setOpen(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: 14, gap: 6 },
  label: { fontSize: fontSize.label, fontWeight: fontWeight.medium, color: colors.text },
  input: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  inputError: { borderColor: colors.error },
  // Wraps inside the field when it is narrow: a date next year also names the year
  value: { flexShrink: 1, fontSize: fontSize.body, color: colors.text },
  placeholder: { flexShrink: 1, fontSize: fontSize.body, color: colors.muted },
  error: { color: colors.error, fontSize: fontSize.small },
  pressed: { opacity: 0.75 },
  backdrop: { flex: 1, justifyContent: 'center', padding: spacing.md, backgroundColor: 'rgba(15, 42, 40, 0.55)' },
  sheet: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
});
