import { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  CLUB_CONTACT_MAX,
  CLUB_DESCRIPTION_MAX,
  canManageClub,
  fetchClub,
  logoProblem,
  updateClub,
  uploadClubLogo,
  type ClubChanges,
  type ClubDetail,
} from '../api/clubs';
import type { PickedFile } from '../api/uploads';
import { ClubBadge } from '../components/ClubBadge';
import { FeedbackText, StateView } from '../components/Feedback';
import FormSection from '../components/FormSection';
import ScreenHeader from '../components/ScreenHeader';
import { Button, TextField, TextLink } from '../components/ui';
import { useLeaveGuard } from '../context/LeaveGuard';
import { useAction } from '../hooks/useAction';
import { useRemoteData } from '../hooks/useRemoteData';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { pickImage } from '../pickers';
import { colors, contentMaxWidth, fontSize, fontWeight, radii, spacing } from '../theme';

type Props = {
  clubId: number;
  onSaved: () => void;
  onCancel: () => void;
  onSessionEnded: (message: string) => void;
};

// Edit club (FR-42): the Captain and Managers change the description, contact information
// and logo (JPEG, PNG or WebP, at most 10 MB). Only changed fields are sent; a replaced
// logo is deleted from media storage by the server.
export default function EditClubScreen({ clubId, onSaved, onCancel, onSessionEnded }: Props) {
  const insets = useSafeInsets();
  const { state, retry } = useRemoteData<ClubDetail>(`club-edit-${clubId}`, () => fetchClub(clubId), onSessionEnded);
  const action = useAction(onSessionEnded);
  const [description, setDescription] = useState('');
  const [contact, setContact] = useState('');
  const [logo, setLogo] = useState<PickedFile | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [logoError, setLogoError] = useState('');
  const [filled, setFilled] = useState(false);

  const club = state.status === 'ready' ? state.data : null;

  useEffect(() => {
    if (club && !filled) {
      setDescription(club.description ?? '');
      setContact(club.contact_info ?? '');
      setFilled(true);
    }
  }, [club, filled]);

  async function chooseLogo() {
    let picked: Awaited<ReturnType<typeof pickImage>>;
    try {
      picked = await pickImage();
    } catch {
      // The picker itself failed to open (e.g. the photo library is unavailable)
      setLogoError('Could not open your photos. Try again.');
      return;
    }
    if (!picked) return;
    const problem = logoProblem(picked);
    setLogoError(problem ?? '');
    if (!problem) {
      setLogo(picked);
      setRemoveLogo(false);
    }
  }

  const descriptionError = description.trim().length > CLUB_DESCRIPTION_MAX ? `At most ${CLUB_DESCRIPTION_MAX} characters.` : '';
  const contactError = contact.trim().length > CLUB_CONTACT_MAX ? `At most ${CLUB_CONTACT_MAX} characters.` : '';

  // The logo already uploaded for the chosen file, so a retry does not upload it again
  const uploadedLogo = useRef<{ file: PickedFile; result: Awaited<ReturnType<typeof uploadClubLogo>> } | null>(null);
  const saving = action.busy === 'save';
  const release = useLeaveGuard(saving, () => {});

  async function save() {
    if (!club || !canManageClub(club.my_role) || descriptionError || contactError) return;
    const changes: ClubChanges = {};
    if (description.trim() !== (club.description ?? '')) changes.description = description.trim() || null;
    if (contact.trim() !== (club.contact_info ?? '')) changes.contact_info = contact.trim() || null;
    const done = await action.run('save', async () => {
      if (logo) {
        const uploaded = uploadedLogo.current?.file === logo ? uploadedLogo.current.result : await uploadClubLogo(logo);
        uploadedLogo.current = { file: logo, result: uploaded };
        changes.logo_url = uploaded.url;
        changes.logo_public_id = uploaded.publicId;
      } else if (removeLogo) {
        changes.remove_logo = true;
      }
      if (Object.keys(changes).length > 0) await updateClub(club.id, changes);
      return true;
    });
    if (done) {
      release();
      onSaved();
    }
  }

  const shownLogo = logo ? logo.uri : removeLogo ? null : (club?.logo_url ?? null);

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Edit club"
        onBack={onCancel}
        backIcon="x"
        backLabel="Cancel"
        backDisabled={saving}
        // Only the Captain and Managers can save (FR-42); others see why under the header
        right={club && canManageClub(club.my_role) ? <Button title="Save" variant="sand" loading={saving} disabled={Boolean(descriptionError || contactError)} onPress={save} /> : null}
      />
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
          keyboardShouldPersistTaps="handled"
        >
          <StateView state={state} onRetry={retry} loadingLabel="Loading the club" missingText="This club does not exist." />
          {club && !canManageClub(club.my_role) ? (
            <Text style={styles.error}>Only the Captain and Managers can edit this club.</Text>
          ) : null}
          {club && canManageClub(club.my_role) ? (
            <>
              <FormSection>
                <Text style={styles.name}>{club.name}</Text>
                <View style={styles.logoRow}>
                  {shownLogo ? (
                    <Image source={{ uri: shownLogo }} style={styles.logo} accessibilityLabel="Club logo" />
                  ) : (
                    <ClubBadge club={{ ...club, logo_url: null }} size={88} />
                  )}
                  <View style={styles.logoActions}>
                    <TextLink title={shownLogo ? 'Change logo' : 'Choose a logo'} onPress={() => void chooseLogo()} />
                    {shownLogo ? (
                      <TextLink
                        title="Remove logo"
                        onPress={() => {
                          setLogo(null);
                          setRemoveLogo(Boolean(club.logo_url));
                        }}
                      />
                    ) : null}
                    <Text style={styles.hint}>JPEG, PNG or WebP, at most 10 MB</Text>
                  </View>
                </View>
                {logoError ? (
                  <Text style={[styles.error, styles.logoError]} accessibilityLiveRegion="polite">
                    {logoError}
                  </Text>
                ) : null}
              </FormSection>

              <FormSection title="About the club" endsWithField>
                <TextField
                  label="Description"
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  textAlignVertical="top"
                  style={styles.multiline}
                  error={descriptionError}
                  max={CLUB_DESCRIPTION_MAX}
                />
                <TextField
                  label="Contact information"
                  value={contact}
                  onChangeText={setContact}
                  placeholder="e.g. club@itu.edu.tr"
                  autoCapitalize="none"
                  error={contactError}
                />
              </FormSection>
              <FeedbackText feedback={action.feedback} />
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', padding: spacing.md, gap: spacing.lg },
  name: { fontSize: fontSize.heading, fontWeight: fontWeight.heavy, color: colors.text },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: 12 },
  logo: { width: 88, height: 88, borderRadius: radii.large, backgroundColor: colors.wash },
  logoActions: { flex: 1, alignItems: 'flex-start' },
  hint: { fontSize: fontSize.caption, color: colors.muted },
  multiline: { minHeight: 140, paddingTop: 12 },
  error: { fontSize: fontSize.label, color: colors.error },
  logoError: { marginTop: spacing.sm },
});
