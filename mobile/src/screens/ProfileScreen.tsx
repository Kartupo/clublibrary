import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '../api/client';
import { fetchMyClubs, fetchMyProfile, type ClubCard, type MyClubs, type UserProfile } from '../api/users';
import { ClubBadge, ClubRing } from '../components/ClubBadge';
import DotBand from '../components/DotBand';
import { ProfileCardSkeleton, ProfileHeaderCard } from '../components/ProfileHeaderCard';
import { Button, DecorativeIcon } from '../components/ui';
import { CATEGORY, KIND, ROLE, yearOf, type MembershipRole } from '../display';
import { colors, contentMaxWidth, effects, iconSize, spacing } from '../theme';

type Props = {
  onLogout: () => Promise<void>;
  // The server no longer accepts this session (FR-15)
  onSessionEnded: (message: string) => void;
  onEditProfile?: () => void;
  onOpenClub?: (clubId: number) => void;
  onExploreClubs?: () => void;
  onProfileLoaded?: (profile: UserProfile) => void;
  // Incremented when returning to the tab after an edit so the fresh profile loads
  refreshKey?: number;
  // Height covered by the floating tab bar, so Log out can scroll clear of it
  bottomInset?: number;
};

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  // refreshError: a later refresh failed, so the card shows the last profile that loaded
  | { status: 'ready'; profile: UserProfile; clubs: MyClubs; refreshError?: string };

const SESSION_ENDED = 'Your session has ended. Please log in again.';

// Your own profile (M-19, WBS-5.2, FR-20, FR-48): photo, name, department and year,
// interests, Edit profile action, and the clubs you are a member of (with role),
// follow, and wait for, matching frontend/components/profile/my-profile.tsx.
export default function ProfileScreen({
  onLogout,
  onSessionEnded,
  onEditProfile,
  onOpenClub,
  onExploreClubs,
  onProfileLoaded,
  refreshKey = 0,
  bottomInset = 0,
}: Props) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [showAllFollowing, setShowAllFollowing] = useState(false);
  const mounted = useRef(true);
  const onProfileLoadedRef = useRef(onProfileLoaded);
  // Only the newest request may change the screen: an older one that finishes later
  // (first load and pull-to-refresh at the same time) is ignored
  const latestRequest = useRef(0);

  useEffect(() => {
    onProfileLoadedRef.current = onProfileLoaded;
  }, [onProfileLoaded]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    const requestId = ++latestRequest.current;
    const isCurrent = () => mounted.current && requestId === latestRequest.current;
    try {
      const [profile, clubs] = await Promise.all([fetchMyProfile(), fetchMyClubs()]);
      if (isCurrent()) {
        setState({ status: 'ready', profile, clubs });
        onProfileLoadedRef.current?.(profile);
      }
    } catch (err) {
      if (!isCurrent()) return;
      if (err instanceof ApiError && err.status === 401) {
        onSessionEnded(err.message || SESSION_ENDED);
        return;
      }
      // An error answer without a message (e.g. a gateway's HTML page) still says something
      const message =
        err instanceof ApiError
          ? err.message || 'The server could not answer. Try again.'
          : 'Could not reach the server. Try again.';
      // A failed refresh keeps the profile on screen and says why above it
      setState((current) => (current.status === 'ready' ? { ...current, refreshError: message } : { status: 'error', message }));
    }
  }, [onSessionEnded]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  async function handleRefresh() {
    setRefreshing(true);
    await load();
    if (mounted.current) setRefreshing(false);
  }

  function handleRetry() {
    setState({ status: 'loading' });
    void load();
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await onLogout(); // the tabs close once the session ends
    } catch {
      if (mounted.current) setLoggingOut(false);
    }
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.md + bottomInset }]}
      scrollIndicatorInsets={{ bottom: bottomInset }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handleRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      {state.status === 'loading' ? (
        <ProfileCardSkeleton />
      ) : state.status === 'error' ? (
        <View style={styles.errorBox}>
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {state.message}
          </Text>
          <Button title="Try again" variant="outline" icon="refresh-cw" onPress={handleRetry} />
        </View>
      ) : (
        <>
          {state.refreshError ? (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {state.refreshError}
            </Text>
          ) : null}
          <ProfileHeaderCard
            person={state.profile}
            action={
              onEditProfile ? (
                <Button title="Edit profile" variant="outline" icon="edit-2" onPress={onEditProfile} />
              ) : undefined
            }
            stats={[
              { value: state.clubs.memberships.length, label: 'clubs' },
              { value: state.clubs.following.length, label: 'following' },
              { value: state.clubs.pending_requests.length, label: 'waiting' },
            ]}
          />

          <MyClubsSection
            memberships={state.clubs.memberships}
            onOpenClub={onOpenClub}
            onExploreClubs={onExploreClubs}
          />

          <FollowingSection
            following={state.clubs.following}
            expanded={showAllFollowing}
            onToggleExpanded={() => setShowAllFollowing((open) => !open)}
            onOpenClub={onOpenClub}
          />

          {state.clubs.pending_requests.length > 0 ? (
            <WaitingSection requests={state.clubs.pending_requests} onOpenClub={onOpenClub} />
          ) : null}
        </>
      )}

      {/* Log out sits apart from the other actions so it is not pressed by mistake */}
      <View style={styles.accountSection}>
        <Button title="Log out" variant="danger" icon="log-out" onPress={handleLogout} loading={loggingOut} />
      </View>
    </ScrollView>
  );
}

