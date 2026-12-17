"use client";

import { Heart, MessageCircle } from "lucide-react";
import Link from "next/link";

import type { Post } from "@/lib/posts";
import { focusRing } from "@/lib/styles";
import { useLike } from "@/lib/use-like";
import { cn } from "@/lib/utils";

const counter = "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-bold";

// The row under a post: the like button with its count, and the number of comments
export function PostActions({
  post,
  canLike,
  href,
}: {
  post: Post;
  canLike: boolean; // false for an administrator, whose likes the server refuses: the count only (FR-40)
  href?: string; // the comment count opens the post; left out where the comments already are
}) {
  const like = useLike(post);
  const comments = `${post.comment_count} ${post.comment_count === 1 ? "comment" : "comments"}`;
  return (
    <>
      <div className="flex items-center gap-1">
        {canLike ? (
          <button
            type="button"
            aria-pressed={like.liked}
            aria-label={`Like the post by ${post.club.name}, ${like.likeCount} ${like.likeCount === 1 ? "like" : "likes"}`}
            onClick={like.toggle}
            className={cn(counter, "cursor-pointer hover:bg-background", focusRing)}
          >
            <Heart className={cn("size-5", like.liked && "fill-accent text-accent")} strokeWidth={1.8} aria-hidden /> {like.likeCount}
          </button>
        ) : (
          <span className={counter}>
            <Heart className="size-5" strokeWidth={1.8} aria-hidden /> {like.likeCount}
            <span className="sr-only">{like.likeCount === 1 ? "like" : "likes"}</span>
          </span>
        )}
        {href ? (
          <Link href={href} scroll={false} aria-label={`${comments}, open the post`} className={cn(counter, "hover:bg-background", focusRing)}>
            <MessageCircle className="size-5" strokeWidth={1.8} aria-hidden /> {post.comment_count}
          </Link>
        ) : (
          <span className={counter}>
            <MessageCircle className="size-5" strokeWidth={1.8} aria-hidden /> <span aria-hidden>{post.comment_count}</span>
            <span className="sr-only">{comments}</span>
          </span>
        )}
      </div>
      {like.error ? (
        <p role="alert" className="px-3 pb-2 text-sm text-destructive">
          {like.error}
        </p>
      ) : null}
    </>
  );
}
