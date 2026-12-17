import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  CLUB_CONTACT_MAX,
  CLUB_DESCRIPTION_MAX,
  CLUB_NAME_MAX,
  createClubRequest,
  PROOF_TYPES,
  proofProblem,
  uploadClubProof,
} from '../api/clubs';
import { ApiError } from '../api/client';
import { CLUB_CATEGORY_OPTIONS, type ClubCategory, type ClubKind } from '../api/discover';
import { megabytes, type PickedFile } from '../api/uploads';
import { FeedbackText, ProgressBar } from '../components/Feedback';
import FormSection from '../components/FormSection';
import ScreenHeader from '../components/ScreenHeader';
import SelectField from '../components/SelectField';
import SlideChoice from '../components/SlideChoice';
import { Button, DecorativeIcon, TextField, type FeatherIconName } from '../components/ui';
import { useLeaveGuard } from '../context/LeaveGuard';
import { useAction } from '../hooks/useAction';
import { useAnnouncement } from '../hooks/useAnnouncement';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { pickDocument } from '../pickers';
import { categoryColors, colors, contentMaxWidth, fontSize, fontWeight, radii, spacing } from '../theme';

type Props = {
  onSent: () => void;
  onCancel: () => void;
  onSessionEnded: (message: string) => void;
};

type Errors = Partial<Record<'name' | 'category' | 'description' | 'contact' | 'proof', string>>;

// One club or team is requested, so these are singular, unlike Discover's filter (Clubs / Project teams)
const KIND_CHOICES: { value: ClubKind; label: string; icon: FeatherIconName }[] = [
  { value: 'club', label: 'Club', icon: 'users' },
  { value: 'project_team', label: 'Project Team', icon: 'tool' },
];

