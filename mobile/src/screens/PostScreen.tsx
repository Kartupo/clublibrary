import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { ApiError } from '../api/client';
import {
  addComment,
  COMMENT_MAX,
  deleteComment,
  deletePost,
  fetchComments,
  fetchMyClubRole,
  fetchPost,
  type Comment,
  type Post,
} from '../api/posts';
import Avatar from '../components/Avatar';
import { ClubBadge } from '../components/ClubBadge';
import ConfirmDialog from '../components/ConfirmDialog';
import { cardShadowStyle, StateView } from '../components/Feedback';
import HeaderMenu from '../components/HeaderMenu';
import { FadeIn } from '../components/Motion';
import { PostCardSkeleton } from '../components/Skeleton';
import { CountButton, LikeButton } from '../components/PostCard';
import PostGallery from '../components/PostGallery';
import ScreenHeader from '../components/ScreenHeader';
import { Button, DecorativeIcon } from '../components/ui';
import { formatPostDate } from '../display';
import { useAction } from '../hooks/useAction';
import { useKeyboardVisible } from '../hooks/useKeyboardVisible';
import { useLike } from '../hooks/useLike';
import { usePagedList } from '../hooks/usePagedList';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useRemoteData } from '../hooks/useRemoteData';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { announcePostDeleted, announcePostLiked, usePostLiked } from '../postEvents';
import { colors, contentMaxWidth, fontSize, fontWeight, radii, spacing } from '../theme';

type Props = {
  postId: number;
  onBack: () => void;
  onSessionEnded: (message: string) => void;
  onOpenClub: (clubId: number) => void;
  onOpenUser: (userId: number) => void;
  onEdit: () => void;
  onDeleted: () => void;
  // From the session: a Platform Administrator cannot like or comment (FR-40), also when the
  // role check fails
  isAdmin?: boolean;
  refreshKey?: number;
};

// role: the viewer's role in the post's club ('admin' for a Platform Administrator)
type PostPage = { post: Post; role: string };

// How close to the end of the page counts as "at the end" (rounding, the last comment's margin)
const END_SLACK = 32;

async function loadPost(postId: number): Promise<PostPage> {
  const post = await fetchPost(postId);
  let role = 'student';
  try {
    role = await fetchMyClubRole(post.club_id);
  } catch (err) {
    // Without the role the post still shows; only the Edit and Delete buttons need it
    if (err instanceof ApiError && err.status === 401) throw err;
  }
  return { post, role };
}

