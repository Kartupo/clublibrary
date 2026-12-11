import { useLocalSearchParams } from 'expo-router';

import { LeaveGuardProvider } from '../../../../context/LeaveGuard';
import { useSession } from '../../../../context/SessionContext';
import { goBackOr, numericParam } from '../../../../hooks/useRouteHelpers';
import EditClubScreen from '../../../../screens/EditClubScreen';

// Edit club (FR-42)
export default function EditClubRoute() {
  const params = useLocalSearchParams<{ id?: string }>();
  const { endSession } = useSession();
  const clubId = numericParam(params.id);
  const back = () => goBackOr(`/clubs/${params.id ?? ''}`);
  return (
    <LeaveGuardProvider>
      <EditClubScreen clubId={clubId} onSaved={back} onCancel={back} onSessionEnded={endSession} />
    </LeaveGuardProvider>
  );
}
