import { useLayoutEffect, useRef, useState } from 'react';

import { ApiError, errorMessage } from '../api/client';
import { likePost, unlikePost } from '../api/discover';
import { SESSION_ENDED } from './useRemoteData';

type Likeable = { id: number; liked: boolean; like_count: number };

// Liking a post (FR-68): the heart answers at once and is undone if the server refuses.
// `onChange` hands the server's answer back so a list can keep it (a card that scrolls out of
// view and back shows the same state).
export function useLike(
  post: Likeable,
  onSessionEnded: (message: string) => void,
  onChange?: (liked: boolean, likeCount: number) => void,
) {
  const [liked, setLiked] = useState(post.liked);
  const [likeCount, setLikeCount] = useState(post.like_count);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [source, setSource] = useState(post);
  const changeRef = useRef(onChange);
  useLayoutEffect(() => {
    changeRef.current = onChange;
  });

  // A refreshed post from the server replaces what was shown
  if (source !== post && (source.liked !== post.liked || source.like_count !== post.like_count || source.id !== post.id)) {
    setSource(post);
    setLiked(post.liked);
    setLikeCount(post.like_count);
  }

  async function toggle() {
    if (busy) return;
    const wasLiked = liked;
    const previousCount = likeCount;
    setBusy(true);
    setError('');
    setLiked(!wasLiked);
    setLikeCount(Math.max(0, previousCount + (wasLiked ? -1 : 1)));
    try {
      const result = wasLiked ? await unlikePost(post.id) : await likePost(post.id);
      setLiked(result.liked);
      setLikeCount(result.like_count);
      changeRef.current?.(result.liked, result.like_count);
    } catch (err) {
      setLiked(wasLiked);
      setLikeCount(previousCount);
      if (err instanceof ApiError && err.status === 401) onSessionEnded(err.message || SESSION_ENDED);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return { liked, likeCount, busy, error, toggle };
}
