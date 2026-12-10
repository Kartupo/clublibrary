import { router } from 'expo-router';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';

import TabHeader, { TabPage } from '../../../components/TabHeader';
import { useSession } from '../../../context/SessionContext';
import { useFocusRefreshKey } from '../../../hooks/useRouteHelpers';
import ClubsScreen from '../../../screens/ClubsScreen';

// M-13 My clubs (WBS-10.2, WBS-11.2, FR-48)
export default function ClubsTab() {
  const { endSession, user } = useSession();
  return (
    <TabPage header={<TabHeader title="Clubs" subtitle="Clubs and teams you are in" />}>
      <ClubsScreen
        onSessionEnded={endSession}
        isAdmin={Boolean(user?.is_admin)}
        onOpenClub={(clubId) => router.push(`/clubs/${clubId}`)}
        onRequestClub={() => router.push('/clubs/request')}
        onOpenMyRequests={() => router.push('/clubs/requests')}
        onDiscover={() => router.navigate('/discover')}
        refreshKey={useFocusRefreshKey()}
        bottomInset={useBottomTabBarHeight()}
      />
    </TabPage>
  );
}
