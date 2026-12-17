import { ApiError, request } from './client';
import type { DiscoverPost, DiscoverPostMedia, PaginationMeta } from './discover';
import { megabytes, signUpload, uploadFile, type PickedFile } from './uploads';

// Posts, feeds and comments (backend/api/routes/posts.py, post_interactions.py, FR-63 to FR-74).
// Likes use likePost / unlikePost from discover.ts.

// The server also sends each file's storage id; an edit must send it back, or the file is
// deleted from media storage (FR-66)
export type PostMedia = DiscoverPostMedia & { public_id?: string | null };
export type Post = Omit<DiscoverPost, 'media'> & { media: PostMedia[] };
export type PostsPage = PaginationMeta & { posts: Post[] };

export type Comment = {
  id: number;
  post_id: number;
  body: string;
  created_at: string | null;
  author: { id: number; name: string; photo_url: string | null } | null;
  // The author, or the Captain or a Manager of the post's club (FR-69, FR-70)
  can_delete: boolean;
};

// The number of comments comes as `comment_count`; this endpoint sends no `total`
export type CommentsPage = Omit<PaginationMeta, 'total'> & { comments: Comment[]; comment_count: number };

export const FEED_PAGE_SIZE = 20; // FR-73
export const POST_BODY_MAX = 10000;
export const COMMENT_MAX = 2000;
// FR-64: at most 10 files; photos JPEG/PNG/WebP up to 10 MB, videos MP4/MOV up to 50 MB
export const POST_MEDIA_MAX = 10;
export const POST_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const POST_VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const POST_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const POST_VIDEO_TYPES = ['video/mp4', 'video/quicktime'] as const;

const UNEXPECTED_ANSWER = 'The server sent an unexpected answer. Try again.';

function unexpected(): never {
  throw new ApiError(502, UNEXPECTED_ANSWER);
}

function checkPage(data: Partial<PostsPage> | null | undefined): PostsPage {
  if (!Array.isArray(data?.posts) || typeof data.has_next !== 'boolean' || typeof data.page !== 'number') unexpected();
  return data as PostsPage;
}

// FR-72, FR-73: posts of joined and followed clubs, newest first, 20 at a time
export async function fetchFeed(page = 1): Promise<PostsPage> {
  return checkPage(await request<Partial<PostsPage>>(`/feed?page=${page}&per_page=${FEED_PAGE_SIZE}`));
}

// FR-71: one club's posts, newest first
export async function fetchClubPosts(clubId: number, page = 1): Promise<PostsPage> {
  return checkPage(await request<Partial<PostsPage>>(`/clubs/${clubId}/posts?page=${page}&per_page=${FEED_PAGE_SIZE}`));
}

export async function fetchPost(postId: number): Promise<Post> {
  const data = await request<{ post?: Partial<Post> }>(`/posts/${postId}`);
  if (typeof data?.post?.id !== 'number' || !Array.isArray(data.post.media)) unexpected();
  return data.post as Post;
}

export type MediaKind = 'image' | 'video';

export type PickedMedia = PickedFile & { kind: MediaKind };

export function mediaProblem(file: PickedMedia): string | null {
  if (file.kind === 'image') {
    if (!(POST_IMAGE_TYPES as readonly string[]).includes(file.mimeType)) return `${file.name}: photos must be JPEG, PNG or WebP.`;
    if (file.size !== null && file.size > POST_IMAGE_MAX_BYTES) {
      return `${file.name} is ${megabytes(file.size)}. Photos can be at most 10 MB.`;
    }
    return null;
  }
  if (!(POST_VIDEO_TYPES as readonly string[]).includes(file.mimeType)) return `${file.name}: videos must be MP4 or MOV.`;
  if (file.size !== null && file.size > POST_VIDEO_MAX_BYTES) {
    return `${file.name} is ${megabytes(file.size)}. Videos can be at most 50 MB.`;
  }
  return null;
}

export type MediaItem = { media_type: MediaKind; url: string; public_id: string | null; format?: string | null; file_size?: number | null };

// FR-63, FR-65: uploads one photo or video straight to Cloudinary, reporting its progress
export async function uploadPostMedia(file: PickedMedia, onProgress?: (fraction: number) => void): Promise<MediaItem> {
  const problem = mediaProblem(file);
  if (problem) throw new ApiError(400, problem);
  const uploaded = await uploadFile(file, await signUpload(file.kind === 'image' ? 'post_image' : 'post_video'), onProgress);
  return {
    media_type: file.kind,
    url: uploaded.url,
    public_id: uploaded.publicId,
    format: uploaded.format,
    file_size: uploaded.bytes ?? file.size,
  };
}

function mediaBody(media: MediaItem[]) {
  return media.map((item, position) => ({ ...item, position }));
}

// FR-63, FR-64: text, media or both (Captain and Managers)
export async function createPost(clubId: number, input: { body: string | null; media: MediaItem[] }): Promise<Post> {
  const data = await request<{ post?: Partial<Post> }>(`/clubs/${clubId}/posts`, {
    method: 'POST',
    body: { body: input.body, media: mediaBody(input.media) },
  });
  if (typeof data?.post?.id !== 'number') unexpected();
  return data.post as Post;
}

// FR-66: a photo or video left out is deleted from media storage by the server
export async function updatePost(postId: number, input: { body: string | null; media: MediaItem[] }): Promise<Post> {
  const data = await request<{ post?: Partial<Post> }>(`/posts/${postId}`, {
    method: 'PATCH',
    body: { body: input.body, media: mediaBody(input.media) },
  });
  if (typeof data?.post?.id !== 'number') unexpected();
  return data.post as Post;
}

// FR-66: also deletes the likes, comments, photos and videos
export async function deletePost(postId: number) {
  await request(`/posts/${postId}`, { method: 'DELETE' });
}

// FR-69: oldest first
export async function fetchComments(postId: number, page = 1): Promise<CommentsPage> {
  const data = await request<Partial<CommentsPage>>(`/posts/${postId}/comments?page=${page}&per_page=${FEED_PAGE_SIZE}`);
  if (!Array.isArray(data?.comments) || typeof data.has_next !== 'boolean') unexpected();
  return data as CommentsPage;
}

export async function addComment(postId: number, body: string): Promise<Comment> {
  const data = await request<{ comment?: Partial<Comment> }>(`/posts/${postId}/comments`, { method: 'POST', body: { body } });
  if (typeof data?.comment?.id !== 'number') unexpected();
  return data.comment as Comment;
}

export async function deleteComment(postId: number, commentId: number) {
  await request(`/posts/${postId}/comments/${commentId}`, { method: 'DELETE' });
}

// The viewer's role in a club, to show the Captain and Managers their post actions (FR-40)
export async function fetchMyClubRole(clubId: number): Promise<string> {
  const data = await request<{ role?: unknown }>(`/clubs/${clubId}/my-role`);
  if (typeof data?.role !== 'string') unexpected();
  return data.role;
}
