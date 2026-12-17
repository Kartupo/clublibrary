import { router } from 'expo-router';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';

import { useSession } from '../../../context/SessionContext';
import { useFocusRefreshKey } from '../../../hooks/useRouteHelpers';
import DiscoverScreen from '../../../screens/DiscoverScreen';

// Declared once, outside the component, so the memoised cards and rows get the same
// handlers on every render and do not redraw for nothing
const openClub = (clubId: number) => router.push(`/clubs/${clubId}`);
const openEvent = (eventId: number) => router.push(`/events/${eventId}`);
const openPost = (postId: number) => router.push(`/posts/${postId}`);

// M-09 Discover (WBS-18.2, FR-75..79)
export default function DiscoverTab() {
  const { endSession, user } = useSession();
  return (
    <DiscoverScreen
      onSessionEnded={endSession}
      isAdmin={Boolean(user?.is_admin)}
      onOpenClub={openClub}
      onOpenEvent={openEvent}
      onOpenPost={openPost}
      refreshKey={useFocusRefreshKey()}
      bottomInset={useBottomTabBarHeight()}
    />
  );
}
