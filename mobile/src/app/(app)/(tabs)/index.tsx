import { router } from 'expo-router';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';

import { useSession } from '../../../context/SessionContext';
import { useFocusRefreshKey } from '../../../hooks/useRouteHelpers';
import HomeFeedScreen from '../../../screens/HomeFeedScreen';

// Declared once, outside the component, so the memoised cards and rows get the same
// handlers on every render and do not redraw for nothing
const openPost = (postId: number) => router.push(`/posts/${postId}`);
const openClub = (clubId: number) => router.push(`/clubs/${clubId}`);

// M-06 Home feed (FR-72 to FR-74)
export default function HomeTab() {
  const { endSession, user } = useSession();
  // The screen draws its own banner, since the New post button in it depends on the user's clubs
  return (
    <HomeFeedScreen
      onSessionEnded={endSession}
      isAdmin={Boolean(user?.is_admin)}
      onOpenPost={openPost}
      onOpenClub={openClub}
      onNewPost={() => router.push('/posts/new')}
      onDiscover={() => router.navigate('/discover')}
      refreshKey={useFocusRefreshKey()}
      bottomInset={useBottomTabBarHeight()}
    />
  );
}
