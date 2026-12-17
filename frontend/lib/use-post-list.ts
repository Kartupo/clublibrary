"use client";

import { useEffect, useRef } from "react";

import { postClock, rememberPosts, usePublished, useSeenPosts } from "./post-store";
import type { Post, PostsPage } from "./posts";
import { usePagedList } from "./use-paged-list";
import { useSession } from "./use-session";

// A list of posts that loads page by page (FR-73): Home, a club's posts, Discover. Likes, comment
// counts and deletions made anywhere on the website show in it (lib/post-store.ts).
export function usePostList(key: string | null, loadPage: (page: number) => Promise<PostsPage>) {
  const userId = useSession().session?.user.id ?? 0;
  const list = usePagedList<Post>(key, async (page) => {
    const askedAt = postClock();
    const answer = await loadPage(page);
    rememberPosts(userId, answer.posts, askedAt);
    return { items: answer.posts, hasNext: answer.has_next, total: answer.total };
  });
  const seen = useSeenPosts(userId);

  const published = usePublished();
  const loadedFor = useRef(published);
  const { refresh } = list;
  useEffect(() => {
    if (loadedFor.current === published) return;
    loadedFor.current = published;
    refresh();
  }, [published, refresh]);

  // A deleted post is taken out, so that the next page does not skip one
  const { items, removeItem } = list;
  const deleted = items.find((post) => seen.get(post.id)?.post === null)?.id;
  useEffect(() => {
    if (deleted === undefined) return;
    removeItem(deleted);
    // Its window gave the focus back to a card that is gone now
    if (document.activeElement === document.body) document.getElementById("content")?.focus({ preventScroll: true });
  }, [deleted, removeItem]);

  const posts = items.flatMap((post) => {
    const known = seen.get(post.id);
    if (!known) return [post];
    return known.post ? [known.post] : [];
  });
  return { ...list, items: posts };
}
