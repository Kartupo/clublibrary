import Feather from '@expo/vector-icons/Feather';
import { useRef, useState, type ComponentProps, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  type TextInputInstance,
} from 'react-native';

import { colors, fontSize, fontWeight, iconSize, radii, scene } from '../theme';
import { usePressScale } from './Motion';

export { colors };

export type FeatherIconName = ComponentProps<typeof Feather>['name'];

type IconProps = {
  name: FeatherIconName;
  color: string;
  size?: number;
};

// An icon shown next to text that says the same thing, so screen readers skip it
// (aria-hidden works on iOS, Android and the web). Icons keep their size when the
// system text size grows.
export function DecorativeIcon({ name, color, size = iconSize.sm }: IconProps) {
  return <Feather name={name} size={size} color={color} accessible={false} aria-hidden />;
}

type ButtonProps = {
  title: string;
  onPress: () => void;
  loading?: boolean;
  // outline: white with a light sand border, like the secondary buttons of the web interface
  // danger: an outline button for actions such as Log out, with the text in the error colour
  // sand: the main button on the dark scene before login, as on the web's form card
  // accent: filled terracotta, for the one action a screen highlights (StyleGuide §1)
  // soft, softDanger: pale teal and pale red, for coloured actions beside a screen's main button
  variant?: 'primary' | 'link' | 'outline' | 'danger' | 'sand' | 'accent' | 'soft' | 'softDanger';
  // Cannot be pressed, and will not be in a moment (Request sent): sand with dark text
  disabled?: boolean;
  // Cannot be pressed while another action runs: it only fades, so it does not turn sand and back
  waiting?: boolean;
  // Icon before the title (not on links)
  icon?: FeatherIconName;
  // Draws only the icon, in a square; the title is then what a screen reader says
  iconOnly?: boolean;
  // For a screen reader when the title alone does not say enough, e.g. "Follow ITU Robotics".
  // Starts with the title, so voice control still finds the button by what is written on it.
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

export function Button({
  title,
  onPress,
  loading,
  variant = 'primary',
  disabled,
  waiting,
  icon,
  iconOnly = false,
  accessibilityLabel = title,
  accessibilityHint,
}: ButtonProps) {
  const isLink = variant === 'link';
  const isSoft = variant === 'soft' || variant === 'softDanger';
  const isBordered = variant === 'outline' || variant === 'danger' || isSoft;
  const isSand = variant === 'sand';
  // The sand button is sand already and links are only text, so these two fade instead
  const isOff = Boolean(disabled) && !loading && !isSand && !isLink;
  const contentColor = isOff
    ? colors.text
    : variant === 'danger' || variant === 'softDanger'
      ? colors.error
      : variant === 'outline' || isSand
        ? colors.text
        : isLink || variant === 'soft'
          ? colors.primary
          : colors.onPrimary;
  const inactive = Boolean(disabled || loading || waiting);
  const press = usePressScale();
  const textStyle = isBordered ? styles.borderedText : isLink ? styles.linkText : isSand ? styles.sandText : styles.primaryText;
  const text = <Text style={[textStyle, { color: contentColor }]}>{title}</Text>;
  const content =
    icon && iconOnly ? (
      <DecorativeIcon name={icon} size={22} color={contentColor} />
    ) : icon && !isLink ? (
      <View style={styles.iconAndText}>
        <DecorativeIcon name={icon} color={contentColor} />
        {text}
      </View>
    ) : (
      text
    );

  return (
    // Held buttons shrink a little (not links: they are text). A transform does not move
    // anything around the button.
    <Animated.View style={isLink ? undefined : press.style}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: inactive, busy: Boolean(loading) }}
        onPress={onPress}
        {...(isLink ? null : press.handlers)}
        disabled={inactive}
        style={({ pressed }) => [
          styles.button,
          isLink
            ? styles.linkButton
            : isBordered
              ? styles.borderedButton
              : isSand
                ? styles.sandButton
                : variant === 'accent'
                  ? styles.accentButton
                  : styles.primaryButton,
          variant === 'soft' && styles.softButton,
          variant === 'softDanger' && styles.softDangerButton,
          iconOnly && styles.iconButton,
          // Pressed buttons also change colour, as before
          pressed && (isBordered && !isSoft ? styles.borderedPressed : styles.pressed),
          isOff ? styles.off : inactive && styles.faded,
        ]}
      >
        {loading ? (
          // The label stays in place, unseen, so the button and what is beside it keep their size
          <>
            <View style={styles.unseen} aria-hidden>
              {content}
            </View>
            <View style={styles.spinner}>
              <ActivityIndicator color={contentColor} />
            </View>
          </>
        ) : (
          content
        )}
      </Pressable>
    </Animated.View>
  );
}

