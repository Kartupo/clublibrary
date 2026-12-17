import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { colors, fontSize, fontWeight, radii, spacing } from '../theme';
import type { Choice } from './Badges';
import { Button, DecorativeIcon } from './ui';

type Props<T extends string> = {
  label: string;
  choices: ReadonlyArray<Choice<T>>;
  value: T | null;
  onChange: (value: T) => void;
  // Shown in the field while nothing is chosen, e.g. "Choose a type"
  placeholder?: string;
  error?: string;
  // For a long list, such as the times of a day: the answer it opens at while nothing is chosen,
  // and about how many answers are in view before it scrolls
  openAt?: T;
  rows?: number;
};

// One choice out of a list, as a dropdown: the field shows the chosen answer and a ▾, and
// opens the same centred card as the Date field, with one radio row per answer. Choosing
// an answer closes it.
export default function SelectField<T extends string>({
  label,
  choices,
  value,
  onChange,
  placeholder = 'Choose one',
  error,
  openAt,
  rows,
}: Props<T>) {
  const [open, setOpen] = useState(false);
  const listRef = useRef<ScrollViewInstance>(null);
  // Where the chosen answer (or `openAt`) is in the list, to open the list there
  const startY = useRef(0);
  const start = value ?? openAt;

  // Two answers above it stay in view, so it is clear that the list goes on both ways
  function scrollToStart() {
    listRef.current?.scrollTo({ y: Math.max(0, startY.current - 2 * ROW_HEIGHT), animated: false });
  }

  const chosen = choices.find((choice) => choice.value === value);

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${chosen ? chosen.label : 'not chosen'}`}
        accessibilityHint="Opens a list"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.input, error ? styles.inputError : null, pressed && styles.pressed]}
      >
        <Text style={[styles.value, !chosen && styles.placeholder]} numberOfLines={1}>
          {chosen ? chosen.label : placeholder}
        </Text>
        <DecorativeIcon name="chevron-down" color={colors.muted} />
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} accessible={false} />
          <View style={styles.sheet} accessibilityViewIsModal>
            <Text style={styles.title} accessibilityRole="header">
              {label}
            </Text>
            {/* A long list (the years of study) scrolls on a small phone, with Cancel still in view */}
            <ScrollView
              ref={listRef}
              // Half an answer at the end shows that there are more
              style={[styles.options, rows ? { maxHeight: (rows + 0.5) * ROW_HEIGHT } : null]}
              role="radiogroup"
              aria-label={label}
              alwaysBounceVertical={false}
              // The answers and the list report their place in no fixed order
              // Only while open: iOS still draws the list as it fades away after a choice
              onContentSizeChange={open ? scrollToStart : undefined}
            >
              {choices.map((choice) => {
                const selected = choice.value === value;
                return (
                  <Pressable
                    key={choice.value}
                    onLayout={
                      open && choice.value === start
                        ? (event) => {
                            startY.current = event.nativeEvent.layout.y;
                            scrollToStart();
                          }
                        : undefined
                    }
                    role="radio"
                    aria-checked={selected}
                    accessibilityLabel={choice.label}
                    onPress={() => {
                      onChange(choice.value);
                      setOpen(false);
                    }}
                    style={({ pressed }) => [styles.option, selected && styles.optionSelected, pressed && styles.pressed]}
                  >
                    <View style={[styles.radio, selected && styles.radioSelected]}>
                      {selected ? <View style={styles.radioDot} /> : null}
                    </View>
                    <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{choice.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Button title="Cancel" variant="outline" onPress={() => setOpen(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

// An answer is at least this tall (NFR-13)
const ROW_HEIGHT = 48;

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
  value: { flex: 1, fontSize: fontSize.body, color: colors.text },
  placeholder: { color: colors.muted },
  error: { color: colors.error, fontSize: fontSize.small },
  pressed: { opacity: 0.75 },
  backdrop: { flex: 1, justifyContent: 'center', padding: spacing.md, backgroundColor: 'rgba(15, 42, 40, 0.55)' },
  sheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '100%',
    alignSelf: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  title: { fontSize: fontSize.lead, fontWeight: fontWeight.heavy, color: colors.text, marginBottom: spacing.xs },
  options: { flexGrow: 0, flexShrink: 1 },
  option: {
    minHeight: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    borderRadius: radii.md,
  },
  // The pale teal of the app's confirmations: the chosen row, told also by the filled radio
  optionSelected: { backgroundColor: colors.successWash },
  radio: {
    width: 20,
    height: 20,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: { borderColor: colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: radii.pill, backgroundColor: colors.primary },
  optionText: { fontSize: fontSize.body, color: colors.text },
  optionTextSelected: { color: colors.primary, fontWeight: fontWeight.bold },
});
