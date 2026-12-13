import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  canRemoveMember,
  fetchClub,
  handOverCaptain,
  removeMember,
  setMemberRole,
  type ClubDetail,
} from '../api/clubs';
import Avatar from '../components/Avatar';
import { RoleBadge } from '../components/Badges';
import ConfirmDialog from '../components/ConfirmDialog';
import { FeedbackText, StateView } from '../components/Feedback';
import ScreenHeader from '../components/ScreenHeader';
import { Button } from '../components/ui';
import { ROLE } from '../display';
import { useAction } from '../hooks/useAction';
import { useRemoteData } from '../hooks/useRemoteData';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { colors, contentMaxWidth, fontSize, fontWeight, spacing } from '../theme';

type Props = {
  clubId: number;
  userId: number;
  viewerId: number;
  onBack: () => void;
  // The member is no longer in the club: go back to the member list
  onRemoved: () => void;
  onOpenProfile: (userId: number) => void;
  onSessionEnded: (message: string) => void;
};

type Pending = 'remove' | 'handover' | null;

// Manage a member (M-16): the Captain makes a Member a Manager or a Manager a Member again
// (FR-37), hands over the Captain role (FR-38), and removes members; a Manager can only
// remove Members (FR-47). Only the actions the viewer's current role allows are shown (FR-40).
export default function ManageMemberScreen({ clubId, userId, viewerId, onBack, onRemoved, onOpenProfile, onSessionEnded }: Props) {
  const insets = useSafeInsets();
  const { state, retry, reload } = useRemoteData<ClubDetail>(`club-member-${clubId}-${userId}`, () => fetchClub(clubId), onSessionEnded);
  const action = useAction(onSessionEnded);
  const [confirm, setConfirm] = useState<Pending>(null);

  const club = state.status === 'ready' ? state.data : null;
  const member = club?.members.find((item) => item.user_id === userId) ?? null;
  const viewerRole = club?.my_role ?? 'student';

  async function changeRole(role: 'manager' | 'member') {
    if (!club || !member) return;
    const done = await action.run(
      'role',
      async () => {
        await setMemberRole(club.id, member.user_id, role);
        return true;
      },
      role === 'manager' ? `${member.name} is now a Manager.` : `${member.name} is a Member again.`,
    );
    if (done) await reload();
  }

  async function handOver() {
    if (!club || !member) return;
    const done = await action.run(
      'handover',
      async () => {
        await handOverCaptain(club.id, member.user_id);
        return true;
      },
      `${member.name} is now the Captain. You are a Member.`,
    );
    setConfirm(null);
    if (done) await reload();
  }

  async function remove() {
    if (!club || !member) return;
    const done = await action.run('remove', async () => {
      await removeMember(club.id, member.user_id);
      return true;
    });
    setConfirm(null);
    if (done) onRemoved();
  }

  const isSelf = userId === viewerId;
  const captain = viewerRole === 'captain';
  const canRemove = member && !isSelf ? canRemoveMember(viewerRole, member.role) : false;
  const showRoleActions = captain && member && !isSelf && member.role !== 'captain';

  return (
    <View style={styles.screen}>
      <ScreenHeader title={member ? `Manage ${member.name}` : 'Manage member'} onBack={onBack} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}>
        <StateView state={state} onRetry={retry} loadingLabel="Loading the member" missingText="This club does not exist." />
        {club && !member ? <Text style={styles.muted}>This person is no longer a member of {club.name}.</Text> : null}
        {club && member ? (
          <>
            <View style={styles.about}>
              <View style={styles.person}>
                <Avatar name={member.name} photoUrl={member.photo_url} size={64} />
                <View style={styles.personText}>
                  <Text style={styles.name}>{member.name}</Text>
                  <View style={styles.roleRow}>
                    <Text style={styles.muted}>Current role</Text>
                    {member.role ? <RoleBadge role={member.role} /> : null}
                  </View>
                </View>
              </View>

              <Button title="View profile" icon="user" variant="outline" onPress={() => onOpenProfile(member.user_id)} />
            </View>

            <FeedbackText feedback={action.feedback} />

            {showRoleActions ? (
              <View style={styles.group}>
                {member.role === 'member' ? (
                  <Button title="Make Manager" icon="shield" variant="outline" loading={action.busy === 'role'} onPress={() => void changeRole('manager')} />
                ) : (
                  <Button title="Return to Member" icon="user" variant="outline" loading={action.busy === 'role'} onPress={() => void changeRole('member')} />
                )}
                <Text style={styles.muted}>
                  {member.role === 'member'
                    ? 'Managers can post, create events, edit the club and decide join requests.'
                    : `${ROLE.manager.label}s go back to the rights of a Member.`}
                </Text>
              </View>
            ) : null}

            {showRoleActions ? (
              <View style={styles.group}>
                <Button title="Hand over Captain role" icon="award" variant="outline" onPress={() => setConfirm('handover')} />
                <Text style={styles.muted}>You will become a Member.</Text>
              </View>
            ) : null}

            {canRemove ? (
              <View style={[styles.group, styles.danger]}>
                <Button title="Remove from club" icon="user-x" variant="danger" onPress={() => setConfirm('remove')} />
              </View>
            ) : null}

            {!showRoleActions && !canRemove ? (
              <Text style={styles.muted}>
                {isSelf ? 'This is you.' : 'Your role in this club cannot change this member.'}
              </Text>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      <ConfirmDialog
        visible={confirm === 'handover'}
        title={member ? `Make ${member.name} the Captain?` : 'Hand over the Captain role?'}
        message="You will become a Member and lose the Captain's rights, such as managing roles."
        confirmLabel="Hand over"
        destructive
        busy={action.busy === 'handover'}
        onConfirm={() => void handOver()}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        visible={confirm === 'remove'}
        title={member && club ? `Remove ${member.name} from ${club.name}?` : 'Remove this member?'}
        message="Their answers to the club's upcoming member-only events will be removed too."
        confirmLabel="Remove"
        destructive
        busy={action.busy === 'remove'}
        onConfirm={() => void remove()}
        onCancel={() => setConfirm(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', padding: spacing.md, gap: spacing.lg },
  about: { gap: spacing.md },
  person: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  personText: { flex: 1, alignItems: 'flex-start', gap: 4 },
  name: { fontSize: fontSize.heading, fontWeight: fontWeight.heavy, color: colors.text },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  muted: { fontSize: fontSize.label, color: colors.muted },
  group: { gap: spacing.xs },
  danger: { paddingTop: spacing.lg, borderTopWidth: 1, borderTopColor: colors.hairline },
});
