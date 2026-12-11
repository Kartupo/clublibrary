import { router, useLocalSearchParams } from 'expo-router';

import { useSession } from '../../../../../context/SessionContext';
import { goBackOr, numericParam } from '../../../../../hooks/useRouteHelpers';
import ManageMemberScreen from '../../../../../screens/ManageMemberScreen';

// M-16 Manage roles (FR-37, FR-38, FR-47)
export default function ManageMemberRoute() {
  const params = useLocalSearchParams<{ id?: string; userId?: string }>();
  const { user, endSession } = useSession();
  const clubId = numericParam(params.id);
  const back = () => goBackOr(`/clubs/${params.id ?? ''}?tab=members`);
  return (
    <ManageMemberScreen
      clubId={clubId}
      userId={numericParam(params.userId)}
      viewerId={user?.id ?? 0}
      onBack={back}
      onRemoved={back}
      onOpenProfile={(userId) => router.push(`/users/${userId}`)}
      onSessionEnded={endSession}
    />
  );
}
