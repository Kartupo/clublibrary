import { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
} from 'react-native';

import { useAccessibilitySetting } from '../hooks/useAccessibilitySetting';
import { colors, fontWeight, radii, scene } from '../theme';

// The moving picture behind the screens before login, like the web's welcome scene
// (frontend/components/hero-scene.tsx): a slowly turning circle of the palette colours
// with photos from real club events floating around it. Purely decorative: screen
// readers skip it, and with Reduce Motion on it is a still picture.

type Poster = {
  source: ImageSourcePropType;
  x: number; // centre, % of the screen width
  y: number; // centre, % of the screen height
  width: number; // photo width in dp (the photos are 4:5)
  tilt: number; // degrees
  float: number; // seconds per float cycle
  sticker?: { label: string; color: string };
};

const TECH = { label: 'TECH', color: scene.stickerTech };
const ARTS = { label: 'ARTS', color: scene.stickerArts };
const CAREER = { label: 'CAREER', color: scene.stickerCareer };

// The same club photos as the web (frontend/public/events), placed around the edges of
// a phone screen: the form card covers the middle and the posters pass behind it
const POSTERS: Poster[] = [
  { source: require('../../assets/events/tennis.jpg'), x: 57, y: 9, width: 78, tilt: 3, float: 10 },
  { source: require('../../assets/events/itu-acm.jpg'), x: 85, y: 14, width: 92, tilt: 5, float: 8, sticker: TECH },
  { source: require('../../assets/events/solar-car.jpg'), x: 6, y: 50, width: 90, tilt: 4, float: 9, sticker: TECH },
  { source: require('../../assets/events/kimya.jpg'), x: 95, y: 55, width: 80, tilt: -4, float: 6.5 },
  { source: require('../../assets/events/emos.jpg'), x: 17, y: 89, width: 90, tilt: 7, float: 8.5, sticker: CAREER },
  { source: require('../../assets/events/clay-workshop.jpg'), x: 82, y: 90, width: 96, tilt: -7, float: 7.5, sticker: ARTS },
];

// Soft spots of the palette colours. Together they stand in for the web's blurred conic
// gradient, which React Native cannot draw; turning them gives the same slow swirl.
const CIRCLE_COLOURS = [
  'radial-gradient(circle at 28% 22%, rgba(58, 147, 168, 0.95) 0%, rgba(58, 147, 168, 0) 58%)',
  'radial-gradient(circle at 80% 32%, rgba(227, 201, 160, 0.9) 0%, rgba(227, 201, 160, 0) 52%)',
  'radial-gradient(circle at 68% 80%, rgba(180, 85, 45, 0.92) 0%, rgba(180, 85, 45, 0) 55%)',
  'radial-gradient(circle at 20% 72%, rgba(58, 147, 168, 0.75) 0%, rgba(58, 147, 168, 0) 50%)',
].join(', ');

const NATIVE_DRIVER = Platform.OS !== 'web';
const FRAME_PADDING = 4;

// 0 -> 1 -> 0 forever, smoothly, while `enabled`
function useSwing(seconds: number, enabled: boolean, startDelay = 0) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!enabled) {
      value.setValue(0);
      return;
    }
    const half = (seconds * 1000) / 2;
    const easing = Easing.inOut(Easing.sin);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: 1, duration: half, easing, useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(value, { toValue: 0, duration: half, easing, useNativeDriver: NATIVE_DRIVER }),
      ]),
    );
    const timer = setTimeout(() => loop.start(), startDelay);
    return () => {
      clearTimeout(timer);
      loop.stop();
    };
  }, [value, seconds, enabled, startDelay]);
  return value;
}

export default function WelcomeScene() {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useAccessibilitySetting('reduceMotion');
  // Larger than the phone's width, as on the web's form pages (120vmin)
  const circleSize = Math.min(Math.min(width, height) * 1.2, 760);

  return (
    <View style={[StyleSheet.absoluteFill, styles.scene]} accessible={false} aria-hidden>
      <ColourCircle size={circleSize} animate={!reduceMotion} />
      {POSTERS.map((poster, index) => (
        <FloatingPoster
          key={index}
          poster={poster}
          index={index}
          screenWidth={width}
          screenHeight={height}
          animate={!reduceMotion}
        />
      ))}
    </View>
  );
}

function ColourCircle({ size, animate }: { size: number; animate: boolean }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!animate) {
      spin.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 22000, easing: Easing.linear, useNativeDriver: NATIVE_DRIVER }),
    );
    loop.start();
    return () => loop.stop();
  }, [spin, animate]);
  const breathe = useSwing(10, animate);

  const rotate = useMemo(() => spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }), [spin]);
  const scale = useMemo(() => breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }), [breathe]);

  return (
    <Animated.View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, marginLeft: -size / 2, marginTop: -size / 2 },
        { transform: [{ scale }] },
      ]}
    >
      {/* Bigger than the circle, so its corners never show while it turns */}
      <Animated.View
        style={[
          styles.circleColours,
          { width: size * 1.6, height: size * 1.6, left: -size * 0.3, top: -size * 0.3 },
          { transform: [{ rotate }] },
        ]}
      />
    </Animated.View>
  );
}

type FloatingPosterProps = {
  poster: Poster;
  index: number;
  screenWidth: number;
  screenHeight: number;
  animate: boolean;
};

function FloatingPoster({ poster, index, screenWidth, screenHeight, animate }: FloatingPosterProps) {
  // The posters float out of step with each other
  const float = useSwing(poster.float, animate, index * 650);
  const translateY = useMemo(() => float.interpolate({ inputRange: [0, 1], outputRange: [0, -10] }), [float]);
  const rotate = useMemo(
    () => float.interpolate({ inputRange: [0, 1], outputRange: [`${poster.tilt}deg`, `${poster.tilt + 2}deg`] }),
    [float, poster.tilt],
  );

  const frameWidth = poster.width + FRAME_PADDING * 2;
  const frameHeight = poster.width * 1.25 + FRAME_PADDING * 2;
  const left = (poster.x / 100) * screenWidth - frameWidth / 2;
  const top = (poster.y / 100) * screenHeight - frameHeight / 2;

  return (
    <Animated.View style={[styles.poster, { left, top, width: frameWidth, transform: [{ translateY }, { rotate }] }]}>
      <View style={styles.posterFrame}>
        <Image source={poster.source} style={[styles.posterPhoto, { width: poster.width, height: poster.width * 1.25 }]} />
      </View>
      {poster.sticker ? (
        <Text style={[styles.posterSticker, { backgroundColor: poster.sticker.color }]}>{poster.sticker.label}</Text>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scene: { overflow: 'hidden', backgroundColor: scene.background, pointerEvents: 'none' },
  circle: { position: 'absolute', left: '50%', top: '50%', overflow: 'hidden', backgroundColor: colors.primary },
  circleColours: { position: 'absolute', backgroundImage: CIRCLE_COLOURS },
  // Dimmed, so the form card stands out (the web's form pages do the same)
  poster: { position: 'absolute', opacity: 0.7 },
  posterFrame: {
    padding: FRAME_PADDING,
    borderRadius: radii.control,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    boxShadow: '0px 12px 30px rgba(0, 0, 0, 0.35)',
  },
  posterPhoto: { borderRadius: radii.chip },
  // The tilted category label of the feed cards
  posterSticker: {
    position: 'absolute',
    top: -7,
    right: -7,
    transform: [{ rotate: '10deg' }],
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radii.chip,
    overflow: 'hidden',
    color: scene.text,
    fontSize: 9,
    fontWeight: fontWeight.heavy,
    letterSpacing: 0.4,
  },
});
