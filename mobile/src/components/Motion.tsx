import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Platform, type StyleProp, type ViewStyle } from 'react-native';

import { useReducedMotion } from '../hooks/useReducedMotion';
import { motion } from '../theme';

// The web has no native animation driver; React Native would warn and fall back anyway
export const NATIVE_DRIVER = Platform.OS !== 'web';

// A slight shrink while a button or card is held, and a soft spring back when released.
// Spread `handlers` on the Pressable and put `style` on the view that should shrink.
// Transforms do not change layout, so nothing around the pressed element moves.
export function usePressScale(to: number = motion.pressScale) {
  const reduceMotion = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!reduceMotion) return;
    scale.stopAnimation();
    scale.setValue(1);
  }, [reduceMotion, scale]);

  const onPressIn = useCallback(() => {
    if (reduceMotion) return;
    Animated.spring(scale, { toValue: to, speed: 50, bounciness: 0, useNativeDriver: NATIVE_DRIVER }).start();
  }, [reduceMotion, scale, to]);

  const onPressOut = useCallback(() => {
    if (reduceMotion) return;
    Animated.spring(scale, { toValue: 1, speed: 24, bounciness: 6, useNativeDriver: NATIVE_DRIVER }).start();
  }, [reduceMotion, scale]);

  // The press starts a moment after the finger lands, so a scroll that begins on a card or
  // button does not shrink it and bounce it back (the list takes the touch first)
  return {
    style: { transform: [{ scale }] },
    handlers: { onPressIn, onPressOut, unstable_pressDelay: motion.pressDelayMs },
  };
}

// Fades its content in once, when it first appears (e.g. in place of a skeleton)
export function FadeIn({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduceMotion = useReducedMotion();
  const opacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    const animation = Animated.timing(opacity, {
      toValue: 1,
      duration: motion.fadeInMs,
      easing: Easing.out(Easing.quad),
      useNativeDriver: NATIVE_DRIVER,
    });
    animation.start();
    return () => animation.stop();
  }, [opacity]);

  // Turned on part-way through: show the content at once
  useEffect(() => {
    if (!reduceMotion) return;
    opacity.stopAnimation();
    opacity.setValue(1);
  }, [reduceMotion, opacity]);

  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}
