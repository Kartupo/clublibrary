import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useSafeInsets } from '../hooks/useSafeInsets';
import { colors, contentMaxWidth, fontSize, fontWeight, radii, scene, spacing } from '../theme';
import { DecorativeIcon, type FeatherIconName } from './ui';

type Props = {
  title: string;
  // Drawn instead of the title text (the Home tab shows the logo); it names itself for screen readers
  titleNode?: ReactNode;
  subtitle?: string;
  // For a club, whose name is written nowhere else on its page: the whole title, on more lines
  // and a little smaller when it is long
  wrapTitle?: boolean;
  // Round buttons at the right end, e.g. Discover's Filters or the Calendar's Today
  right?: ReactNode;
  // Sits across the lower edge of the band, half on it (Discover's Clubs / Events / Posts)
  bottom?: ReactNode;
  // A screen opened on top of the tabs (a club, someone's profile) gets a Back button and a
  // slightly smaller title, since names can be long
  onBack?: () => void;
  backLabel?: string;
  // "x" for forms that discard their changes (wireframes M-08, M-12, M-17)
  backIcon?: 'arrow-left' | 'x';
  // While a form is saving, leaving is not offered (the request would go on unseen)
  backDisabled?: boolean;
};

// More letters than this do not fit on two lines beside the header's buttons
const LONG_TITLE = 24;

// The top of each tab: the deep-teal scene of the log-in screen as a band with rounded lower
// corners, a large white title, and the tab's own actions as round terracotta buttons. It stays in
// place while the page scrolls under it. The status bar turns light over it (tabs layout).
export default function TabHeader({
  title,
  titleNode,
  subtitle,
  wrapTitle = false,
  right,
  bottom,
  onBack,
  backLabel = 'Back',
  backIcon = 'arrow-left',
  backDisabled = false,
}: Props) {
  const insets = useSafeInsets();
  return (
    <View style={styles.root}>
      <View style={[styles.band, { paddingTop: insets.top + 6 }, bottom ? styles.bandWithBottom : null]}>
        {/* A soft lighter glow in the corner, as on the log-in scene */}
        <View style={styles.glow} aria-hidden accessible={false} />
        <View style={styles.inner}>
          <View style={styles.row}>
            {onBack ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={backLabel}
                accessibilityState={{ disabled: backDisabled }}
                disabled={backDisabled}
                onPress={onBack}
                style={({ pressed }) => [styles.back, backDisabled && styles.disabled, pressed && styles.pressed]}
              >
                <DecorativeIcon name={backIcon} size={22} color={scene.text} />
              </Pressable>
            ) : null}
            <View style={styles.titles}>
              {titleNode ?? (
                <Text
                  style={[styles.title, onBack ? styles.titleCompact : null, wrapTitle && title.length > LONG_TITLE ? styles.titleLong : null]}
                  accessibilityRole="header"
                  numberOfLines={wrapTitle ? 4 : 1}
                  maxFontSizeMultiplier={1.4}
                >
                  {title}
                </Text>
              )}
              {subtitle ? (
                <Text style={styles.subtitle} numberOfLines={1} maxFontSizeMultiplier={1.4}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            {right ? <View style={styles.actions}>{right}</View> : null}
          </View>
        </View>
      </View>
      {bottom ? <View style={[styles.inner, styles.bottom]}>{bottom}</View> : null}
    </View>
  );
}

// A tab's page: its header above the screen
export function TabPage({ header, children }: { header: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.page}>
      {header}
      {children}
    </View>
  );
}

type HeaderButtonProps = {
  // What a screen reader says
  label: string;
  onPress: () => void;
  icon?: FeatherIconName;
  // Visible text, e.g. "Today"; makes the button a pill
  title?: string;
  // A count on the button's corner (e.g. filters in use); 0 hides it
  badge?: number;
  hint?: string;
};

// A round terracotta button with white symbols on the teal band, 48 px to touch (NFR-13).
export function HeaderButton({ label, onPress, icon, title, badge = 0, hint }: HeaderButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        title ? styles.textButton : null,
        pressed && styles.pressed,
      ]}
    >
      {icon ? <DecorativeIcon name={icon} size={20} color={colors.onPrimary} /> : null}
      {title ? (
        <Text style={styles.buttonText} maxFontSizeMultiplier={1.4}>
          {title}
        </Text>
      ) : null}
      {badge > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  root: { backgroundColor: colors.background },
  band: {
    overflow: 'hidden',
    paddingBottom: spacing.lg,
    borderBottomLeftRadius: radii.large,
    borderBottomRightRadius: radii.large,
    backgroundColor: scene.background,
  },
  // Room for the half of `bottom` that lies on the band
  bandWithBottom: { paddingBottom: spacing.lg + 24 },
  glow: {
    position: 'absolute',
    top: -80,
    right: -60,
    width: 260,
    height: 260,
    borderRadius: radii.pill,
    backgroundColor: scene.glow,
    opacity: 0.55,
  },
  inner: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', paddingHorizontal: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 52 },
  titles: { flex: 1, gap: 2 },
  title: { fontSize: fontSize.display, fontWeight: fontWeight.heavy, letterSpacing: -0.6, color: scene.text },
  titleCompact: { fontSize: fontSize.headline, letterSpacing: -0.4 },
  titleLong: { fontSize: fontSize.heading, letterSpacing: -0.2 },
  // A see-through circle: navigation, unlike the terracotta action buttons
  back: {
    width: 48,
    height: 48,
    borderRadius: radii.pill,
    marginLeft: -4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  // White at 80 %: 9:1 on the teal band
  subtitle: { fontSize: fontSize.label, color: 'rgba(255, 255, 255, 0.8)' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bottom: { marginTop: -24 },
  button: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    // Accent is only ever a fill with white on it (StyleGuide §1); white on it reaches 5.3:1
    backgroundColor: colors.accent,
    boxShadow: '0px 2px 8px rgba(0, 0, 0, 0.18)',
  },
  textButton: { flexDirection: 'row', gap: 6, paddingHorizontal: 18 },
  buttonText: { fontSize: fontSize.subtitle, fontWeight: fontWeight.bold, color: colors.onPrimary },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 20,
    height: 20,
    borderRadius: radii.pill,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.accent,
  },
  badgeText: { fontSize: fontSize.caption, fontWeight: fontWeight.heavy, color: colors.text },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.4 },
});
