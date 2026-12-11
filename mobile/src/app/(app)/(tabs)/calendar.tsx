import { router } from 'expo-router';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';
import { useState } from 'react';

import TabHeader, { HeaderButton, TabPage } from '../../../components/TabHeader';
import { useSession } from '../../../context/SessionContext';
import { useFocusRefreshKey } from '../../../hooks/useRouteHelpers';
import CalendarScreen from '../../../screens/CalendarScreen';

// Declared once, outside the component, so the memoised cards and rows get the same
// handlers on every render and do not redraw for nothing
const openEvent = (eventId: number) => router.push(`/events/${eventId}`);

// M-10 Calendar (FR-60 to FR-62)
export default function CalendarTab() {
  const { endSession, user } = useSession();
  // Counts taps on Today; the screen jumps back to today's month and day on each one
  const [todayRequest, setTodayRequest] = useState(0);
  return (
    <TabPage
      header={
        <TabHeader
          title="Calendar"
          subtitle="Your upcoming events"
          right={
            <HeaderButton title="Today" label="Go to today" onPress={() => setTodayRequest((count) => count + 1)} />
          }
        />
      }
    >
      <CalendarScreen
        onSessionEnded={endSession}
        isAdmin={Boolean(user?.is_admin)}
        onOpenEvent={openEvent}
        onDiscover={() => router.navigate('/discover')}
        refreshKey={useFocusRefreshKey()}
        todayRequest={todayRequest}
        bottomInset={useBottomTabBarHeight()}
      />
    </TabPage>
  );
}
