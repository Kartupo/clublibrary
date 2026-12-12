import { router, useLocalSearchParams } from 'expo-router';

import { LeaveGuardProvider } from '../../../context/LeaveGuard';
import { useSession } from '../../../context/SessionContext';
import EditProfileScreen from '../../../screens/EditProfileScreen';

// UC-04 Edit own profile (FR-21, WBS-5.2). ?section=visibility opens it at "Who can see my clubs" (T-05)
export default function EditProfileRoute() {
  const params = useLocalSearchParams<{ section?: string }>();
  const { updateUser, endSession } = useSession();

  function goBackToProfile() {
    if (router.canGoBack()) router.back();
    else router.replace('/profile');
  }

  return (
    <LeaveGuardProvider>
      <EditProfileScreen
        focusSection={params.section === 'visibility' ? 'visibility' : undefined}
        onSaved={async (saved) => {
          await updateUser({
            id: saved.id,
            email: saved.email,
            name: saved.name,
            verified: saved.verified,
            is_admin: saved.is_admin,
          });
          goBackToProfile();
        }}
        onCancel={goBackToProfile}
        onSessionEnded={endSession}
      />
    </LeaveGuardProvider>
  );
}
