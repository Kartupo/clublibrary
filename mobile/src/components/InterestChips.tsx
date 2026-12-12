import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, fontSize, fontWeight, radii, spacing, tagColors } from '../theme';

type Props = {
  interests: string[];
  // The row is read as one element, e.g. "Interests: AI, Robotics"
  label: string;
  style?: StyleProp<ViewStyle>;
};

// The colour of the tag at this position: the palette repeats after its last colour
export function tagColorAt(index: number) {
  return tagColors[index % tagColors.length];
}

// A person's interests on the profile card as outlined tags, each with a dot in its colour.
// Edit profile draws the same tags with an x (InterestsField). Draws nothing for an empty list.
export function InterestChips({ interests, label, style }: Props) {
  if (interests.length === 0) return null;

  return (
    <View style={[styles.row, style]} accessible accessibilityLabel={`${label}: ${interests.join(', ')}`}>
      {interests.map((item, index) => {
        const color = tagColorAt(index);
        return (
          <View key={`${index}-${item}`} style={[styles.chip, { borderColor: color }]}>
            {/* The dot only repeats the border colour, so screen readers skip it */}
            <View style={[styles.dot, { backgroundColor: color }]} accessible={false} aria-hidden />
            <Text style={styles.text}>{item}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    // A long interest wraps inside its tag instead of running past the card
    maxWidth: '100%',
    paddingVertical: 3,
    paddingLeft: 9,
    paddingRight: 11,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    backgroundColor: colors.surface,
  },
  dot: { width: 7, height: 7, borderRadius: radii.pill },
  text: {
    flexShrink: 1,
    color: colors.text,
    fontSize: fontSize.small,
    lineHeight: 20,
    fontWeight: fontWeight.semibold,
  },
});
