import { useState } from 'react';
import { Image, StyleSheet, Text, View, type ImageStyle, type StyleProp } from 'react-native';

import { initials } from '../display';
import { colors, effects, fontWeight } from '../theme';

type Props = {
  name: string;
  photoUrl: string | null | undefined;
  size: number;
  style?: StyleProp<ImageStyle>;
};

// A person's round photo, or their initials on the blue-teal gradient when there is
// no photo (same look as frontend/components/avatar.tsx). Decorative: the person's
// name is always shown next to it, so screen readers skip it (aria-hidden works on
// iOS, Android and the web).
export default function Avatar({ name, photoUrl, size, style }: Props) {
  // A photo that fails to load falls back to the initials
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const shape = { width: size, height: size, borderRadius: size / 2 };

  if (photoUrl && photoUrl !== brokenUrl) {
    return (
      <Image
        source={{ uri: photoUrl }}
        style={[styles.photo, shape, style]}
        onError={() => setBrokenUrl(photoUrl)}
        accessible={false}
        aria-hidden
      />
    );
  }

  return (
    <View style={[styles.fallback, shape, style]} accessible={false} aria-hidden>
      {/* The circle has a fixed size, so the initials do not grow with the system text size */}
      <Text allowFontScaling={false} style={[styles.initials, { fontSize: size * 0.36 }]}>
        {initials(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { backgroundColor: colors.wash },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    backgroundImage: effects.avatarGradient,
  },
  initials: { color: colors.onPrimary, fontWeight: fontWeight.bold },
});
