"use client";

import { useSearchParams } from "next/navigation";
import { useRef } from "react";

import { PostComposer, type ComposerHandle } from "@/components/post/post-composer";
import { usePhonePage } from "@/components/shell-context";
import { Dialog } from "@/components/ui/modal";
import { useLeaveKey } from "@/lib/use-leave-key";
import { useReturnTo } from "@/lib/use-return-to";
import { useRouteWindow } from "@/lib/use-route-window";

// Where the form for a post stands. Without postId it is a new one, for the club in the address
// (/posts/new?club=3) when there is one.

// Over the page the user is on. On phones it fills the screen, like the form of an event.
export function ComposerWindow({ postId }: { postId?: number }) {
  const club = Number(useSearchParams().get("club"));
  const { open, close } = useRouteWindow(postId === undefined ? "/posts/new" : `/posts/${postId}/edit`);
  const form = useRef<ComposerHandle>(null);
  return (
    <Dialog
      open={open}
      onClose={close}
      closeOnBackdrop={false}
      mayClose={() => form.current?.mayClose() ?? true}
      aria-label={postId === undefined ? "New post" : "Edit post"}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-background open:flex open:flex-col lg:m-auto lg:h-fit lg:max-h-[92dvh] lg:w-[600px] lg:rounded-[18px] lg:bg-card"
    >
      <PostComposer handle={form} postId={postId} clubId={club || undefined} onClose={close} onSaved={close} />
    </Dialog>
  );
}

// The same as a page, when it was opened by its address
export function ComposerPage({ postId }: { postId?: number }) {
  usePhonePage({ bar: false, tabs: false });
  const club = Number(useSearchParams().get("club"));
  const returnTo = useReturnTo();
  const formKey = useLeaveKey();
  const leave = () => returnTo(postId !== undefined ? `/posts/${postId}` : club ? `/clubs/${club}` : "/home");
  return (
    // A menu or a question is drawn in this element, so it must not cut off what sticks out
    <div>
      <div className="flex flex-col max-lg:fixed max-lg:inset-0 max-lg:z-30 max-lg:bg-background lg:max-h-[calc(100dvh-64px)] lg:max-w-[600px] lg:overflow-hidden lg:rounded-[18px] lg:bg-card lg:shadow-card">
        <PostComposer key={formKey} postId={postId} clubId={club || undefined} onClose={leave} onSaved={leave} />
      </div>
    </div>
  );
}
