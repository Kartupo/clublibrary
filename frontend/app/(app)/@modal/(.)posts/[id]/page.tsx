import type { Metadata } from "next";

import { PostWindow } from "@/components/post/post-window";

export const metadata: Metadata = { title: "Post · Clublibrary" };

// Takes the place of /posts/<id> when a link on the website opens it: the page the user is on stays,
// and the post opens over it ("(.)" intercepts the address; node_modules/next/dist/docs, Intercepting
// Routes). Opened by its address, the post is the page app/(app)/posts/[id].
export default async function PostWindowRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PostWindow key={id} id={Number(id)} />;
}
