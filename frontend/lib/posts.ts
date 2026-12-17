// Posts, feeds, likes and comments for the web app (WBS-15.2, 16.2, 17.2; FR-63 to FR-73).
// Endpoints of the Flask API (backend/api/routes/posts.py, post_interactions.py):
//   GET    /feed?page&per_page              -> 200 {posts, has_next, …}   joined and followed clubs, newest first
//   GET    /clubs/<id>/posts?page&per_page  -> 200 {posts, has_next, …}
//   GET    /posts/<id>                      -> 200 {post}                 404 if it was deleted
//   POST   /clubs/<id>/posts {body, media}  -> 201 {post}                 Captain and Managers
//   PATCH  /posts/<id>       {body, media}  -> 200 {post}                 files left out are deleted
//   DELETE /posts/<id>                      -> 200
//   POST, DELETE /posts/<id>/like           -> 200 {liked, like_count}    403 for an administrator
//   GET    /posts/<id>/comments?page        -> 200 {comments, comment_count, has_next}   oldest first
//   POST   /posts/<id>/comments {body}      -> 201 {comment, comment_count}
//   DELETE /posts/<id>/comments/<cid>       -> 200 {comment_count}

import { PAGE_SIZE, queryString, request, unexpectedAnswer, type PageMeta } from "./api";
import type { ClubCard } from "./profile";

export const POST_BODY_MAX = 10000;
export const POST_MEDIA_MAX = 10; // FR-64
export const COMMENT_MAX = 2000;

export type MediaKind = "image" | "video";

export type PostMedia = {
  id: number;
  media_type: MediaKind;
  url: string;
  position: number;
  // The file's name in media storage. An edit must send it back, or the file is deleted (FR-66).
  // Discover leaves it out, so a post is always loaded with getPost before it is edited.
  public_id?: string | null;
};

export type Post = {
  id: number;
  club_id: number;
  body: string | null;
  media: PostMedia[];
  like_count: number;
  comment_count: number;
  liked: boolean;
  created_at: string | null;
  updated_at: string | null;
  club: ClubCard;
};

export type PostsPage = PageMeta & { posts: Post[] };

export type Comment = {
  id: number;
  post_id: number;
  body: string;
  created_at: string | null;
  author: { id: number; name: string; photo_url: string | null } | null;
  // The author, or the Captain or a Manager of the post's club (FR-69, FR-70)
  can_delete: boolean;
};

export type CommentsPage = { comments: Comment[]; comment_count: number; page: number; has_next: boolean };

// One photo or video as the server stores it
export type MediaInput = { media_type: MediaKind; url: string; public_id: string | null; format?: string | null; file_size?: number | null };

export function checkPostsPage(data: Partial<PostsPage>): PostsPage {
  if (!Array.isArray(data.posts) || typeof data.has_next !== "boolean" || typeof data.page !== "number") unexpectedAnswer();
  return data as PostsPage;
}

function checkPost(data: { post?: Partial<Post> }): Post {
  if (typeof data.post?.id !== "number" || !Array.isArray(data.post.media)) unexpectedAnswer();
  return data.post as Post;
}

const pageQuery = (page: number) => queryString({ page, per_page: PAGE_SIZE });

export async function getFeed(token: string, page = 1): Promise<PostsPage> {
  return checkPostsPage(await request(`/feed${pageQuery(page)}`, { token }));
}

export async function getClubPosts(token: string, clubId: number, page = 1): Promise<PostsPage> {
  return checkPostsPage(await request(`/clubs/${clubId}/posts${pageQuery(page)}`, { token }));
}

export async function getPost(token: string, postId: number): Promise<Post> {
  return checkPost(await request(`/posts/${postId}`, { token }));
}

const withPositions = (media: MediaInput[]) => media.map((item, position) => ({ ...item, position }));

export async function createPost(token: string, clubId: number, input: { body: string | null; media: MediaInput[] }): Promise<Post> {
  const body = { body: input.body, media: withPositions(input.media) };
  return checkPost(await request(`/clubs/${clubId}/posts`, { method: "POST", body, token }));
}

export async function updatePost(token: string, postId: number, input: { body: string | null; media: MediaInput[] }): Promise<Post> {
  const body = { body: input.body, media: withPositions(input.media) };
  return checkPost(await request(`/posts/${postId}`, { method: "PATCH", body, token }));
}

export const deletePost = (token: string, postId: number) => request(`/posts/${postId}`, { method: "DELETE", token });

export async function setPostLiked(token: string, postId: number, liked: boolean): Promise<{ liked: boolean; like_count: number }> {
  const data = await request<{ liked?: unknown; like_count?: unknown }>(`/posts/${postId}/like`, { method: liked ? "POST" : "DELETE", token });
  if (typeof data.liked !== "boolean" || typeof data.like_count !== "number") unexpectedAnswer();
  return { liked: data.liked, like_count: data.like_count };
}

export async function getComments(token: string, postId: number, page = 1): Promise<CommentsPage> {
  const data = await request<Partial<CommentsPage>>(`/posts/${postId}/comments${pageQuery(page)}`, { token });
  if (!Array.isArray(data.comments) || typeof data.has_next !== "boolean" || typeof data.comment_count !== "number") unexpectedAnswer();
  return data as CommentsPage;
}

export async function addComment(token: string, postId: number, body: string): Promise<{ comment: Comment; comment_count: number }> {
  const data = await request<{ comment?: Partial<Comment>; comment_count?: unknown }>(`/posts/${postId}/comments`, { method: "POST", body: { body }, token });
  if (typeof data.comment?.id !== "number" || typeof data.comment_count !== "number") unexpectedAnswer();
  return { comment: data.comment as Comment, comment_count: data.comment_count };
}

// Answers how many comments are left
export async function deleteComment(token: string, postId: number, commentId: number): Promise<number> {
  const { comment_count: count } = await request<{ comment_count?: unknown }>(`/posts/${postId}/comments/${commentId}`, { method: "DELETE", token });
  if (typeof count !== "number") unexpectedAnswer();
  return count;
}

// Cloudinary serves a still of a video when its address ends in .jpg (mobile/src/components/PostVideo.tsx)
export function videoPosterUrl(url: string): string | null {
  const [path] = url.split(/[?#]/);
  if (!/^https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\//.test(path)) return null;
  return /\.[A-Za-z0-9]+$/.test(path) ? path.replace(/\.[A-Za-z0-9]+$/, ".jpg") : `${path}.jpg`;
}
