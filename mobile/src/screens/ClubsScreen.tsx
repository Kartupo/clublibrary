import { useEffect, useRef } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { fetchMyClubs, type ClubCard, type MyClubs } from '../api/users';
import { Badge, RoleBadge } from '../components/Badges';
import { ClubBadge } from '../components/ClubBadge';
import { EmptyState, StateView } from '../components/Feedback';
import { FadeIn } from '../components/Motion';
import { Bone, RowSkeleton } from '../components/Skeleton';
import TabHeader, { HeaderButton, TabPage } from '../components/TabHeader';
import { DecorativeIcon } from '../components/ui';
import { CATEGORY, KIND } from '../display';
import { useRemoteData } from '../hooks/useRemoteData';
import { colors, contentMaxWidth, fontSize, fontWeight, radii, spacing } from '../theme';

type Props = {
  onSessionEnded: (message: string) => void;
  onOpenClub: (clubId: number) => void;
  onRequestClub: () => void;
  onOpenMyRequests: () => void;
  onDiscover: () => void;
  // A Platform Administrator cannot request clubs (FR-40): the request buttons are hidden
  isAdmin?: boolean;
  // Changes when the tab comes back into view, so joins and follows made elsewhere show
  refreshKey?: number;
  bottomInset?: number;
};

// My clubs (M-13, WBS-10.2, FR-48): clubs the user is in with their role, clubs they
// follow, and join requests still waiting. The banner holds the ways to request a new club
// and to follow those requests (M-17, M-18), as round buttons.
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

  const header = (
    <TabHeader
      title="Clubs"
      subtitle="Clubs and teams you are in"
      right={
        isAdmin ? undefined : (
          <>
            <HeaderButton
              label="My requests"
              hint="The club requests you sent and what was decided"
              icon="file-text"
              onPress={onOpenMyRequests}
            />
            <HeaderButton label="Request a club" hint="Ask for a new club or project team" icon="plus" onPress={onRequestClub} />
          </>
        )
      }
    />
  );

  return (
    <TabPage header={header}>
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
        <StateView
          state={state}
          onRetry={retry}
          loadingLabel="Loading your clubs"
          skeleton={
            <View style={styles.section}>
              <Bone width={90} height={18} />
              <View style={styles.list}>
                <RowSkeleton />
                <RowSkeleton />
                <RowSkeleton />
              </View>
            </View>
          }
        />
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

      </ScrollView>
    </TabPage>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <FadeIn style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.list}>{children}</View>
    </FadeIn>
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
  error: { fontSize: fontSize.subtitle, color: colors.error, textAlign: 'center' },
  section: { gap: spacing.sm },
  sectionTitle: { fontSize: fontSize.lead, fontWeight: fontWeight.heavy, color: colors.text },
  list: { gap: spacing.sm },
  row: {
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
  rowText: { flex: 1, gap: 2 },
  clubName: { fontSize: fontSize.body, fontWeight: fontWeight.bold, color: colors.text },
  meta: { fontSize: fontSize.label, color: colors.muted },
  // Pressed rows turn the page colour, where grey text still reaches 4.5:1 (NFR-13); on wash it fell to 4.2:1
  pressed: { backgroundColor: colors.background },
});
