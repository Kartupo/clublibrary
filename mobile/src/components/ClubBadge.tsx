import { useState } from 'react';
import { Image, StyleSheet, Text, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';

import type { ClubCard } from '../api/users';
import { CATEGORY, clubInitials } from '../display';
import { colors, effects, fontWeight } from '../theme';

type BadgeProps = {
  club: ClubCard;
  size: number;
  style?: StyleProp<ImageStyle & ViewStyle>;
};

// A club's logo in a small rounded square, or its initials on the category colour
// (same look as frontend/components/profile/club-badge.tsx). Decorative: the club's
// name is always shown next to it, so screen readers skip it.
export function ClubBadge({ club, size, style }: BadgeProps) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const shape = { width: size, height: size, borderRadius: Math.round(size * 0.28) };
  const color = CATEGORY[club.category]?.color ?? colors.primary;

  if (club.logo_url && club.logo_url !== brokenUrl) {
    return (
      <Image
        source={{ uri: club.logo_url }}
        style={[styles.logo, shape, style]}
        onError={() => setBrokenUrl(club.logo_url)}
        accessible={false}
        aria-hidden
      />
    );
  }

  return (
    <View style={[styles.fallback, shape, { backgroundColor: color }, style]} accessible={false} aria-hidden>
      <Text allowFontScaling={false} style={[styles.initials, { fontSize: Math.round(size * 0.32) }]}>
        {clubInitials(club.name)}
      </Text>
    </View>
  );
}

// The same club mark inside a circular ring in the category colour (used in Following and Waiting).
export function ClubRing({ club, size, style }: { club: ClubCard; size: number; style?: StyleProp<ViewStyle> }) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const color = CATEGORY[club.category]?.color ?? colors.primary;
  const innerSize = size - 14;

  return (
    <View
      style={[
        styles.ring,
        { width: size, height: size, borderRadius: size / 2, borderColor: color },
        style,
      ]}
      accessible={false}
      aria-hidden
    >
      {club.logo_url && club.logo_url !== brokenUrl ? (
        <Image
          source={{ uri: club.logo_url }}
          style={{ width: innerSize, height: innerSize, borderRadius: innerSize / 2, backgroundColor: colors.wash }}
          onError={() => setBrokenUrl(club.logo_url)}
        />
      ) : (
        <View
          style={[
            styles.fallback,
            { width: innerSize, height: innerSize, borderRadius: innerSize / 2, backgroundColor: color },
          ]}
        >
          <Text allowFontScaling={false} style={[styles.initials, { fontSize: Math.round(size * 0.28) }]}>
            {clubInitials(club.name)}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  logo: { backgroundColor: colors.surface },
  fallback: { alignItems: 'center', justifyContent: 'center' },
  initials: { color: colors.onPrimary, fontWeight: fontWeight.bold },
  ring: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    padding: 3,
    backgroundColor: colors.surface,
    boxShadow: effects.raisedShadow,
  },
});