function MyClubsSection({
  memberships,
  onOpenClub,
  onExploreClubs,
}: {
  memberships: MyClubs['memberships'];
  onOpenClub?: (clubId: number) => void;
  onExploreClubs?: () => void;
}) {
  const exploreLabel = memberships.length === 0 ? 'You are not in a club yet.' : 'Find a club to join';

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          My clubs
        </Text>
        <Text style={styles.sectionHint}>you are a member</Text>
      </View>

      {memberships.map(({ club, role, joined_at }) => (
        <MembershipCard key={club.id} club={club} role={role} joinedAt={joined_at} onOpenClub={onOpenClub} />
      ))}

      <Pressable
        accessibilityRole={onExploreClubs ? 'button' : undefined}
        accessibilityLabel={onExploreClubs ? `${exploreLabel} Explore clubs in Discover` : undefined}
        disabled={!onExploreClubs}
        onPress={onExploreClubs}
        style={({ pressed }) => [styles.dashedCard, styles.exploreCard, pressed && onExploreClubs && styles.pressed]}
      >
        <DecorativeIcon name="plus" size={iconSize.md} color={colors.primary} />
        <Text style={styles.exploreTitle}>{exploreLabel}</Text>
        <Text style={styles.exploreSub}>{onExploreClubs ? 'Explore clubs in Discover' : 'Explore clubs is coming soon'}</Text>
      </Pressable>
    </View>
  );
}

function MembershipCard({
  club,
  role,
  joinedAt,
  onOpenClub,
}: {
  club: ClubCard;
  role: MembershipRole;
  joinedAt: string | null;
  onOpenClub?: (clubId: number) => void;
}) {
  const [brokenLogo, setBrokenLogo] = useState<string | null>(null);
  const since = yearOf(joinedAt);
  const category = CATEGORY[club.category] ?? CATEGORY.other;
  const roleInfo = ROLE[role];
  const meta = `${KIND[club.kind]}, ${category.label}${since ? `, since ${since}` : ''}`;

  return (
    <Pressable
      accessibilityRole={onOpenClub ? 'button' : undefined}
      accessibilityLabel={onOpenClub ? `${club.name}, ${roleInfo.label}` : undefined}
      disabled={!onOpenClub}
      onPress={() => onOpenClub?.(club.id)}
      style={({ pressed }) => [styles.clubCard, pressed && onOpenClub && styles.pressed]}
    >
      <View style={[styles.clubBanner, { backgroundColor: `${category.color}1F` }]}>
        {club.logo_url && club.logo_url !== brokenLogo ? (
          <Image
            source={{ uri: club.logo_url }}
            style={styles.clubBannerImage}
            resizeMode="cover"
            onError={() => setBrokenLogo(club.logo_url)}
            accessible={false}
            aria-hidden
          />
        ) : (
          <DotBand height={104} color={category.color} />
        )}
        <Text style={[styles.roleBadge, { backgroundColor: roleInfo.color }]}>{roleInfo.label}</Text>
      </View>

      <ClubBadge club={club} size={44} style={styles.clubCardBadge} />

      <View style={styles.clubCardBody}>
        <Text style={styles.clubName}>{club.name}</Text>
        <Text style={styles.clubMeta}>{meta}</Text>
      </View>
    </Pressable>
  );
}

