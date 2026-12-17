import { memo } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Post } from '../api/posts';
import { formatPostDate } from '../display';
import { useLike } from '../hooks/useLike';
import { usePhotoShapes } from '../hooks/usePhotoShapes';
import { announcePostLiked } from '../postEvents';
import { colors, effects, fontSize, fontWeight, radii, spacing } from '../theme';
import { ClubBadge } from './ClubBadge';
import { usePressScale } from './Motion';
import { VideoPoster } from './PostVideo';
import { DecorativeIcon } from './ui';

// In a feed a photo keeps its own shape between a 3:4 poster and a wide 1.91:1; one beyond that
// is trimmed to it, so a single post cannot fill the whole screen
const TALLEST = 3 / 4;
const WIDEST = 1.91;

type Props = {
  post: Post;
  onOpen: (postId: number) => void;
  onOpenClub?: (clubId: number) => void;
  onSessionEnded: (message: string) => void;
  // Hides the club header inside the club's own feed
  showClub?: boolean;
  // false for a Platform Administrator, whose likes the server refuses (FR-40): the count only
  canLike?: boolean;
};

// A post in a feed (FR-67): club name and logo, publication time, text, first photo or
// video, and like and comment counts. Liking answers at once and is undone if the
// server refuses (FR-68). Memoised: a feed re-renders often (paging, refreshing, a like on
// another post) and a card only needs to redraw when its own post or handlers change.
export default memo(PostCard);

function PostCard({
  post,
  onOpen,
  onOpenClub,
  onSessionEnded,
  showClub = true,
  canLike = true,
}: Props) {
  // The lists keep the server's answer themselves (usePostLiked)
  const like = useLike(post, onSessionEnded, (liked, count) => announcePostLiked(post.id, liked, count));

  const { shapeOf, onPhotoLoad } = usePhotoShapes();
  const first = post.media[0];
  const more = post.media.length - 1;
  const date = formatPostDate(post.created_at);
  // The whole card shrinks a little while its club or its text is held
  const press = usePressScale();

  return (
    <Animated.View style={[styles.card, { boxShadow: effects.cardShadow }, press.style]}>
      {showClub && post.club ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${post.club.name}, ${date ?? ''}`}
          onPress={() => onOpenClub?.(post.club.id)}
          {...press.handlers}
          disabled={!onOpenClub}
          style={({ pressed }) => [styles.head, pressed && styles.pressed]}
        >
          <ClubBadge club={post.club} size={36} />
          <View style={styles.headText}>
            <Text style={styles.clubName} numberOfLines={1}>
              {post.club.name}
            </Text>
            {date ? <Text style={styles.time}>{date}</Text> : null}
          </View>
        </Pressable>
      ) : date ? (
        <Text style={[styles.time, styles.timeAlone]}>{date}</Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open post${post.body ? `: ${post.body.slice(0, 80)}` : ''}`}
        onPress={() => onOpen(post.id)}
        {...press.handlers}
        style={({ pressed }) => pressed && styles.pressed}
      >
        {post.body ? (
          // Three lines: with a tall poster the likes are still on the first screen
          <Text style={styles.body} numberOfLines={3}>
            {post.body}
          </Text>
        ) : null}
        {first ? (
          <View style={styles.media}>
            {first.media_type === 'image' ? (
              <Image
                source={{ uri: first.url }}
                style={[styles.mediaImage, { aspectRatio: Math.min(WIDEST, Math.max(TALLEST, shapeOf(first.url))) }]}
                onLoad={(event) => onPhotoLoad(first.url, event)}
                accessibilityLabel="Photo of the post"
              />
            ) : (
              <View accessible accessibilityLabel="Video. Open the post to play it.">
                <VideoPoster url={first.url} />
              </View>
            )}
            {more > 0 ? (
              <Text style={styles.more} accessibilityLabel={`${more} more ${more === 1 ? 'file' : 'files'}`}>
                +{more}
              </Text>
            ) : null}
          </View>
        ) : null}
      </Pressable>

      <View style={styles.footer}>
        {canLike ? (
          <LikeButton liked={like.liked} count={like.likeCount} busy={like.busy} onPress={like.toggle} clubName={post.club?.name} />
        ) : (
          <CountButton icon="heart" count={like.likeCount} label={`${like.likeCount} ${like.likeCount === 1 ? 'like' : 'likes'}`} />
        )}
        <CountButton
          icon="message-circle"
          count={post.comment_count}
          label={`${post.comment_count} ${post.comment_count === 1 ? 'comment' : 'comments'}. Open the post`}
          onPress={() => onOpen(post.id)}
        />
      </View>
      {like.error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite" role="alert">
          {like.error}
        </Text>
      ) : null}
    </Animated.View>
  );
}

// The heart of a post (FR-68): terracotta when liked
export function LikeButton({
  liked,
  count,
  busy,
  onPress,
  clubName,
}: {
  liked: boolean;
  count: number;
  busy: boolean;
  onPress: () => void;
  // Says whose post it is when a feed has many hearts
  clubName?: string;
}) {
  const what = clubName ? ` post by ${clubName}` : '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${liked ? 'Unlike' : 'Like'}${what}. ${count} ${count === 1 ? 'like' : 'likes'}`}
      accessibilityState={{ selected: liked, busy }}
      onPress={onPress}
      style={({ pressed }) => [styles.like, liked && styles.likeActive, pressed && styles.pressed]}
    >
      <DecorativeIcon name="heart" color={liked ? colors.onPrimary : colors.text} />
      <Text style={[styles.count, liked && styles.countActive]}>{count}</Text>
    </Pressable>
  );
}

export function CountButton({
  icon,
  count,
  label,
  onPress,
}: {
  icon: 'message-circle' | 'heart';
  count: number;
  label: string;
  onPress?: () => void;
}) {
  return (
    <Pressable
      // Without onPress it is only a count, so it is not announced as a button
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={label}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.like, pressed && styles.pressed]}
    >
      <DecorativeIcon name={icon} color={colors.text} />
      <Text style={styles.count}>{count}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.card, backgroundColor: colors.surface, padding: spacing.md, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  headText: { flex: 1 },
  clubName: { fontSize: fontSize.body, fontWeight: fontWeight.bold, color: colors.text },
  time: { fontSize: fontSize.caption, color: colors.muted },
  timeAlone: { marginBottom: -4 },
  body: { fontSize: fontSize.body, lineHeight: 23, color: colors.text },
  // Over the card's padding, so the photo touches both sides of the card
  media: { marginTop: 10, marginHorizontal: -spacing.md },
  mediaImage: { width: '100%', backgroundColor: colors.wash },
  more: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: 'rgba(15, 42, 40, 0.8)',
    color: colors.onPrimary,
    fontWeight: fontWeight.bold,
  },
  footer: { flexDirection: 'row', gap: spacing.sm },
  like: {
    minHeight: 48,
    minWidth: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  likeActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  count: { fontSize: fontSize.subtitle, fontWeight: fontWeight.bold, color: colors.text },
  countActive: { color: colors.onPrimary },
  pressed: { opacity: 0.7 },
  error: { fontSize: fontSize.label, color: colors.error },
});
