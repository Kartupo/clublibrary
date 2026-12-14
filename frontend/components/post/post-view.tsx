"use client";

import { ArrowLeft, Pencil, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { PostActions } from "@/components/post/post-actions";
import { CommentBox, CommentList } from "@/components/post/post-comments";
import { PostGallery } from "@/components/post/post-gallery";
import { ClubBadge } from "@/components/profile/club-badge";
import { ActionMenu, type MenuAction } from "@/components/ui/action-menu";
import { ConfirmDialog, type Question } from "@/components/ui/confirm-dialog";
import { BackButton, barButton, PhoneBar } from "@/components/ui/phone-bar";
import { PostCardSkeleton } from "@/components/ui/skeleton";
import { StaleNotice, StateView } from "@/components/ui/states";
import { ApiError } from "@/lib/api";
import { canManage, roleIn } from "@/lib/clubs";
import { formatPostDate } from "@/lib/dates";
import { changePost, forgetPost, postClock, rememberPosts, useSeenPosts } from "@/lib/post-store";
import { deleteComment, deletePost, getComments, getPost, type Comment } from "@/lib/posts";
import { card, focusRing } from "@/lib/styles";
import { useAction } from "@/lib/use-action";
import { useHere } from "@/lib/use-here";
import { useMediaQuery } from "@/lib/use-media-query";
import { usePagedList } from "@/lib/use-paged-list";
import { useRemoteData } from "@/lib/use-remote-data";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

// An open post (M-07): the whole text, every photo and video, likes (FR-68) and comments (FR-69,
// FR-70). On a computer the photos are on the left and the rest beside them; on phones everything
// is under each other. The comment box stays in view in both. Used in the window over a page
// (post-window.tsx) and on the post's own page (post-page.tsx): they give it its size.
export function PostView({
  id,
  onClose,
  onDeleted,
  onWriting,
}: {
  id: number;
  onClose?: () => void; // only in the window: closes it
  onDeleted: () => void;
  onWriting?: (writing: boolean) => void; // a comment was started, or is empty or sent again
}) {
  const { session } = useSession();
  const token = session?.token ?? "";
  const userId = session?.user.id ?? 0;
  const isAdmin = session?.user.is_admin ?? false;
  const wide = useMediaQuery("(min-width: 1024px)");
  const validId = Number.isInteger(id) && id > 0;

  // A post from a list is already known, so it shows at once while the newest version loads
  const seen = useSeenPosts(userId).get(id);
  const { state, reload, retry } = useRemoteData(token && validId ? `post-${id}` : null, async () => {
    const askedAt = postClock();
    try {
      const post = await getPost(token, id);
      rememberPosts(userId, [post], askedAt);
      return { role: isAdmin ? ("admin" as const) : await roleIn(token, post.club_id) };
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) forgetPost(userId, id);
      throw err;
    }
  });
  const comments = usePagedList<Comment>(token && validId ? `comments-${id}` : null, async (page) => {
    const askedAt = postClock();
    const answer = await getComments(token, id, page);
    // Not when something changed meanwhile: a comment sent since then may not be counted yet
    if (postClock() === askedAt) changePost(userId, id, { comment_count: answer.comment_count });
    return { items: answer.comments, hasNext: answer.has_next };
  });

  const commentAction = useAction();
  const [question, setQuestion] = useState<Question | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const commentsTitle = useRef<HTMLHeadingElement>(null);
  // What to bring into view once a change in the comments, and the message about it, are drawn
  const next = useRef<"end" | "title" | null>(null);
  const { feedback } = commentAction;
  useEffect(() => {
    if (!feedback) return;
    if (next.current === "end") scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
    // The button that had the focus is gone with its comment
    if (next.current === "title") commentsTitle.current?.focus();
    next.current = null;
  }, [feedback]);

  // Deleted here: the lists hear of it when this view is gone, so that it does not say "does not
  // exist" on its way out
  const here = useHere();
  const deleted = useRef(false);
  useEffect(
    () => () => {
      if (!deleted.current) return;
      deleted.current = false;
      forgetPost(userId, id);
    },
    [userId, id],
  );

  const missing = !validId || seen?.post === null || (state.status === "error" && state.reason !== "failed");
  const post = missing ? null : seen?.post;
  const menu: MenuAction[] = [];
  if (post && state.status === "ready" && canManage(state.data.role)) {
    menu.push({ label: "Edit post", icon: Pencil, href: `/posts/${id}/edit`, overPage: true });
    menu.push({
      label: "Delete post",
      icon: Trash2,
      destructive: true,
      onSelect: () =>
        setQuestion({
          title: "Delete this post?",
          text: "Its likes, comments, photos and videos are deleted too. This cannot be undone.",
          button: "Delete post",
          danger: true,
          action: async () => {
            await deletePost(token, id);
            if (here.current) deleted.current = true;
            else forgetPost(userId, id); // the user did not wait for the answer
          },
          onDone: onDeleted,
        }),
    });
  }
  const options = <ActionMenu label="Post options" actions={menu} className={wide ? undefined : "border-transparent"} />;
  const close = onClose ? (
    <button type="button" aria-label={wide ? "Close" : "Back"} onClick={onClose} className={cn(barButton, "hover:bg-background lg:size-10")}>
      {wide ? <X className="size-5" aria-hidden /> : <ArrowLeft className="size-5" aria-hidden />}
    </button>
  ) : null;

  function askToDelete(comment: Comment) {
    commentAction.setFeedback(null);
    setQuestion({
      title: "Delete this comment?",
      text: "This cannot be undone.",
      button: "Delete comment",
      danger: true,
      action: async () => {
        changePost(userId, id, { comment_count: await deleteComment(token, id, comment.id) });
        comments.removeItem(comment.id);
      },
      onDone: () => {
        next.current = "title";
        commentAction.setFeedback({ ok: true, text: "Comment deleted." });
      },
    });
  }

  // A new comment goes at the end: oldest first
  function commentAdded(comment: Comment, count: number): string {
    changePost(userId, id, { comment_count: count });
    if (!comments.addItem(comment)) return "Comment added. It is at the end of the comments.";
    next.current = "end";
    return "Comment added.";
  }

  const bar = wide ? null : <PhoneBar title="Post" start={close ?? <BackButton fallback={isAdmin ? "/admin/clubs" : "/home"} />} end={options} />;
  if (!post) {
    return (
      <>
        {bar}
        <div className="min-h-0 flex-auto overflow-y-auto p-4 lg:p-5">
          {wide && close ? <div className="mb-2 flex justify-end">{close}</div> : null}
          <StateView
            state={missing ? { status: "error", reason: "not_found", message: "" } : state.status === "ready" ? { status: "loading" } : state}
            onRetry={retry}
            loadingLabel="Loading the post"
            failedTitle="Could not load this post"
            missingTitle="This post does not exist or was deleted"
            skeleton={<PostCardSkeleton />}
          />
        </div>
      </>
    );
  }

  const media = [...post.media].sort((a, b) => a.position - b.position);
  const date = formatPostDate(post.created_at);
  return (
    <>
      {bar}
      {/* On a computer the photos stand in the free place on the left: the parts around them do not
          hold them (no "relative"), so they do not scroll with the text. Everything else that is
          placed by hand, also a text for screen readers only, needs a "relative" close to it, or
          giving it the focus scrolls the whole window away. */}
      <div className={cn("relative flex min-h-0 flex-auto flex-col", media.length > 0 && "lg:pl-[calc(100%-380px)]")}>
        <div ref={scroller} className="min-h-0 flex-auto overflow-y-auto overscroll-contain p-4 lg:scroll-pt-20 lg:px-5 lg:pt-0 lg:pb-5">
          <StaleNotice state={state} onRetry={reload} className="mb-4 lg:mt-4 lg:mb-0" />
          {/* One card on phones; on a computer the window itself is the card */}
          <article aria-label={`Post by ${post.club.name}`} className={cn("max-lg:overflow-hidden lg:contents", !wide && card)}>
            <header className="flex items-center gap-1 p-4 pb-0 lg:sticky lg:top-0 lg:z-10 lg:-mx-1 lg:bg-card lg:px-1 lg:py-4">
              {wide ? <h1 className="sr-only">Post by {post.club.name}</h1> : null}
              <Link href={`/clubs/${post.club.id}`} className={cn("flex min-w-0 flex-1 items-center gap-2.5 rounded-xl", focusRing)}>
                <ClubBadge club={post.club} size={40} />
                <span className="min-w-0">
                  <span className="block truncate font-bold hover:underline">{post.club.name}</span>
                  {date ? (
                    <time dateTime={post.created_at ?? undefined} className="block text-xs text-muted-foreground">
                      {date}
                    </time>
                  ) : null}
                </span>
              </Link>
              {wide ? options : null}
              {wide ? close : null}
            </header>
            {post.body ? <p className="px-4 pt-2.5 pb-3 text-[15px] leading-relaxed break-words whitespace-pre-line lg:px-0 lg:pt-0">{post.body}</p> : <div className="h-3 lg:hidden" />}
            {media.length > 0 ? (
              <PostGallery media={media} className="lg:absolute lg:inset-y-0 lg:left-0 lg:aspect-auto lg:max-h-none lg:w-[calc(100%-380px)]" />
            ) : null}
            <div className="relative px-2 py-1.5 lg:-mx-3 lg:px-0 lg:pt-0">
              <PostActions post={post} canLike={!isAdmin} />
            </div>
          </article>

          <section aria-label="Comments" className="relative max-lg:mt-5 lg:border-t lg:border-hairline lg:pt-4">
            <h2 ref={commentsTitle} tabIndex={-1} className="mb-3 font-display text-[17px] tracking-[-0.02em] outline-none lg:sr-only">
              Comments
            </h2>
            <CommentList comments={comments} canComment={!isAdmin} onDelete={askToDelete} />
          </section>
        </div>
        {isAdmin ? null : <CommentBox postId={id} token={token} action={commentAction} onAdded={commentAdded} onWriting={onWriting} />}
      </div>
      <ConfirmDialog question={question} onClose={() => setQuestion(null)} />
    </>
  );
}
