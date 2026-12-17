import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { BottomTabBarHeightCallbackContext, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAccessibilitySetting } from '../hooks/useAccessibilitySetting';
import { colors, fontSize, fontWeight, iconSize, radii } from '../theme';

const BAR_HEIGHT = 64;
const SIDE_MARGIN = 16;
const MAX_WIDTH = 440;
const ACTIVE_ICON = colors.onPrimary;
const INACTIVE_ICON = colors.text;

// Apple's Liquid Glass material (iOS 26 and later); other platforms use a blur or a frosted surface.
// Both checks: an iOS 26 build without the glass API would otherwise draw an invisible bar.
const LIQUID_GLASS = (() => {
  try {
    return Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
  } catch {
    return false;
  }
})();

// The web shows the native animation driver's absence as a warning
const NATIVE_DRIVER = Platform.OS !== 'web';

// How far above the bottom edge of the screen the bar floats. On iOS it may tuck a
// little into the home indicator's area, as system tab bars do; on Android the inset
// is the whole navigation bar (back/home buttons or the gesture bar), so it stays above it.
function floatingGap(bottomInset: number) {
  if (bottomInset === 0) return 16;
  return Platform.OS === 'ios' ? Math.max(bottomInset - 8, 12) : bottomInset + 8;
}

// The bottom tabs as a floating glass bar over the content (docs/design/StyleGuide.md §5).
// Screens scroll underneath it, so each tab adds useBottomTabBarHeight() as bottom padding.
// Unlike the standard tab bar it does not support tabBarBadge, tabBarHideOnKeyboard,
// tabBarButton or tabBarStyle; add them here when a screen needs one.
export default function GlassTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const reduceMotion = useAccessibilitySetting('reduceMotion');
  const reduceTransparency = useAccessibilitySetting('reduceTransparency');
  const gap = floatingGap(insets.bottom);

  // Tell the tab screens how much of the bottom the bar covers (useBottomTabBarHeight)
  const reportHeight = useContext(BottomTabBarHeightCallbackContext);
  useLayoutEffect(() => {
    reportHeight?.(gap + BAR_HEIGHT);
  }, [gap, reportHeight]);

  const glass = !reduceTransparency && LIQUID_GLASS;

  return (
    <View style={[styles.wrapper, { bottom: gap }]}>
      <View style={styles.shadow}>
        <View style={[styles.bar, !glass && styles.barEdge]} role="tablist">
          <BarBackground glass={glass} solid={reduceTransparency} />
          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const focused = state.index === index;
            const label = typeof options.tabBarLabel === 'string' ? options.tabBarLabel : (options.title ?? route.name);
            const icon = options.tabBarIcon?.({
              focused,
              color: focused ? ACTIVE_ICON : INACTIVE_ICON,
              size: iconSize.md,
            });

            function onPress() {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) navigateToTab(route.key);
            }

            return (
              <TabItem
                key={route.key}
                label={label}
                icon={icon}
                focused={focused}
                position={index + 1}
                count={state.routes.length}
                reduceMotion={reduceMotion}
                onPress={onPress}
                onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

// The material behind the tabs. Reduce Transparency turns it into a plain white bar.
function BarBackground({ glass, solid }: { glass: boolean; solid: boolean }) {
  if (solid) return <View style={[StyleSheet.absoluteFill, styles.solid]} />;
  if (glass) {
    return (
      <GlassView
        // The glass takes its shape (and the light along its edge) from its own corner radius
        style={[StyleSheet.absoluteFill, styles.glass]}
        glassEffectStyle="regular"
        colorScheme="light"
        // A light tint keeps the dark labels readable over dark photos
        tintColor="rgba(255, 255, 255, 0.45)"
      />
    );
  }
  if (Platform.OS === 'android') {
    // A real blur on Android needs the content wrapped in a BlurTargetView, which the
    // tab navigator does not allow, so Android gets a frosted surface instead
    return <View style={[StyleSheet.absoluteFill, styles.frosted]} />;
  }
  return (
    <>
      <BlurView
        style={StyleSheet.absoluteFill}
        tint={Platform.OS === 'ios' ? 'systemChromeMaterialLight' : 'light'}
        intensity={80}
      />
      {/* Keeps the labels readable (4.5:1) even over black content */}
      <View style={[StyleSheet.absoluteFill, Platform.OS === 'web' ? styles.veilWeb : styles.veil]} />
    </>
  );
}

type TabItemProps = {
  label: string;
  icon: ReactNode;
  focused: boolean;
  position: number;
  count: number;
  reduceMotion: boolean;
  onPress: () => void;
  onLongPress: () => void;
};

function TabItem({ label, icon, focused, position, count, reduceMotion, onPress, onLongPress }: TabItemProps) {
  // 1 when this tab is active: the teal pill behind the icon grows in, the old one shrinks away
  const progress = useRef(new Animated.Value(focused ? 1 : 0)).current;
  // Made once: a new interpolation on every render would restart the native animation
  const scaleX = useMemo(() => progress.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }), [progress]);
  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(focused ? 1 : 0);
      return;
    }
    Animated.spring(progress, {
      toValue: focused ? 1 : 0,
      speed: 24,
      bounciness: 6,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [focused, reduceMotion, progress]);

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      // The same screen reader wording as the standard tab bar: VoiceOver does not
      // announce role "tab" properly, so iOS gets a button named "Home, tab, 1 of 5"
      role={Platform.OS === 'ios' ? 'button' : 'tab'}
      aria-label={Platform.OS === 'ios' ? `${label}, tab, ${position} of ${count}` : label}
      aria-selected={focused}
      // iOS shows the label large on long press when the text size is very large
      accessibilityLargeContentTitle={label}
      accessibilityShowsLargeContentViewer
      style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
    >
      <View style={styles.iconSlot}>
        <Animated.View style={[styles.pill, { opacity: progress, transform: [{ scaleX }] }]} />
        {icon}
      </View>
      <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.label, focused && styles.labelActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: SIDE_MARGIN,
    right: SIDE_MARGIN,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  // The shadow sits on its own view: the bar itself clips its corners
  shadow: {
    width: '100%',
    maxWidth: MAX_WIDTH,
    borderRadius: BAR_HEIGHT / 2,
    boxShadow: '0px 10px 28px rgba(59, 47, 38, 0.16), 0px 2px 6px rgba(59, 47, 38, 0.08)',
  },
  bar: {
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  barEdge: { borderWidth: 1, borderColor: 'rgba(231, 220, 200, 0.9)' },
  glass: { borderRadius: BAR_HEIGHT / 2, borderCurve: 'continuous' },
  solid: { backgroundColor: colors.surface },
  frosted: { backgroundColor: 'rgba(255, 255, 255, 0.92)' },
  veil: { backgroundColor: 'rgba(255, 255, 255, 0.45)' },
  veilWeb: { backgroundColor: 'rgba(255, 255, 255, 0.5)' },
  item: { flex: 1, height: BAR_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: 2 },
  itemPressed: { opacity: 0.6 },
  iconSlot: { width: 52, height: 30, alignItems: 'center', justifyContent: 'center' },
  pill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radii.pill, backgroundColor: colors.primary },
  // Caption size, the smallest text size of docs/design/StyleGuide.md
  label: { fontSize: fontSize.caption, fontWeight: fontWeight.semibold, color: INACTIVE_ICON },
  labelActive: { color: colors.primary, fontWeight: fontWeight.heavy },
});
