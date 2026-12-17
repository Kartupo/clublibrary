import { useEffect, useRef } from 'react';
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
  onOpenClub: (clubId: number) => void;
  // Shown once after a request was sent from M-17
  justSent?: boolean;
  // Changes when the screen comes back into view, e.g. after sending a request
  refreshKey?: number;
};

const STATUS: Record<ClubRequest['status'], { label: string; tone: 'accent' | 'success' | 'neutral' }> = {
  pending: { label: 'Pending', tone: 'accent' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'neutral' },
};

// My requests (M-18, FR-26): every club request of the user with its status and, for a
// rejected one, the administrator's reason. A new club is requested from here (M-17), with the
// button pinned under the list.
export default function MyRequestsScreen({ onBack, onSessionEnded, onRequestClub, onOpenClub, justSent, refreshKey = 0 }: Props) {
  const insets = useSafeInsets();
  const { state, refreshing, refresh, retry, reload } = useRemoteData('my-club-requests', fetchMyClubRequests, onSessionEnded);
  const firstKey = useRef(refreshKey);

  useEffect(() => {
    if (refreshKey === firstKey.current) return;
    firstKey.current = refreshKey;
    void reload();
  }, [refreshKey, reload]);

  return (
    <View style={styles.screen}>
      <ScreenHeader title="My requests" onBack={onBack} />
      <ScrollView
        style={styles.list}
        contentContainerStyle={[styles.content, { paddingBottom: spacing.lg }]}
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
          // No button of its own: the one pinned below does it
          <EmptyState
            icon="file-text"
            title="No club requests yet"
            message="Ask to start a new club or project team with the button below."
          />
        ) : null}
        {state.status === 'ready'
          ? state.data.map((req) => {
              const status = STATUS[req.status] ?? STATUS.pending;
              const sentOn = formatPostDate(req.created_at);
              return (
                <View key={req.id} style={styles.row}>
                  <View
                    style={styles.request}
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
                  {req.status === 'approved' ? (
                    <Button title="Open club" accessibilityLabel={`Open club ${req.name}`} variant="outline" onPress={() => onOpenClub(req.id)} />
                  ) : null}
                </View>
              );
            })
          : null}
      </ScrollView>
      {/* Stays in reach however long the list is, and while it loads or fails to */}
      <View style={[styles.bar, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.barInner}>
          <Button title="Request a new club" icon="plus" onPress={onRequestClub} />
          <Text style={styles.barNote}>An administrator reviews each request</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { flex: 1 },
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
  request: { gap: 4 },
  row: { gap: 10, padding: 14, borderRadius: radii.row, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface },
  rowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  name: { flex: 1, fontSize: fontSize.body, fontWeight: fontWeight.bold, color: colors.text },
  meta: { fontSize: fontSize.label, color: colors.muted },
  reason: { fontSize: fontSize.subtitle, color: colors.text, marginTop: 4 },
  bar: {
    paddingTop: 12,
    paddingHorizontal: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    backgroundColor: colors.surface,
    boxShadow: '0px -4px 14px rgba(59, 47, 38, 0.06)',
  },
  barInner: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', gap: 6 },
  // Grey on white: 5.1:1 (NFR-13)
  barNote: { fontSize: fontSize.caption, color: colors.muted, textAlign: 'center' },
});
