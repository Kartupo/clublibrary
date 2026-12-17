import { router } from 'expo-router';

import { LeaveGuardProvider } from '../../../context/LeaveGuard';
import { useSession } from '../../../context/SessionContext';
import { goBackOr } from '../../../hooks/useRouteHelpers';
import ClubRequestScreen from '../../../screens/ClubRequestScreen';

// M-17 Request a club or team (FR-23, FR-24)
export default function ClubRequestRoute() {
  const { endSession } = useSession();
  return (
    <LeaveGuardProvider>
      <ClubRequestScreen
        // Replace, so Back from the request list does not return to the sent form
        onSent={() => router.replace('/clubs/requests?sent=1')}
        onCancel={() => goBackOr('/clubs')}
        onSessionEnded={endSession}
      />
    </LeaveGuardProvider>
  );
}
