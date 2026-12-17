import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors, contentMaxWidth, fontSize, fontWeight, iconSize, radii, spacing } from '../theme';
import { DecorativeIcon, type FeatherIconName } from './ui';

type Props = {
  icon: FeatherIconName;
  title: string;
  message: string;
  // Height covered by the floating tab bar, so the tile is never hidden behind it
  bottomInset?: number;
};

// A tab whose screen is not built yet: it says what will be here instead of
// showing an empty page. Drawn like the dashed "coming soon" tiles of the web
// interface (frontend/components/profile/my-profile.tsx). It scrolls, so the
// whole tile stays readable with the largest system text size on a small phone.
export default function ComingSoon({ icon, title, message, bottomInset = 0 }: Props) {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.lg + bottomInset }]}
      scrollIndicatorInsets={{ bottom: bottomInset }}
    >
      <View style={styles.tile}>
        <DecorativeIcon name={icon} size={iconSize.lg} color={colors.primary} />
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Text style={styles.message}>{message}</Text>
        <Text style={styles.soon}>Coming soon</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, justifyContent: 'center', padding: spacing.lg },
  tile: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.hairline,
    borderRadius: radii.card,
  },
  title: { fontSize: fontSize.lead, fontWeight: fontWeight.bold, color: colors.text, textAlign: 'center' },
  message: { fontSize: fontSize.subtitle, lineHeight: 22, color: colors.muted, textAlign: 'center' },
  soon: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.chip,
    overflow: 'hidden',
    backgroundColor: colors.wash,
    color: colors.text,
    fontSize: fontSize.caption,
    fontWeight: fontWeight.semibold,
  },
});
