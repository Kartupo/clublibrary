import { useLocalSearchParams } from 'expo-router';

import { LeaveGuardProvider } from '../../../../context/LeaveGuard';
import { useSession } from '../../../../context/SessionContext';
import { goBackOr, numericParam } from '../../../../hooks/useRouteHelpers';
import PostComposerScreen from '../../../../screens/PostComposerScreen';

// M-08 Edit post (FR-66)
export default function EditPostRoute() {
  const params = useLocalSearchParams<{ id?: string }>();
  const { endSession } = useSession();
  const postId = numericParam(params.id);
  const back = () => goBackOr(`/posts/${postId}`);

  return (
    <LeaveGuardProvider>
      <PostComposerScreen key={postId} mode="edit" postId={postId} onSaved={back} onCancel={back} onSessionEnded={endSession} />
    </LeaveGuardProvider>
  );
}
