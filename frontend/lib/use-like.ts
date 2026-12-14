"use client";

import { useRef, useState } from "react";

import { ApiError, errorMessage } from "./api";
import { changePost } from "./post-store";
import { setPostLiked } from "./posts";
import { endSession, loadSession } from "./session";

// Liking a post (FR-68): the heart answers at once and is put back if the server refuses.
// The server's answer goes to lib/post-store.ts, where every page that shows the post reads it.
export function useLike(post: { id: number; liked: boolean; like_count: number }) {
  // What is shown while the server has not answered; null: the post itself
  const [pending, setPending] = useState<{ liked: boolean; count: number } | null>(null);
  const [error, setError] = useState("");
  const running = useRef(false);

  async function toggle() {
    const session = loadSession();
    if (running.current || !session) return;
    running.current = true;
    const liked = !post.liked;
    setError("");
    setPending({ liked, count: Math.max(0, post.like_count + (liked ? 1 : -1)) });
    try {
      const answer = await setPostLiked(session.token, post.id, liked);
      changePost(session.user.id, post.id, answer);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) endSession();
      else setError(errorMessage(err));
    } finally {
      running.current = false;
      setPending(null);
    }
  }

  return { liked: pending?.liked ?? post.liked, likeCount: pending?.count ?? post.like_count, busy: pending !== null, error, toggle };
}
