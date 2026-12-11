import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ROLE, type MembershipRole } from '../display';
import { colors, fontSize, fontWeight, radii, spacing } from '../theme';

// Member, Manager or Captain as a small filled chip (style guide "Role chip")
export function RoleBadge({ role }: { role: MembershipRole }) {
  const look = ROLE[role];
  return <Text style={[styles.role, { backgroundColor: look.color }]}>{look.label}</Text>;
}

// Neutral badge: sand fill with dark text (e.g. "Members only"); accent: terracotta fill
// with white text for pending or new things (style guide "Badge")
export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'accent' | 'success' }) {
  return (
    <Text
      style={[
        styles.badge,
        tone === 'accent' ? styles.badgeAccent : tone === 'success' ? styles.badgeSuccess : styles.badgeNeutral,
      ]}
    >
      {label}
    </Text>
  );
}

export type Choice<T extends string> = { value: T; label: string };

// One choice out of a few (event type, visibility, club type, category). Each chip is a
// radio button for screen readers and 48 px tall to touch.
export function ChoiceChips<T extends string>({
  label,
  choices,
  value,
  onChange,
  error,
  scroll,
}: {
  label: string;
  choices: ReadonlyArray<Choice<T>>;
  value: T | null;
  onChange: (value: T) => void;
  error?: string;
  // A long list scrolls sideways instead of wrapping
  scroll?: boolean;
}) {
  const chips = choices.map((choice) => {
    const selected = choice.value === value;
    return (
      <Pressable
        key={choice.value}
        role="radio"
        aria-checked={selected}
        accessibilityLabel={choice.label}
        onPress={() => onChange(choice.value)}
        style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}
      >
        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{choice.label}</Text>
      </Pressable>
    );
  });
  return (
    <View style={styles.field} role="radiogroup" aria-label={label}>
      <Text style={styles.label}>{label}</Text>
      {scroll ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {chips}
        </ScrollView>
      ) : (
        <View style={[styles.chipRow, styles.wrap]}>{chips}</View>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  role: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.chip,
    overflow: 'hidden',
    color: colors.onPrimary,
    fontSize: fontSize.caption,
    fontWeight: fontWeight.bold,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.chip,
    overflow: 'hidden',
    fontSize: fontSize.caption,
    fontWeight: fontWeight.bold,
  },
  badgeNeutral: { backgroundColor: colors.sand, color: colors.text },
  badgeAccent: { backgroundColor: colors.accent, color: colors.onPrimary },
  badgeSuccess: { backgroundColor: colors.primary, color: colors.onPrimary },
  field: { marginBottom: 14, gap: 6 },
  label: { fontSize: fontSize.label, fontWeight: fontWeight.medium, color: colors.text },
  chipRow: { flexDirection: 'row', gap: spacing.sm },
  wrap: { flexWrap: 'wrap' },
  chip: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: fontSize.subtitle, fontWeight: fontWeight.semibold, color: colors.text },
  chipTextSelected: { color: colors.onPrimary },
  pressed: { opacity: 0.75 },
  error: { color: colors.error, fontSize: fontSize.small },
});
