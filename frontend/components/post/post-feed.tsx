"use client";

import type { ReactNode } from "react";

import { PostCard } from "@/components/post/post-card";
import { PagedList } from "@/components/ui/paged-list";
import { PostCardSkeleton } from "@/components/ui/skeleton";
import type { usePostList } from "@/lib/use-post-list";

// Posts under each other: Home, a club's page, and the popular posts of Discover
export function PostFeed({
  list,
  canLike,
  showClub = true,
  empty,
}: {
  list: ReturnType<typeof usePostList>;
  canLike: boolean;
  showClub?: boolean;
  empty: ReactNode; // what to show when there is no post at all
}) {
  return (
    <PagedList
      list={list}
      what="posts"
      className="flex flex-col gap-5"
      skeleton={
        <>
          <PostCardSkeleton showClub={showClub} />
          <PostCardSkeleton showClub={showClub} />
        </>
      }
      empty={empty}
    >
      {(post) => <PostCard key={post.id} post={post} canLike={canLike} showClub={showClub} />}
    </PagedList>
  );
}
