import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

import { useReducedMotion } from '../hooks/useReducedMotion';
import { colors, fontSize, fontWeight, motion, radii } from '../theme';
import type { Choice } from './Badges';
import { NATIVE_DRIVER } from './Motion';
import { DecorativeIcon, type FeatherIconName } from './ui';

type Props<T extends string> = {
  label: string;
  // Two or three short answers that fit side by side; a longer list is a SelectField
  choices: ReadonlyArray<Choice<T> & { icon: FeatherIconName }>;
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
};

// One choice out of two or three as a slider: a teal thumb slides under the chosen answer. Tap
// an answer or drag the thumb. Each answer is a radio button for screen readers.
export default function SlideChoice<T extends string>({ label, choices, value, onChange, disabled = false }: Props<T>) {
  const reduceMotion = useReducedMotion();
  const index = Math.max(0, choices.findIndex((choice) => choice.value === value));
  // Where the thumb is, counted in answers: 0 is the first, 0.5 halfway to the second
  const position = useRef(new Animated.Value(index)).current;
  // One answer's width, known after layout
  const [answerWidth, setAnswerWidth] = useState(0);

  function slideTo(target: number) {
    if (reduceMotion) {
      position.stopAnimation();
      position.setValue(target);
      return;
    }
    Animated.timing(position, {
      toValue: target,
      duration: motion.slideMs,
      easing: Easing.out(Easing.quad),
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }

  // The drag handlers are made once, so they read the current values from here
  const latest = useRef({ index, answerWidth, disabled, choices, onChange, slideTo });
  latest.current = { index, answerWidth, disabled, choices, onChange, slideTo };

  useEffect(() => {
    latest.current.slideTo(index);
  }, [index]);

  const drag = useRef(
    PanResponder.create({
      // Only a sideways drag is for the thumb: taps go to the answers, and up and down scrolls the page
      onMoveShouldSetPanResponderCapture: (_event, { dx, dy }) =>
        !latest.current.disabled && latest.current.answerWidth > 0 && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => position.stopAnimation(),
      onPanResponderMove: (_event, { dx }) => position.setValue(dragged(dx)),
      onPanResponderRelease: (_event, { dx }) => {
        const target = Math.round(dragged(dx));
        latest.current.slideTo(target);
        if (target !== latest.current.index) latest.current.onChange(latest.current.choices[target].value);
      },
      onPanResponderTerminate: () => latest.current.slideTo(latest.current.index),
    }),
  ).current;

  function dragged(dx: number) {
    const { index: start, answerWidth: width, choices: all } = latest.current;
    return Math.min(all.length - 1, Math.max(0, start + dx / width));
  }

  return (
    <View style={styles.field} role="radiogroup" aria-label={label}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.track, disabled && styles.disabled]}>
        <View
          style={styles.answers}
          onLayout={(event) => setAnswerWidth(event.nativeEvent.layout.width / choices.length)}
          {...drag.panHandlers}
        >
          <Animated.View
            style={[
              styles.thumb,
              { width: `${100 / choices.length}%`, transform: [{ translateX: Animated.multiply(position, answerWidth) }] },
            ]}
            accessible={false}
            aria-hidden
          />
          {choices.map((choice, at) => {
            // How much of the thumb is under this answer: its white text fades in with it
            const covered = position.interpolate({
              inputRange: [at - 1, at, at + 1],
              outputRange: [0, 1, 0],
              extrapolate: 'clamp',
            });
            return (
              <Pressable
                key={choice.value}
                role="radio"
                aria-checked={at === index}
                accessibilityLabel={choice.label}
                disabled={disabled}
                hitSlop={ANSWER_HIT_SLOP}
                onPress={() => onChange(choice.value)}
                style={styles.answer}
              >
                <Animated.View style={[styles.content, { opacity: Animated.subtract(1, covered) }]}>
                  <DecorativeIcon name={choice.icon} color={colors.text} />
                  <Text style={styles.text}>{choice.label}</Text>
                </Animated.View>
                <Animated.View style={[styles.content, styles.contentOver, { opacity: covered }]} aria-hidden>
                  <DecorativeIcon name={choice.icon} color={colors.onPrimary} />
                  <Text style={[styles.text, styles.textOver]}>{choice.label}</Text>
                </Animated.View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const TRACK_PADDING = 4;
// The track's edge counts as part of the answers, which makes them 52 px tall to touch (NFR-13)
const ANSWER_HIT_SLOP = { top: TRACK_PADDING, bottom: TRACK_PADDING };

const styles = StyleSheet.create({
  field: { marginBottom: 14, gap: 6 },
  label: { fontSize: fontSize.label, fontWeight: fontWeight.medium, color: colors.text },
  track: {
    padding: TRACK_PADDING,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.wash,
  },
  disabled: { opacity: 0.6 },
  answers: { flexDirection: 'row' },
  thumb: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    boxShadow: '0px 3px 8px rgba(31, 95, 91, 0.3)',
  },
  answer: { flex: 1, minHeight: 44, justifyContent: 'center' },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 8 },
  contentOver: { ...StyleSheet.absoluteFill },
  text: { flexShrink: 1, fontSize: fontSize.subtitle, fontWeight: fontWeight.bold, textAlign: 'center', color: colors.text },
  textOver: { color: colors.onPrimary },
});