type TextLinkProps = {
  title: string;
  onPress: () => void;
  // light: white and underlined, for the dark glass card before login (as on the web)
  tone?: 'primary' | 'light';
  // inline: the link sits in a line of text (e.g. next to a field label) and keeps the height
  // of that line; its touch area is only widened around the text
  inline?: boolean;
};

// A text link. On its own it is 48 px tall to touch (NFR-13), although the text is small.
export function TextLink({ title, onPress, tone = 'primary', inline }: TextLinkProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={title}
      hitSlop={inline ? { top: 14, bottom: 14, left: 10, right: 10 } : { left: 10, right: 10 }}
      style={({ pressed }) => [!inline && styles.textLinkTarget, pressed && styles.pressed]}
    >
      <Text style={[styles.textLink, tone === 'light' ? styles.textLinkLight : styles.textLinkPrimary]}>{title}</Text>
    </Pressable>
  );
}

type TextFieldProps = TextInputProps & {
  label: string;
  error?: string;
  // glass: light text on the dark glass card before login (frontend .auth-card inputs)
  variant?: 'default' | 'glass';
  // Shown at the right end of the label row, e.g. a "Forgot password?" link (as on the web)
  labelAside?: ReactNode;
  // A rule to know before typing, under the field; an error takes its place
  hint?: string;
  // The most characters allowed: counts what is typed (without spaces around it) under the field
  max?: number;
  ref?: Ref<TextInputInstance>;
};

// A password (secureTextEntry) gets an eye at its right end that shows and hides what is typed.
export function TextField({
  label,
  error,
  hint,
  max,
  variant = 'default',
  labelAside,
  ref,
  style,
  secureTextEntry = false,
  ...props
}: TextFieldProps) {
  const glass = variant === 'glass';
  const [shown, setShown] = useState(false);
  // iOS empties a password field at the first letter typed after it was hidden again. What was
  // there is kept for that one letter.
  const beforeHiding = useRef('');

  function toggleShown() {
    if (shown && Platform.OS === 'ios') beforeHiding.current = props.value ?? '';
    setShown(!shown);
  }

  function changePassword(text: string) {
    const before = beforeHiding.current;
    beforeHiding.current = '';
    props.onChangeText?.(before.length > 1 && text.length === 1 ? before + text : text);
  }

  const length = (props.value ?? '').trim().length;
  const below = error || hint;

  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, glass && styles.labelGlass]}>{label}</Text>
        {labelAside}
      </View>
      <View>
        <TextInput
          ref={ref}
          style={[
            styles.input,
            glass && styles.inputGlass,
            error ? (glass ? styles.inputErrorGlass : styles.inputError) : null,
            secureTextEntry && styles.inputWithEye,
            // A screen's own style (e.g. a taller box for long text) adds to the field's look
            style,
          ]}
          placeholderTextColor={glass ? scene.placeholder : colors.muted}
          selectionColor={glass ? colors.sand : undefined}
          keyboardAppearance={glass ? 'dark' : undefined}
          // Screen readers name the field after its visible label, and read its error with it
          accessibilityLabel={label}
          accessibilityHint={below || undefined}
          aria-invalid={error ? true : undefined}
          secureTextEntry={secureTextEntry && !shown}
          // While it is shown, the keyboard must not write a password like a sentence
          {...(secureTextEntry ? { autoCapitalize: 'none', autoCorrect: false, spellCheck: false } : null)}
          {...props}
          {...(secureTextEntry ? { onChangeText: changePassword } : null)}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${shown ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
            onPress={toggleShown}
            style={({ pressed }) => [styles.eye, pressed && styles.pressed]}
          >
            <DecorativeIcon name={shown ? 'eye-off' : 'eye'} size={20} color={glass ? scene.text : colors.muted} />
          </Pressable>
        ) : null}
      </View>
      {below || max ? (
        <View style={styles.below}>
          {below ? (
            <Text style={[error ? styles.error : styles.hint, glass && (error ? styles.errorGlass : styles.hintGlass)]}>{below}</Text>
          ) : null}
          {max ? <CharacterCount length={length} max={max} /> : null}
        </View>
      ) : null}
    </View>
  );
}

