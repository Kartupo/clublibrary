import { router, useLocalSearchParams } from 'expo-router';

import { useSession } from '../../../../context/SessionContext';
import { goBackOr, numericParam, useFocusRefreshKey } from '../../../../hooks/useRouteHelpers';
import ClubScreen, { type ClubTab } from '../../../../screens/ClubScreen';

// M-14 Club page (FR-41, FR-43 to FR-50, FR-55, FR-71)
export default function ClubRoute() {
  const params = useLocalSearchParams<{ id?: string; tab?: string }>();
  const { user, endSession } = useSession();
  const clubId = numericParam(params.id);
  const tab: ClubTab | undefined = params.tab === 'events' || params.tab === 'members' || params.tab === 'posts' ? params.tab : undefined;

  return (
    <ClubScreen
      // A new club id starts the screen again
      key={clubId}
      clubId={clubId}
      viewerId={user?.id ?? 0}
      initialTab={tab}
      onBack={() => goBackOr('/clubs')}
      onSessionEnded={endSession}
      onOpenEvent={(eventId) => router.push(`/events/${eventId}`)}
      onOpenPost={(postId) => router.push(`/posts/${postId}`)}
      onOpenUser={(userId) => router.push(`/users/${userId}`)}
      onManageMember={(userId) => router.push(`/clubs/${clubId}/members/${userId}`)}
      onEditClub={() => router.push(`/clubs/${clubId}/edit`)}
      onNewEvent={() => router.push(`/clubs/${clubId}/events/new`)}
      onNewPost={() => router.push(`/posts/new?clubId=${clubId}`)}
      refreshKey={useFocusRefreshKey()}
    />
  );
}