function FollowingSection({
  following,
  expanded,
  onToggleExpanded,
  onOpenClub,
}: {
  following: MyClubs['following'];
  expanded: boolean;
  onToggleExpanded: () => void;
  onOpenClub?: (clubId: number) => void;
}) {
  if (following.length === 0) {
    return (
      <View style={styles.followingCard}>
        <Text style={styles.cardHeading} accessibilityRole="header">
          Following no clubs yet
        </Text>
        <Text style={styles.mutedBody}>Follow a club to see its posts and events in your feed.</Text>
      </View>
    );
  }

  return (
    <View style={styles.followingCard}>
      <View style={styles.followingHeader}>
        <View style={styles.ringStack} accessible={false} aria-hidden>
          {following.slice(0, 4).map(({ club }, index) => (
            <ClubRing key={club.id} club={club} size={56} style={index > 0 ? styles.ringOverlap : undefined} />
          ))}
        </View>

        <View style={styles.followingSummary}>
          <Text style={styles.cardHeading} accessibilityRole="header">
            Following {following.length} {following.length === 1 ? 'club' : 'clubs'}
          </Text>
          <Text style={styles.mutedBody} numberOfLines={1}>
            {following.map(({ club }) => club.name).join(', ')}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={expanded ? 'Hide followed clubs' : 'See all followed clubs'}
          accessibilityState={{ expanded }}
          onPress={onToggleExpanded}
          style={({ pressed }) => [styles.toggleButton, pressed && styles.togglePressed]}
        >
          <Text style={styles.toggleText}>{expanded ? 'Hide' : 'See all'}</Text>
        </Pressable>
      </View>

      {expanded ? (
        <View style={styles.followingList}>
          {following.map(({ club }) => (
            <Pressable
              key={club.id}
              accessibilityRole={onOpenClub ? 'button' : undefined}
              disabled={!onOpenClub}
              onPress={() => onOpenClub?.(club.id)}
              style={({ pressed }) => [styles.followingRow, pressed && onOpenClub && styles.pressed]}
            >
              <ClubBadge club={club} size={34} />
              <Text style={styles.followingClubName}>{club.name}</Text>
              <Text style={styles.followingCategory}>{(CATEGORY[club.category] ?? CATEGORY.other).label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function WaitingSection({
  requests,
  onOpenClub,
}: {
  requests: MyClubs['pending_requests'];
  onOpenClub?: (clubId: number) => void;
}) {
  return (
    <View style={styles.dashedCard}>
      <Text style={styles.waitingHeading} accessibilityRole="header">
        Waiting for approval
      </Text>
      <View style={styles.waitingList}>
        {requests.map(({ request_id, club }) => (
          <Pressable
            key={request_id}
            accessibilityRole={onOpenClub ? 'button' : undefined}
            disabled={!onOpenClub}
            onPress={() => onOpenClub?.(club.id)}
            style={({ pressed }) => [styles.waitingRow, pressed && onOpenClub && styles.pressed]}
          >
            <View style={styles.dimmedRing}>
              <ClubRing club={club} size={52} />
            </View>
            <View style={styles.waitingText}>
              <Text style={styles.waitingClubName}>{club.name}</Text>
              <Text style={styles.mutedBody}>Membership request sent. The captain will decide.</Text>
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    padding: spacing.md,
    gap: spacing.lg,
  },
  errorBox: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  error: { fontSize: 15, color: colors.error, textAlign: 'center' },
  section: { gap: 12 },
  sectionHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 10 },
  sectionTitle: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4, color: colors.text },
  sectionHint: { fontSize: 13, fontWeight: '600', color: colors.muted },
  clubCard: {
    overflow: 'hidden',
    borderRadius: 18,
    backgroundColor: colors.surface,
    boxShadow: effects.cardShadow,
  },
  clubBanner: { height: 104, position: 'relative' },
  clubBannerImage: { width: '100%', height: '100%' },
  roleBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: 'hidden',
    color: colors.onPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  clubCardBadge: {
    marginTop: -22,
    marginLeft: 16,
    borderWidth: 3,
    borderColor: colors.surface,
  },
  clubCardBody: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
  clubName: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3, color: colors.text },
  clubMeta: { marginTop: 2, fontSize: 13, color: colors.muted },
  dashedCard: {
    borderRadius: 18,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.hairline,
    padding: 18,
  },
  exploreCard: {
    minHeight: 132,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  exploreTitle: { marginTop: 2, fontSize: 14, fontWeight: '700', color: colors.muted, textAlign: 'center' },
  exploreSub: { fontSize: 13, color: colors.muted, textAlign: 'center' },
  followingCard: {
    borderRadius: 18,
    backgroundColor: colors.surface,
    padding: 18,
    boxShadow: effects.cardShadow,
  },
  followingHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  ringStack: { flexDirection: 'row', alignItems: 'center' },
  ringOverlap: { marginLeft: -14 },
  followingSummary: { flex: 1, minWidth: 140 },
  cardHeading: { fontSize: 17, fontWeight: '700', color: colors.text },
  mutedBody: { marginTop: 2, fontSize: 13.5, lineHeight: 19, color: colors.muted },
  toggleButton: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  togglePressed: { backgroundColor: colors.wash },
  toggleText: { fontSize: 14, fontWeight: '700', color: colors.text },
  followingList: { marginTop: 14 },
  followingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  followingClubName: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
  followingCategory: { fontSize: 12.5, color: colors.muted },
  waitingHeading: { fontSize: 15, fontWeight: '700', color: colors.muted, marginBottom: 12 },
  waitingList: { gap: 14 },
  waitingRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  dimmedRing: { opacity: 0.6 },
  waitingText: { flex: 1 },
  waitingClubName: { fontSize: 15, fontWeight: '700', color: colors.text },
  pressed: { opacity: 0.78 },
  accountSection: {
    marginTop: spacing.xs,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
});
