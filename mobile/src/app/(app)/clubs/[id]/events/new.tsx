import { router, useLocalSearchParams } from 'expo-router';

import { LeaveGuardProvider } from '../../../../../context/LeaveGuard';
import { useSession } from '../../../../../context/SessionContext';
import { goBackOr, numericParam } from '../../../../../hooks/useRouteHelpers';
import EventFormScreen from '../../../../../screens/EventFormScreen';

// M-12 New event (FR-51, FR-52)
export default function NewEventRoute() {
  const params = useLocalSearchParams<{ id?: string }>();
  const { endSession } = useSession();
  const clubId = numericParam(params.id);

  return (
    <LeaveGuardProvider>
      <EventFormScreen
        key={clubId}
        mode="create"
        clubId={clubId}
        // The new event replaces the form so Back returns to the club
        onSaved={(eventId) => router.replace(`/events/${eventId}`)}
        onCancel={() => goBackOr(`/clubs/${clubId}`)}
        onSessionEnded={endSession}
      />
    </LeaveGuardProvider>
  );
}
