"use client";

import { Play } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { PostActions } from "@/components/post/post-actions";
import { ClubBadge } from "@/components/profile/club-badge";
import { formatPostDate } from "@/lib/dates";
import { videoPosterUrl, type Post, type PostMedia } from "@/lib/posts";
import { card, focusRing } from "@/lib/styles";
import { cn } from "@/lib/utils";

// A post in a feed (FR-67): club, time, at most three lines of text, the first photo or video edge
// to edge, and the like and comment counts. The text and the photo open the post in a window over
// the page it is on (app/(app)/@modal), so that page keeps its place: scroll={false}.
export function PostCard({
  post,
  showClub = true,
  canLike = true,
}: {
  post: Post;
  showClub?: boolean; // false on the club's own page
  canLike?: boolean;
}) {
  const href = `/posts/${post.id}`;
  const date = formatPostDate(post.created_at);
  const [first, ...more] = [...post.media].sort((a, b) => a.position - b.position);
  const time = date ? (
    <time dateTime={post.created_at ?? undefined} className="block text-xs text-muted-foreground">
      {date}
    </time>
  ) : null;

  return (
    <article aria-label={`Post by ${post.club.name}`} className={cn(card, "overflow-hidden")}>
      <div className="flex flex-col gap-2.5 p-4 pb-3">
        {showClub ? (
          <Link href={`/clubs/${post.club.id}`} className={cn("flex items-center gap-2.5 rounded-xl", focusRing)}>
            <ClubBadge club={post.club} size={40} />
            <span className="min-w-0">
              <span className="block truncate font-bold hover:underline">{post.club.name}</span>
              {time}
            </span>
          </Link>
        ) : (
          time
        )}
        {post.body ? (
          <Link href={href} scroll={false} className={cn("line-clamp-3 rounded-md text-[15px] leading-relaxed break-words whitespace-pre-line", focusRing)}>
            {post.body}
          </Link>
        ) : null}
      </div>

      {first ? (
        <Link
          href={href}
          scroll={false}
          aria-label={more.length > 0 ? `Open the post with ${more.length + 1} photos and videos` : "Open the post"}
          className={cn("relative block focus-visible:ring-inset", focusRing)}
        >
          <PostThumb media={first} />
          {more.length > 0 ? (
            <span aria-hidden className="absolute right-3 bottom-3 rounded-[10px] bg-[rgba(15,42,40,.8)] px-2.5 py-1 text-sm font-bold text-white">
              +{more.length}
            </span>
          ) : null}
        </Link>
      ) : null}

      <div className="px-2 py-1.5">
        <PostActions post={post} canLike={canLike} href={href} />
      </div>
    </article>
  );
}

// The first photo in its own shape, cut only beyond a 3:4 poster or a wide 1.91:1, so one post
// cannot fill the whole screen. Posts do not say how large their photos are, so a 3:4 place is kept
// until the photo is there.
function PostThumb({ media }: { media: PostMedia }) {
  const [ready, setReady] = useState(false);
  if (media.media_type === "video") return <VideoThumb url={media.url} />;
  return (
    <span className="@container block bg-wash">
      {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary already serves resized images */}
      <img
        src={media.url}
        alt=""
        loading="lazy"
        onLoad={() => setReady(true)}
        onError={() => setReady(true)}
        className={cn("block w-full object-cover", ready ? "h-auto max-h-[133cqw] min-h-[52cqw]" : "aspect-3/4")}
      />
    </span>
  );
}

// A still of the video with a play sign. The video itself loads only on the post's page, so a feed
// full of videos stays light.
function VideoThumb({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  const poster = videoPosterUrl(url);
  return (
    <span className="relative grid aspect-video place-items-center bg-[#0F2A28]">
      {poster && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- Cloudinary already serves resized images
        <img src={poster} alt="" loading="lazy" onError={() => setFailed(true)} className="absolute inset-0 size-full object-cover" />
      ) : null}
      <span className="relative grid size-16 place-items-center rounded-full bg-[rgba(15,42,40,.72)] pl-1 text-white">
        <Play className="size-7" aria-hidden />
      </span>
    </span>
  );
}
