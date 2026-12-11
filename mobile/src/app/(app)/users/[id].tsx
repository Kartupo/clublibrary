import { router, useLocalSearchParams } from 'expo-router';

import { useSession } from '../../../context/SessionContext';
import UserProfileScreen from '../../../screens/UserProfileScreen';

// Public profile of another student (FR-22, WBS-5.2)
export default function UserProfileRoute() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const { endSession } = useSession();

  const raw = Array.isArray(id) ? id[0] : id;
  const userId = raw && /^\d+$/.test(raw) ? Number(raw) : NaN;

  return (
    <UserProfileScreen
      userId={userId}
      onOwnProfile={() => router.replace('/profile')}
      onSessionEnded={endSession}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      onOpenClub={(clubId) => router.push(`/clubs/${clubId}`)}
    />
  );
}
