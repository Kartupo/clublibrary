"use client";

import { useState } from "react";

import { PostView } from "@/components/post/post-view";
import { Dialog } from "@/components/ui/modal";
import { useSeenPosts } from "@/lib/post-store";
import { useRouteWindow } from "@/lib/use-route-window";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

// A post opened from a list: a window over that list, which keeps its place. On phones it fills the
// screen like a page. It has its own address, so closing it is going back, and going back closes it.
export function PostWindow({ id }: { id: number }) {
  const { open, close } = useRouteWindow(`/posts/${id}`);
  const { session } = useSession();
  const post = useSeenPosts(session?.user.id).get(id)?.post;

  const [writing, setWriting] = useState(false);

  return (
    <Dialog
      open={open}
      onClose={close}
      closeOnBackdrop={!writing} // a click beside it must not throw away a comment
      aria-label={post ? `Post by ${post.club.name}` : "Post"}
      className={cn(
        "m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-background open:flex open:flex-col",
        "lg:m-auto lg:rounded-[18px] lg:bg-card",
        post && post.media.length > 0 ? "lg:h-[min(88dvh,860px)] lg:w-[min(92vw,1120px)]" : "lg:h-fit lg:max-h-[88dvh] lg:w-[620px]",
      )}
    >
      <PostView id={id} onClose={close} onDeleted={close} onWriting={setWriting} />
    </Dialog>
  );
}
