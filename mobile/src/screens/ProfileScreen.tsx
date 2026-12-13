import { useCallback, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  type TextInstance,
} from 'react-native';

import { ApiError } from '../api/client';
import {
  CLUB_VISIBILITY_LABEL,
  fetchMyClubs,
  fetchMyProfile,
  type ClubCard,
  type ClubVisibility,
  type MyClubs,
  type UserProfile,
} from '../api/users';
import { ClubBadge, ClubRing } from '../components/ClubBadge';
import ClubRow from '../components/ClubRow';
import { EmptyState } from '../components/Feedback';
import { FadeIn } from '../components/Motion';
import { ProfileCardSkeleton, ProfileHeaderCard } from '../components/ProfileHeaderCard';
import { Button, DecorativeIcon, type FeatherIconName } from '../components/ui';
import { CATEGORY } from '../display';
import { useReducedMotion } from '../hooks/useReducedMotion';
import {
  categoryColors,
  colors,
  contentMaxWidth,
  effects,
  fontSize,
  fontWeight,
  radii,
  spacing,
} from '../theme';

type Props = {
  onLogout: () => Promise<void>;
  // The server no longer accepts this session (FR-15)
  onSessionEnded: (message: string) => void;
  // Opens Edit profile at "Who can see my clubs" (T-05)
  onEditClubVisibility?: () => void;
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

// The lists under the card, which its counts go to
type Section = 'clubs' | 'following' | 'waiting';

const SESSION_ENDED = 'Your session has ended. Please log in again.';

// Your own profile (M-19, WBS-5.2, FR-20, FR-48): photo, name, department and year,
// interests, club counts, and the clubs you are a member of (with role), follow, and
// wait for, the same content as frontend/components/profile/my-profile.tsx. Edit profile
// is a button on the tab's header (app/(app)/(tabs)/profile.tsx); the visibility pill
// beside My clubs opens it at the club setting.
export default function ProfileScreen({
  onLogout,
  onSessionEnded,
  onEditClubVisibility,
  onOpenClub,
  onExploreClubs,
  onProfileLoaded,
  refreshKey = 0,
  bottomInset = 0,
}: Props) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const reduceMotion = useReducedMotion();
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Where the three lists start, and their titles, for the counts on the card
  const sectionY = useRef<Partial<Record<Section, number>>>({});
  const clubsTitle = useRef<TextInstance>(null);
  const followingTitle = useRef<TextInstance>(null);
  const waitingTitle = useRef<TextInstance>(null);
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

  const placeOf = (section: Section) => (event: LayoutChangeEvent) => {
    sectionY.current[section] = event.nativeEvent.layout.y;
  };

  function goTo(section: Section) {
    // Measured inside the block that starts below the page's padding, so this leaves as much
    // room above the title
    const y = sectionY.current[section];
    if (y !== undefined) scrollRef.current?.scrollTo({ y, animated: !reduceMotion });
    // A screen reader would otherwise stay on the count. react-native-web has no such method
    const title = { clubs: clubsTitle, following: followingTitle, waiting: waitingTitle }[section].current;
    if (title) AccessibilityInfo.sendAccessibilityEvent?.(title, 'focus');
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
      ref={scrollRef}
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
        <FadeIn style={styles.fadeGroup}>
          {state.refreshError ? (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {state.refreshError}
            </Text>
          ) : null}
          <ProfileHeaderCard
            person={state.profile}
            stats={[
              {
                value: state.clubs.memberships.length,
                label: state.clubs.memberships.length === 1 ? 'club' : 'clubs',
                icon: 'users',
                color: categoryColors.other,
                onPress: () => goTo('clubs'),
              },
              {
                value: state.clubs.following.length,
                label: 'following',
                icon: 'heart',
                color: categoryColors.tech,
                onPress: () => goTo('following'),
              },
              {
                value: state.clubs.pending_requests.length,
                label: 'waiting',
                icon: 'clock',
                color: categoryColors.arts,
                // Without a request there is no such list
                onPress: state.clubs.pending_requests.length > 0 ? () => goTo('waiting') : undefined,
              },
            ]}
          />

          <View onLayout={placeOf('clubs')}>
            <MyClubsSection
              titleRef={clubsTitle}
              memberships={state.clubs.memberships}
              clubVisibility={state.profile.club_visibility}
              onEditClubVisibility={onEditClubVisibility}
              onOpenClub={onOpenClub}
              onExploreClubs={onExploreClubs}
            />
          </View>

          <View onLayout={placeOf('following')}>
            <FollowingSection titleRef={followingTitle} following={state.clubs.following} onOpenClub={onOpenClub} />
          </View>

          {state.clubs.pending_requests.length > 0 ? (
            <View onLayout={placeOf('waiting')}>
              <WaitingSection titleRef={waitingTitle} requests={state.clubs.pending_requests} onOpenClub={onOpenClub} />
            </View>
          ) : null}
        </FadeIn>
      )}

      {/* Log out sits apart from the other actions so it is not pressed by mistake */}
      <View style={styles.accountSection}>
        <Button title="Log out" variant="danger" icon="log-out" onPress={handleLogout} loading={loggingOut} />
      </View>
    </ScrollView>
  );
}

