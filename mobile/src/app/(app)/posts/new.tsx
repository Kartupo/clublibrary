import { router, useLocalSearchParams } from 'expo-router';

import { LeaveGuardProvider } from '../../../context/LeaveGuard';
import { useSession } from '../../../context/SessionContext';
import { goBackOr, numericParam } from '../../../hooks/useRouteHelpers';
import PostComposerScreen from '../../../screens/PostComposerScreen';

// M-08 New post (FR-63 to FR-65); ?clubId= chooses the club to post as
export default function NewPostRoute() {
  const params = useLocalSearchParams<{ clubId?: string }>();
  const { endSession } = useSession();
  const clubId = numericParam(params.clubId);

  return (
    <LeaveGuardProvider>
      <PostComposerScreen
        mode="create"
        clubId={Number.isNaN(clubId) ? undefined : clubId}
        // The new post replaces the form so Back returns to where the user came from
        onSaved={(postId) => router.replace(`/posts/${postId}`)}
        onCancel={() => goBackOr('/')}
        onSessionEnded={endSession}
      />
    </LeaveGuardProvider>
  );
}
