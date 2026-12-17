"use client";

import { House, SquarePen } from "lucide-react";
import Link from "next/link";
import { useCallback } from "react";

import { HomeSide } from "@/components/home/home-side";
import { PostFeed } from "@/components/post/post-feed";
import { usePhonePage } from "@/components/shell-context";
import { barOnPage, LogoBar } from "@/components/ui/phone-bar";
import { EmptyState, Notice } from "@/components/ui/states";
import { WrappedBanner } from "@/components/wrapped/wrapped-banner";
import { canManage } from "@/lib/clubs";
import { useLeftMessage } from "@/lib/left-message";
import { getFeed } from "@/lib/posts";
import { getMyClubs } from "@/lib/profile";
import { buttons } from "@/lib/styles";
import { useAction } from "@/lib/use-action";
import { useMediaQuery } from "@/lib/use-media-query";
import { usePostList } from "@/lib/use-post-list";
import { useRemoteData } from "@/lib/use-remote-data";
import { useSession } from "@/lib/use-session";

// Home (M-06, FR-72): posts of the clubs the user joined or follows, newest first. A computer has
// room beside them for the next events and the user's clubs; phones show the posts only.
export function HomePage() {
  const { session } = useSession();
  const token = session?.token ?? "";
  const wide = useMediaQuery("(min-width: 1024px)");
  const feed = usePostList(token ? "feed" : null, (page) => getFeed(token, page));
  const clubs = useRemoteData(token ? "home-clubs" : null, () => getMyClubs(token));
  const canPost = clubs.state.status === "ready" && clubs.state.data.memberships.some(({ role }) => canManage(role));

  const { feedback, setFeedback } = useAction();
  // "Your post is published.", from the window over this page
  useLeftMessage(
    useCallback(
      (message) => {
        setFeedback(message);
        requestAnimationFrame(() => window.scrollTo({ top: 0 }));
      },
      [setFeedback],
    ),
  );

  usePhonePage({ bar: !canPost });
  const newPost = (text: string) => (
    <Link href="/posts/new" scroll={false} aria-label="New post" className={buttons.primary}>
      <SquarePen className="size-4" aria-hidden /> {text}
    </Link>
  );

  return (
    <div>
      {canPost ? <LogoBar href="/home" end={newPost("Post")} className={barOnPage} /> : null}
      <div className="mb-5 flex min-h-10 items-center justify-between gap-3 max-lg:hidden lg:max-w-[944px]">
        <h1 className="font-display text-[28px] leading-tight tracking-[-0.02em]">Home</h1>
        {canPost ? newPost("New post") : null}
      </div>
      <h1 className="sr-only lg:hidden">Home</h1>
      <Notice feedback={feedback} className="mb-5 lg:max-w-[944px]" />
      {session?.user.is_admin ? null : <WrappedBanner className="mx-auto mb-5 max-w-[620px] lg:mx-0" />}
      <div className="mx-auto grid max-w-[620px] grid-cols-1 items-start gap-6 lg:mx-0 lg:max-w-none lg:grid-cols-[minmax(0,620px)_300px]">
        <PostFeed
          list={feed}
          canLike
          empty={
            <EmptyState
              icon={House}
              title="Your feed is empty"
              message="Join or follow clubs and project teams to see their posts here, newest first."
              action={
                <Link href="/discover" className={buttons.primary}>
                  Discover clubs
                </Link>
              }
            />
          }
        />
        {wide ? <HomeSide token={token} clubs={clubs} /> : null}
      </div>
    </div>
  );
}