function MyClubsSection({
  titleRef,
  memberships,
  clubVisibility,
  onEditClubVisibility,
  onOpenClub,
  onExploreClubs,
}: {
  titleRef: Ref<TextInstance>;
  memberships: MyClubs['memberships'];
  clubVisibility: ClubVisibility;
  onEditClubVisibility?: () => void;
  onOpenClub?: (clubId: number) => void;
  onExploreClubs?: () => void;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text ref={titleRef} style={styles.sectionTitle} accessibilityRole="header">
          My clubs
        </Text>
        <ClubVisibilityPill visibility={clubVisibility} onPress={onEditClubVisibility} />
      </View>

      {memberships.length > 0 ? (
        <View style={styles.clubRows}>
          {memberships.map(({ club, role }) => (
            <ClubRow key={club.id} club={club} role={role} onPress={onOpenClub && (() => onOpenClub(club.id))} />
          ))}
        </View>
      ) : null}
      {memberships.length === 0 ? (
        // No button of its own: the one below does it
        <EmptyState icon="users" title="You are not in a club yet" message="Find one that fits you." />
      ) : null}
      {/* Opens Discover */}
      {onExploreClubs ? (
        <Button title="Find a club to join" variant="accent" icon="plus" onPress={onExploreClubs} />
      ) : null}
    </View>
  );
}

// Each setting's icon and colour; hiding the clubs stands out in terracotta. On the 12 % tint
// of its own colour the text reaches 5.5:1 (teal) and 4.9:1 (terracotta).
const VISIBILITY_PILL: Record<ClubVisibility, { icon: FeatherIconName; color: string }> = {
  clubs_and_roles: { icon: 'eye', color: colors.primary },
  clubs_only: { icon: 'eye', color: colors.primary },
  hidden: { icon: 'eye-off', color: categoryColors.arts },
};

// Grows the 30 px pill to a 48 px touch target (NFR-13) without taking more room. Phones only:
// react-native-web ignores hitSlop
const PILL_HIT_SLOP = { top: 9, bottom: 9 };

// What other students see of your clubs (T-05). Pressing it opens Edit profile at that setting;
// an unknown value shows no pill rather than a guess.
function ClubVisibilityPill({ visibility, onPress }: { visibility: ClubVisibility; onPress?: () => void }) {
  const look = VISIBILITY_PILL[visibility] as (typeof VISIBILITY_PILL)[ClubVisibility] | undefined;
  if (!look) return null;
  const text = CLUB_VISIBILITY_LABEL[visibility];
  const label = `Who can see my clubs: ${text}`;
  const tint = { backgroundColor: `${look.color}1F` };
  const content = (
    <>
      <DecorativeIcon name={look.icon} size={14} color={look.color} />
      <Text style={[styles.pillText, { color: look.color }]}>{text}</Text>
    </>
  );

  if (!onPress) {
    return (
      <View style={[styles.pill, styles.pillStatic, tint]} accessible accessibilityLabel={label}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Opens Edit profile at this setting"
      hitSlop={PILL_HIT_SLOP}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, tint, pressed && styles.pressed]}
    >
      {content}
      <DecorativeIcon name="chevron-right" size={14} color={look.color} />
    </Pressable>
  );
}

