import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import {
  canManageClub,
  decideJoinRequest,
  fetchClub,
  fetchJoinRequests,
  isClubMember,
  leaveClub,
  requestToJoin,
  type ClubDetail,
  type ClubMember,
  type JoinRequest,
} from '../api/clubs';
import { ApiError, errorMessage } from '../api/client';
import { followClub, unfollowClub } from '../api/discover';
import { fetchClubPosts, type Post } from '../api/posts';
import Avatar from '../components/Avatar';
import { RoleBadge } from '../components/Badges';
import { ClubBadge } from '../components/ClubBadge';
import ConfirmDialog from '../components/ConfirmDialog';
import DotBand from '../components/DotBand';
import EventRow from '../components/EventRow';
import { cardShadowStyle, EmptyState, FeedbackText, StateView } from '../components/Feedback';
import { FadeIn } from '../components/Motion';
import { ClubPageSkeleton, PostCardSkeleton, Skeleton } from '../components/Skeleton';
import PostCard from '../components/PostCard';
import TabHeader from '../components/TabHeader';
import { Button, DecorativeIcon } from '../components/ui';
import { CATEGORY, KIND, studyYearLabel } from '../display';
import { useAction } from '../hooks/useAction';
import { SESSION_ENDED, useRemoteData } from '../hooks/useRemoteData';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { usePostDeleted } from '../postEvents';
import { categoryColors, colors, contentMaxWidth, fontSize, fontWeight, radii, spacing } from '../theme';

export type ClubTab = 'posts' | 'events' | 'members';

type Props = {
  clubId: number;
  // The logged-in user, so their own row in the member list is not "managed"
  viewerId: number;
  onBack: () => void;
  onSessionEnded: (message: string) => void;
  onOpenEvent: (eventId: number) => void;
  onOpenPost: (postId: number) => void;
  onOpenUser: (userId: number) => void;
  onManageMember: (userId: number) => void;
  onEditClub: () => void;
  onNewEvent: () => void;
  onNewPost: () => void;
  initialTab?: ClubTab;
  // Changes when the screen comes back into view, e.g. after editing the club
  refreshKey?: number;
};

type ClubPage = { club: ClubDetail; requests: JoinRequest[] };

// failedPage: the page whose loading failed (1 for a failed reload), which "Try again" asks for
type PostsState = {
  posts: Post[];
  page: number;
  hasNext: boolean;
  loading: boolean;
  error: string;
  loaded: boolean;
  failedPage: number;
};

const EMPTY_POSTS: PostsState = { posts: [], page: 0, hasNext: true, loading: false, error: '', loaded: false, failedPage: 0 };
const NOT_FOUND = 'This club does not exist.';

function personLine(member: { department: string | null; study_year: number | null }) {
  return [member.department, studyYearLabel(member.study_year)].filter(Boolean).join(', ');
}

