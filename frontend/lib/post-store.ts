"use client";

import { useSyncExternalStore } from "react";

import type { Post } from "./posts";
import { loadSession } from "./session";

// The posts this browser tab has loaded, one copy for the whole website. A like, a comment or a
// deletion in the window of a post then shows at once in the list behind it, and in any other list
// that has the post (the app does the same with mobile/src/postEvents.ts).

type Seen = ReadonlyMap<number, { post: Post | null; at: number }>; // null: the post was deleted
const NOTHING: Seen = new Map();

let seen = NOTHING;
let owner = 0; // the user they were loaded for: another one has other likes
let clock = 0; // moves with every change made here, so older data can be told from newer
const listeners = new Set<() => void>();

function keep(next: Seen) {
  seen = next;
  listeners.forEach((listener) => listener());
}

// The posts of this user, or none. An answer that arrives after someone else has logged in is for
// nobody: null.
function postsOf(userId: number): Seen | null {
  if (loadSession()?.user.id !== userId) return null;
  if (owner !== userId) seen = NOTHING;
  owner = userId;
  return seen;
}

// Read before a request is sent, and handed to rememberPosts with its answer
export const postClock = () => clock;

// Posts as the server sent them. One that was changed here after the request left is kept: the
// answer may not know about that change yet.
export function rememberPosts(userId: number, posts: Post[], askedAt: number) {
  const mine = postsOf(userId);
  if (!mine) return;
  const next = new Map(mine);
  for (const post of posts) {
    const known = next.get(post.id);
    if (!known || known.at <= askedAt) next.set(post.id, { post, at: askedAt });
  }
  keep(next);
}

// New counts, or a like. Does nothing for a post that is not here.
export function changePost(userId: number, id: number, change: Partial<Post>) {
  const post = postsOf(userId)?.get(id)?.post;
  if (!post || Object.entries(change).every(([key, value]) => post[key as keyof Post] === value)) return;
  keep(new Map(seen).set(id, { post: { ...post, ...change }, at: ++clock }));
}

// The post was deleted, here or by someone else: lists leave it out
export function forgetPost(userId: number, id: number) {
  const mine = postsOf(userId);
  if (mine) keep(new Map(mine).set(id, { post: null, at: ++clock }));
}

// Goes up with every new post. The store does not know in which lists it belongs, so they ask the
// server again (lib/use-post-list.ts).
let published = 0;
export function postPublished() {
  published++;
  keep(seen);
}
export const usePublished = () => useSyncExternalStore(subscribe, () => published, () => 0);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

// Missing: not loaded yet. `post: null`: deleted.
export function useSeenPosts(userId: number | undefined): Seen {
  return useSyncExternalStore(subscribe, () => (owner === userId ? seen : NOTHING), () => NOTHING);
}
