import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '../api/client';
import {
  fetchDiscoverClubs,
  fetchDiscoverEvents,
  fetchDiscoverPosts,
  followClub,
  hasActiveDiscoverFilters,
  INITIAL_DISCOVER_FILTERS,
  likePost,
  parseSavedDiscoverFilters,
  serializeDiscoverFilters,
  unfollowClub,
  unlikePost,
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
import TabHeader from '../components/TabHeader';
import { Button, DecorativeIcon } from '../components/ui';
import {
  CATEGORY,
  EVENT_TYPE,
  eventDateBadge,
  formatEventSchedule,
  formatPostDate,
  KIND,
  ROLE,
  type MembershipRole,
} from '../display';
import { categoryColors, colors, contentMaxWidth, effects, iconSize, spacing } from '../theme';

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
  const [busyPostIds, setBusyPostIds] = useState<Record<number, boolean>>({});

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

  async function handleToggleLike(post: DiscoverPost) {
    if (busyPostIds[post.id]) return;
    setBusyPostIds((current) => ({ ...current, [post.id]: true }));
    try {
      const res = post.liked ? await unlikePost(post.id) : await likePost(post.id);
      if (!mounted.current) return;
      setState((prev) => {
        if (prev.status !== 'ready' || prev.tab !== 'posts') return prev;
        return {
          ...prev,
          noticeError: undefined,
          items: prev.items.map((item) =>
            item.id === post.id ? { ...item, liked: res.liked, like_count: res.like_count } : item,
          ),
        };
      });
    } catch (err) {
      if (!mounted.current) return;
      if (err instanceof ApiError && err.status === 401) {
        onSessionEnded(err.message || SESSION_ENDED);
        return;
      }
      const message = readableError(err, 'Could not update like. Try again.');
      setState((prev) => (prev.status === 'ready' ? { ...prev, noticeError: message } : prev));
    } finally {
      if (mounted.current) {
        setBusyPostIds((current) => {
          const next = { ...current };
          delete next[post.id];
          return next;
        });
      }
    }
  }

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
      <View
        style={styles.statusBox}
        accessible
        accessibilityLabel="Loading Discover results"
        accessibilityState={{ busy: true }}
      >
        <ActivityIndicator color={colors.primary} />
      </View>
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
        renderItem={({ item: row }) => {
          if (row.kind === 'club') {
            return (
              <DiscoverClubCard
                club={row.item}
                busy={Boolean(busyClubIds[row.item.id])}
                onToggleFollow={() => void handleToggleFollow(row.item)}
                onOpenClub={onOpenClub}
              />
            );
          }
          if (row.kind === 'event') {
            return <DiscoverEventCard event={row.item} onOpenEvent={onOpenEvent} onOpenClub={onOpenClub} />;
          }
          return (
            <DiscoverPostCard
              post={row.item}
              busy={Boolean(busyPostIds[row.item.id])}
              canLike={!isAdmin}
              onToggleLike={() => void handleToggleLike(row.item)}
              onOpenPost={onOpenPost}
              onOpenClub={onOpenClub}
            />
          );
        }}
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

function DiscoverClubCard({
  club,
  busy,
  onToggleFollow,
  onOpenClub,
}: {
  club: DiscoverClub;
  busy: boolean;
  onToggleFollow: () => void;
  onOpenClub?: (clubId: number) => void;
}) {
  const category = CATEGORY[club.category] ?? CATEGORY.other;
  const memberRole = isMemberRole(club.my_role) ? ROLE[club.my_role] : null;
  const counts = `${club.member_count} ${club.member_count === 1 ? 'member' : 'members'} · ${club.follower_count} ${
    club.follower_count === 1 ? 'follower' : 'followers'
  }`;

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole={onOpenClub ? 'button' : undefined}
        accessibilityLabel={onOpenClub ? club.name : undefined}
        disabled={!onOpenClub}
        onPress={() => onOpenClub?.(club.id)}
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
            onPress={onToggleFollow}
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
    </View>
  );
}

