import type { ReactNode, Ref } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent, type TextInstance } from 'react-native';

import { colors, effects, fontSize, fontWeight, radii, spacing } from '../theme';

type Props = {
  // Left out for a card that explains itself, such as a photo with its buttons
  title?: string;
  // Beside the title, e.g. the number of tags or files
  note?: string;
  // The last thing in the card is a field, which already leaves 14 px below itself
  endsWithField?: boolean;
  titleRef?: Ref<TextInstance>;
  // Where the section starts in the page, to scroll to it
  onLayout?: (event: LayoutChangeEvent) => void;
  children: ReactNode;
};

// One topic of a form: its title, and its fields in a white card (StyleGuide §4 "Form card").
// Every form of the app is made of these.
export default function FormSection({ title, note, endsWithField = false, titleRef, onLayout, children }: Props) {
  return (
    <View style={styles.section} onLayout={onLayout}>
      {title ? (
        <View style={styles.head}>
          <Text ref={titleRef} style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {note ? (
            <Text style={styles.note} accessibilityLiveRegion="polite">
              {note}
            </Text>
          ) : null}
        </View>
      ) : null}
      <View style={[styles.card, endsWithField && styles.cardEndsWithField]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  title: { flexShrink: 1, fontSize: fontSize.lead, fontWeight: fontWeight.heavy, color: colors.text },
  note: { fontSize: fontSize.small, fontWeight: fontWeight.semibold, color: colors.muted },
  card: {
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    padding: spacing.md,
    boxShadow: effects.cardShadow,
  },
  cardEndsWithField: { paddingBottom: spacing.md - 14 },
});