// A club's page (M-14, FR-41): who it is, the actions the viewer's role allows (FR-40),
// and its posts (FR-71), upcoming and past events (teasers for non-members, FR-55) and members with
// their roles; the Captain and Managers also see and decide join requests (M-15, FR-45).
export default function ClubScreen({
  clubId,
  viewerId,
  onBack,
  onSessionEnded,
  onOpenEvent,
  onOpenPost,
  onOpenUser,
  onManageMember,
  onEditClub,
  onNewEvent,
  onNewPost,
  initialTab = 'posts',
  refreshKey = 0,
}: Props) {
  const insets = useSafeInsets();
  const { state, refreshing, refresh, retry, update, reload } = useRemoteData<ClubPage>(
    `club-${clubId}`,
    async () => {
      const club = await fetchClub(clubId);
      const requests = canManageClub(club.my_role) ? await fetchJoinRequests(clubId) : [];
      return { club, requests };
    },
    onSessionEnded,
  );
  const action = useAction(onSessionEnded);
  const [tab, setTab] = useState<ClubTab>(initialTab);
  const [confirmLeave, setConfirmLeave] = useState(false);
  // Past events stay folded into one row until the viewer opens them
  const [showPast, setShowPast] = useState(false);
  const [feed, setFeed] = useState<PostsState>(EMPTY_POSTS);
  // A post deleted on its own page leaves the club's list at once, wherever it was in it
  usePostDeleted((postId) => setFeed((current) => ({ ...current, posts: current.posts.filter((post) => post.id !== postId) })));
  const feedRequest = useRef(0);
  const firstKey = useRef(refreshKey);

  const loadPosts = useCallback(
    async (page: number) => {
      const id = ++feedRequest.current;
      setFeed((current) => ({ ...current, loading: true, error: '' }));
      try {
        const result = await fetchClubPosts(clubId, page);
        if (id !== feedRequest.current) return;
        setFeed((current) => {
          // FR-73: a post that moved to the next page while loading is shown once
          const seen = new Set(page === 1 ? [] : current.posts.map((post) => post.id));
          const posts = page === 1 ? result.posts : [...current.posts, ...result.posts.filter((post) => !seen.has(post.id))];
          return { posts, page, hasNext: result.has_next, loading: false, error: '', loaded: true, failedPage: 0 };
        });
      } catch (err) {
        if (id !== feedRequest.current) return;
        if (err instanceof ApiError && err.status === 401) {
          onSessionEnded(err.message || SESSION_ENDED);
          return;
        }
        setFeed((current) => ({ ...current, loading: false, error: errorMessage(err), loaded: true, failedPage: page }));
      }
    },
    [clubId, onSessionEnded],
  );

  const clubLoaded = state.status === 'ready';
  useEffect(() => {
    if (clubLoaded && tab === 'posts' && !feed.loaded && !feed.loading) void loadPosts(1);
  }, [clubLoaded, tab, feed.loaded, feed.loading, loadPosts]);

  // Back on the page: fresh club details; the posts reload only while the first page is shown,
  // so a user who scrolled further keeps their place
  const shownPostsPage = useRef(feed.page);
  useLayoutEffect(() => {
    shownPostsPage.current = feed.page;
  });
  useEffect(() => {
    if (refreshKey === firstKey.current) return;
    firstKey.current = refreshKey;
    void reload();
    if (shownPostsPage.current <= 1) void loadPosts(1);
  }, [refreshKey, reload, loadPosts]);

  async function handleRefresh() {
    setFeed(EMPTY_POSTS);
    await refresh();
  }

  // FR-73: the next page loads when the list reaches its end
  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (tab !== 'posts' || feed.loading || !feed.hasNext || !feed.loaded || feed.error) return;
    const { contentOffset, layoutMeasurement, contentSize } = event.nativeEvent;
    if (contentOffset.y + layoutMeasurement.height >= contentSize.height - 400) void loadPosts(feed.page + 1);
  }

  const page = state.status === 'ready' ? state.data : null;
  const club = page?.club ?? null;
  const role = club?.my_role ?? 'student';
  const manager = canManageClub(role);

  async function toggleFollow() {
    if (!club) return;
    const following = club.is_following;
    const result = await action.run(
      'follow',
      () => (following ? unfollowClub(club.id) : followClub(club.id)),
      following ? `You no longer follow ${club.name}.` : `You follow ${club.name}. Its posts and public events now show in your feed and calendar.`,
    );
    if (result) update((data) => ({ ...data, club: { ...data.club, is_following: result.is_following } }));
  }

  async function join() {
    if (!club) return;
    const done = await action.run(
      'join',
      async () => {
        await requestToJoin(club.id);
        return true;
      },
      'Request sent. The Captain or a Manager will decide.',
    );
    if (done) update((data) => ({ ...data, club: { ...data.club, has_pending_membership_request: true } }));
  }

  async function leave() {
    if (!club) return;
    const done = await action.run(
      'leave',
      async () => {
        await leaveClub(club.id);
        return true;
      },
      `You left ${club.name}.`,
    );
    setConfirmLeave(false);
    if (done) void refresh();
  }

  async function decide(request: JoinRequest, decision: 'approve' | 'reject') {
    if (!club) return;
    const done = await action.run(
      `${decision}-${request.id}`,
      async () => {
        await decideJoinRequest(club.id, request.id, decision);
        return true;
      },
      decision === 'approve' ? `${request.user.name} is now a member.` : `Request from ${request.user.name} rejected.`,
    );
    if (!done) return;
    update((data) => ({ ...data, requests: data.requests.filter((item) => item.id !== request.id) }));
    if (decision === 'approve') void refresh();
  }

  function openMember(member: ClubMember) {
    if (member.user_id === viewerId) {
      onOpenUser(member.user_id);
      return;
    }
    // The Captain manages everyone; a Manager can only remove Members (FR-37, FR-47)
    const canManage = role === 'captain' || (role === 'manager' && member.role === 'member');
    if (canManage) onManageMember(member.user_id);
    else onOpenUser(member.user_id);
  }

  return (
    <View style={styles.screen}>
      <TabHeader
        title={club?.name ?? 'Club'}
        subtitle={club ? `${KIND[club.kind]} · ${CATEGORY[club.category]?.label ?? club.category}` : undefined}
        onBack={onBack}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
        onScroll={handleScroll}
        scrollEventThrottle={200}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} colors={[colors.primary]} />
        }
      >
        <StateView state={state} onRetry={retry} loadingLabel="Loading the club" missingText={NOT_FOUND} skeleton={<ClubPageSkeleton />} />
        {state.status === 'ready' && state.refreshError ? <Text style={styles.error}>{state.refreshError}</Text> : null}

        {club && page ? (
          <FadeIn style={styles.fadeGroup}>
            <View style={[styles.card, cardShadowStyle]}>
              <DotBand height={72} color={CATEGORY[club.category]?.color} />
              <ClubBadge club={club} size={72} style={styles.logo} />
              <Text style={styles.name} accessibilityRole="header">
                {club.name}
              </Text>
              <Text style={styles.meta}>
                {KIND[club.kind]} · {CATEGORY[club.category]?.label ?? club.category} · {club.member_count}{' '}
                {club.member_count === 1 ? 'member' : 'members'}
              </Text>
              {isClubMember(role) ? (
                <View style={styles.roleRow}>
                  <Text style={styles.meta}>Your role</Text>
                  <RoleBadge role={role as 'captain' | 'manager' | 'member'} />
                </View>
              ) : null}
              {club.description ? <Text style={styles.description}>{club.description}</Text> : null}
              {club.contact_info ? (
                <View style={styles.contact}>
                  <DecorativeIcon name="mail" color={colors.muted} />
                  <Text style={styles.meta} selectable>
                    {club.contact_info}
                  </Text>
                </View>
              ) : null}

              {role === 'admin' ? null : (
                <View style={styles.actions}>
                  {role === 'student' ? (
                    <Button
                      title={club.has_pending_membership_request ? 'Request sent' : 'Request to join'}
                      disabled={club.has_pending_membership_request}
                      loading={action.busy === 'join'}
                      onPress={join}
                    />
                  ) : null}
                  <Button
                    title={club.is_following ? 'Following' : 'Follow'}
                    variant="outline"
                    icon={club.is_following ? 'check' : 'plus'}
                    loading={action.busy === 'follow'}
                    onPress={toggleFollow}
                  />
                  {manager ? <Button title="Edit club" variant="outline" icon="edit-2" onPress={onEditClub} /> : null}
                  {role === 'member' || role === 'manager' ? (
                    <Button title="Leave club" variant="danger" icon="log-out" onPress={() => setConfirmLeave(true)} />
                  ) : null}
                  {role === 'captain' ? (
                    <Text style={styles.note}>To leave the club, hand over the Captain role to another member first.</Text>
                  ) : null}
                </View>
              )}
            </View>

            <FeedbackText feedback={action.feedback} />

            <View style={styles.tabs} role="tablist" aria-label="Club content">
              {(['posts', 'events', 'members'] as const).map((name) => {
                const selected = tab === name;
                const label =
                  name === 'posts'
                    ? 'Posts'
                    : name === 'events'
                      ? `Events (${club.upcoming_events.length})`
                      : `Members (${club.member_count})${manager && page.requests.length ? ` · ${page.requests.length} waiting` : ''}`;
                return (
                  <Pressable
                    key={name}
                    role="tab"
                    aria-selected={selected}
                    accessibilityLabel={label}
                    onPress={() => setTab(name)}
                    style={({ pressed }) => [styles.tab, selected && styles.tabSelected, pressed && styles.pressed]}
                  >
                    <Text style={[styles.tabText, selected && styles.tabTextSelected]} numberOfLines={1}>
                      {name === 'posts' ? 'Posts' : name === 'events' ? 'Events' : 'Members'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {tab === 'posts' ? (
              <View style={styles.panel} role="tabpanel" aria-label="Posts">
                {manager ? <Button title="New post" icon="edit-3" variant="outline" onPress={onNewPost} /> : null}
                {feed.posts.map((post) => (
                  <FadeIn key={post.id}>
                    <PostCard
                      post={post}
                      onOpen={onOpenPost}
                      onSessionEnded={onSessionEnded}
                      showClub={false}
                      canLike={role !== 'admin'}
                    />
                  </FadeIn>
                ))}
                {feed.loading ? (
                  // The first page shows a post-shaped placeholder; later pages a spinner under the posts
                  feed.loaded ? (
                    <ActivityIndicator color={colors.primary} accessibilityLabel="Loading posts" />
                  ) : (
                    <Skeleton label="Loading posts">
                      <PostCardSkeleton showClub={false} />
                    </Skeleton>
                  )
                ) : null}
                {feed.error ? (
                  <View style={styles.center}>
                    <Text style={styles.error}>{feed.error}</Text>
                    <Button title="Try again" variant="outline" icon="refresh-cw" onPress={() => void loadPosts(feed.failedPage || 1)} />
                  </View>
                ) : null}
                {feed.loaded && !feed.loading && !feed.error && feed.posts.length === 0 ? (
                  <EmptyState
                    icon="file-text"
                    title="No posts yet"
                    message={manager ? 'Share news, photos and videos with your members and followers.' : 'This club has not posted anything yet.'}
                    actionLabel={manager ? 'Write the first post' : undefined}
                    onAction={manager ? onNewPost : undefined}
                  />
                ) : null}
              </View>
            ) : null}

            {tab === 'events' ? (
              <View style={styles.panel} role="tabpanel" aria-label="Events">
                {manager ? <Button title="New event" icon="calendar" variant="outline" onPress={onNewEvent} /> : null}
                {club.upcoming_events.map((event) => (
                  <EventRow key={event.id} event={event} onPress={onOpenEvent} viewerCanJoin={role !== 'admin'} />
                ))}
                {club.upcoming_events.length === 0 ? (
                  <EmptyState
                    icon="calendar"
                    title="No upcoming events"
                    message={manager ? 'Plan a meeting, talk, workshop or social event.' : 'New events of this club will show up here.'}
                    actionLabel={manager ? 'Create an event' : undefined}
                    onAction={manager ? onNewEvent : undefined}
                  />
                ) : null}
                {club.past_events.length > 0 ? (
                  <Pressable
                    role="button"
                    aria-expanded={showPast}
                    accessibilityLabel={`Past events, ${club.past_events.length}`}
                    accessibilityHint={showPast ? 'Hides past events' : 'Shows past events'}
                    onPress={() => setShowPast((open) => !open)}
                    style={({ pressed }) => [styles.pastToggle, pressed && styles.pressed]}
                  >
                    <Text style={styles.pastTitle}>Past events</Text>
                    <View style={styles.pastCount}>
                      <Text style={styles.meta}>{club.past_events.length}</Text>
                      <DecorativeIcon name={showPast ? 'chevron-down' : 'chevron-right'} color={colors.muted} />
                    </View>
                  </Pressable>
                ) : null}
                {showPast
                  ? club.past_events.map((event) => (
                      <EventRow key={event.id} event={event} onPress={onOpenEvent} viewerCanJoin={role !== 'admin'} ended />
                    ))
                  : null}
              </View>
            ) : null}

            {tab === 'members' ? (
              <View style={styles.panel} role="tabpanel" aria-label="Members">
                {manager ? (
                  <View style={styles.requests}>
                    <Text style={styles.sectionTitle} accessibilityRole="header">
                      Join requests ({page.requests.length})
                    </Text>
                    {page.requests.length === 0 ? <Text style={styles.meta}>No requests waiting.</Text> : null}
                    {page.requests.map((request) => (
                      <View key={request.id} style={styles.memberRow}>
                        <View style={styles.memberHead}>
                          <Avatar name={request.user.name} photoUrl={request.user.photo_url} size={40} />
                          <View style={styles.memberText}>
                            <Text style={styles.memberName}>{request.user.name}</Text>
                            {personLine(request.user) ? <Text style={styles.meta}>{personLine(request.user)}</Text> : null}
                          </View>
                        </View>
                        <View style={styles.decide}>
                          <View style={styles.decideButton}>
                            <Button
                              title="Approve"
                              loading={action.busy === `approve-${request.id}`}
                              disabled={action.busy !== null}
                              onPress={() => void decide(request, 'approve')}
                            />
                          </View>
                          <View style={styles.decideButton}>
                            <Button
                              title="Reject"
                              variant="outline"
                              loading={action.busy === `reject-${request.id}`}
                              disabled={action.busy !== null}
                              onPress={() => void decide(request, 'reject')}
                            />
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : null}

                <Text style={styles.sectionTitle} accessibilityRole="header">
                  Members ({club.member_count})
                </Text>
                {club.members.map((member) => (
                  <Pressable
                    key={member.user_id}
                    accessibilityRole="button"
                    accessibilityLabel={[member.name, member.role, member.hidden_from_others && 'hidden from others'].filter(Boolean).join(', ')}
                    accessibilityHint={
                      member.user_id !== viewerId && (role === 'captain' || (role === 'manager' && member.role === 'member'))
                        ? 'Opens the member actions'
                        : 'Opens the profile'
                    }
                    onPress={() => openMember(member)}
                    style={({ pressed }) => [styles.memberRow, styles.memberHead, pressed && styles.rowPressed]}
                  >
                    <Avatar name={member.name} photoUrl={member.photo_url} size={40} />
                    <View style={styles.memberText}>
                      <Text style={styles.memberName}>
                        {member.name}
                        {member.user_id === viewerId ? ' (you)' : ''}
                      </Text>
                      {personLine(member) ? <Text style={styles.meta}>{personLine(member)}</Text> : null}
                      {/* So the Captain and Managers do not name them to others by mistake */}
                      {member.hidden_from_others ? (
                        <View style={styles.hiddenNote}>
                          <DecorativeIcon name="eye-off" size={13} color={categoryColors.arts} />
                          <Text style={styles.hiddenNoteText}>Hidden from others</Text>
                        </View>
                      ) : null}
                    </View>
                    {member.role ? <RoleBadge role={member.role} /> : null}
                  </Pressable>
                ))}
                {club.hidden_member_count ? (
                  <View style={styles.hiddenSummary}>
                    <DecorativeIcon name="eye-off" size={17} color={categoryColors.arts} />
                    <Text style={styles.hiddenSummaryText}>
                      {club.hidden_member_count === 1
                        ? '1 member keeps their clubs private.'
                        : `${club.hidden_member_count} members keep their clubs private.`}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </FadeIn>
        ) : null}
      </ScrollView>

      <ConfirmDialog
        visible={confirmLeave}
        title={club ? `Leave ${club.name}?` : 'Leave the club?'}
        message="Your answers to the club's upcoming member-only events will be removed. You can ask to join again later."
        confirmLabel="Leave club"
        destructive
        busy={action.busy === 'leave'}
        onConfirm={() => void leave()}
        onCancel={() => setConfirmLeave(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', padding: spacing.md, gap: spacing.md },
  // Fades the page in as one block, keeping the gap of `content` between its parts
  fadeGroup: { gap: spacing.md },
  card: { overflow: 'hidden', padding: 20, paddingTop: 36, borderRadius: radii.card, backgroundColor: colors.surface, gap: 6 },
  logo: { borderWidth: 4, borderColor: colors.surface },
  name: { marginTop: spacing.sm, fontSize: fontSize.headline, fontWeight: fontWeight.heavy, letterSpacing: -0.5, color: colors.text },
  meta: { fontSize: fontSize.label, color: colors.muted },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  description: { marginTop: spacing.sm, fontSize: fontSize.subtitle, lineHeight: 22, color: colors.text },
  contact: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  actions: { gap: spacing.sm, marginTop: spacing.md },
  note: { fontSize: fontSize.label, color: colors.muted },
  error: { fontSize: fontSize.subtitle, color: colors.error, textAlign: 'center' },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: radii.row, backgroundColor: colors.wash },
  tab: { flex: 1, minHeight: 48, borderRadius: radii.control, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  tabSelected: { backgroundColor: colors.surface, boxShadow: '0px 1px 3px rgba(59, 47, 38, 0.12)' },
  // colors.text: muted on the wash track is below 4.5:1 (NFR-13)
  tabText: { fontSize: fontSize.subtitle, fontWeight: fontWeight.semibold, color: colors.text },
  tabTextSelected: { color: colors.text, fontWeight: fontWeight.heavy },
  panel: { gap: spacing.sm },
  pastToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    padding: spacing.md,
    minHeight: 52,
    borderRadius: radii.row,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  pastTitle: { fontSize: fontSize.body, fontWeight: fontWeight.bold, color: colors.text },
  pastCount: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  center: { alignItems: 'center', gap: spacing.sm },
  sectionTitle: { fontSize: fontSize.lead, fontWeight: fontWeight.heavy, color: colors.text, marginTop: spacing.xs },
  requests: { gap: spacing.sm, marginBottom: spacing.sm },
  memberRow: {
    padding: 12,
    borderRadius: radii.row,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    gap: spacing.sm,
  },
  memberHead: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  memberText: { flex: 1, gap: 2 },
  hiddenNote: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  hiddenNoteText: { fontSize: fontSize.caption, fontWeight: fontWeight.bold, color: categoryColors.arts },
  hiddenSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: radii.row,
    backgroundColor: colors.wash,
  },
  hiddenSummaryText: { flex: 1, fontSize: fontSize.label, color: colors.text },
  memberName: { fontSize: fontSize.body, fontWeight: fontWeight.bold, color: colors.text },
  decide: { flexDirection: 'row', gap: spacing.sm },
  decideButton: { flex: 1 },
  // Pressed rows turn the page colour, where grey text still reaches 4.5:1 (NFR-13); on wash it fell to 4.2:1
  rowPressed: { backgroundColor: colors.background },
  pressed: { opacity: 0.75 },
});
