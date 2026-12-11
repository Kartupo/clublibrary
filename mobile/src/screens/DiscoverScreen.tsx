import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '../api/client';
import {
  fetchDiscoverClubs,
  fetchDiscoverEvents,
  fetchDiscoverPosts,
  followClub,
  hasActiveDiscoverFilters,
  INITIAL_DISCOVER_FILTERS,
  parseSavedDiscoverFilters,
  serializeDiscoverFilters,
  unfollowClub,
  type ClubCategory,
  type ClubKind,
  type DiscoverClub,
  type DiscoverEvent,
  type DiscoverFilterState,
  type DiscoverPost,
  type DiscoverTab,
  type EventType,
} from '../api/discover';
import { ClubBadge } from '../components/ClubBadge';
import { usePostDeleted } from '../postEvents';
import { knownPreference, PREFERENCE_KEYS, readPreference, writePreference } from '../preferences';
import DiscoverFilters, {
  DiscoverFilterButton,
  DiscoverFilterPanel,
  DiscoverTabBar,
} from '../components/DiscoverFilters';
import { FadeIn, usePressScale } from '../components/Motion';
import PostCard from '../components/PostCard';
import { ClubCardSkeleton, EventCardSkeleton, PostCardSkeleton, Skeleton } from '../components/Skeleton';
import TabHeader from '../components/TabHeader';
import { Button, DecorativeIcon } from '../components/ui';
import {
  CATEGORY,
  EVENT_TYPE,
  eventDateBadge,
  formatEventSchedule,
  KIND,
  ROLE,
  type MembershipRole,
} from '../display';
import { categoryColors, colors, contentMaxWidth, effects, fontSize, fontWeight, iconSize, radii, spacing } from '../theme';

type Props = {
  onSessionEnded: (message: string) => void;
  onOpenClub?: (clubId: number) => void;
  onOpenEvent?: (eventId: number) => void;
  onOpenPost?: (postId: number) => void;
  // Debounce before sending typed search queries (0 in tests for instant queries)
  searchDebounceMs?: number;
  bottomInset?: number;
  // Changes when the tab comes back into view, so follows and likes made elsewhere show
  refreshKey?: number;
  // A Platform Administrator cannot like posts (FR-40): posts show the count only
  isAdmin?: boolean;
};

// Where the tab and the dropdown filters are kept on the device between visits
export const DISCOVER_FILTERS_KEY = PREFERENCE_KEYS.discoverFilters;

function savedFiltersOrInitial(raw: string | null | undefined): DiscoverFilterState {
  const saved = parseSavedDiscoverFilters(raw ?? null);
  return saved ? { ...INITIAL_DISCOVER_FILTERS, ...saved } : INITIAL_DISCOVER_FILTERS;
}

type LoadedList =
  | { tab: 'clubs'; items: DiscoverClub[] }
  | { tab: 'events'; items: DiscoverEvent[] }
  | { tab: 'posts'; items: DiscoverPost[] };

type ScreenState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | ({
      status: 'ready';
      total: number;
      page: number;
      hasNext: boolean;
      noticeError?: string;
    } & LoadedList);

type DiscoverRow =
  | { key: string; kind: 'club'; item: DiscoverClub }
  | { key: string; kind: 'event'; item: DiscoverEvent }
  | { key: string; kind: 'post'; item: DiscoverPost };

const SESSION_ENDED = 'Your session has ended. Please log in again.';
// Opening a post is optional on this screen; PostCard always wants a handler
const doNothing = () => {};
const GOING_COLOR = categoryColors.sports;

function isMemberRole(role: DiscoverClub['my_role']): role is MembershipRole {
  return role === 'captain' || role === 'manager' || role === 'member';
}

function readableError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message || fallback;
  return 'Could not reach the server. Try again.';
}

