import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useReducedMotion } from '../hooks/useReducedMotion';
import { colors, effects, motion, radii, spacing } from '../theme';
import { NATIVE_DRIVER } from './Motion';

// Grey shapes in the place of content that is still loading, drawn like the real cards so the
// screen does not jump when the content arrives. 'pulse' fades the shapes gently; 'static'
// keeps them still. Reduce Motion always keeps them still.
const SKELETON_STYLE: 'pulse' | 'static' = 'pulse';

const PulseContext = createContext<Animated.Value | number>(1);

type SkeletonProps = {
  // What screen readers announce, e.g. "Loading your feed"
  label: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

// A loading placeholder: one busy element for screen readers, its shapes pulsing together
export function Skeleton({ label, children, style }: SkeletonProps) {
  const reduceMotion = useReducedMotion();
  const pulse = useRef(new Animated.Value(1)).current;
  const animate = SKELETON_STYLE === 'pulse' && !reduceMotion;

  useEffect(() => {
    if (!animate) {
      pulse.setValue(1);
      return;
    }
    const half = (toValue: number) =>
      Animated.timing(pulse, {
        toValue,
        duration: motion.pulseMs,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: NATIVE_DRIVER,
      });
    const loop = Animated.loop(Animated.sequence([half(motion.pulseLowOpacity), half(1)]));
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(1);
    };
  }, [animate, pulse]);

  return (
    <View
      style={[styles.group, style]}
      accessible
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      // The web ignores `accessible`; a progress bar role makes screen readers there say it is
      // loading, as the spinner it replaces did
      role={Platform.OS === 'web' ? 'progressbar' : undefined}
    >
      <PulseContext.Provider value={pulse}>{children}</PulseContext.Provider>
    </View>
  );
}

type BoneProps = {
  width?: DimensionValue;
  height?: DimensionValue;
  radius?: number;
  style?: StyleProp<ViewStyle>;
};

// One shape. Its default is a line of text.
export function Bone({ width = '100%', height = 12, radius = radii.chip, style }: BoneProps) {
  const opacity = useContext(PulseContext);
  return <Animated.View style={[styles.bone, { width, height, borderRadius: radius, opacity }, style]} />;
}

function Circle({ size }: { size: number }) {
  return <Bone width={size} height={size} radius={radii.pill} />;
}

// The rounded square of ClubBadge
function BadgeShape({ size }: { size: number }) {
  return <Bone width={size} height={size} radius={Math.round(size * 0.28)} />;
}

function Lines({ widths, height = 12, gap = spacing.sm }: { widths: DimensionValue[]; height?: number; gap?: number }) {
  return (
    <View style={{ gap }}>
      {widths.map((width, index) => (
        <Bone key={index} width={width} height={height} />
      ))}
    </View>
  );
}

// PostCard: club, two lines of text, a photo edge to edge and the like and comment buttons
export function PostCardSkeleton({ showClub = true }: { showClub?: boolean }) {
  return (
    <View style={[styles.card, styles.postCard]}>
      {showClub ? (
        <View style={styles.head}>
          <BadgeShape size={36} />
          <View style={styles.flex}>
            <Lines widths={['55%', '30%']} height={11} gap={7} />
          </View>
        </View>
      ) : null}
      <Lines widths={['100%', '70%']} />
      <Bone width="auto" height="auto" radius={0} style={styles.media} />
      <View style={styles.row}>
        <Bone width={72} height={48} radius={radii.pill} />
        <Bone width={72} height={48} radius={radii.pill} />
      </View>
    </View>
  );
}

// Discover's club card: badge, name and type, description, counts and the Follow pill
export function ClubCardSkeleton() {
  return (
    <View style={[styles.card, styles.discoverCard]}>
      <View style={styles.head}>
        <BadgeShape size={48} />
        <View style={styles.flex}>
          <Lines widths={['60%', '40%']} height={13} gap={8} />
        </View>
      </View>
      <Lines widths={['100%', '80%']} />
      <View style={[styles.row, styles.footer]}>
        <Bone width="45%" height={11} />
        <Bone width={88} height={36} radius={radii.pill} />
      </View>
    </View>
  );
}

// Discover's event card: date box, type, title and time, description, host club
export function EventCardSkeleton() {
  return (
    <View style={[styles.card, styles.discoverCard]}>
      <View style={[styles.head, styles.top]}>
        <Bone width={54} height={56} radius={radii.control} />
        <View style={[styles.flex, styles.eventText]}>
          <Bone width={72} height={18} radius={radii.chip} />
          <Bone width="75%" height={15} />
          <Bone width="55%" height={11} />
        </View>
      </View>
      <Lines widths={['100%', '80%']} />
      <View style={[styles.head, styles.footer]}>
        <BadgeShape size={26} />
        <Bone width="35%" height={11} />
      </View>
    </View>
  );
}

// EventRow (date box) and the club rows of the Clubs tab (badge, with the role under the name)
export function RowSkeleton({ leading = 'badge' }: { leading?: 'badge' | 'date' }) {
  return (
    <View style={[styles.listRow, leading === 'date' && styles.listRowDate]}>
      {leading === 'date' ? <Bone width={52} height={56} radius={radii.control} /> : <BadgeShape size={44} />}
      <View style={styles.flex}>
        <Lines widths={leading === 'date' ? ['70%', '45%', '55%'] : ['60%', '40%', 56]} gap={7} />
      </View>
    </View>
  );
}

// The top card of a club page: logo beside the facts, description, the Follow button
export function ClubPageSkeleton() {
  return (
    <View style={[styles.card, styles.pageCard]}>
      <View style={styles.head}>
        <BadgeShape size={56} />
        <View style={styles.flex}>
          <Lines widths={['60%', '35%']} height={13} />
        </View>
      </View>
      <Lines widths={['100%', '95%', '60%']} />
      <Bone height={48} radius={radii.control} />
    </View>
  );
}

// The card of an event page: host club, title, time and place, description
export function EventPageSkeleton() {
  return (
    <View style={[styles.card, styles.eventPageCard]}>
      <View style={styles.head}>
        <BadgeShape size={36} />
        <Bone width="45%" height={13} />
      </View>
      <Bone width="80%" height={22} style={styles.title} />
      <Lines widths={['55%', '45%']} />
      <View style={styles.paragraph}>
        <Lines widths={['100%', '95%', '70%']} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.md },
  bone: { backgroundColor: colors.wash },
  card: { borderRadius: radii.card, backgroundColor: colors.surface, boxShadow: effects.cardShadow },
  postCard: { padding: spacing.md, gap: 12 },
  discoverCard: { padding: spacing.md, gap: 12 },
  pageCard: { padding: spacing.md, gap: 12 },
  eventPageCard: { padding: spacing.md, gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  top: { alignItems: 'flex-start' },
  eventText: { gap: 7 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: spacing.sm },
  footer: { alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 },
  // Over the card's padding, as on PostCard. Square, between its tallest and its widest photo
  media: { aspectRatio: 1, marginHorizontal: -spacing.md },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    padding: 12,
    borderRadius: radii.row,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  listRowDate: { minHeight: 72 },
  title: { marginTop: spacing.sm },
  paragraph: { marginTop: spacing.sm },
});
