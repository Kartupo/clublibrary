import { useRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';

import { foldTurkish } from '../api/discover';
import { INTERESTS_MAX } from '../api/users';
import { interestList } from '../display';
import { colors, fontSize, fontWeight, radii, spacing } from '../theme';
import { tagColorAt } from './InterestChips';
import { CharacterCount, DecorativeIcon } from './ui';

// Common interests to add with one tap. The next ones move up as these are taken.
export const INTEREST_SUGGESTIONS = [
  'Robotics',
  'Music',
  'Photography',
  'Volleyball',
  'Theatre',
  'Entrepreneurship',
  'Software',
  'Sailing',
  'Chess',
  'Design',
  'Sustainability',
  'Volunteering',
];
const SUGGESTIONS_SHOWN = 6;

// Adds what was typed to the list. Commas still separate several interests, since they are
// saved as one comma-separated text; one that is there already (in any case) is not added twice.
export function withInterests(current: string[], typed: string) {
  const next = [...current];
  for (const item of interestList(typed)) {
    if (!next.some((other) => foldTurkish(other) === foldTurkish(item))) next.push(item);
  }
  return next;
}

type Props = {
  interests: string[];
  onChange: (interests: string[]) => void;
  // The text not added yet. The screen keeps it, so Save can include it.
  draft: string;
  onChangeDraft: (draft: string) => void;
  error?: string;
  disabled?: boolean;
};

// The interests as tags inside one field: type one and tap Add (or the keyboard's Done, or a
// comma), tap its x to remove it, or tap a suggestion.
export default function InterestsField({ interests, onChange, draft, onChangeDraft, error, disabled = false }: Props) {
  const inputRef = useRef<TextInputInstance>(null);
  const hasDraft = draft.trim().length > 0;
  const taken = new Set(interests.map(foldTurkish));
  const suggestions = INTEREST_SUGGESTIONS.filter((item) => !taken.has(foldTurkish(item))).slice(0, SUGGESTIONS_SHOWN);

  function addDraft() {
    if (hasDraft) onChange(withInterests(interests, draft));
    onChangeDraft('');
  }

  function handleChangeText(text: string) {
    const lastComma = text.lastIndexOf(',');
    if (lastComma === -1) {
      onChangeDraft(text);
      return;
    }
    // Everything before the comma is finished; what follows is still being typed
    onChange(withInterests(interests, text.slice(0, lastComma)));
    onChangeDraft(text.slice(lastComma + 1).trimStart());
  }

  return (
    <View>
      {/* A tap anywhere in the box starts typing, as in a plain text field. Screen readers use the input itself. */}
      <Pressable
        accessible={false}
        focusable={false}
        onPress={() => inputRef.current?.focus()}
        style={[styles.box, error ? styles.boxError : null]}
      >
        {interests.length > 0 ? (
          <View style={styles.tags}>
            {interests.map((item, index) => {
              const color = tagColorAt(index);
              return (
                <View key={`${index}-${item}`} style={[styles.tag, { borderColor: color }]}>
                  <View style={[styles.dot, { backgroundColor: color }]} accessible={false} aria-hidden />
                  <Text style={styles.tagText}>{item}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${item}`}
                    disabled={disabled}
                    hitSlop={TAG_HIT_SLOP}
                    onPress={() => onChange(interests.filter((_, other) => other !== index))}
                    style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
                  >
                    <DecorativeIcon name="x" size={14} color={colors.muted} />
                  </Pressable>
                </View>
              );
            })}
          </View>
        ) : null}

        <View style={styles.inputRow}>
          <TextInput
            ref={inputRef}
            style={styles.input}
            value={draft}
            onChangeText={handleChangeText}
            onSubmitEditing={addDraft}
            // Done adds the interest and keeps the keyboard for the next one; with nothing typed it closes
            submitBehavior={hasDraft ? 'submit' : 'blurAndSubmit'}
            returnKeyType="done"
            editable={!disabled}
            placeholder="Add an interest"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Add an interest"
            accessibilityHint={error || undefined}
            aria-invalid={error ? true : undefined}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add interest"
            accessibilityState={{ disabled: disabled || !hasDraft }}
            disabled={disabled || !hasDraft}
            hitSlop={TAG_HIT_SLOP}
            onPress={addDraft}
            style={({ pressed }) => [styles.add, !hasDraft ? styles.addInactive : disabled && styles.faded, pressed && styles.pressed]}
          >
            <DecorativeIcon name="plus" size={16} color={hasDraft ? colors.primary : colors.text} />
            <Text style={[styles.addText, !hasDraft && styles.addTextInactive]}>Add</Text>
          </Pressable>
        </View>
      </Pressable>
      <View style={styles.below}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {/* They are saved as one text, so the commas between them count too */}
        <CharacterCount length={withInterests(interests, draft).join(', ').length} max={INTERESTS_MAX} />
      </View>

      {suggestions.length > 0 ? (
        <>
          <Text style={styles.suggestionsTitle}>Suggestions</Text>
          <View style={styles.suggestions}>
            {suggestions.map((item) => (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityLabel={`Add ${item}`}
                disabled={disabled}
                hitSlop={TAG_HIT_SLOP}
                onPress={() => onChange(withInterests(interests, item))}
                style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}
              >
                <DecorativeIcon name="plus" size={14} color={colors.primary} />
                <Text style={styles.suggestionText}>{item}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

// Tags, suggestions and Add are drawn 36 px tall with 12 px between rows, so each can take
// 6 px more on every side to reach 48 px to touch (NFR-13) without overlapping the next one
const TAG_HEIGHT = 36;
const TAG_HIT_SLOP = { top: 6, bottom: 6, left: 4, right: 4 };
const TAG_ROW_GAP = 12;

const styles = StyleSheet.create({
  box: {
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  boxError: { borderColor: colors.error },
  tags: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: TAG_ROW_GAP, paddingTop: 10 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    // A long interest wraps inside its tag instead of running past the field
    maxWidth: '100%',
    minHeight: TAG_HEIGHT,
    paddingLeft: 11,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    backgroundColor: colors.surface,
  },
  dot: { width: 7, height: 7, borderRadius: radii.pill },
  tagText: { flexShrink: 1, fontSize: fontSize.small, lineHeight: 20, fontWeight: fontWeight.semibold, color: colors.text },
  remove: { alignSelf: 'stretch', minWidth: 34, paddingRight: 4, alignItems: 'center', justifyContent: 'center' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: { flex: 1, minWidth: 0, minHeight: 52, paddingHorizontal: 2, fontSize: fontSize.body, color: colors.text },
  add: {
    minHeight: TAG_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.successEdge,
    backgroundColor: colors.successWash,
  },
  // Nothing typed yet: sand with dark text, like every button that cannot be pressed
  addInactive: { backgroundColor: colors.sand, borderColor: colors.sand },
  addText: { fontSize: fontSize.label, fontWeight: fontWeight.bold, color: colors.primary },
  addTextInactive: { color: colors.text },
  // While the profile is saving
  faded: { opacity: 0.6 },
  below: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 4 },
  error: { flexShrink: 1, fontSize: fontSize.small, color: colors.error },
  suggestionsTitle: { marginTop: spacing.md, marginBottom: spacing.sm, fontSize: fontSize.small, color: colors.muted },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: TAG_ROW_GAP },
  suggestion: {
    minHeight: TAG_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingLeft: 10,
    paddingRight: 13,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.successEdge,
    backgroundColor: colors.successWash,
  },
  suggestionText: { fontSize: fontSize.small, lineHeight: 20, fontWeight: fontWeight.semibold, color: colors.primary },
  pressed: { opacity: 0.6 },
});