function mergeById<T extends { id: number }>(existing: T[], incoming: T[]): T[] {
  const seen = new Set(existing.map((item) => item.id));
  const merged = [...existing];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

type Criteria = {
  tab: DiscoverTab;
  q: string;
  category: ClubCategory | null;
  kind: ClubKind | null;
  eventType: EventType | null;
};

type LoadedPage = LoadedList & { total: number; page: number; hasNext: boolean };

// One page of the chosen tab's list
async function requestPage(criteria: Criteria, page: number): Promise<LoadedPage> {
  if (criteria.tab === 'clubs') {
    const res = await fetchDiscoverClubs({ q: criteria.q || undefined, category: criteria.category, kind: criteria.kind, page });
    return { tab: 'clubs', items: res.clubs, total: res.total, page: res.page, hasNext: res.has_next };
  }
  if (criteria.tab === 'events') {
    const res = await fetchDiscoverEvents({
      q: criteria.q || undefined,
      event_type: criteria.eventType,
      category: criteria.category,
      page,
    });
    return { tab: 'events', items: res.events, total: res.total, page: res.page, hasNext: res.has_next };
  }
  const res = await fetchDiscoverPosts({ category: criteria.category, page });
  return { tab: 'posts', items: res.posts, total: res.total, page: res.page, hasNext: res.has_next };
}

// The items of `next` added after those of `prev` (an item shown once), when both are the same tab
function mergeLists(prev: LoadedList, next: LoadedList): LoadedList {
  if (prev.tab === 'clubs' && next.tab === 'clubs') return { tab: 'clubs', items: mergeById(prev.items, next.items) };
  if (prev.tab === 'events' && next.tab === 'events') return { tab: 'events', items: mergeById(prev.items, next.items) };
  if (prev.tab === 'posts' && next.tab === 'posts') return { tab: 'posts', items: mergeById(prev.items, next.items) };
  return { tab: next.tab, items: next.items } as LoadedList;
}

// M-09 Discover (WBS-18.2, FR-75..79): browse, search, and filter approved clubs and
// project teams, upcoming public events, and popular posts ranked by likes.
export default function DiscoverScreen({
  onSessionEnded,
  onOpenClub,
  onOpenEvent,
  onOpenPost,
  searchDebounceMs = 250,
  bottomInset = 0,
  refreshKey = 0,
  isAdmin = false,
}: Props) {
  // The last selection comes back: at once when this run already read it, else once the
  // device store answers. Nothing loads before that, so the wrong list never flashes.
  const [filters, setFilters] = useState<DiscoverFilterState>(() =>
    savedFiltersOrInitial(knownPreference(DISCOVER_FILTERS_KEY)),
  );
  const [restored, setRestored] = useState(() => knownPreference(DISCOVER_FILTERS_KEY) !== undefined);
  const changedBeforeRestore = useRef(false);
  // The dropdown of the header's Filters button
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [committedQuery, setCommittedQuery] = useState('');
  const [state, setState] = useState<ScreenState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busyClubIds, setBusyClubIds] = useState<Record<number, boolean>>({});

  const mounted = useRef(true);
  const latestRequest = useRef(0);
  // A post deleted on its own page leaves the Posts list at once
  usePostDeleted((postId) =>
    setState((prev) =>
      prev.status === 'ready' && prev.tab === 'posts'
        ? { ...prev, items: prev.items.filter((item) => item.id !== postId), total: Math.max(0, prev.total - 1) }
        : prev,
    ),
  );
  // Read when a request fails, so a new callback from the parent does not reload the list
  const sessionEndedRef = useRef(onSessionEnded);
  useLayoutEffect(() => {
    sessionEndedRef.current = onSessionEnded;
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (restored) return;
    let active = true;
    void readPreference(DISCOVER_FILTERS_KEY).then((raw) => {
      if (!active) return;
      // A choice made while the store was being read wins over the saved one
      if (!changedBeforeRestore.current)
        setFilters((current) => ({ ...savedFiltersOrInitial(raw), query: current.query }));
      setRestored(true);
    });
    return () => {
      active = false;
    };
  }, [restored]);

  // Keep the tab and the dropdown choices for the next visit
  useEffect(() => {
    if (!restored) return;
    void writePreference(DISCOVER_FILTERS_KEY, serializeDiscoverFilters(filters));
  }, [restored, filters]);

  function changeFilters(next: DiscoverFilterState) {
    if (!restored) changedBeforeRestore.current = true;
    setFilters(next);
  }

  // Debounce typed search text, while clearing immediately when emptied or reset
  useEffect(() => {
    const trimmed = filters.query.trim();
    if (trimmed === '' || searchDebounceMs <= 0) {
      setCommittedQuery(trimmed);
      return;
    }
    const timer = setTimeout(() => setCommittedQuery(trimmed), searchDebounceMs);
    return () => clearTimeout(timer);
  }, [filters.query, searchDebounceMs]);

  // mode: replace (new criteria, shows loading), refresh (page 1 quietly), append (next page),
  // sync (pages 1 to `page` again quietly, so a long list stays as long and gets fresh data)
  const fetchPage = useCallback(
    async (criteria: Criteria, page: number, mode: 'replace' | 'refresh' | 'append' | 'sync') => {
      const requestId = ++latestRequest.current;
      const isCurrent = () => mounted.current && requestId === latestRequest.current;

      if (mode === 'replace') {
        setState({ status: 'loading' });
        setLoadingMore(false);
      }

      try {
        const pages = mode === 'sync' ? Array.from({ length: page }, (_, index) => index + 1) : [page];
        const results = await Promise.all(pages.map((each) => requestPage(criteria, each)));
        if (!isCurrent()) return;
        const last = results[results.length - 1];
        const combined = results.slice(1).reduce<LoadedList>((list, next) => mergeLists(list, next), results[0]);
        setState((prev) => {
          const list = mode === 'append' && prev.status === 'ready' ? mergeLists(prev, combined) : combined;
          return { ...list, status: 'ready', total: last.total, page: last.page, hasNext: last.hasNext };
        });
      } catch (err) {
        if (!isCurrent()) return;
        if (err instanceof ApiError && err.status === 401) {
          sessionEndedRef.current(err.message || SESSION_ENDED);
          return;
        }
        const message = readableError(err, 'The server could not answer. Try again.');
        setState((prev) =>
          mode !== 'replace' && prev.status === 'ready' && prev.tab === criteria.tab
            ? { ...prev, noticeError: message }
            : { status: 'error', message },
        );
      }
    },
    [],
  );

  const activeQuery = filters.tab === 'posts' ? '' : committedQuery;

  useEffect(() => {
    if (!restored) return;
    void fetchPage(
      {
        tab: filters.tab,
        q: activeQuery,
        category: filters.category,
        kind: filters.tab === 'clubs' ? filters.kind : null,
        eventType: filters.tab === 'events' ? filters.eventType : null,
      },
      1,
      'replace',
    );
  }, [restored, fetchPage, filters.tab, activeQuery, filters.category, filters.kind, filters.eventType]);

  // Back on the tab: update the first page quietly (follows and likes may have changed on a
  // club or post page). A longer list the user scrolled through is left as it is.
  const quietRefresh = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    quietRefresh.current = () => {
      // Every page already shown is loaded again, so a follow or like made on page 2 shows too
      const shownPages = state.status === 'ready' ? state.page : 1;
      void fetchPage(
        {
          tab: filters.tab,
          q: activeQuery,
          category: filters.category,
          kind: filters.tab === 'clubs' ? filters.kind : null,
          eventType: filters.tab === 'events' ? filters.eventType : null,
        },
        shownPages,
        shownPages > 1 ? 'sync' : 'refresh',
      );
    };
  });
  const firstKey = useRef(refreshKey);
  useEffect(() => {
    if (refreshKey === firstKey.current) return;
    firstKey.current = refreshKey;
    if (restored) quietRefresh.current();
  }, [refreshKey, restored]);

  async function handleRefresh() {
    setRefreshing(true);
    await fetchPage(
      {
        tab: filters.tab,
        q: filters.tab === 'posts' ? '' : filters.query.trim(),
        category: filters.category,
        kind: filters.tab === 'clubs' ? filters.kind : null,
        eventType: filters.tab === 'events' ? filters.eventType : null,
      },
      1,
      'refresh',
    );
    if (mounted.current) setRefreshing(false);
  }

  async function handleLoadMore() {
    if (loadingMore || state.status !== 'ready' || !state.hasNext) return;
    setLoadingMore(true);
    await fetchPage(
      {
        tab: filters.tab,
        q: activeQuery,
        category: filters.category,
        kind: filters.tab === 'clubs' ? filters.kind : null,
        eventType: filters.tab === 'events' ? filters.eventType : null,
      },
      state.page + 1,
      'append',
    );
    if (mounted.current) setLoadingMore(false);
  }

  function handleRetry() {
    void fetchPage(
      {
        tab: filters.tab,
        q: filters.tab === 'posts' ? '' : filters.query.trim(),
        category: filters.category,
        kind: filters.tab === 'clubs' ? filters.kind : null,
        eventType: filters.tab === 'events' ? filters.eventType : null,
      },
      1,
      'replace',
    );
  }

  function handleResetFilters() {
    setCommittedQuery('');
    setFilters((current) => ({
      ...current,
      query: current.tab === 'posts' ? current.query : '',
      category: null,
      kind: current.tab === 'clubs' ? null : current.kind,
      eventType: current.tab === 'events' ? null : current.eventType,
    }));
  }

  async function handleToggleFollow(club: DiscoverClub) {
    if (busyClubIds[club.id]) return;
    setBusyClubIds((current) => ({ ...current, [club.id]: true }));
    try {
      const res = club.is_following ? await unfollowClub(club.id) : await followClub(club.id);
      if (!mounted.current) return;
      setState((prev) => {
        if (prev.status !== 'ready' || prev.tab !== 'clubs') return prev;
        return {
          ...prev,
          noticeError: undefined,
          items: prev.items.map((item) => {
            if (item.id !== club.id) return item;
            const delta = res.is_following === item.is_following ? 0 : res.is_following ? 1 : -1;
            return {
              ...item,
              is_following: res.is_following,
              follower_count: Math.max(0, item.follower_count + delta),
            };
          }),
        };
      });
    } catch (err) {
      if (!mounted.current) return;
      if (err instanceof ApiError && err.status === 401) {
        onSessionEnded(err.message || SESSION_ENDED);
        return;
      }
      const message = readableError(err, 'Could not update follow status. Try again.');
      setState((prev) => (prev.status === 'ready' ? { ...prev, noticeError: message } : prev));
    } finally {
      if (mounted.current) {
        setBusyClubIds((current) => {
          const next = { ...current };
          delete next[club.id];
          return next;
        });
      }
    }
  }

  // One Follow handler for every club card, the same across renders, so the memoised cards
  // only redraw when their own item or busy state changes. It calls the latest version.
  const latestToggleFollow = useRef(handleToggleFollow);
  useLayoutEffect(() => {
    latestToggleFollow.current = handleToggleFollow;
  });
  const toggleFollow = useCallback((club: DiscoverClub) => void latestToggleFollow.current(club), []);

  // Posts are drawn by the Home feed's PostCard, which likes a post itself (useLike); the
  // server's answer is kept in the list so a card that scrolls away and back shows it
  const updatePostLike = useCallback((postId: number, liked: boolean, likeCount: number) => {
    setState((prev) =>
      prev.status === 'ready' && prev.tab === 'posts'
        ? {
            ...prev,
            items: prev.items.map((item) => (item.id === postId ? { ...item, liked, like_count: likeCount } : item)),
          }
        : prev,
    );
  }, []);

  const rows: DiscoverRow[] =
    state.status !== 'ready'
      ? []
      : state.tab === 'clubs'
        ? state.items.map((item) => ({ key: `club-${item.id}`, kind: 'club', item }))
        : state.tab === 'events'
          ? state.items.map((item) => ({ key: `event-${item.id}`, kind: 'event', item }))
          : state.items.map((item) => ({ key: `post-${item.id}`, kind: 'post', item }));

  const resultCount = state.status === 'ready' ? state.total : undefined;
  const activeFilters = hasActiveDiscoverFilters(filters);

  const header = (
    <View style={styles.headerBlock}>
      <DiscoverFilters
        value={filters}
        onChange={changeFilters}
        onSubmitSearch={() => setCommittedQuery(filters.query.trim())}
        resultCount={resultCount}
      />
      {state.status === 'ready' && state.noticeError ? (
        <Text style={styles.noticeError} role="alert" accessibilityLiveRegion="polite">
          {state.noticeError}
        </Text>
      ) : null}
    </View>
  );

  const emptyOrStatus =
    state.status === 'loading' ? (
      // Three cards of the chosen tab's kind
      <Skeleton label="Loading Discover results" style={styles.skeleton}>
        {[0, 1, 2].map((index) =>
          filters.tab === 'clubs' ? (
            <ClubCardSkeleton key={index} />
          ) : filters.tab === 'events' ? (
            <EventCardSkeleton key={index} />
          ) : (
            <PostCardSkeleton key={index} />
          ),
        )}
      </Skeleton>
    ) : state.status === 'error' ? (
      <View style={styles.statusBox}>
        <Text style={styles.errorText} role="alert" accessibilityLiveRegion="polite">
          {state.message}
        </Text>
        <Button title="Try again" variant="outline" icon="refresh-cw" onPress={handleRetry} />
      </View>
    ) : (
      <EmptyResults tab={filters.tab} hasFilters={activeFilters} onReset={handleResetFilters} />
    );

  const footer =
    state.status === 'ready' && state.hasNext ? (
      <View style={styles.loadMoreWrap}>
        <Button title="Load more" variant="outline" loading={loadingMore} onPress={() => void handleLoadMore()} />
      </View>
    ) : undefined;

  return (
    <View style={styles.screen}>
      <TabHeader
        title="Discover"
        subtitle="Find your people at ITU"
        right={
          <DiscoverFilterButton value={filters} open={filtersOpen} onToggle={() => setFiltersOpen((open) => !open)} />
        }
        bottom={<DiscoverTabBar activeTab={filters.tab} onSelectTab={(tab) => changeFilters({ ...filters, tab })} />}
      />
      {/* Stays under the header, so it shows wherever the list is scrolled to */}
      {filtersOpen ? (
        <View style={styles.panelWrap}>
          <DiscoverFilterPanel value={filters} onChange={changeFilters} onClose={() => setFiltersOpen(false)} />
        </View>
      ) : null}
      <FlatList
        style={styles.list}
        contentContainerStyle={[styles.content, { paddingBottom: spacing.md + bottomInset }]}
        scrollIndicatorInsets={{ bottom: bottomInset }}
        keyboardShouldPersistTaps="handled"
        data={rows}
        keyExtractor={(row) => row.key}
        ListHeaderComponent={header}
        ListEmptyComponent={emptyOrStatus}
        ListFooterComponent={footer}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        // Each card fades in when it first appears: after the skeleton, and when more load
        renderItem={({ item: row }) => (
          <FadeIn>
            {row.kind === 'club' ? (
              <DiscoverClubCard
                club={row.item}
                busy={Boolean(busyClubIds[row.item.id])}
                onToggleFollow={toggleFollow}
                onOpenClub={onOpenClub}
              />
            ) : row.kind === 'event' ? (
              <DiscoverEventCard event={row.item} onOpenEvent={onOpenEvent} onOpenClub={onOpenClub} />
            ) : (
              <PostCard
                post={row.item}
                onOpen={onOpenPost ?? doNothing}
                onOpenClub={onOpenClub}
                onSessionEnded={onSessionEnded}
                onLikeChange={updatePostLike}
                canLike={!isAdmin}
              />
            )}
          </FadeIn>
        )}
      />
    </View>
  );
}

