import type { Metadata } from "next";

import { ComposerWindow } from "@/components/post/composer-place";

export const metadata: Metadata = { title: "Edit post · Clublibrary" };

// Change a post in a window over the page the user is on; see (.)posts/[id].
export default async function EditPostWindowRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ComposerWindow key={id} postId={Number(id)} />;
}
