"use client";

import { useRouter } from "next/navigation";

import { PostView } from "@/components/post/post-view";
import { usePhonePage } from "@/components/shell-context";
import { Crumb } from "@/components/ui/phone-bar";
import { useSeenPosts } from "@/lib/post-store";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

// A post opened by its address, for example from a message: the same as the window over a list
// (post-window.tsx), as a page.
export function PostPage({ id }: { id: number }) {
  usePhonePage({ bar: false, tabs: false });
  const router = useRouter();
  const { session } = useSession();
  const isAdmin = session?.user.is_admin ?? false;
  const post = useSeenPosts(session?.user.id).get(id)?.post;

  return (
    // A menu is drawn in this element (components/ui/action-menu.tsx), so it must not cut off what sticks out
    <div>
      <Crumb href={isAdmin ? "/admin/clubs" : "/home"} className="max-lg:hidden">
        {isAdmin ? "Clubs" : "Home"}
      </Crumb>
      <div
        className={cn(
          "flex flex-col max-lg:fixed max-lg:inset-0 max-lg:z-30 max-lg:bg-background",
          "lg:overflow-hidden lg:rounded-[18px] lg:bg-card lg:shadow-card",
          post && post.media.length > 0 ? "lg:h-[calc(100dvh-104px)] lg:min-h-[480px]" : "lg:max-h-[calc(100dvh-104px)] lg:max-w-[620px]",
        )}
      >
        <PostView id={id} onDeleted={() => router.replace("/home")} />
      </div>
    </div>
  );
}
