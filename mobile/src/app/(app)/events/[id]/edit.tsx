import { useLocalSearchParams } from 'expo-router';

import { LeaveGuardProvider } from '../../../../context/LeaveGuard';
import { useSession } from '../../../../context/SessionContext';
import { goBackOr, numericParam } from '../../../../hooks/useRouteHelpers';
import EventFormScreen from '../../../../screens/EventFormScreen';

// M-12 Edit event (FR-52, FR-53)
export default function EditEventRoute() {
  const params = useLocalSearchParams<{ id?: string }>();
  const { endSession } = useSession();
  const eventId = numericParam(params.id);
  const back = () => goBackOr(`/events/${eventId}`);

  return (
    <LeaveGuardProvider>
      <EventFormScreen key={eventId} mode="edit" eventId={eventId} onSaved={back} onCancel={back} onSessionEnded={endSession} />
    </LeaveGuardProvider>
  );
}
