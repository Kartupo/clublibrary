import { Image, StyleSheet, Text, View } from 'react-native';

import { colors, fontWeight, scene } from '../theme';

// Drawn from frontend/app/icon.svg
const MARK = require('../../assets/logo-mark.png');

// The Clublibrary symbol alone: a "C" of four arcs in the club category colours
// with a terracotta bar in the opening (same as LogoMark in frontend/components/logo.tsx)
export function LogoMark({ size = 32 }: { size?: number }) {
  return <Image source={MARK} style={{ width: size, height: size }} accessible={false} aria-hidden />;
}

// The symbol with the word "Clublibrary", "library" in teal (Logo in frontend/components/logo.tsx).
// tone "dark" is for dark backgrounds: light word, sand "library".
// It sits in fixed-height headers, so the word grows only a little with the system text size.
export function Logo({ size = 28, tone = 'light' }: { size?: number; tone?: 'light' | 'dark' }) {
  const dark = tone === 'dark';
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel="Clublibrary">
      <LogoMark size={size} />
      {/* Smaller rather than under the button beside it (Home's Post) on a small phone with large text */}
      <Text maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit style={[styles.word, dark && styles.wordDark, { fontSize: size * 0.72 }]}>
        Club<Text style={dark ? styles.libraryDark : styles.library}>library</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  word: { flexShrink: 1, color: colors.text, fontWeight: fontWeight.heavy, letterSpacing: -0.5 },
  wordDark: { color: scene.logoWord },
  library: { color: colors.primary },
  libraryDark: { color: colors.sand },
});