// Request a club or project team (M-17, FR-23, FR-24): name, type, category, description and
// a proof (PDF, JPEG or PNG, at most 10 MB). The proof goes privately to media storage; an
// administrator reviews the request and the requester becomes the Captain once approved.
export default function ClubRequestScreen({ onSent, onCancel, onSessionEnded }: Props) {
  const insets = useSafeInsets();
  const action = useAction(onSessionEnded);
  const [kind, setKind] = useState<ClubKind>('club');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ClubCategory | null>(null);
  const [description, setDescription] = useState('');
  const [contact, setContact] = useState('');
  const [proof, setProof] = useState<PickedFile | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [errors, setErrors] = useState<Errors>({});

  const firstError = Object.values(errors).find(Boolean);
  useAnnouncement(firstError);

  async function chooseProof() {
    let picked: Awaited<ReturnType<typeof pickDocument>>;
    try {
      picked = await pickDocument(PROOF_TYPES);
    } catch {
      // The file picker itself failed to open
      setErrors((current) => ({ ...current, proof: 'Could not open your files. Try again.' }));
      return;
    }
    if (!picked) return;
    const problem = proofProblem(picked);
    setErrors((current) => ({ ...current, proof: problem ?? undefined }));
    setProof(problem ? null : picked);
  }

  function validate(): Errors {
    const next: Errors = {};
    if (!name.trim()) next.name = 'Enter the club or team name';
    else if (name.trim().length > CLUB_NAME_MAX) next.name = `At most ${CLUB_NAME_MAX} characters`;
    if (!category) next.category = 'Choose a category';
    if (description.trim().length > CLUB_DESCRIPTION_MAX) next.description = `At most ${CLUB_DESCRIPTION_MAX} characters`;
    if (contact.trim().length > CLUB_CONTACT_MAX) next.contact = `At most ${CLUB_CONTACT_MAX} characters`;
    if (!proof) next.proof = 'Attach a proof: a PDF, JPEG or PNG of at most 10 MB';
    return next;
  }

  // The proof already uploaded for the chosen file: a retry (e.g. after a name clash) sends it
  // again instead of leaving another private copy in storage
  const uploadedProof = useRef<{ file: PickedFile; result: Awaited<ReturnType<typeof uploadClubProof>> } | null>(null);
  const sending = action.busy === 'send';
  const release = useLeaveGuard(sending, () => {});

  async function send() {
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0 || !proof || !category) return;
    setProgress(0);
    const sent = await action.run('send', async () => {
      try {
        const uploaded =
          uploadedProof.current?.file === proof ? uploadedProof.current.result : await uploadClubProof(proof, setProgress);
        uploadedProof.current = { file: proof, result: uploaded };
        return await createClubRequest({
          name: name.trim(),
          kind,
          category,
          description: description.trim() || null,
          contact_info: contact.trim() || null,
          proof: uploaded,
        });
      } catch (err) {
        // FR-24: an approved club already uses the name
        if (err instanceof ApiError && err.status === 409) setErrors((current) => ({ ...current, name: err.message }));
        throw err;
      }
    });
    setProgress(null);
    if (sent) {
      release();
      onSent();
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader title="New club or team" onBack={onCancel} backIcon="x" backLabel="Cancel" backDisabled={sending} />
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.intro}>
            An administrator reviews each request. You become the Captain once it is approved.
          </Text>
          <FormSection title="The club or team" endsWithField>
            <SlideChoice label="Type" choices={KIND_CHOICES} value={kind} onChange={setKind} disabled={sending} />
            <TextField label="Name" value={name} onChangeText={setName} error={errors.name} maxLength={CLUB_NAME_MAX + 20} />
            <SelectField
              label="Category"
              choices={CLUB_CATEGORY_OPTIONS}
              value={category}
              onChange={(value) => {
                setCategory(value);
                setErrors((current) => ({ ...current, category: undefined }));
              }}
              placeholder="Choose a category"
              error={errors.category}
            />
            <TextField
              label="Description"
              value={description}
              onChangeText={setDescription}
              multiline
              textAlignVertical="top"
              style={styles.multiline}
              error={errors.description}
              placeholder="What the club does and who can join"
            />
            <TextField
              label="Contact information (optional)"
              value={contact}
              onChangeText={setContact}
              autoCapitalize="none"
              error={errors.contact}
              placeholder="e.g. club@itu.edu.tr"
            />
          </FormSection>

          <FormSection title="Proof">
            <View style={styles.file}>
              {proof ? (
                <View style={styles.fileCard}>
                  <View style={styles.fileIcon}>
                    <DecorativeIcon name="file-text" color={categoryColors.arts} />
                  </View>
                  <View style={styles.fileText}>
                    <Text style={styles.fileName} numberOfLines={2}>
                      {proof.name}
                    </Text>
                    {proof.size ? <Text style={styles.fileSize}>{megabytes(proof.size)}</Text> : null}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${proof.name}`}
                    disabled={sending}
                    onPress={() => setProof(null)}
                    style={({ pressed }) => [styles.fileRemove, (pressed || sending) && styles.faded]}
                  >
                    <DecorativeIcon name="x" color={colors.muted} />
                  </Pressable>
                </View>
              ) : (
                <Button title="Add proof" variant="accent" icon="paperclip" onPress={() => void chooseProof()} />
              )}
              <Text style={styles.hint}>
                PDF, JPEG or PNG, at most 10 MB: for example an approval document or a letter from your advisor.
              </Text>
              {progress !== null && proof ? <ProgressBar fraction={progress} label={proof.name} /> : null}
              {errors.proof ? (
                <Text style={styles.error} accessibilityLiveRegion="polite">
                  {errors.proof}
                </Text>
              ) : null}
            </View>
          </FormSection>

          <FeedbackText feedback={action.feedback} />
          <Button title="Send request" loading={action.busy === 'send'} onPress={() => void send()} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', padding: spacing.md, gap: spacing.lg },
  intro: { fontSize: fontSize.subtitle, lineHeight: 22, color: colors.muted, marginBottom: -spacing.sm },
  multiline: { minHeight: 120, paddingTop: 12 },
  file: { gap: spacing.sm },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 12,
    paddingRight: 4,
    paddingVertical: 8,
    borderRadius: radii.row,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  fileIcon: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: `${categoryColors.arts}1F`,
  },
  fileText: { flex: 1 },
  fileName: { fontSize: fontSize.subtitle, fontWeight: fontWeight.semibold, color: colors.text },
  fileSize: { fontSize: fontSize.small, color: colors.muted },
  fileRemove: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  faded: { opacity: 0.5 },
  hint: { fontSize: fontSize.caption, color: colors.muted },
  error: { fontSize: fontSize.small, color: colors.error },
});