function EmptyResults({ tab, hasFilters, onReset }: { tab: DiscoverTab; hasFilters: boolean; onReset: () => void }) {
  const copy =
    tab === 'clubs'
      ? {
          icon: 'users' as const,
          title: hasFilters ? 'No matching clubs or project teams' : 'No clubs available yet',
          body: hasFilters
            ? 'Try a different search word, type, or category.'
            : 'Approved clubs and project teams will appear here.',
        }
      : tab === 'events'
        ? {
            icon: 'calendar' as const,
            title: hasFilters ? 'No matching upcoming events' : 'No upcoming public events',
            body: hasFilters
              ? 'Try another search word, event type, or category.'
              : 'Public campus talks, workshops, and socials will appear here.',
          }
        : {
            icon: 'trending-up' as const,
            title: hasFilters ? 'No posts in this category' : 'No popular posts yet',
            body: hasFilters
              ? 'Switch category to browse posts from other clubs.'
              : 'Posts published by clubs and project teams will appear here, ranked by likes.',
          };

  return (
    <View style={styles.emptyCard}>
      <View style={styles.emptyIconCircle}>
        <DecorativeIcon name={copy.icon} size={iconSize.md} color={colors.primary} />
      </View>
      <Text style={styles.emptyTitle} accessibilityRole="header">
        {copy.title}
      </Text>
      <Text style={styles.emptyBody}>{copy.body}</Text>
      {hasFilters ? <Button title="Reset filters" variant="outline" onPress={onReset} /> : null}
    </View>
  );
}

