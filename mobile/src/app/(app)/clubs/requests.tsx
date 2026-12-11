import { router, useLocalSearchParams } from 'expo-router';

import { useSession } from '../../../context/SessionContext';
import { goBackOr } from '../../../hooks/useRouteHelpers';
import MyRequestsScreen from '../../../screens/MyRequestsScreen';

// M-18 My requests (FR-26)
export default function MyRequestsRoute() {
  const params = useLocalSearchParams<{ sent?: string }>();
  const { endSession } = useSession();
  return (
    <MyRequestsScreen
      justSent={params.sent === '1'}
      onBack={() => goBackOr('/clubs')}
      onSessionEnded={endSession}
      onRequestClub={() => router.push('/clubs/request')}
    />
  );
}