function DiscoverEventCard({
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

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole={onOpenEvent ? 'button' : undefined}
        accessibilityLabel={onOpenEvent ? event.title : undefined}
        disabled={!onOpenEvent}
        onPress={() => onOpenEvent?.(event.id)}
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
    </View>
  );
}

function DiscoverPostCard({
  post,
  busy,
  canLike,
  onToggleLike,
  onOpenPost,
  onOpenClub,
}: {
  post: DiscoverPost;
  busy: boolean;
  canLike: boolean;
  onToggleLike: () => void;
  onOpenPost?: (postId: number) => void;
  onOpenClub?: (clubId: number) => void;
}) {
  const [brokenMedia, setBrokenMedia] = useState(false);
  const category = CATEGORY[post.club.category] ?? CATEGORY.other;
  const date = formatPostDate(post.created_at);
  const firstMedia = post.media[0];
  const extraCount = post.media.length > 1 ? post.media.length - 1 : 0;

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole={onOpenClub ? 'button' : undefined}
        accessibilityLabel={onOpenClub ? `Open ${post.club.name}` : undefined}
        disabled={!onOpenClub}
        onPress={() => onOpenClub?.(post.club.id)}
        style={({ pressed }) => [styles.postHeader, pressed && onOpenClub && styles.pressed]}
      >
        <ClubBadge club={post.club} size={38} />
        <View style={styles.clubTitleCol}>
          <Text style={styles.postClubName}>{post.club.name}</Text>
          <Text style={styles.metaText}>{[category.label, date].filter(Boolean).join(' · ')}</Text>
        </View>
      </Pressable>

      <Pressable
        accessibilityRole={onOpenPost ? 'button' : undefined}
        disabled={!onOpenPost}
        onPress={() => onOpenPost?.(post.id)}
        style={({ pressed }) => [styles.postBodyWrap, pressed && onOpenPost && styles.pressed]}
      >
        {post.body ? <Text style={styles.postBody}>{post.body}</Text> : null}

        {firstMedia ? (
          <View style={styles.mediaBox}>
            {firstMedia.media_type === 'image' && !brokenMedia ? (
              <Image
                source={{ uri: firstMedia.url }}
                style={styles.mediaImage}
                resizeMode="cover"
                onError={() => setBrokenMedia(true)}
                accessible={false}
                aria-hidden
              />
            ) : (
              <View style={styles.videoPlaceholder}>
                <DecorativeIcon
                  name={firstMedia.media_type === 'video' ? 'film' : 'image'}
                  size={iconSize.md}
                  color={colors.primary}
                />
                <Text style={styles.videoPlaceholderText}>
                  {firstMedia.media_type === 'video' ? 'Video attachment' : 'Image unavailable'}
                </Text>
              </View>
            )}
            {extraCount > 0 ? <Text style={styles.extraMediaBadge}>+{extraCount}</Text> : null}
          </View>
        ) : null}
      </Pressable>

      <View style={styles.cardFooter}>
        {canLike ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={post.liked ? `Unlike post by ${post.club.name}` : `Like post by ${post.club.name}`}
            accessibilityState={{ selected: post.liked, disabled: busy, busy }}
            disabled={busy}
            onPress={onToggleLike}
            style={({ pressed }) => [styles.touchTarget, pressed && styles.pressed, busy && styles.disabled]}
          >
            <View style={[styles.likeButton, post.liked && styles.likeButtonActive]}>
              <DecorativeIcon name="heart" color={post.liked ? colors.onPrimary : colors.muted} />
              <Text style={[styles.likeText, post.liked && styles.likeTextActive]}>{post.like_count}</Text>
            </View>
          </Pressable>
        ) : (
          <View
            style={styles.commentStat}
            accessible
            accessibilityLabel={`${post.like_count} ${post.like_count === 1 ? 'like' : 'likes'}`}
          >
            <DecorativeIcon name="heart" color={colors.muted} />
            <Text style={styles.countsText}>{post.like_count}</Text>
          </View>
        )}

        <View
          style={styles.commentStat}
          accessible
          accessibilityLabel={`${post.comment_count} ${post.comment_count === 1 ? 'comment' : 'comments'}`}
        >
          <DecorativeIcon name="message-circle" color={colors.muted} />
          <Text style={styles.countsText}>
            {post.comment_count} {post.comment_count === 1 ? 'comment' : 'comments'}
          </Text>
        </View>
      </View>
    </View>
  );
}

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
  noticeError: { fontSize: 14, color: colors.error, textAlign: 'center' },
  statusBox: { alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.xl * 1.5 },
  errorText: { fontSize: 15, color: colors.error, textAlign: 'center' },
  emptyCard: {
    borderRadius: 18,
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
    borderRadius: 26,
    backgroundColor: colors.wash,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: colors.text, textAlign: 'center' },
  emptyBody: { fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center', marginBottom: spacing.xs },
  card: {
    borderRadius: 18,
    backgroundColor: colors.surface,
    padding: 16,
    gap: 12,
    boxShadow: effects.cardShadow,
  },
  clubMain: { gap: 10 },
  clubTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  clubTitleCol: { flex: 1, gap: 3 },
  titleWithBadge: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3, color: colors.text },
  smallBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    overflow: 'hidden',
    color: colors.onPrimary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  metaText: { fontSize: 13, color: colors.muted },
  metaDot: { fontSize: 13, color: colors.muted },
  categoryDot: { width: 7, height: 7, borderRadius: 3.5 },
  categoryLabel: { fontSize: 13, fontWeight: '600' },
  description: { fontSize: 14, lineHeight: 20, color: colors.text },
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
  countsText: { fontSize: 13, color: colors.muted, fontWeight: '500' },
  // The pressable area is 48 px tall (NFR-13) although the pill drawn inside it is smaller
  touchTarget: { minHeight: 48, justifyContent: 'center' },
  followPill: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followActionPill: { backgroundColor: colors.primary },
  followingPill: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hairline },
  followActionPillText: { color: colors.onPrimary, fontSize: 13.5, fontWeight: '700' },
  followingPillText: { color: colors.text, fontSize: 13.5, fontWeight: '700' },
  eventMain: { gap: 10 },
  eventTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  dateBox: {
    width: 54,
    minHeight: 58,
    borderRadius: 12,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  dateDay: { fontSize: 20, fontWeight: '800', color: colors.text, lineHeight: 22 },
  dateMonth: { fontSize: 11, fontWeight: '700', color: colors.muted, textTransform: 'uppercase' },
  eventTitleCol: { flex: 1, gap: 4 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 7,
    borderWidth: 1,
    fontSize: 11.5,
    fontWeight: '700',
  },
  hostClubRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 120, minHeight: 48 },
  hostClubName: { flex: 1, fontSize: 13.5, fontWeight: '600', color: colors.text },
  postHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  postClubName: { fontSize: 15.5, fontWeight: '700', color: colors.text },
  postBodyWrap: { gap: 10 },
  postBody: { fontSize: 15, lineHeight: 21, color: colors.text },
  mediaBox: {
    position: 'relative',
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: colors.wash,
  },
  mediaImage: { width: '100%', height: 190 },
  videoPlaceholder: {
    height: 120,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  videoPlaceholderText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  extraMediaBadge: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: 'rgba(15, 42, 40, 0.75)',
    color: colors.onPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  likeButton: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  // accent is only ever a fill with white text on it (StyleGuide §1)
  likeButtonActive: { borderColor: colors.accent, backgroundColor: colors.accent },
  likeText: { fontSize: 13.5, fontWeight: '700', color: colors.text },
  likeTextActive: { color: colors.onPrimary },
  commentStat: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  loadMoreWrap: { paddingTop: spacing.xs },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.6 },
});
