import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { fetchMyClubRequests, type ClubRequest } from '../api/clubs';
import { Badge } from '../components/Badges';
import { EmptyState, StateView } from '../components/Feedback';
import ScreenHeader from '../components/ScreenHeader';
import { Button } from '../components/ui';
import { CATEGORY, formatPostDate, KIND } from '../display';
import { useRemoteData } from '../hooks/useRemoteData';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { colors, contentMaxWidth, fontSize, fontWeight, radii, spacing } from '../theme';

type Props = {
  onBack: () => void;
  onSessionEnded: (message: string) => void;
  onRequestClub: () => void;
  // Shown once after a request was sent from M-17
  justSent?: boolean;
};

const STATUS: Record<ClubRequest['status'], { label: string; tone: 'accent' | 'success' | 'neutral' }> = {
  pending: { label: 'Pending', tone: 'accent' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'neutral' },
};

// My requests (M-18, FR-26): every club request of the user with its status and, for a
// rejected one, the administrator's reason.
export default function MyRequestsScreen({ onBack, onSessionEnded, onRequestClub, justSent }: Props) {
  const insets = useSafeInsets();
  const { state, refreshing, refresh, retry } = useRemoteData('my-club-requests', fetchMyClubRequests, onSessionEnded);

  return (
    <View style={styles.screen}>
      <ScreenHeader title="My requests" onBack={onBack} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />
        }
      >
        {justSent ? (
          <Text style={styles.sent} accessibilityLiveRegion="polite" role="status">
            Request sent. An administrator will review it; you become the Captain once it is approved.
          </Text>
        ) : null}
        <StateView state={state} onRetry={retry} loadingLabel="Loading your requests" />
        {state.status === 'ready' && state.refreshError ? <Text style={styles.error}>{state.refreshError}</Text> : null}
        {state.status === 'ready' && state.data.length === 0 ? (
          <EmptyState
            icon="file-text"
            title="No club requests yet"
            message="Ask to start a new club or project team. An administrator reviews each request."
            actionLabel="Request a club"
            onAction={onRequestClub}
          />
        ) : null}
        {state.status === 'ready'
          ? state.data.map((req) => {
              const status = STATUS[req.status] ?? STATUS.pending;
              const sentOn = formatPostDate(req.created_at);
              return (
                <View
                  key={req.id}
                  style={styles.row}
                  accessible
                  accessibilityLabel={[
                    `${req.name}, ${status.label}`,
                    `${KIND[req.kind]}, ${CATEGORY[req.category]?.label ?? req.category}`,
                    sentOn ? `sent ${sentOn}` : '',
                    req.status === 'rejected' && req.rejection_reason ? `Reason: ${req.rejection_reason}` : '',
                  ]
                    .filter(Boolean)
                    .join('. ')}
                >
                  <View style={styles.rowHead}>
                    <Text style={styles.name}>{req.name}</Text>
                    <Badge label={status.label} tone={status.tone} />
                  </View>
                  <Text style={styles.meta}>
                    {KIND[req.kind]} · {CATEGORY[req.category]?.label ?? req.category}
                    {sentOn ? ` · sent ${sentOn}` : ''}
                  </Text>
                  {req.status === 'rejected' && req.rejection_reason ? (
                    <Text style={styles.reason}>Reason: {req.rejection_reason}</Text>
                  ) : null}
                </View>
              );
            })
          : null}
        {state.status === 'ready' && state.data.length > 0 ? (
          <Button title="Request another club" variant="outline" icon="plus" onPress={onRequestClub} />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', padding: spacing.md, gap: spacing.sm },
  sent: {
    padding: 12,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: colors.successWash,
    color: colors.success,
    fontSize: fontSize.subtitle,
    lineHeight: 21,
  },
  error: { fontSize: fontSize.subtitle, color: colors.error, textAlign: 'center' },
  row: { gap: 4, padding: 14, borderRadius: radii.row, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface },
  rowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  name: { flex: 1, fontSize: fontSize.body, fontWeight: fontWeight.bold, color: colors.text },
  meta: { fontSize: fontSize.label, color: colors.muted },
  reason: { fontSize: fontSize.subtitle, color: colors.text, marginTop: 4 },
});