// The cards are memoised: Discover re-renders on every keystroke, page and follow, and a card
// only needs to redraw when its own item or busy state changes. Each card shrinks a little
// while its main area is held; its Follow, Like and host-club buttons keep their own feedback.
const DiscoverClubCard = memo(function DiscoverClubCard({
  club,
  busy,
  onToggleFollow,
  onOpenClub,
}: {
  club: DiscoverClub;
  busy: boolean;
  onToggleFollow: (club: DiscoverClub) => void;
  onOpenClub?: (clubId: number) => void;
}) {
  const category = CATEGORY[club.category] ?? CATEGORY.other;
  const memberRole = isMemberRole(club.my_role) ? ROLE[club.my_role] : null;
  const counts = `${club.member_count} ${club.member_count === 1 ? 'member' : 'members'} · ${club.follower_count} ${
    club.follower_count === 1 ? 'follower' : 'followers'
  }`;
  const press = usePressScale();

  return (
    <Animated.View style={[styles.card, press.style]}>
      <Pressable
        accessibilityRole={onOpenClub ? 'button' : undefined}
        accessibilityLabel={onOpenClub ? club.name : undefined}
        disabled={!onOpenClub}
        onPress={() => onOpenClub?.(club.id)}
        {...press.handlers}
        style={({ pressed }) => [styles.clubMain, pressed && onOpenClub && styles.pressed]}
      >
        <View style={styles.clubTopRow}>
          <ClubBadge club={club} size={48} />
          <View style={styles.clubTitleCol}>
            <View style={styles.titleWithBadge}>
              <Text style={styles.cardTitle}>{club.name}</Text>
              {memberRole ? (
                <Text style={[styles.smallBadge, { backgroundColor: memberRole.color }]}>{memberRole.label}</Text>
              ) : null}
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaText}>{KIND[club.kind]}</Text>
              <Text style={styles.metaDot}>·</Text>
              <View style={[styles.categoryDot, { backgroundColor: category.color }]} />
              <Text style={[styles.categoryLabel, { color: category.color }]}>{category.label}</Text>
            </View>
          </View>
        </View>

        {club.description ? (
          <Text style={styles.description} numberOfLines={2}>
            {club.description}
          </Text>
        ) : null}
      </Pressable>

      <View style={styles.cardFooter}>
        <Text style={styles.countsText}>{counts}</Text>
        {club.my_role !== 'admin' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={club.is_following ? `Unfollow ${club.name}` : `Follow ${club.name}`}
            accessibilityState={{ selected: club.is_following, disabled: busy, busy }}
            disabled={busy}
            onPress={() => onToggleFollow(club)}
            style={({ pressed }) => [styles.touchTarget, pressed && styles.pressed, busy && styles.disabled]}
          >
            <View style={[styles.followPill, club.is_following ? styles.followingPill : styles.followActionPill]}>
              <Text style={club.is_following ? styles.followingPillText : styles.followActionPillText}>
                {club.is_following ? 'Following' : 'Follow'}
              </Text>
            </View>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
});

const DiscoverEventCard = memo(function DiscoverEventCard({
  event,
  onOpenEvent,
  onOpenClub,
}: {
  event: DiscoverEvent;
  onOpenEvent?: (eventId: number) => void;
  onOpenClub?: (clubId: number) => void;
}) {
  const badge = eventDateBadge(event.starts_at);
  const schedule = formatEventSchedule(event.starts_at, event.ends_at);
  const typeLabel = EVENT_TYPE[event.event_type] ?? event.event_type;
  const category = CATEGORY[event.club.category] ?? CATEGORY.other;
  const going = event.my_rsvp === 'going';
  const press = usePressScale();

  return (
    <Animated.View style={[styles.card, press.style]}>
      <Pressable
        accessibilityRole={onOpenEvent ? 'button' : undefined}
        accessibilityLabel={onOpenEvent ? event.title : undefined}
        disabled={!onOpenEvent}
        onPress={() => onOpenEvent?.(event.id)}
        {...press.handlers}
        style={({ pressed }) => [styles.eventMain, pressed && onOpenEvent && styles.pressed]}
      >
        <View style={styles.eventTopRow}>
          {badge ? (
            <View style={styles.dateBox} accessible={false} aria-hidden>
              <Text style={styles.dateDay}>{badge.day}</Text>
              <Text style={styles.dateMonth}>{badge.month}</Text>
            </View>
          ) : null}

          <View style={styles.eventTitleCol}>
            <View style={styles.badgeRow}>
              <Text style={[styles.typeBadge, { borderColor: category.color, color: category.color }]}>
                {typeLabel}
              </Text>
              {going ? <Text style={[styles.smallBadge, { backgroundColor: GOING_COLOR }]}>Going</Text> : null}
            </View>
            <Text style={styles.cardTitle}>{event.title}</Text>
            <Text style={styles.metaText}>{[schedule, event.location].filter(Boolean).join(' · ')}</Text>
          </View>
        </View>

        {event.description ? (
          <Text style={styles.description} numberOfLines={2}>
            {event.description}
          </Text>
        ) : null}
      </Pressable>

      <View style={styles.cardFooter}>
        <Pressable
          accessibilityRole={onOpenClub ? 'button' : undefined}
          accessibilityLabel={onOpenClub ? `Open ${event.club.name}` : undefined}
          disabled={!onOpenClub}
          onPress={() => onOpenClub?.(event.club.id)}
          style={({ pressed }) => [styles.hostClubRow, pressed && onOpenClub && styles.pressed]}
        >
          <ClubBadge club={event.club} size={26} />
          <Text style={styles.hostClubName} numberOfLines={1}>
            {event.club.name}
          </Text>
        </Pressable>
        <Text style={styles.countsText}>{event.rsvp_counts.going} going</Text>
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { flex: 1 },
  panelWrap: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  content: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    padding: spacing.md,
    gap: 14,
  },
  headerBlock: { gap: spacing.sm },
  noticeError: { fontSize: fontSize.label, color: colors.error, textAlign: 'center' },
  statusBox: { alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.xl * 1.5 },
  // The same gap as between the cards of the list
  skeleton: { gap: 14 },
  errorText: { fontSize: fontSize.subtitle, color: colors.error, textAlign: 'center' },
  emptyCard: {
    borderRadius: radii.card,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.hairline,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: radii.pill,
    backgroundColor: colors.wash,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  emptyTitle: { fontSize: fontSize.lead, fontWeight: fontWeight.heavy, color: colors.text, textAlign: 'center' },
  emptyBody: { fontSize: fontSize.label, lineHeight: 20, color: colors.muted, textAlign: 'center', marginBottom: spacing.xs },
  card: {
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    padding: 16,
    gap: 12,
    boxShadow: effects.cardShadow,
  },
  clubMain: { gap: 10 },
  clubTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  clubTitleCol: { flex: 1, gap: 3 },
  titleWithBadge: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: fontSize.lead, fontWeight: fontWeight.heavy, letterSpacing: -0.3, color: colors.text },
  smallBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.chip,
    overflow: 'hidden',
    color: colors.onPrimary,
    fontSize: fontSize.caption,
    fontWeight: fontWeight.bold,
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  metaText: { fontSize: fontSize.small, color: colors.muted },
  metaDot: { fontSize: fontSize.small, color: colors.muted },
  categoryDot: { width: 7, height: 7, borderRadius: radii.pill },
  categoryLabel: { fontSize: fontSize.small, fontWeight: fontWeight.semibold },
  description: { fontSize: fontSize.label, lineHeight: 20, color: colors.text },
  cardFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  countsText: { fontSize: fontSize.small, color: colors.muted, fontWeight: fontWeight.medium },
  // The pressable area is 48 px tall (NFR-13) although the pill drawn inside it is smaller
  touchTarget: { minHeight: 48, justifyContent: 'center' },
  followPill: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followActionPill: { backgroundColor: colors.primary },
  followingPill: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hairline },
  followActionPillText: { color: colors.onPrimary, fontSize: fontSize.small, fontWeight: fontWeight.bold },
  followingPillText: { color: colors.text, fontSize: fontSize.small, fontWeight: fontWeight.bold },
  eventMain: { gap: 10 },
  eventTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  dateBox: {
    width: 54,
    minHeight: 58,
    borderRadius: radii.control,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  dateDay: { fontSize: fontSize.heading, fontWeight: fontWeight.heavy, color: colors.text, lineHeight: 22 },
  dateMonth: { fontSize: fontSize.caption, fontWeight: fontWeight.bold, color: colors.muted, textTransform: 'uppercase' },
  eventTitleCol: { flex: 1, gap: 4 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.chip,
    borderWidth: 1,
    fontSize: fontSize.caption,
    fontWeight: fontWeight.bold,
  },
  hostClubRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 120, minHeight: 48 },
  hostClubName: { flex: 1, fontSize: fontSize.small, fontWeight: fontWeight.semibold, color: colors.text },
  // accent is only ever a fill with white text on it (StyleGuide §1)
  loadMoreWrap: { paddingTop: spacing.xs },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.6 },
});
