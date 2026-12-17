import type { Metadata } from "next";

import { ComposerPage } from "@/components/post/composer-place";

export const metadata: Metadata = { title: "Edit post · Clublibrary" };

// Change a post, opened by its address (WBS-15.2, wireframe M-08); see posts/new.
export default async function EditPostRoute({ params }: PageProps<"/posts/[id]/edit">) {
  const { id } = await params;
  return <ComposerPage key={id} postId={Number(id)} />;
}
