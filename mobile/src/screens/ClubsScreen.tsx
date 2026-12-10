import { useEffect, useRef } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { fetchMyClubs, type ClubCard, type MyClubs } from '../api/users';
import { Badge, RoleBadge } from '../components/Badges';
import { ClubBadge } from '../components/ClubBadge';
import { EmptyState, StateView } from '../components/Feedback';
import { Button, DecorativeIcon } from '../components/ui';
import { CATEGORY, KIND } from '../display';
import { useRemoteData } from '../hooks/useRemoteData';
import { colors, contentMaxWidth, spacing } from '../theme';

type Props = {
  onSessionEnded: (message: string) => void;
  onOpenClub: (clubId: number) => void;
  onRequestClub: () => void;
  onOpenMyRequests: () => void;
  onDiscover: () => void;
  // A Platform Administrator cannot request clubs (FR-40): the request section is hidden
  isAdmin?: boolean;
  // Changes when the tab comes back into view, so joins and follows made elsewhere show
  refreshKey?: number;
  bottomInset?: number;
};

// My clubs (M-13, WBS-10.2, FR-48): clubs the user is in with their role, clubs they
// follow, and join requests still waiting; plus the way to request a new club (M-17, M-18).
export default function ClubsScreen({
  onSessionEnded,
  onOpenClub,
  onRequestClub,
  onOpenMyRequests,
  onDiscover,
  isAdmin = false,
  refreshKey = 0,
  bottomInset = 0,
}: Props) {
  const { state, refreshing, refresh, retry, reload } = useRemoteData<MyClubs>(
    'my-clubs',
    fetchMyClubs,
    onSessionEnded,
  );
  const firstKey = useRef(refreshKey);

  useEffect(() => {
    if (refreshKey === firstKey.current) return;
    firstKey.current = refreshKey;
    void reload();
  }, [refreshKey, reload]);

  const clubs = state.status === 'ready' ? state.data : null;
  const empty = clubs && clubs.memberships.length + clubs.following.length + clubs.pending_requests.length === 0;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.lg + bottomInset }]}
      scrollIndicatorInsets={{ bottom: bottomInset }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <StateView state={state} onRetry={retry} loadingLabel="Loading your clubs" />
      {state.status === 'ready' && state.refreshError ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {state.refreshError}
        </Text>
      ) : null}

      {empty ? (
        <EmptyState
          icon="users"
          title="No clubs yet"
          message="Join or follow clubs and project teams to see them here."
          actionLabel="Discover clubs"
          onAction={onDiscover}
        />
      ) : null}

      {clubs && clubs.memberships.length > 0 ? (
        <Section title="Joined">
          {clubs.memberships.map(({ club, role }) => (
            <ClubRow
              key={club.id}
              club={club}
              onPress={() => onOpenClub(club.id)}
              trailing={<RoleBadge role={role} />}
            />
          ))}
        </Section>
      ) : null}

      {clubs && clubs.following.length > 0 ? (
        <Section title="Following">
          {clubs.following.map(({ club }) => (
            <ClubRow key={club.id} club={club} onPress={() => onOpenClub(club.id)} />
          ))}
        </Section>
      ) : null}

      {clubs && clubs.pending_requests.length > 0 ? (
        <Section title="Waiting for approval">
          {clubs.pending_requests.map(({ request_id, club }) => (
            <ClubRow
              key={request_id}
              club={club}
              onPress={() => onOpenClub(club.id)}
              trailing={<Badge label="Pending" tone="accent" />}
              note="Membership request sent. The Captain or a Manager will decide."
            />
          ))}
        </Section>
      ) : null}

      {/* At the bottom of the page: below the lists, or at the foot of the screen when they are short */}
      {isAdmin ? null : (
        <View style={styles.footer}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            Start a new club
          </Text>
          <Text style={styles.meta}>Ask for a new club or project team, then follow your requests here.</Text>
          <View style={styles.actions}>
            <View style={styles.action}>
              <Button title="Request a club" variant="outline" icon="plus" onPress={onRequestClub} />
            </View>
            <View style={styles.action}>
              <Button title="My requests" variant="outline" icon="file-text" onPress={onOpenMyRequests} />
            </View>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.list}>{children}</View>
    </View>
  );
}

function ClubRow({
  club,
  onPress,
  trailing,
  note,
}: {
  club: ClubCard;
  onPress: () => void;
  trailing?: React.ReactNode;
  note?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens the club page"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <ClubBadge club={club} size={44} />
      <View style={styles.rowText}>
        <Text style={styles.clubName} numberOfLines={1}>
          {club.name}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {KIND[club.kind]} · {CATEGORY[club.category]?.label ?? club.category}
        </Text>
        {note ? <Text style={styles.meta}>{note}</Text> : null}
      </View>
      {trailing}
      <DecorativeIcon name="chevron-right" color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    padding: spacing.md,
    gap: spacing.lg,
  },
  footer: {
    marginTop: 'auto',
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: 4 },
  action: { flex: 1 },
  error: { fontSize: 15, color: colors.error, textAlign: 'center' },
  section: { gap: spacing.sm },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  list: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  rowText: { flex: 1, gap: 2 },
  clubName: { fontSize: 16, fontWeight: '700', color: colors.text },
  meta: { fontSize: 14, color: colors.muted },
  // Pressed rows turn the page colour, where grey text still reaches 4.5:1 (NFR-13); on wash it fell to 4.2:1
  pressed: { backgroundColor: colors.background },
});