// "224/5000" under a long text, at the right; red and bold once it is too long
export function CharacterCount({ length, max }: { length: number; max: number }) {
  return (
    <Text style={[styles.count, length > max && styles.countOver]} accessibilityLabel={`${length} of ${max} characters`}>
      {length}/{max}
    </Text>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 48, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  primaryButton: { backgroundColor: colors.primary },
  linkButton: { backgroundColor: 'transparent' },
  borderedButton: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hairline, borderRadius: radii.control },
  softButton: { backgroundColor: colors.successWash, borderColor: colors.successEdge },
  softDangerButton: { backgroundColor: colors.errorWash, borderColor: colors.errorEdge },
  sandButton: { backgroundColor: colors.sand },
  iconButton: { width: 48, paddingHorizontal: 0 },
  accentButton: { backgroundColor: colors.accent },
  pressed: { opacity: 0.75 },
  borderedPressed: { backgroundColor: colors.wash },
  primaryText: { fontSize: fontSize.body, fontWeight: fontWeight.semibold },
  linkText: { fontSize: fontSize.subtitle },
  sandText: { fontSize: fontSize.body, fontWeight: fontWeight.bold },
  iconAndText: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  unseen: { opacity: 0 },
  spinner: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  borderedText: { fontSize: fontSize.subtitle, fontWeight: fontWeight.bold },
  // Text on sand reaches 8.1:1 (StyleGuide §1)
  off: { backgroundColor: colors.sand, borderColor: colors.sand },
  faded: { opacity: 0.6 },
  textLinkTarget: { minHeight: 48, justifyContent: 'center' },
  textLink: { fontSize: fontSize.subtitle },
  textLinkPrimary: { color: colors.primary },
  // White, bold and underlined: readable over every part of the scene behind the glass
  textLinkLight: { color: scene.text, fontWeight: fontWeight.semibold, textDecorationLine: 'underline' },
  field: { marginBottom: 14 },
  labelRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 6 },
  label: { fontSize: fontSize.label, fontWeight: fontWeight.medium, color: colors.text },
  labelGlass: { color: scene.text },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    minHeight: 48,
    fontSize: fontSize.body,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  inputGlass: { borderColor: scene.inputBorder, backgroundColor: scene.inputBackground, color: scene.text },
  inputError: { borderColor: colors.error },
  inputErrorGlass: { borderColor: scene.error },
  // Room for the eye, so a long password does not run under it
  inputWithEye: { paddingRight: 48 },
  eye: { position: 'absolute', top: 0, right: 0, bottom: 0, width: 48, alignItems: 'center', justifyContent: 'center' },
  below: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 4 },
  error: { flexShrink: 1, color: colors.error, fontSize: fontSize.small },
  errorGlass: { color: scene.error },
  hint: { flexShrink: 1, color: colors.muted, fontSize: fontSize.small },
  hintGlass: { color: scene.textMuted },
  count: { marginLeft: 'auto', color: colors.muted, fontSize: fontSize.caption },
  countOver: { color: colors.error, fontWeight: fontWeight.bold },
});
