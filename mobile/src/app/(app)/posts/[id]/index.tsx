import { router, useLocalSearchParams } from 'expo-router';

import { useSession } from '../../../../context/SessionContext';
import { goBackOr, numericParam, useFocusRefreshKey } from '../../../../hooks/useRouteHelpers';
import PostScreen from '../../../../screens/PostScreen';

// M-07 Post detail & comments (FR-66 to FR-70)
export default function PostRoute() {
  const params = useLocalSearchParams<{ id?: string }>();
  const { endSession, user } = useSession();
  const postId = numericParam(params.id);

  return (
    <PostScreen
      key={postId}
      postId={postId}
      onBack={() => goBackOr('/')}
      onSessionEnded={endSession}
      isAdmin={Boolean(user?.is_admin)}
      onOpenClub={(clubId) => router.push(`/clubs/${clubId}`)}
      onOpenUser={(userId) => router.push(`/users/${userId}`)}
      onEdit={() => router.push(`/posts/${postId}/edit`)}
      onDeleted={() => goBackOr('/')}
      refreshKey={useFocusRefreshKey()}
    />
  );
}