// The white card of Following and of the waiting requests: overlapping club rings, then a heading
// with the club names on one line and a toggle that opens the full list (`children`) below
function ClubStackCard({
  clubs,
  heading,
  titleRef,
  dimmed = false,
  showLabel,
  hideLabel,
  children,
}: {
  clubs: ClubCard[];
  heading: string;
  titleRef: Ref<TextInstance>;
  // Faded rings for requests not answered yet
  dimmed?: boolean;
  // What a screen reader hears for the toggle ("See all" while closed, "Hide" while open)
  showLabel: string;
  hideLabel: string;
  children: ReactNode;
}) {
  // Kept here and not in the screen: a card that went away (no requests left) comes back closed
  const [expanded, setExpanded] = useState(false);

  return (
    <View style={styles.clubsCard}>
      {/* On a row of their own, so the card looks the same whether it shows one ring or four */}
      <View
        style={[styles.ringStack, dimmed && styles.dimmed]}
        // Android otherwise fades each ring on its own, and the overlaps show through
        needsOffscreenAlphaCompositing={dimmed}
        accessible={false}
        aria-hidden
      >
        {clubs.slice(0, 4).map((club, index) => (
          <ClubRing
            key={club.id}
            club={club}
            size={56}
            style={[index > 0 && styles.ringOverlap, dimmed && styles.ringNoShadow]}
          />
        ))}
      </View>

      <View style={styles.clubsCardSummary}>
        <View style={styles.clubsSummary}>
          <Text ref={titleRef} style={styles.cardHeading} accessibilityRole="header">
            {heading}
          </Text>
          <Text style={styles.mutedBody} numberOfLines={1}>
            {clubs.map((club) => club.name).join(', ')}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={expanded ? hideLabel : showLabel}
          accessibilityState={{ expanded }}
          onPress={() => setExpanded((open) => !open)}
          style={({ pressed }) => [styles.toggleButton, pressed && styles.togglePressed]}
        >
          <Text style={styles.toggleText}>{expanded ? 'Hide' : 'See all'}</Text>
        </Pressable>
      </View>

      {expanded ? <View style={styles.clubsList}>{children}</View> : null}
    </View>
  );
}

function FollowingSection({
  titleRef,
  following,
  onOpenClub,
}: {
  titleRef: Ref<TextInstance>;
  following: MyClubs['following'];
  onOpenClub?: (clubId: number) => void;
}) {
  if (following.length === 0) {
    return (
      <EmptyState
        titleRef={titleRef}
        icon="heart"
        title="Following no clubs yet"
        message="Follow a club to see its posts and events in your feed."
      />
    );
  }

  return (
    <ClubStackCard
      titleRef={titleRef}
      clubs={following.map(({ club }) => club)}
      heading={`Following ${following.length} ${following.length === 1 ? 'club' : 'clubs'}`}
      showLabel="See all followed clubs"
      hideLabel="Hide followed clubs"
    >
      {following.map(({ club }) => (
        <Pressable
          key={club.id}
          accessibilityRole={onOpenClub ? 'button' : undefined}
          disabled={!onOpenClub}
          onPress={() => onOpenClub?.(club.id)}
          style={({ pressed }) => [styles.listRow, pressed && onOpenClub && styles.pressed]}
        >
          <ClubBadge club={club} size={34} />
          <Text style={styles.followingClubName}>{club.name}</Text>
          <Text style={styles.followingCategory}>{(CATEGORY[club.category] ?? CATEGORY.other).label}</Text>
        </Pressable>
      ))}
    </ClubStackCard>
  );
}

