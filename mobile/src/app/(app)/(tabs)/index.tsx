import { router } from 'expo-router';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';

import { Logo } from '../../../components/Logo';
import TabHeader, { TabPage } from '../../../components/TabHeader';
import { useSession } from '../../../context/SessionContext';
import { useFocusRefreshKey } from '../../../hooks/useRouteHelpers';
import HomeFeedScreen from '../../../screens/HomeFeedScreen';

// M-06 Home feed (FR-72 to FR-74)
export default function HomeTab() {
  const { endSession, user } = useSession();
  return (
    <TabPage
      header={<TabHeader title="Home" titleNode={<Logo size={30} tone="dark" />} subtitle="Posts from your clubs" />}
    >
      <HomeFeedScreen
        onSessionEnded={endSession}
        isAdmin={Boolean(user?.is_admin)}
        onOpenPost={(postId) => router.push(`/posts/${postId}`)}
        onOpenClub={(clubId) => router.push(`/clubs/${clubId}`)}
        onNewPost={() => router.push('/posts/new')}
        onDiscover={() => router.navigate('/discover')}
        refreshKey={useFocusRefreshKey()}
        bottomInset={useBottomTabBarHeight()}
      />
    </TabPage>
  );
}
