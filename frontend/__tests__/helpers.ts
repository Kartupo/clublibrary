import { vi } from "vitest";

import type { ClubCard } from "@/lib/profile";
import type { Post } from "@/lib/posts";

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

// The window of a computer; without this it is that of a phone (setup.ts)
export const onComputer = () =>
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(min-width: 1024px)", media: query, addEventListener() {}, removeEventListener() {} }));

// Answers the requests of a test in order and remembers them
export function answer(...answers: (Response | Promise<Response>)[]) {
  const mock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    void url;
    void init;
    const next = answers.shift();
    return next ? Promise.resolve(next) : Promise.reject(new Error("No more answers in this test"));
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

export const club: ClubCard = { id: 3, name: "Robotics Club", kind: "club", category: "technology", logo_url: null };

export const noPosts = () => json({ posts: [], has_next: false, total: 0, page: 1 });

export function makePost(changes: Partial<Post> = {}): Post {
  return {
    id: 7,
    club_id: club.id,
    body: "Our workshop is this Wednesday.",
    media: [],
    like_count: 24,
    comment_count: 1,
    liked: false,
    created_at: "2026-12-13T10:00:00Z",
    updated_at: "2026-12-13T10:00:00Z",
    club,
    ...changes,
  };
}
