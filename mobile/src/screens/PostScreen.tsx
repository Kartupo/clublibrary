import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import { cardShadowStyle, FeedbackText, StateView } from '../components/Feedback';
import { CountButton, LikeButton } from '../components/PostCard';
import PostVideo from '../components/PostVideo';
import ScreenHeader from '../components/ScreenHeader';
import { Button, DecorativeIcon } from '../components/ui';
import { formatPostDate } from '../display';
import { useAction } from '../hooks/useAction';
import { useKeyboardVisible } from '../hooks/useKeyboardVisible';
import { useLike } from '../hooks/useLike';
import { usePagedList } from '../hooks/usePagedList';
import { useRemoteData } from '../hooks/useRemoteData';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { announcePostDeleted } from '../postEvents';
import { colors, contentMaxWidth, spacing } from '../theme';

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
  const { state, refreshing, refresh, reload, retry } = useRemoteData<PostPage>(`post-${postId}`, () => loadPost(postId), onSessionEnded);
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
  // True from the moment the keyboard starts to open until it closes. Only then does a
  // shorter page mean "the keyboard took room"; the comment bar appearing must not scroll.
  const keyboardOpen = useRef(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => {
      keyboardOpen.current = true;
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => {
      keyboardOpen.current = false;
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const firstKey = useRef(refreshKey);
  const shownCommentsPage = useRef(comments.page);
  useLayoutEffect(() => {
    shownCommentsPage.current = comments.page;
  });
  const { refresh: refreshComments } = comments;

  // Back on this screen (from a profile or the editor): update quietly, and keep the comments
  // the user scrolled through unless only the first page was shown
  useEffect(() => {
    if (refreshKey === firstKey.current) return;
    firstKey.current = refreshKey;
    void reload();
    if (shownCommentsPage.current <= 1) void refreshComments();
  }, [refreshKey, reload, refreshComments]);

  async function pullToRefresh() {
    await Promise.all([refresh(), refreshComments()]);
  }

  const page = state.status === 'ready' ? state.data : null;
  // Platform Administrators moderate from the web; they cannot like or comment (FR-40)
  const canInteract = page !== null && !isAdmin && page.role !== 'admin';
  const shownCount = commentCount ?? page?.post.comment_count ?? 0;

  // A new comment goes at the end (oldest first). When every comment is shown it is added
  // there and scrolled to; otherwise it appears once the remaining pages are loaded.
  function commentAdded(comment: Comment): string {
    setCommentCount((count) => (count ?? page?.post.comment_count ?? 0) + 1);
    if (comments.loaded && !comments.hasNext && !comments.error) {
      comments.setItems((items) => [...items, comment]);
      scrollToEndNext.current = true;
      return 'Comment added.';
    }
    return 'Comment added. It is at the end of the comments.';
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <ScreenHeader title="Post" onBack={onBack} />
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
            scrollRef.current?.scrollTo({ y: scrollY.current + shrunk, animated: Platform.OS === 'ios' });
          }
        }}
        onContentSizeChange={() => {
          if (!scrollToEndNext.current) return;
          scrollToEndNext.current = false;
          scrollRef.current?.scrollToEnd({ animated: true });
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} tintColor={colors.primary} colors={[colors.primary]} />
        }
      >
        <StateView state={state} onRetry={retry} loadingLabel="Loading the post" missingText="This post does not exist or was deleted." />
        {state.status === 'ready' && state.refreshError ? <Text style={styles.error}>{state.refreshError}</Text> : null}
        {page ? (
          <PostDetail
            post={page.post}
            canManage={page.role === 'captain' || page.role === 'manager'}
            canInteract={canInteract}
            comments={comments}
            commentCount={shownCount}
            setCommentCount={(change) => setCommentCount((count) => change(count ?? page.post.comment_count))}
            onSessionEnded={onSessionEnded}
            onOpenClub={onOpenClub}
            onOpenUser={onOpenUser}
            onEdit={onEdit}
            onDeleted={onDeleted}
          />
        ) : null}
      </ScrollView>
      {page && canInteract ? (
        <CommentBar
          postId={page.post.id}
          bottomInset={keyboardVisible ? 0 : insets.bottom}
          onSessionEnded={onSessionEnded}
          onAdded={commentAdded}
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
  onSessionEnded,
  onAdded,
}: {
  postId: number;
  bottomInset: number;
  onSessionEnded: (message: string) => void;
  // Returns what to tell the user about where the comment is
  onAdded: (comment: Comment) => string;
}) {
  const action = useAction(onSessionEnded);
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState('');
  const length = draft.trim().length;
  const tooLong = length > COMMENT_MAX;
  const sending = action.busy === 'comment';
  const cannotSend = length === 0 || sending;
  const error = draftError || (tooLong ? `A comment can be at most ${COMMENT_MAX} characters` : '');

  async function send() {
    const body = draft.trim();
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
        {error ? (
          <Text style={styles.barError} accessibilityLiveRegion="polite" role="alert">
            {error}
          </Text>
        ) : action.feedback ? (
          <Text
            style={action.feedback.kind === 'error' ? styles.barError : styles.barSuccess}
            accessibilityLiveRegion="polite"
            role={action.feedback.kind === 'error' ? 'alert' : undefined}
          >
            {action.feedback.text}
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
            style={({ pressed }) => [styles.send, cannotSend && !sending && styles.sendIdle, pressed && styles.pressed]}
          >
            {sending ? <ActivityIndicator color={colors.onPrimary} /> : <DecorativeIcon name="send" color={colors.onPrimary} />}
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

type Comments = ReturnType<typeof usePagedList<Comment>>;

function PostDetail({
  post,
  canManage,
  canInteract,
  comments,
  commentCount,
  setCommentCount,
  onSessionEnded,
  onOpenClub,
  onOpenUser,
  onEdit,
  onDeleted,
}: {
  post: Post;
  canManage: boolean;
  canInteract: boolean;
  comments: Comments;
  commentCount: number;
  setCommentCount: (change: (count: number) => number) => void;
  onSessionEnded: (message: string) => void;
  onOpenClub: (clubId: number) => void;
  onOpenUser: (userId: number) => void;
  onEdit: () => void;
  onDeleted: () => void;
}) {
  const like = useLike(post, onSessionEnded);
  const action = useAction(onSessionEnded);
  const [confirmPost, setConfirmPost] = useState(false);
  const [confirmComment, setConfirmComment] = useState<Comment | null>(null);
  const date = formatPostDate(post.created_at);
  const media = [...post.media].sort((a, b) => a.position - b.position);

  async function removeComment(comment: Comment) {
    // deleteComment resolves to nothing, so say "done" explicitly: undefined means it failed
    const done = await action.run(
      `delete-comment-${comment.id}`,
      async () => {
        await deleteComment(post.id, comment.id);
        return true;
      },
      'Comment deleted.',
    );
    setConfirmComment(null);
    if (!done) return;
    comments.setItems((items) => items.filter((item) => item.id !== comment.id));
    setCommentCount((count) => Math.max(0, count - 1));
  }

  async function removePost() {
    const done = await action.run('delete-post', async () => {
      await deletePost(post.id);
      return true;
    });
    setConfirmPost(false);
    if (!done) return;
    announcePostDeleted(post.id);
    onDeleted();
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
              {date ? <Text style={styles.muted}>{date}</Text> : null}
            </View>
            <DecorativeIcon name="chevron-right" color={colors.muted} />
          </Pressable>
        ) : null}

        {post.body ? (
          <Text style={styles.body} selectable>
            {post.body}
          </Text>
        ) : null}

        {media.map((item, index) => {
          const label = `${item.media_type === 'image' ? 'Photo' : 'Video'} ${index + 1} of ${media.length}`;
          return (
            <View key={item.id} style={styles.media}>
              {item.media_type === 'image' ? (
                <Image source={{ uri: item.url }} style={styles.image} resizeMode="contain" accessibilityLabel={label} />
              ) : (
                <PostVideo url={item.url} label={label} />
              )}
            </View>
          );
        })}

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

        {canManage ? (
          <View style={styles.manage}>
            <View style={styles.flex}>
              <Button title="Edit post" variant="outline" icon="edit-2" onPress={onEdit} />
            </View>
            <View style={styles.flex}>
              <Button title="Delete post" variant="danger" icon="trash-2" onPress={() => setConfirmPost(true)} />
            </View>
          </View>
        ) : null}
      </View>

      <FeedbackText feedback={action.feedback} />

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
        visible={confirmPost}
        title="Delete this post?"
        message="Its likes, comments, photos and videos are deleted too. This cannot be undone."
        confirmLabel="Delete post"
        destructive
        busy={action.busy === 'delete-post'}
        onConfirm={() => void removePost()}
        onCancel={() => setConfirmPost(false)}
      />
      <ConfirmDialog
        visible={confirmComment !== null}
        title="Delete this comment?"
        message="This cannot be undone."
        confirmLabel="Delete comment"
        destructive
        busy={confirmComment !== null && action.busy === `delete-comment-${confirmComment.id}`}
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
  content: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', padding: spacing.md, gap: spacing.md },
  card: { padding: spacing.md, borderRadius: 18, backgroundColor: colors.surface, gap: 12 },
  club: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  clubName: { fontSize: 16, fontWeight: '700', color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
  body: { fontSize: 16, lineHeight: 24, color: colors.text },
  media: { borderRadius: 12, overflow: 'hidden', backgroundColor: colors.wash },
  image: { width: '100%', aspectRatio: 4 / 3 },
  footer: { flexDirection: 'row', gap: spacing.sm },
  manage: { flexDirection: 'row', gap: spacing.sm, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.hairline },
  error: { fontSize: 14, color: colors.error, textAlign: 'center' },
  section: { gap: spacing.sm },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  retry: { alignItems: 'center', gap: spacing.sm },
  comment: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'flex-start' },
  commentHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  author: { fontSize: 15, fontWeight: '700', color: colors.text },
  time: { fontSize: 12, color: colors.muted },
  commentBody: { marginTop: 2, fontSize: 15, lineHeight: 21, color: colors.text },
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
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    fontSize: 16,
    lineHeight: 21,
    color: colors.text,
  },
  barInputError: { borderColor: colors.error },
  barError: { fontSize: 14, color: colors.error },
  barSuccess: { fontSize: 14, color: colors.text },
  send: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  sendIdle: { opacity: 0.45 },
  counter: { fontSize: 12, color: colors.muted, textAlign: 'right' },
  counterOver: { color: colors.error, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
