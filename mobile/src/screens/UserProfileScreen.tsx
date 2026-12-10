import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '../api/client';
import { fetchUserProfile, type PublicUser } from '../api/users';
import { ProfileCardSkeleton, ProfileHeaderCard } from '../components/ProfileHeaderCard';
import TabHeader from '../components/TabHeader';
import { Button } from '../components/ui';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { colors, contentMaxWidth, spacing } from '../theme';

type Props = {
  userId: number;
  // Opening your own user id redirects to the Profile tab (FR-22)
  onOwnProfile: () => void;
  onSessionEnded: (message: string) => void;
  onBack?: () => void;
};

type State =
  | { status: 'loading' }
  | { status: 'not_found' }
  | { status: 'error'; message: string }
  | { status: 'ready'; user: PublicUser; refreshError?: string };

const SESSION_ENDED = 'Your session has ended. Please log in again.';
const NOT_FOUND = 'This profile does not exist.';

// Another student's profile (WBS-5.2, FR-22), matching
// frontend/components/profile/user-profile.tsx: read-only public fields only.
export default function UserProfileScreen({ userId, onOwnProfile, onSessionEnded, onBack }: Props) {
  const insets = useSafeInsets();
  const validId = Number.isInteger(userId) && userId > 0;
  const [state, setState] = useState<State>(validId ? { status: 'loading' } : { status: 'not_found' });
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);
  const onOwnProfileRef = useRef(onOwnProfile);
  const latestRequest = useRef(0);

  useEffect(() => {
    onOwnProfileRef.current = onOwnProfile;
  }, [onOwnProfile]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (!Number.isInteger(userId) || userId <= 0) {
      setState({ status: 'not_found' });
      return;
    }
    const requestId = ++latestRequest.current;
    const isCurrent = () => mounted.current && requestId === latestRequest.current;

    try {
      const user = await fetchUserProfile(userId);
      if (!isCurrent()) return;
      if (user.is_own_profile) {
        onOwnProfileRef.current();
        return;
      }
      setState({ status: 'ready', user });
    } catch (err) {
      if (!isCurrent()) return;
      if (err instanceof ApiError && err.status === 401) {
        onSessionEnded(err.message || SESSION_ENDED);
        return;
      }
      if (err instanceof ApiError && err.status === 404) {
        setState({ status: 'not_found' });
        return;
      }
      const message =
        err instanceof ApiError
          ? err.message || 'The server could not answer. Try again.'
          : 'Could not reach the server. Try again.';
      setState((current) =>
        current.status === 'ready' ? { ...current, refreshError: message } : { status: 'error', message },
      );
    }
  }, [userId, onSessionEnded]);

  useEffect(() => {
    setState(validId ? { status: 'loading' } : { status: 'not_found' });
    if (validId) void load();
  }, [load, validId]);

  async function handleRefresh() {
    setRefreshing(true);
    await load();
    if (mounted.current) setRefreshing(false);
  }

  function handleRetry() {
    setState({ status: 'loading' });
    void load();
  }

  return (
    <View style={styles.screen}>
      <TabHeader title="Profile" onBack={onBack} />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
        refreshControl={
          validId ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          ) : undefined
        }
      >
        {state.status === 'loading' ? (
          <ProfileCardSkeleton label="Loading profile" showStats={false} />
        ) : state.status === 'not_found' ? (
          <View style={styles.messageBox}>
            <Text style={styles.notFound} accessibilityLiveRegion="polite">
              {NOT_FOUND}
            </Text>
          </View>
        ) : state.status === 'error' ? (
          <View style={styles.messageBox}>
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {state.message}
            </Text>
            <Button title="Try again" variant="outline" icon="refresh-cw" onPress={handleRetry} />
          </View>
        ) : (
          <>
            {state.refreshError ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {state.refreshError}
              </Text>
            ) : null}
            <ProfileHeaderCard person={state.user} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    padding: spacing.md,
    gap: spacing.md,
  },
  messageBox: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  notFound: { fontSize: 15, color: colors.muted, textAlign: 'center' },
  error: { fontSize: 15, color: colors.error, textAlign: 'center' },
});
