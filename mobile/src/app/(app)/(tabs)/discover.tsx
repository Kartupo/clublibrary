import { router } from 'expo-router';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';

import { useSession } from '../../../context/SessionContext';
import { useFocusRefreshKey } from '../../../hooks/useRouteHelpers';
import DiscoverScreen from '../../../screens/DiscoverScreen';

// M-09 Discover (WBS-18.2, FR-75..79)
export default function DiscoverTab() {
  const { endSession, user } = useSession();
  return (
    <DiscoverScreen
      onSessionEnded={endSession}
      isAdmin={Boolean(user?.is_admin)}
      onOpenClub={(clubId) => router.push(`/clubs/${clubId}`)}
      onOpenEvent={(eventId) => router.push(`/events/${eventId}`)}
      onOpenPost={(postId) => router.push(`/posts/${postId}`)}
      refreshKey={useFocusRefreshKey()}
      bottomInset={useBottomTabBarHeight()}
    />
  );
}