// Join requests nobody has answered yet: a summary until opened, like Following
function WaitingSection({
  titleRef,
  requests,
  onOpenClub,
}: {
  titleRef: Ref<TextInstance>;
  requests: MyClubs['pending_requests'];
  onOpenClub?: (clubId: number) => void;
}) {
  return (
    <ClubStackCard
      titleRef={titleRef}
      clubs={requests.map(({ club }) => club)}
      heading={`${requests.length} ${requests.length === 1 ? 'request' : 'requests'} waiting`}
      dimmed
      showLabel="See all waiting requests"
      hideLabel="Hide waiting requests"
    >
      {requests.map(({ request_id, club }) => (
        <Pressable
          key={request_id}
          accessibilityRole={onOpenClub ? 'button' : undefined}
          disabled={!onOpenClub}
          onPress={() => onOpenClub?.(club.id)}
          style={({ pressed }) => [styles.listRow, pressed && onOpenClub && styles.pressed]}
        >
          <ClubBadge club={club} size={34} style={styles.dimmed} />
          <View style={styles.waitingText}>
            <Text style={styles.waitingClubName}>{club.name}</Text>
            <Text style={styles.mutedBody}>Membership request sent. The Captain or a Manager will decide.</Text>
          </View>
        </Pressable>
      ))}
    </ClubStackCard>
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
  // Fades the profile in as one block after its skeleton, keeping the gap of `content`
  fadeGroup: { gap: spacing.lg },
  errorBox: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  error: { fontSize: fontSize.subtitle, color: colors.error, textAlign: 'center' },
  section: { gap: 12 },
  clubRows: { gap: spacing.sm },
  // The pill moves below the title only with very large text, when both no longer fit
  sectionHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: spacing.sm },
  sectionTitle: { fontSize: fontSize.lead, fontWeight: fontWeight.heavy, color: colors.text },
  pill: {
    marginLeft: 'auto',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minHeight: 30,
    paddingLeft: 9,
    // Less on the right: the chevron's own drawing leaves space around it
    paddingRight: 6,
    borderRadius: radii.pill,
  },
  pillStatic: { paddingRight: 9 },
  // Wraps inside the pill with very large text
  pillText: { flexShrink: 1, fontSize: fontSize.small, fontWeight: fontWeight.bold },
  clubsCard: {
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    padding: spacing.md,
    boxShadow: effects.cardShadow,
  },
  ringStack: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  ringOverlap: { marginLeft: -14 },
  // Android cuts a shadow off at the edge of the faded stack, which shows as a grey box behind it
  ringNoShadow: { boxShadow: 'none' },
  // Wraps only with very large text, when the toggle no longer fits beside the names
  clubsCardSummary: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  clubsSummary: { flex: 1, minWidth: 140 },
  cardHeading: { fontSize: fontSize.lead, fontWeight: fontWeight.bold, color: colors.text },
  mutedBody: { marginTop: 2, fontSize: fontSize.small, lineHeight: 19, color: colors.muted },
  toggleButton: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  togglePressed: { backgroundColor: colors.wash },
  toggleText: { fontSize: fontSize.label, fontWeight: fontWeight.bold, color: colors.text },
  clubsList: { marginTop: 14 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  followingClubName: { flex: 1, fontSize: fontSize.subtitle, fontWeight: fontWeight.semibold, color: colors.text },
  followingCategory: { fontSize: fontSize.small, color: colors.muted },
  // A request still waiting for an answer
  dimmed: { opacity: 0.6 },
  waitingText: { flex: 1 },
  waitingClubName: { fontSize: fontSize.subtitle, fontWeight: fontWeight.semibold, color: colors.text },
  pressed: { opacity: 0.78 },
  accountSection: {
    marginTop: spacing.xs,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
});
