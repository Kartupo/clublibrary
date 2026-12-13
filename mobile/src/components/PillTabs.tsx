import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { colors, fontSize, fontWeight, radii, spacing } from '../theme';
import { DecorativeIcon, type FeatherIconName } from './ui';

export type PillTab<T extends string> = {
  value: T;
  label: string;
  icon: FeatherIconName;
  // One of theme sectionColors
  color: { from: string; to: string; glow: string };
  // What a screen reader says when the label alone leaves something out, e.g. "Members (48)"
  accessibilityLabel?: string;
  // How many there are, beside the label
  count?: number;
  // Something waiting in that tab: a terracotta number in the place of the count; 0 hides it
  waiting?: number;
};

type Props<T extends string> = {
  tabs: ReadonlyArray<PillTab<T>>;
  selected: T;
  onSelect: (value: T) => void;
  // Names the row for screen readers
  label?: string;
  // Gives a longer label more room instead of three equal pills
  fitLabels?: boolean;
};

const MAX_FONT_SCALE = 1.4;

// Tabs as separate pills, each with its own colour (Discover and the club page). The chosen one
// fills with a gradient in its colour and white text; the others are white with their icon in
// their colour. The fill, not only the colour, tells which one is chosen.
export default function PillTabs<T extends string>({ tabs, selected, onSelect, label, fitLabels = false }: Props<T>) {
  const { width, fontScale } = useWindowDimensions();
  // With numbers beside the labels, a small phone or large text leaves no room for the icons
  const icons = !fitLabels || width / Math.min(fontScale, MAX_FONT_SCALE) >= 350;
  return (
    <View accessibilityRole="tablist" aria-label={label} style={styles.row}>
      {tabs.map((tab) => {
        const active = tab.value === selected;
        return (
          <Pressable
            key={tab.value}
            accessibilityRole="tab"
            // Named by its text alone: the icon is decoration
            accessibilityLabel={tab.accessibilityLabel ?? tab.label}
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(tab.value)}
            style={({ pressed }) => [
              styles.pill,
              fitLabels ? styles.pillFit : styles.pillEqual,
              active
                ? {
                    backgroundColor: tab.color.to,
                    backgroundImage: `linear-gradient(135deg, ${tab.color.from}, ${tab.color.to})`,
                    boxShadow: `0px 6px 14px ${tab.color.glow}`,
                  }
                : null,
              pressed && styles.pressed,
            ]}
          >
            {icons ? <DecorativeIcon name={tab.icon} color={active ? colors.onPrimary : tab.color.to} /> : null}
            <Text style={[styles.label, active ? styles.labelActive : null]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE}>
              {tab.label}
            </Text>
            {tab.waiting ? (
              <View style={styles.waiting}>
                <Text style={styles.waitingText} maxFontSizeMultiplier={1.2}>
                  {tab.waiting > 99 ? '99+' : tab.waiting}
                </Text>
              </View>
            ) : tab.count !== undefined ? (
              <Text style={[styles.count, active ? styles.labelActive : null]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                {tab.count}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  // A pill of its own, 48 px tall (NFR-13), lifted off the page by a soft shadow
  pill: {
    minHeight: 48,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surface,
    boxShadow: '0px 2px 8px rgba(59, 47, 38, 0.14)',
  },
  pillEqual: { flex: 1 },
  // Never together with `flex`: on iOS and Android that makes the basis 0, so equal pills again.
  // Less room at the sides, so Posts / Events / Members fit on a 320 px phone
  pillFit: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', paddingHorizontal: 6 },
  label: { flexShrink: 1, fontSize: fontSize.subtitle, fontWeight: fontWeight.bold, color: colors.text },
  labelActive: { color: colors.onPrimary },
  count: { fontSize: fontSize.small, fontWeight: fontWeight.bold, color: colors.muted },
  // White on accent, as every badge for something new (StyleGuide §4). The white edge tells it
  // from the chosen pill's own colour.
  waiting: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.surface,
    backgroundColor: colors.accent,
  },
  waitingText: { fontSize: fontSize.caption, fontWeight: fontWeight.heavy, color: colors.onPrimary },
  pressed: { opacity: 0.75 },
});
