import type { Metadata } from "next";

import { PostPage } from "@/components/post/post-page";

export const metadata: Metadata = { title: "Post · Clublibrary" };

// A post opened by its address (WBS-15.2, 16.2; wireframe M-07). From a list it opens in a window
// instead: app/(app)/@modal/(.)posts/[id].
export default async function PostRoute({ params }: PageProps<"/posts/[id]">) {
  const { id } = await params;
  return <PostPage key={id} id={Number(id)} />;
}
