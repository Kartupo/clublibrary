"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState, type FormEvent } from "react";

import { Avatar } from "@/components/avatar";
import { Bone, Loading } from "@/components/ui/skeleton";
import { Notice } from "@/components/ui/states";
import { formatPostDate } from "@/lib/dates";
import { addComment, COMMENT_MAX, type Comment } from "@/lib/posts";
import { buttons, field, focusRing } from "@/lib/styles";
import type { useAction } from "@/lib/use-action";
import type { usePagedList } from "@/lib/use-paged-list";
import { cn } from "@/lib/utils";

export type Comments = ReturnType<typeof usePagedList<Comment>>;

// Comments, oldest first (FR-69). Their author and the Captain and Managers of the club can delete
// them (FR-70): the server says which ones with can_delete.
export function CommentList({ comments, canComment, onDelete }: { comments: Comments; canComment: boolean; onDelete: (comment: Comment) => void }) {
  const { items, loaded, loading, hasNext, error } = comments;
  return (
    <div className="flex flex-col gap-4">
      {items.length === 0 && !loaded ? (
        <Loading label="Loading comments">
          <div className="flex gap-2.5">
            <Bone className="size-9 rounded-full" />
            <div className="flex-1">
              <Bone className="h-3.5 w-1/3" />
              <Bone className="mt-2 h-3.5" />
            </div>
          </div>
        </Loading>
      ) : null}
      {loaded && items.length === 0 && !error && !loading ? (
        <p className="text-sm text-muted-foreground">{canComment ? "No comments yet. Be the first to comment." : "No comments yet."}</p>
      ) : null}
      {items.length > 0 ? (
        <ul className="flex flex-col gap-4">
          {items.map((comment) => (
            <CommentRow key={comment.id} comment={comment} onDelete={() => onDelete(comment)} />
          ))}
        </ul>
      ) : null}
      {error ? (
        <div className="flex flex-col items-start gap-2.5">
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
          <button type="button" onClick={comments.retry} className={buttons.outline}>
            Try again
          </button>
        </div>
      ) : hasNext ? (
        <button type="button" aria-disabled={loading || undefined} onClick={comments.loadNext} className={cn(buttons.outline, "self-start")}>
          {loading ? "Loading comments…" : "Show more comments"}
        </button>
      ) : null}
    </div>
  );
}

function CommentRow({ comment, onDelete }: { comment: Comment; onDelete: () => void }) {
  const { author } = comment;
  const name = author?.name ?? "Deleted user";
  const date = formatPostDate(comment.created_at);
  return (
    <li className="flex items-start gap-2.5">
      <Avatar name={name} photoUrl={author?.photo_url ?? null} size={36} />
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2">
          {author ? (
            <Link href={`/users/${author.id}`} className={cn("-my-1.5 truncate rounded py-1.5 text-sm font-bold hover:underline", focusRing)}>
              {name}
            </Link>
          ) : (
            <span className="truncate text-sm font-bold">{name}</span>
          )}
          {date ? (
            <time dateTime={comment.created_at ?? undefined} className="shrink-0 text-xs text-muted-foreground">
              {date}
            </time>
          ) : null}
        </p>
        <p className="text-sm leading-relaxed break-words whitespace-pre-line">{comment.body}</p>
      </div>
      {comment.can_delete ? (
        <button
          type="button"
          aria-label={`Delete comment by ${name}`}
          onClick={onDelete}
          className={cn("-my-1.5 -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-muted-foreground hover:bg-background hover:text-foreground lg:-my-1 lg:size-9", focusRing)}
        >
          <Trash2 className="size-[17px]" strokeWidth={1.8} aria-hidden />
        </button>
      ) : null}
    </li>
  );
}

const TOO_LONG = `A comment can be at most ${COMMENT_MAX} characters`;

// The comment box, always in view under the post. How sending or deleting went is said right above it.
export function CommentBox({
  postId,
  token,
  action: { busy, feedback, run, setFeedback },
  onAdded,
  onWriting,
}: {
  postId: number;
  token: string;
  action: ReturnType<typeof useAction>;
  // Puts the comment in the list and answers what to tell the user about where it is
  onAdded: (comment: Comment, count: number) => string;
  onWriting?: (writing: boolean) => void;
}) {
  const [draft, setDraft] = useState("");
  const boxId = useId();
  const errorId = useId();
  const length = draft.trim().length;
  const tooLong = length > COMMENT_MAX;
  const idle = length === 0;
  useEffect(() => onWriting?.(!idle), [idle, onWriting]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (idle || tooLong || busy) return;
    const body = draft.trim();
    let message = "";
    const sent = await run("comment", async () => {
      const { comment, comment_count: count } = await addComment(token, postId, body);
      setDraft("");
      message = onAdded(comment, count);
    });
    if (sent) setFeedback({ ok: true, text: message });
  }

  return (
    <form onSubmit={send} noValidate className="shrink-0 border-t border-hairline bg-card px-4 py-3 lg:px-5">
      {tooLong ? (
        <p id={errorId} role="alert" className="mb-2 text-[13px] font-semibold text-destructive">
          {TOO_LONG}
        </p>
      ) : (
        <Notice feedback={feedback} className="mb-2 py-2" />
      )}
      <div className="flex items-end gap-2">
        <label htmlFor={boxId} className="sr-only">
          Add a comment
        </label>
        <textarea
          id={boxId}
          value={draft}
          rows={1}
          readOnly={busy === "comment"}
          placeholder="Add a comment…"
          aria-invalid={tooLong || undefined}
          aria-describedby={tooLong ? errorId : undefined}
          onChange={(event) => {
            setDraft(event.target.value);
            if (feedback) setFeedback(null);
          }}
          className={cn(field, "field-sizing-content max-h-32 min-h-11 flex-1 resize-none py-2.5 leading-snug")}
        />
        {/* aria-disabled and not disabled: after sending, the button keeps the keyboard focus */}
        <button
          type="submit"
          aria-disabled={idle || tooLong || busy !== null || undefined}
          className={cn(buttons.primary, "lg:h-11", idle && "bg-sand text-muted-foreground enabled:hover:bg-sand aria-disabled:cursor-default aria-disabled:opacity-100")}
        >
          {busy === "comment" ? "Sending…" : "Send"}
        </button>
      </div>
      {/* Only near the limit, where it helps */}
      {length > COMMENT_MAX - 200 ? (
        <p className={cn("mt-1 text-right text-xs", tooLong ? "font-semibold text-destructive" : "text-muted-foreground")}>
          {length}/{COMMENT_MAX}
        </p>
      ) : null}
    </form>
  );
}
