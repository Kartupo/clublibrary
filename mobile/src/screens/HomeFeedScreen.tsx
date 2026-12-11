import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '../api/client';
import { fetchFeed, type Post } from '../api/posts';
import { fetchMyClubs } from '../api/users';
import { EmptyState } from '../components/Feedback';
import { Logo } from '../components/Logo';
import { FadeIn } from '../components/Motion';
import PostCard from '../components/PostCard';
import { PostCardSkeleton, Skeleton } from '../components/Skeleton';
import TabHeader, { HeaderButton, TabPage } from '../components/TabHeader';
import { Button } from '../components/ui';
import { usePagedList } from '../hooks/usePagedList';
import { SESSION_ENDED } from '../hooks/useRemoteData';
import { usePostDeleted } from '../postEvents';
import { colors, contentMaxWidth, fontSize, spacing } from '../theme';

type Props = {
  onSessionEnded: (message: string) => void;
  onOpenPost: (postId: number) => void;
  onOpenClub: (clubId: number) => void;
  onNewPost: () => void;
  onDiscover: () => void;
  // A Platform Administrator cannot like posts or join clubs (FR-40)
  isAdmin?: boolean;
  refreshKey?: number;
  bottomInset?: number;
};

// Home feed (M-06): posts of the clubs the user joined or follows, newest first (FR-72), 20
// at a time with the next page loading at the end of the list (FR-73). With nothing to show it
// points to Discover (FR-74). The Captain and Managers of a club also get "New post" (FR-63).
export default function HomeFeedScreen({
  onSessionEnded,
  onOpenPost,
  onOpenClub,
  onNewPost,
  onDiscover,
  isAdmin = false,
  refreshKey = 0,
  bottomInset = 0,
}: Props) {
  const feed = usePagedList<Post>(
    'feed',
    async (page) => {
      const result = await fetchFeed(page);
      return { items: result.posts, hasNext: result.has_next };
    },
    onSessionEnded,
  );
  // A post deleted on its own page leaves the feed at once, wherever it was in the list
  const { setItems: setFeedItems } = feed;
  usePostDeleted((postId) => setFeedItems((items) => items.filter((item) => item.id !== postId)));
  const [canPost, setCanPost] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const firstKey = useRef(refreshKey);
  const shownPage = useRef(feed.page);
  const { refresh, setItems } = feed;
  useLayoutEffect(() => {
    shownPage.current = feed.page;
  });

  const checkCanPost = useCallback(async () => {
    try {
      const clubs = await fetchMyClubs();
      setCanPost(clubs.memberships.some((membership) => membership.role === 'captain' || membership.role === 'manager'));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onSessionEnded(err.message || SESSION_ENDED);
      // Otherwise the button stays hidden; the feed itself still works
    }
  }, [onSessionEnded]);

  useEffect(() => {
    void checkCanPost();
  }, [checkCanPost]);

  // Back on the tab (e.g. after posting): the newest posts, unless the user has scrolled into
  // later pages (reloading would lose their place)
  useEffect(() => {
    if (refreshKey === firstKey.current) return;
    firstKey.current = refreshKey;
    void checkCanPost();
    if (shownPage.current <= 1) void refresh();
  }, [refreshKey, checkCanPost, refresh]);

  async function pullToRefresh() {
    setRefreshing(true);
    await Promise.all([refresh(), checkCanPost()]);
    setRefreshing(false);
  }

  const updateLike = useCallback(
    (postId: number, liked: boolean, likeCount: number) =>
      setItems((posts) => posts.map((post) => (post.id === postId ? { ...post, liked, like_count: likeCount } : post))),
    [setItems],
  );

  const firstLoad = !feed.loaded && feed.loading;
  const empty = feed.loaded && !feed.error && feed.items.length === 0;
  // A failed refresh shows above the posts that are still there; other failures at the end
  const errorOnTop = Boolean(feed.error) && feed.failedPage === 1 && feed.items.length > 0;
  const errorView = feed.error ? (
    <View style={styles.center}>
      <Text style={styles.error} accessibilityLiveRegion="polite" role="alert">
        {feed.error}
      </Text>
      <Button title="Try again" variant="outline" icon="refresh-cw" onPress={feed.retry} />
    </View>
  ) : null;

  // The tab's banner: the logo, and for the Captain and Managers of a club a "New post" button
  // drawn as a plus and a pencil on terracotta (FR-63); screen readers still hear "New post"
  const header = (
    <TabHeader
      title="Home"
      titleNode={<Logo size={30} tone="dark" />}
      subtitle="Posts from your clubs"
      right={canPost ? <HeaderButton label="New post" icon={['plus', 'edit-3']} tone="accent" onPress={onNewPost} /> : undefined}
    />
  );

  return (
    <TabPage header={header}>
      <FlatList
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingBottom: spacing.lg + bottomInset }]}
        scrollIndicatorInsets={{ bottom: bottomInset }}
        data={feed.items}
        keyExtractor={(post) => String(post.id)}
        // Each post fades in when it first appears: after the skeleton, and when more load
        renderItem={({ item }) => (
          <FadeIn>
            <PostCard post={item} onOpen={onOpenPost} onOpenClub={onOpenClub} onSessionEnded={onSessionEnded} onLikeChange={updateLike} canLike={!isAdmin} />
          </FadeIn>
        )}
        ItemSeparatorComponent={Separator}
        onEndReached={feed.loadNext}
        onEndReachedThreshold={0.6}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} tintColor={colors.primary} colors={[colors.primary]} />
        }
        ListHeaderComponent={errorOnTop && errorView ? errorView : undefined}
        ListEmptyComponent={
          firstLoad ? (
            <Skeleton label="Loading your feed">
              <PostCardSkeleton />
              <PostCardSkeleton />
            </Skeleton>
          ) : empty ? (
            <EmptyState
              icon="home"
              title="Your feed is empty"
              message={
                isAdmin
                  ? 'Posts of the clubs you follow show up here, newest first.'
                  : 'Join or follow clubs and project teams to see their posts here, newest first.'
              }
              actionLabel="Discover clubs"
              onAction={onDiscover}
            />
          ) : undefined
        }
        ListFooterComponent={
          feed.error ? (
            errorOnTop ? undefined : (errorView ?? undefined)
          ) : feed.loading && feed.loaded && !refreshing ? (
            // Also shown while page 1 reloads quietly, so it does not say "more"
            <View style={styles.footer} accessible accessibilityLabel="Loading posts" accessibilityState={{ busy: true }}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : feed.loaded && !feed.hasNext && feed.items.length > 0 ? (
            <Text style={styles.end}>You are all caught up.</Text>
          ) : undefined
        }
      />
    </TabPage>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', padding: spacing.md },
  separator: { height: spacing.md },
  center: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  footer: { paddingVertical: spacing.lg },
  error: { fontSize: fontSize.subtitle, color: colors.error, textAlign: 'center' },
  end: { fontSize: fontSize.label, color: colors.muted, textAlign: 'center', paddingVertical: spacing.lg },
});
