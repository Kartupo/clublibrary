import { BlurView } from 'expo-blur';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';

import { useAccessibilitySetting } from '../hooks/useAccessibilitySetting';
import { effects, fontSize, fontWeight, radii, scene, spacing } from '../theme';

const RADIUS = 22;
const NATIVE_DRIVER = Platform.OS !== 'web';

// The rows of the dotted band fade out downwards (the web masks it with a gradient;
// here each 12 px row of dots is a little fainter than the one above)
const DOT_ROW_OPACITY = [0.22, 0.17, 0.12, 0.07, 0.03];

// The frosted glass form card of the screens before login, like the web's .auth-card
// (frontend/components/auth-shell.tsx): dotted band on top and a tilted "HI!" sticker.
// It arrives once with a short fade and rise, unless Reduce Motion is on.
export default function AuthCard({ children }: { children: ReactNode }) {
  const reduceMotion = useAccessibilitySetting('reduceMotion');
  const reduceTransparency = useAccessibilitySetting('reduceTransparency');

  const arrive = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) {
      arrive.setValue(1);
      return;
    }
    const animation = Animated.timing(arrive, {
      toValue: 1,
      duration: 700,
      delay: 150,
      easing: Easing.bezier(0.2, 0.7, 0.2, 1),
      useNativeDriver: NATIVE_DRIVER,
    });
    animation.start();
    return () => animation.stop();
  }, [arrive, reduceMotion]);

  // Made once: the form re-renders this card on every key press
  const entrance = useMemo(
    () => ({
      opacity: arrive,
      transform: [
        { translateY: arrive.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) },
        { scale: arrive.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1] }) },
      ],
    }),
    [arrive],
  );

  return (
    <Animated.View style={[styles.wrapper, entrance]}>
      <View style={styles.card}>
        <CardGlass solid={reduceTransparency} />
        {DOT_ROW_OPACITY.map((opacity, row) => (
          <View key={row} style={[styles.dotRow, { top: row * 12, opacity }]} />
        ))}
        <View style={styles.content}>{children}</View>
      </View>
      {/* Outside the card, which clips its corners */}
      <Text style={styles.sticker} aria-hidden>
        HI!
      </Text>
    </Animated.View>
  );
}

function CardGlass({ solid }: { solid: boolean }) {
  if (solid) return <View style={[StyleSheet.absoluteFill, { backgroundColor: scene.glassSolid }]} />;
  // A real blur on Android needs a BlurTargetView around the scene; a more opaque card instead
  if (Platform.OS === 'android') return <View style={[StyleSheet.absoluteFill, { backgroundColor: scene.glassOpaque }]} />;
  return (
    <>
      <BlurView style={StyleSheet.absoluteFill} tint="dark" intensity={45} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: scene.glass }]} />
    </>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    maxWidth: 380,
    borderRadius: RADIUS,
    boxShadow: '0px 24px 60px rgba(0, 0, 0, 0.3)',
  },
  card: {
    borderRadius: RADIUS,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: scene.edge,
    boxShadow: 'inset 0px 1px 0px rgba(255, 255, 255, 0.25)',
  },
  dotRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 12,
    backgroundImage: 'radial-gradient(#FFFFFF 1.4px, transparent 1.8px)',
    backgroundSize: '12px 12px',
    pointerEvents: 'none',
  },
  content: { padding: spacing.lg },
  // The tilted label of the feed cards, as on the web's form card
  sticker: {
    position: 'absolute',
    top: -10,
    right: -10,
    transform: [{ rotate: '10deg' }],
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radii.chip,
    overflow: 'hidden',
    backgroundColor: effects.dotColor,
    color: scene.text,
    fontSize: fontSize.caption,
    fontWeight: fontWeight.heavy,
    letterSpacing: 0.44,
    boxShadow: '0px 5px 12px rgba(0, 0, 0, 0.18)',
  },
});
