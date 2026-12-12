import { router, useFocusEffect } from 'expo-router';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';
import { useCallback, useRef, useState } from 'react';

import TabHeader, { HeaderButton, TabPage } from '../../../components/TabHeader';
import { useSession } from '../../../context/SessionContext';
import ProfileScreen from '../../../screens/ProfileScreen';

// M-19 Profile (own)
export default function ProfileTab() {
  const { signOut, endSession, updateUser } = useSession();
  const [refreshKey, setRefreshKey] = useState(0);
  const sawFirstFocus = useRef(false);

  // Reloads when returning from /profile/edit without double-fetching on first mount
  useFocusEffect(
    useCallback(() => {
      if (!sawFirstFocus.current) {
        sawFirstFocus.current = true;
        return;
      }
      setRefreshKey((current) => current + 1);
    }, []),
  );

  return (
    <TabPage
      header={
        <TabHeader
          title="Profile"
          // The tab's main action, filled like Home's New post
          right={<HeaderButton label="Edit profile" icon="edit-2" onPress={() => router.push('/profile/edit')} />}
        />
      }
    >
      <ProfileScreen
        onLogout={signOut}
        onSessionEnded={endSession}
        onEditClubVisibility={() => router.push({ pathname: '/profile/edit', params: { section: 'visibility' } })}
        onOpenClub={(clubId) => router.push(`/clubs/${clubId}`)}
        onExploreClubs={() => router.navigate('/discover')}
        onProfileLoaded={(profile) => {
          void updateUser({
            id: profile.id,
            email: profile.email,
            name: profile.name,
            verified: profile.verified,
            is_admin: profile.is_admin,
          });
        }}
        refreshKey={refreshKey}
        bottomInset={useBottomTabBarHeight()}
      />
    </TabPage>
  );
}
