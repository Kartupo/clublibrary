import type { ReactNode, Ref } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, type TextInstance } from 'react-native';

import type { Feedback } from '../hooks/useAction';
import type { RemoteState } from '../hooks/useRemoteData';
import { colors, effects, fontSize, fontWeight, iconSize, radii, spacing } from '../theme';
import { Skeleton } from './Skeleton';
import { Button, DecorativeIcon, type FeatherIconName } from './ui';

export const cardShadowStyle = { boxShadow: effects.cardShadow } as const;

// The result of an action: green on success, red on failure, read out by screen readers
export function FeedbackText({ feedback }: { feedback: Feedback | null }) {
  if (!feedback) return null;
  const success = feedback.kind === 'success';
  return (
    <View
      style={[styles.feedback, success ? styles.feedbackSuccess : styles.feedbackError]}
      accessibilityLiveRegion="polite"
      role={success ? 'status' : 'alert'}
    >
      <DecorativeIcon name={success ? 'check-circle' : 'alert-circle'} color={success ? colors.success : colors.error} />
      <Text style={[styles.feedbackText, { color: success ? colors.success : colors.error }]}>{feedback.text}</Text>
    </View>
  );
}

type StateViewProps = {
  state: RemoteState<unknown>;
  onRetry: () => void;
  loadingLabel: string;
  // Shown for a 404 instead of the server's words, e.g. "This club does not exist."
  missingText?: string;
  // Placeholder shapes of the content (components/Skeleton) shown instead of a spinner
  skeleton?: ReactNode;
};

// Loading, failed and not-found states of a screen. Renders nothing once the data is ready.
export function StateView({ state, onRetry, loadingLabel, missingText, skeleton }: StateViewProps) {
  if (state.status === 'ready') return null;
  if (state.status === 'loading') {
    if (skeleton) return <Skeleton label={loadingLabel}>{skeleton}</Skeleton>;
    return (
      <View style={styles.center} accessible accessibilityLabel={loadingLabel} accessibilityState={{ busy: true }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  const failed = state.reason === 'failed';
  return (
    <View style={styles.center}>
      <Text style={failed ? styles.error : styles.missing} accessibilityLiveRegion="polite" role="alert">
        {state.reason === 'not_found' && missingText ? missingText : state.message}
      </Text>
      {failed ? <Button title="Try again" variant="outline" icon="refresh-cw" onPress={onRetry} /> : null}
    </View>
  );
}

// "Nothing here yet" with one way forward: an icon in a soft circle, a title, a line of help and
// an action. The one look of every empty screen and list (StyleGuide §4 "Empty state").
export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
  titleRef,
}: {
  icon: FeatherIconName;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  // To take a screen reader to it
  titleRef?: Ref<TextInstance>;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <DecorativeIcon name={icon} size={iconSize.md} color={colors.primary} />
      </View>
      <Text ref={titleRef} style={styles.emptyTitle} accessibilityRole="header">
        {title}
      </Text>
      {message ? <Text style={styles.emptyMessage}>{message}</Text> : null}
      {actionLabel && onAction ? <Button title={actionLabel} variant="outline" onPress={onAction} /> : null}
    </View>
  );
}

// Style guide progress bar: 6 px, sand track, teal fill, percentage on the right (FR-65)
export function ProgressBar({ fraction, label }: { fraction: number; label: string }) {
  const percent = Math.round(Math.max(0, Math.min(1, fraction)) * 100);
  return (
    <View
      style={styles.progressRow}
      accessible
      accessibilityLabel={`${label} upload`}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: percent }}
    >
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${percent}%` }]} />
      </View>
      <Text style={styles.progressText}>{percent}%</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  feedback: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: 12,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  feedbackSuccess: { backgroundColor: colors.successWash, borderColor: colors.successEdge },
  feedbackError: { backgroundColor: colors.errorWash, borderColor: colors.errorEdge },
  feedbackText: { flex: 1, fontSize: fontSize.subtitle, lineHeight: 21 },
  center: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl, paddingHorizontal: spacing.md },
  error: { fontSize: fontSize.subtitle, color: colors.error, textAlign: 'center' },
  missing: { fontSize: fontSize.subtitle, color: colors.muted, textAlign: 'center' },
  empty: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.hairline,
    borderRadius: radii.card,
  },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
    backgroundColor: colors.wash,
  },
  emptyTitle: { fontSize: fontSize.lead, fontWeight: fontWeight.heavy, color: colors.text, textAlign: 'center' },
  emptyMessage: { fontSize: fontSize.label, lineHeight: 20, color: colors.muted, textAlign: 'center', marginBottom: spacing.xs },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  progressTrack: { flex: 1, height: 6, borderRadius: radii.pill, backgroundColor: colors.sand, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: radii.pill, backgroundColor: colors.primary },
  progressText: { width: 40, textAlign: 'right', fontSize: fontSize.caption, color: colors.muted },
});