// Post detail (M-07): the whole text, every photo and video, likes (FR-68) and the comments,
// oldest first (FR-69). Anyone can comment; the author and the club's Captain and Managers can
// delete a comment (FR-70). The Captain and Managers can edit or delete the post (FR-66).
export default function PostScreen({
  postId,
  onBack,
  onSessionEnded,
  onOpenClub,
  onOpenUser,
  onEdit,
  onDeleted,
  isAdmin = false,
  refreshKey = 0,
}: Props) {
  const insets = useSafeInsets();
  const keyboardVisible = useKeyboardVisible();
  const reduceMotion = useReducedMotion();
  const { state, refreshing, refresh, reload, retry, update } = useRemoteData<PostPage>(`post-${postId}`, () => loadPost(postId), onSessionEnded);
  // Also a like given in a list opened over this page, e.g. the club's
  usePostLiked((likedId, liked, likeCount) => {
    if (likedId === postId) update((data) => ({ ...data, post: { ...data.post, liked, like_count: likeCount } }));
  });
  // Shared by the comment box and the comments' delete buttons: both say how it went in the bar
  // at the bottom, which is in view wherever the page is scrolled to
  const commentAction = useAction(onSessionEnded);
  const deletion = useAction(onSessionEnded);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [commentCount, setCommentCount] = useState<number | null>(null);
  const comments = usePagedList<Comment>(
    `comments-${postId}`,
    async (page) => {
      const result = await fetchComments(postId, page);
      setCommentCount(result.comment_count);
      return { items: result.comments, hasNext: result.has_next };
    },
    onSessionEnded,
  );
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Set when a new comment was added at the end: the list scrolls to it once it is drawn
  const scrollToEndNext = useRef(false);
  // Where the page is scrolled to and how tall its window is, to keep the bottom in view
  // when the keyboard opens
  const scrollY = useRef(0);
  const viewHeight = useRef(0);
  const contentHeight = useRef(0);
  // True from the moment the comment box takes focus or the keyboard starts to open, until
  // the keyboard closes. Only then does a shorter page mean "the keyboard took room"; the
  // comment bar appearing must not scroll. The focus comes first on every platform: Android
  // shrinks the window before it reports the keyboard, so waiting for that report missed it.
  const keyboardOpen = useRef(false);
  // Whether the end of the comments was in view when the comment box took focus
  const atEndOnFocus = useRef(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => {
      keyboardOpen.current = true;
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => {
      keyboardOpen.current = false;
    });
    // Once the keyboard is fully open: someone who was reading the last comments still sees
    // them, whatever the platform did to the page on the way
    const shown = Keyboard.addListener('keyboardDidShow', () => {
      if (!atEndOnFocus.current) return;
      atEndOnFocus.current = false;
      scrollRef.current?.scrollToEnd({ animated: !reduceMotion });
    });
    return () => {
      show.remove();
      hide.remove();
      shown.remove();
    };
  }, [reduceMotion]);

  function commentBoxFocused() {
    keyboardOpen.current = true;
    atEndOnFocus.current = scrollY.current + viewHeight.current >= contentHeight.current - END_SLACK;
  }
  const firstKey = useRef(refreshKey);
  // Read once a request has answered, when the list may have changed since it was sent
  const latestComments = useRef(comments);
  useLayoutEffect(() => {
    latestComments.current = comments;
  });
  const { refresh: refreshComments } = comments;

  // Back on this screen (from a profile or the editor): update quietly, and keep the comments
  // the user scrolled through unless only the first page was shown
  useEffect(() => {
    if (refreshKey === firstKey.current) return;
    firstKey.current = refreshKey;
    void reload();
    if (latestComments.current.page <= 1) void refreshComments();
  }, [refreshKey, reload, refreshComments]);

  async function pullToRefresh() {
    await Promise.all([refresh(), refreshComments()]);
  }

  const page = state.status === 'ready' ? state.data : null;
  // Platform Administrators moderate from the web; they cannot like or comment (FR-40)
  const canInteract = page !== null && !isAdmin && page.role !== 'admin';
  const shownCount = commentCount ?? page?.post.comment_count ?? 0;

  const canManage = page?.role === 'captain' || page?.role === 'manager';

  async function removePost() {
    const done = await deletion.run('delete', async () => {
      await deletePost(postId);
      return true;
    });
    if (!done) return;
    setConfirmDelete(false);
    announcePostDeleted(postId);
    onDeleted();
  }

  function closeDelete() {
    setConfirmDelete(false);
    deletion.clearFeedback();
  }

  // A new comment goes at the end (oldest first). When every comment is shown it is added
  // there and scrolled to; otherwise it appears once the remaining pages are loaded.
  function commentAdded(comment: Comment): string {
    setCommentCount((count) => (count ?? page?.post.comment_count ?? 0) + 1);
    const { loaded, hasNext, error, setItems } = latestComments.current;
    if (loaded && !hasNext && !error) {
      setItems((items) => [...items, comment]);
      scrollToEndNext.current = true;
      return 'Comment added.';
    }
    return 'Comment added. It is at the end of the comments.';
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <ScreenHeader
        title="Post"
        onBack={onBack}
        right={
          page && canManage ? (
            <HeaderMenu
              label="Post options"
              actions={[
                { label: 'Edit post', icon: 'edit-2', onPress: onEdit },
                { label: 'Delete post', icon: 'trash-2', destructive: true, onPress: () => setConfirmDelete(true) },
              ]}
              confirm={
                confirmDelete
                  ? {
                      title: 'Delete this post?',
                      message: 'Its likes, comments, photos and videos are deleted too. This cannot be undone.',
                      confirmLabel: 'Delete post',
                      destructive: true,
                      busy: deletion.busy !== null,
                      error: deletion.feedback?.text,
                      onConfirm: () => void removePost(),
                      onCancel: closeDelete,
                    }
                  : null
              }
            />
          ) : undefined
        }
      />
      <ScrollView
        ref={scrollRef}
        style={styles.flex}
        contentContainerStyle={[styles.content, { paddingBottom: (canInteract ? 0 : insets.bottom) + spacing.lg }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        scrollEventThrottle={16}
        onScroll={(event) => {
          scrollY.current = event.nativeEvent.contentOffset.y;
        }}
        onLayout={(event) => {
          const height = event.nativeEvent.layout.height;
          const shrunk = viewHeight.current - height;
          viewHeight.current = height;
          // The keyboard took this much room from the bottom: slide the page up by as much, so
          // the comments that were above the comment box stay above it
          if (shrunk > 0 && keyboardOpen.current) {
            scrollRef.current?.scrollTo({ y: scrollY.current + shrunk, animated: Platform.OS === 'ios' && !reduceMotion });
          }
        }}
        onContentSizeChange={(_width, height) => {
          contentHeight.current = height;
          if (!scrollToEndNext.current) return;
          scrollToEndNext.current = false;
          scrollRef.current?.scrollToEnd({ animated: !reduceMotion });
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} tintColor={colors.primary} colors={[colors.primary]} />
        }
      >
        <StateView state={state} onRetry={retry} loadingLabel="Loading the post" missingText="This post does not exist or was deleted." skeleton={<PostCardSkeleton />} />
        {state.status === 'ready' && state.refreshError ? <Text style={styles.error}>{state.refreshError}</Text> : null}
        {page ? (
          <FadeIn style={styles.fadeGroup}>
            <PostDetail
              post={page.post}
              canInteract={canInteract}
              comments={comments}
              commentAction={commentAction}
              commentCount={shownCount}
              setCommentCount={(change) => setCommentCount((count) => change(count ?? page.post.comment_count))}
              onSessionEnded={onSessionEnded}
              onOpenClub={onOpenClub}
              onOpenUser={onOpenUser}
            />
          </FadeIn>
        ) : null}
      </ScrollView>
      {page && canInteract ? (
        <CommentBar
          postId={page.post.id}
          bottomInset={keyboardVisible ? 0 : insets.bottom}
          action={commentAction}
          onAdded={commentAdded}
          onFocus={commentBoxFocused}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

// The comment box, pinned to the bottom of the screen. The screen pads itself by the
// keyboard's height, so the box rides up with the keyboard and what is typed stays in view.
function CommentBar({
  postId,
  bottomInset,
  action,
  onAdded,
  onFocus,
}: {
  postId: number;
  bottomInset: number;
  action: Action;
  // Returns what to tell the user about where the comment is
  onAdded: (comment: Comment) => string;
  // The box took focus: the keyboard is about to open
  onFocus: () => void;
}) {
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState('');
  const length = draft.trim().length;
  const tooLong = length > COMMENT_MAX;
  const sending = action.busy === 'comment';
  // Also while a comment is being deleted: only one of the two can run at a time
  const cannotSend = length === 0 || action.busy !== null;
  const error = draftError || (tooLong ? `A comment can be at most ${COMMENT_MAX} characters` : '');

  async function send() {
    const body = draft.trim();
    action.clearFeedback();
    if (!body) {
      setDraftError('Write a comment first');
      return;
    }
    if (body.length > COMMENT_MAX) {
      setDraftError(`A comment can be at most ${COMMENT_MAX} characters`);
      return;
    }
    setDraftError('');
    const comment = await action.run('comment', () => addComment(postId, body));
    if (!comment) return;
    setDraft('');
    action.setFeedback({ kind: 'success', text: onAdded(comment) });
  }

  return (
    <View style={[styles.bar, { paddingBottom: bottomInset + spacing.sm }]}>
      <View style={styles.barInner}>
        {/* How the last send or delete went comes first; typing clears it, and shows what is wrong
            with the draft again */}
        {action.feedback ? (
          <Text
            style={action.feedback.kind === 'error' ? styles.barError : styles.barSuccess}
            accessibilityLiveRegion="polite"
            role={action.feedback.kind === 'error' ? 'alert' : undefined}
          >
            {action.feedback.text}
          </Text>
        ) : error ? (
          <Text style={styles.barError} accessibilityLiveRegion="polite" role="alert">
            {error}
          </Text>
        ) : null}
        <View style={styles.barRow}>
          <TextInput
            value={draft}
            onChangeText={(text) => {
              setDraft(text);
              if (draftError) setDraftError('');
              if (action.feedback) action.clearFeedback();
            }}
            onFocus={onFocus}
            placeholder="Add a comment…"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Add a comment"
            accessibilityHint={error || undefined}
            aria-invalid={error ? true : undefined}
            multiline
            textAlignVertical="center"
            editable={!sending}
            style={[styles.barInput, error ? styles.barInputError : null]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send comment"
            accessibilityState={{ disabled: cannotSend, busy: sending }}
            disabled={cannotSend}
            onPress={() => void send()}
            style={({ pressed }) => [
              styles.send,
              length === 0 ? styles.sendIdle : cannotSend && !sending && styles.sendWaiting,
              pressed && styles.pressed,
            ]}
          >
            {sending ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <DecorativeIcon name="send" color={length === 0 ? colors.text : colors.onPrimary} />
            )}
          </Pressable>
        </View>
        {/* The count shows only near the limit, where it helps */}
        {length > COMMENT_MAX - 200 ? (
          <Text style={[styles.counter, tooLong && styles.counterOver]}>
            {length}/{COMMENT_MAX}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

type Action = ReturnType<typeof useAction>;
type Comments = ReturnType<typeof usePagedList<Comment>>;

function PostDetail({
  post,
  canInteract,
  comments,
  commentAction,
  commentCount,
  setCommentCount,
  onSessionEnded,
  onOpenClub,
  onOpenUser,
}: {
  post: Post;
  canInteract: boolean;
  comments: Comments;
  commentAction: Action;
  commentCount: number;
  setCommentCount: (change: (count: number) => number) => void;
  onSessionEnded: (message: string) => void;
  onOpenClub: (clubId: number) => void;
  onOpenUser: (userId: number) => void;
}) {
  const like = useLike(post, onSessionEnded, (liked, count) => announcePostLiked(post.id, liked, count));
  const [confirmComment, setConfirmComment] = useState<Comment | null>(null);
  const date = formatPostDate(post.created_at);
  const media = [...post.media].sort((a, b) => a.position - b.position);

  async function removeComment(comment: Comment) {
    // deleteComment resolves to nothing, so say "done" explicitly: undefined means it failed
    const done = await commentAction.run(
      `delete-comment-${comment.id}`,
      async () => {
        await deleteComment(post.id, comment.id);
        return true;
      },
      'Comment deleted.',
    );
    setConfirmComment(null);
    if (!done) return;
    setCommentCount((count) => Math.max(0, count - 1));
    comments.removeItem(comment.id);
  }

  return (
    <>
      <View style={[styles.card, cardShadowStyle]}>
        {post.club ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`${post.club.name}${date ? `, ${date}` : ''}. Open the club`}
            onPress={() => onOpenClub(post.club.id)}
            style={({ pressed }) => [styles.club, pressed && styles.pressed]}
          >
            <ClubBadge club={post.club} size={40} />
            <View style={styles.flex}>
              <Text style={styles.clubName} numberOfLines={1}>
                {post.club.name}
              </Text>
              {date ? <Text style={styles.time}>{date}</Text> : null}
            </View>
            <DecorativeIcon name="chevron-right" color={colors.muted} />
          </Pressable>
        ) : null}

        {post.body ? (
          <Text style={styles.body} selectable>
            {post.body}
          </Text>
        ) : null}

        {media.length > 0 ? (
          <View style={styles.media}>
            <PostGallery media={media} />
          </View>
        ) : null}

        <View style={styles.footer}>
          {canInteract ? (
            <LikeButton liked={like.liked} count={like.likeCount} busy={like.busy} onPress={like.toggle} />
          ) : (
            <CountButton icon="heart" count={like.likeCount} label={`${like.likeCount} ${like.likeCount === 1 ? 'like' : 'likes'}`} />
          )}
          <CountButton icon="message-circle" count={commentCount} label={`${commentCount} ${commentCount === 1 ? 'comment' : 'comments'}`} />
        </View>
        {like.error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite" role="alert">
            {like.error}
          </Text>
        ) : null}

      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Comments
        </Text>
        {comments.loaded && comments.items.length === 0 && !comments.error ? (
          <Text style={styles.muted}>{canInteract ? 'No comments yet. Be the first to comment.' : 'No comments yet.'}</Text>
        ) : null}
        {comments.items.map((comment) => (
          <CommentRow
            key={comment.id}
            comment={comment}
            onOpenUser={onOpenUser}
            onDelete={() => setConfirmComment(comment)}
          />
        ))}
        {comments.error ? (
          <View style={styles.retry}>
            <Text style={styles.error} accessibilityLiveRegion="polite" role="alert">
              {comments.error}
            </Text>
            <Button title="Try again" variant="outline" icon="refresh-cw" onPress={comments.retry} />
          </View>
        ) : comments.hasNext || !comments.loaded ? (
          <Button
            title="Show more comments"
            variant="outline"
            loading={comments.loading}
            onPress={comments.loadNext}
          />
        ) : null}
      </View>

      <ConfirmDialog
        visible={confirmComment !== null}
        title="Delete this comment?"
        message="This cannot be undone."
        confirmLabel="Delete comment"
        destructive
        // Also while a comment is being sent: only one of the two can run at a time
        busy={commentAction.busy !== null}
        onConfirm={() => confirmComment && void removeComment(confirmComment)}
        onCancel={() => setConfirmComment(null)}
      />
    </>
  );
}

function CommentRow({ comment, onOpenUser, onDelete }: { comment: Comment; onOpenUser: (userId: number) => void; onDelete: () => void }) {
  const author = comment.author;
  const name = author?.name ?? 'Deleted user';
  const date = formatPostDate(comment.created_at);
  return (
    <View style={styles.comment}>
      <Avatar name={name} photoUrl={author?.photo_url} size={36} />
      <View style={styles.flex}>
        <View style={styles.commentHead}>
          {author ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${name}. Open the profile`}
              onPress={() => onOpenUser(author.id)}
              hitSlop={{ top: 12, bottom: 12 }}
              style={({ pressed }) => [styles.flexShrink, pressed && styles.pressed]}
            >
              <Text style={styles.author} numberOfLines={1}>
                {name}
              </Text>
            </Pressable>
          ) : (
            <Text style={[styles.author, styles.flexShrink]}>{name}</Text>
          )}
          {date ? <Text style={styles.time}>{date}</Text> : null}
        </View>
        <Text style={styles.commentBody} selectable>
          {comment.body}
        </Text>
      </View>
      {comment.can_delete ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Delete comment by ${name}`}
          onPress={onDelete}
          style={({ pressed }) => [styles.delete, pressed && styles.pressed]}
        >
          <DecorativeIcon name="trash-2" color={colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  content: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', padding: spacing.md, gap: spacing.lg },
  // Fades the post in as one block, keeping the gap of `content` between its parts
  fadeGroup: { gap: spacing.lg },
  card: { padding: spacing.md, borderRadius: radii.card, backgroundColor: colors.surface, gap: 12 },
  club: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  clubName: { fontSize: fontSize.body, fontWeight: fontWeight.bold, color: colors.text },
  muted: { fontSize: fontSize.label, color: colors.muted },
  body: { fontSize: fontSize.body, lineHeight: 24, color: colors.text },
  // Over the card's padding, so the photos touch both sides of the card
  media: { marginHorizontal: -spacing.md },
  footer: { flexDirection: 'row', gap: spacing.sm },
  error: { fontSize: fontSize.label, color: colors.error, textAlign: 'center' },
  section: { gap: spacing.sm },
  sectionTitle: { fontSize: fontSize.lead, fontWeight: fontWeight.heavy, color: colors.text },
  retry: { alignItems: 'center', gap: spacing.sm },
  comment: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: radii.row, backgroundColor: colors.surface, alignItems: 'flex-start' },
  commentHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  author: { fontSize: fontSize.subtitle, fontWeight: fontWeight.bold, color: colors.text },
  time: { fontSize: fontSize.caption, color: colors.muted },
  commentBody: { marginTop: 2, fontSize: fontSize.subtitle, lineHeight: 21, color: colors.text },
  delete: { width: 48, height: 48, marginTop: -10, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  bar: {
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  barInner: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', gap: 6 },
  barRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  barInput: {
    flex: 1,
    minHeight: 48,
    maxHeight: 120,
    paddingHorizontal: 16,
    paddingTop: 13,
    paddingBottom: 13,
    borderRadius: radii.large,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    fontSize: fontSize.body,
    lineHeight: 21,
    color: colors.text,
  },
  barInputError: { borderColor: colors.error },
  barError: { fontSize: fontSize.label, color: colors.error },
  barSuccess: { fontSize: fontSize.label, color: colors.text },
  send: { width: 48, height: 48, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  // Nothing typed yet: sand with a dark icon, like every button that cannot be pressed
  sendIdle: { backgroundColor: colors.sand },
  // Only for the moment in which a comment is being deleted
  sendWaiting: { opacity: 0.6 },
  counter: { fontSize: fontSize.caption, color: colors.muted, textAlign: 'right' },
  counterOver: { color: colors.error, fontWeight: fontWeight.bold },
  pressed: { opacity: 0.7 },
});
