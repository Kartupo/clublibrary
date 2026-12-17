import { router, useLocalSearchParams } from 'expo-router';

import { useSession } from '../../../../context/SessionContext';
import { goBackOr, numericParam, useFocusRefreshKey } from '../../../../hooks/useRouteHelpers';
import EventScreen from '../../../../screens/EventScreen';

// M-11 Event detail & RSVP (FR-54, FR-56 to FR-59)
export default function EventRoute() {
  const params = useLocalSearchParams<{ id?: string }>();
  const { endSession, user } = useSession();
  const eventId = numericParam(params.id);

  return (
    <EventScreen
      key={eventId}
      eventId={eventId}
      onBack={() => goBackOr('/calendar')}
      onSessionEnded={endSession}
      isAdmin={Boolean(user?.is_admin)}
      onOpenClub={(clubId) => router.push(`/clubs/${clubId}`)}
      onOpenUser={(userId) => router.push(`/users/${userId}`)}
      onEdit={() => router.push(`/events/${eventId}/edit`)}
      onDeleted={() => goBackOr('/calendar')}
      refreshKey={useFocusRefreshKey()}
    />
  );
}
