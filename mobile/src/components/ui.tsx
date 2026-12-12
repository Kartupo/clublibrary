import Feather from '@expo/vector-icons/Feather';
import type { ComponentProps, ReactNode, Ref } from 'react';
import {
  ActivityIndicator,
  Animated,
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
  disabled?: boolean;
  // Icon before the title (not on links)
  icon?: FeatherIconName;
};

export function Button({ title, onPress, loading, variant = 'primary', disabled, icon }: ButtonProps) {
  const isLink = variant === 'link';
  const isSoft = variant === 'soft' || variant === 'softDanger';
  const isBordered = variant === 'outline' || variant === 'danger' || isSoft;
  const isSand = variant === 'sand';
  const contentColor =
    variant === 'danger' || variant === 'softDanger'
      ? colors.error
      : variant === 'outline' || isSand
        ? colors.text
        : isLink || variant === 'soft'
          ? colors.primary
          : colors.onPrimary;
  const inactive = Boolean(disabled || loading);
  const press = usePressScale();

  return (
    // Held buttons shrink a little (not links: they are text). A transform does not move
    // anything around the button.
    <Animated.View style={isLink ? undefined : press.style}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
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
          // Pressed buttons also change colour, as before
          pressed && (isBordered && !isSoft ? styles.borderedPressed : styles.pressed),
          inactive && styles.disabled,
        ]}
      >
        {loading ? (
          <ActivityIndicator color={contentColor} />
        ) : isBordered ? (
          <View style={styles.borderedContent}>
            {icon ? <DecorativeIcon name={icon} color={contentColor} /> : null}
            <Text style={[styles.borderedText, { color: contentColor }]}>{title}</Text>
          </View>
        ) : icon && !isLink ? (
          <View style={styles.borderedContent}>
            <DecorativeIcon name={icon} color={contentColor} />
            <Text style={isSand ? styles.sandText : styles.primaryText}>{title}</Text>
          </View>
        ) : (
          <Text style={isLink ? styles.linkText : isSand ? styles.sandText : styles.primaryText}>{title}</Text>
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
  ref?: Ref<TextInputInstance>;
};

export function TextField({ label, error, variant = 'default', labelAside, ref, style, ...props }: TextFieldProps) {
  const glass = variant === 'glass';
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, glass && styles.labelGlass]}>{label}</Text>
        {labelAside}
      </View>
      <TextInput
        ref={ref}
        style={[
          styles.input,
          glass && styles.inputGlass,
          error ? (glass ? styles.inputErrorGlass : styles.inputError) : null,
          // A screen's own style (e.g. a taller box for long text) adds to the field's look
          style,
        ]}
        placeholderTextColor={glass ? scene.placeholder : colors.muted}
        selectionColor={glass ? colors.sand : undefined}
        keyboardAppearance={glass ? 'dark' : undefined}
        // Screen readers name the field after its visible label, and read its error with it
        accessibilityLabel={label}
        accessibilityHint={error || undefined}
        aria-invalid={error ? true : undefined}
        {...props}
      />
      {error ? <Text style={[styles.error, glass && styles.errorGlass]}>{error}</Text> : null}
    </View>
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
  accentButton: { backgroundColor: colors.accent },
  pressed: { opacity: 0.75 },
  borderedPressed: { backgroundColor: colors.wash },
  primaryText: { color: colors.onPrimary, fontSize: fontSize.body, fontWeight: fontWeight.semibold },
  linkText: { color: colors.primary, fontSize: fontSize.subtitle },
  sandText: { color: colors.text, fontSize: fontSize.body, fontWeight: fontWeight.bold },
  borderedContent: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  borderedText: { fontSize: fontSize.subtitle, fontWeight: fontWeight.bold },
  disabled: { opacity: 0.6 },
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
  error: { color: colors.error, fontSize: fontSize.small, marginTop: 4 },
  errorGlass: { color: scene.error },
});
