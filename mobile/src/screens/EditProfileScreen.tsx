import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { ApiError } from '../api/client';
import {
  clubVisibilityFrom,
  DEPARTMENT_MAX,
  fetchMyProfile,
  INTERESTS_MAX,
  NAME_MAX,
  STUDY_YEARS,
  updateMyProfile,
  uploadProfilePhoto,
  validatePickedPhoto,
  type PickedPhoto,
  type ProfileChanges,
  type UserProfile,
} from '../api/users';
import Avatar from '../components/Avatar';
import ScreenHeader from '../components/ScreenHeader';
import { Button, TextField } from '../components/ui';
import { useLeaveGuard } from '../context/LeaveGuard';
import { interestList, studyYearLabel } from '../display';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { colors, contentMaxWidth, effects, fontSize, fontWeight, radii, spacing } from '../theme';

type Props = {
  onSaved: (profile: UserProfile) => void | Promise<void>;
  onCancel: () => void;
  onSessionEnded: (message: string) => void;
};

type Errors = Partial<Record<'name' | 'department' | 'interests' | 'photo', string>>;

const SESSION_ENDED = 'Your session has ended. Please log in again.';
const AVATAR_SIZE = 96;

// Edit your own profile (M-20, UC-04, WBS-5.2, FR-21), matching
// frontend/components/profile/edit-profile-form.tsx: photo upload/removal, name,
// department, year of study, comma-separated interests, and who can see your clubs (T-05).
// Only changed fields are sent.
export default function EditProfileScreen({ onSaved, onCancel, onSessionEnded }: Props) {
  const insets = useSafeInsets();
  const mounted = useRef(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [studyYear, setStudyYear] = useState<number | null>(null);
  const [interests, setInterests] = useState('');
  const [newPhoto, setNewPhoto] = useState<PickedPhoto | null>(null);
  // The photo already uploaded for the chosen file, so a retry does not upload it again
  const uploadedPhoto = useRef<{ file: PickedPhoto; result: Awaited<ReturnType<typeof uploadProfilePhoto>> } | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  // Who can see my clubs (T-05): two switches that make one club_visibility value
  const [showClubs, setShowClubs] = useState(true);
  const [showRoles, setShowRoles] = useState(true);

  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  // While saving, the screen cannot be left by a swipe or the back button
  const release = useLeaveGuard(saving, () => {});

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const me = await fetchMyProfile();
      if (!mounted.current) return;
      setProfile(me);
      setName(me.name);
      setDepartment(me.department ?? '');
      setStudyYear(me.study_year);
      setInterests(me.interests ?? '');
      setShowClubs(me.club_visibility !== 'hidden');
      // With clubs hidden the roles switch is off and greyed out; it comes back on with the clubs
      setShowRoles(me.club_visibility !== 'clubs_only');
    } catch (err) {
      if (!mounted.current) return;
      if (err instanceof ApiError && err.status === 401) {
        onSessionEnded(err.message || SESSION_ENDED);
        return;
      }
      setLoadError(
        err instanceof ApiError
          ? err.message || 'The server could not answer. Try again.'
          : 'Could not reach the server. Try again.',
      );
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [onSessionEnded]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handlePickPhoto() {
    // The system photo picker hands over only the photo the user taps, so it needs no
    // photo-library permission (expo-image-picker asks for one on iOS 10 only)
    let result: ImagePicker.ImagePickerResult;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
        // iPhones store photos as HEIC, which the server refuses: ask iOS for a JPEG copy instead
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      });
    } catch {
      setErrors((current) => ({ ...current, photo: 'Could not open your photos. Try again.' }));
      return;
    }
    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    const picked: PickedPhoto = {
      uri: asset.uri,
      mimeType: asset.mimeType,
      fileName: asset.fileName,
      fileSize: asset.fileSize,
      file: asset.file,
    };
    const problem = validatePickedPhoto(picked);
    if (problem) {
      setErrors((current) => ({ ...current, photo: problem }));
      return;
    }

    setErrors((current) => ({ ...current, photo: undefined }));
    setNewPhoto(picked);
    setRemovePhoto(false);
  }

  function validate(): Errors {
    const next: Errors = {};
    if (!name.trim()) next.name = 'Enter your full name';
    else if (name.trim().length > NAME_MAX) next.name = `Use at most ${NAME_MAX} characters`;
    if (department.trim().length > DEPARTMENT_MAX) next.department = `Use at most ${DEPARTMENT_MAX} characters`;
    if (interests.trim().length > INTERESTS_MAX) next.interests = `Use at most ${INTERESTS_MAX} characters`;
    return next;
  }

  async function handleSubmit() {
    if (!profile) return;
    const next = validate();
    setErrors((current) => ({ ...next, photo: current.photo }));
    setFormError('');
    if (Object.keys(next).length > 0) return;

    const changes: ProfileChanges = {};
    if (name.trim() !== profile.name) changes.name = name.trim();
    if ((department.trim() || null) !== profile.department) changes.department = department.trim() || null;
    if (studyYear !== profile.study_year) changes.study_year = studyYear;
    const cleanInterests = interestList(interests).join(', ') || null;
    if (cleanInterests !== profile.interests) changes.interests = cleanInterests;
    if (removePhoto && profile.photo_url) changes.remove_photo = true;
    const clubVisibility = clubVisibilityFrom(showClubs, showRoles);
    if (clubVisibility !== profile.club_visibility) changes.club_visibility = clubVisibility;

    setSaving(true);
    try {
      if (newPhoto) {
        const uploaded =
          uploadedPhoto.current?.file === newPhoto ? uploadedPhoto.current.result : await uploadProfilePhoto(newPhoto);
        uploadedPhoto.current = { file: newPhoto, result: uploaded };
        changes.photo_url = uploaded.url;
        changes.photo_public_id = uploaded.publicId;
      }
      const saved = Object.keys(changes).length > 0 ? await updateMyProfile(changes) : profile;
      release();
      await onSaved(saved);
    } catch (err) {
      if (!mounted.current) return;
      if (err instanceof ApiError && err.status === 401) {
        onSessionEnded(err.message || SESSION_ENDED);
        return;
      }
      setFormError(
        err instanceof ApiError && err.status === 503
          ? 'Photo uploads are not available right now. Save without a new photo, or try again later.'
          : err instanceof ApiError
            ? err.message || 'Could not save your profile. Try again.'
            : 'Could not reach the server. Try again.',
      );
      setSaving(false);
    }
  }

  const shownPhoto = newPhoto ? newPhoto.uri : removePhoto ? null : profile?.photo_url ?? null;
  const previewChips = interestList(interests);
  const yearOptions: { value: number | null; label: string }[] = [
    { value: null, label: 'Not set' },
    ...STUDY_YEARS.map((year) => ({ value: year, label: studyYearLabel(year) ?? String(year) })),
  ];

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Edit profile" onBack={onCancel} backDisabled={saving} />

      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
          keyboardShouldPersistTaps="handled"
        >
          {loading ? (
            <View
              style={styles.loadingBox}
              accessible
              accessibilityLabel="Loading your profile"
              accessibilityState={{ busy: true }}
            >
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : loadError ? (
            <View style={styles.errorBox}>
              <Text style={styles.loadError} accessibilityLiveRegion="polite">
                {loadError}
              </Text>
              <Button title="Try again" variant="outline" icon="refresh-cw" onPress={() => void load()} />
            </View>
          ) : profile ? (
            <>
              <Text style={styles.intro}>
                Other students see your name, photo, department, year and interests.
              </Text>

              <View style={styles.card}>
                <View style={styles.photoSection}>
                  <Avatar
                    name={name || profile.name}
                    photoUrl={shownPhoto}
                    size={AVATAR_SIZE}
                    style={styles.avatar}
                  />
                  <View style={styles.photoControls}>
                    <View style={styles.photoButtons}>
                      <Button
                        title={shownPhoto ? 'Change photo' : 'Add photo'}
                        variant="outline"
                        icon="camera"
                        disabled={saving}
                        onPress={() => void handlePickPhoto()}
                      />
                      {shownPhoto ? (
                        <Button
                          title="Remove photo"
                          variant="outline"
                          icon="trash-2"
                          disabled={saving}
                          onPress={() => {
                            setNewPhoto(null);
                            setRemovePhoto(true);
                            setErrors((current) => ({ ...current, photo: undefined }));
                          }}
                        />
                      ) : null}
                    </View>
                    <Text
                      style={[styles.helpText, errors.photo ? styles.helpError : null]}
                      role={errors.photo ? 'alert' : undefined}
                    >
                      {errors.photo ?? 'JPG, PNG or WebP, up to 10 MB.'}
                    </Text>
                  </View>
                </View>

                <TextField
                  label="Full name"
                  value={name}
                  onChangeText={(value) => {
                    setName(value);
                    setErrors((current) => ({ ...current, name: undefined }));
                  }}
                  error={errors.name}
                  autoCapitalize="words"
                  autoComplete="name"
                  textContentType="name"
                />

                <TextField
                  label="Department"
                  value={department}
                  onChangeText={(value) => {
                    setDepartment(value);
                    setErrors((current) => ({ ...current, department: undefined }));
                  }}
                  error={errors.department}
                  placeholder="e.g. Computer Engineering"
                />

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Year of study</Text>
                  <View
                    style={styles.yearGrid}
                    accessibilityRole="radiogroup"
                    accessibilityLabel="Year of study"
                  >
                    {yearOptions.map((option) => {
                      const selected = studyYear === option.value;
                      return (
                        <Pressable
                          key={option.label}
                          accessibilityRole="radio"
                          accessibilityLabel={option.label}
                          // checked is what screen readers announce for a radio button
                          accessibilityState={{ selected, checked: selected }}
                          onPress={() => setStudyYear(option.value)}
                          style={({ pressed }) => [
                            styles.yearChip,
                            selected && styles.yearChipSelected,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text style={[styles.yearChipText, selected && styles.yearChipTextSelected]}>
                            {option.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View>
                  <TextField
                    label="Interests"
                    labelAside={
                      <Text style={[styles.counter, interests.length > INTERESTS_MAX && styles.counterOver]}>
                        {interests.length}/{INTERESTS_MAX}
                      </Text>
                    }
                    value={interests}
                    onChangeText={(value) => {
                      setInterests(value);
                      setErrors((current) => ({ ...current, interests: undefined }));
                    }}
                    error={errors.interests}
                    placeholder="e.g. Robotics, Photography, Volleyball"
                  />
                  {!errors.interests ? <Text style={styles.interestsHelp}>Separate them with commas.</Text> : null}

                  {previewChips.length > 0 ? (
                    <View
                      style={styles.previewChips}
                      accessible
                      accessibilityLabel={`Interests preview: ${previewChips.join(', ')}`}
                    >
                      {previewChips.map((item, index) => (
                        <Text key={`${index}-${item}`} style={styles.previewChip}>
                          {item}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </View>

                <View style={styles.visibilitySection}>
                  <Text style={styles.sectionTitle} accessibilityRole="header">
                    Who can see my clubs
                  </Text>
                  <SwitchRow
                    label="Show my clubs on my profile"
                    value={showClubs}
                    onValueChange={setShowClubs}
                    disabled={saving}
                  />
                  {/* Roles can only be shown with the clubs, so this one is off and greyed out without them */}
                  <SwitchRow
                    label="Show my role in each club"
                    value={showClubs && showRoles}
                    onValueChange={setShowRoles}
                    disabled={saving || !showClubs}
                    nested
                  />
                  <Text style={styles.helpText}>This only affects your profile. Club pages still list their members.</Text>
                </View>

                {formError ? (
                  <View style={styles.alertBox}>
                    <Text style={styles.alertText} role="alert" accessibilityLiveRegion="polite">
                      {formError}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.actions}>
                  <Button title="Cancel" variant="outline" onPress={onCancel} disabled={saving} />
                  <Button title="Save changes" onPress={() => void handleSubmit()} loading={saving} />
                </View>
              </View>
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

type SwitchRowProps = {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  // Indented under the switch it depends on
  nested?: boolean;
};

// A switch with its text in a row at least 48 px tall (NFR-13). Screen readers get only the
// switch, named after the text; tapping the text flips the switch too.
function SwitchRow({ label, value, onValueChange, disabled = false, nested = false }: SwitchRowProps) {
  return (
    <View style={[styles.switchRow, nested && styles.switchRowNested]}>
      {/* Not a Tab stop on the web either: screen readers and keyboards use the switch itself */}
      <Pressable
        onPress={() => onValueChange(!value)}
        disabled={disabled}
        aria-hidden
        focusable={false}
        style={styles.switchLabelTarget}
      >
        <Text style={[styles.switchLabel, disabled && styles.switchLabelDisabled]}>{label}</Text>
      </Pressable>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: colors.hairline, true: colors.primary }}
        thumbColor={colors.surface}
        ios_backgroundColor={colors.hairline}
        // iOS gives every Switch alignSelf: 'flex-start'; keep it centred with its label
        style={[styles.switchControl, disabled && IS_WEB && styles.switchDisabledWeb]}
        {...WEB_SWITCH_PROPS}
      />
    </View>
  );
}

const IS_WEB = Platform.OS === 'web';
// react-native-web colours the "on" thumb with activeThumbColor (teal by default), which
// React Native's types do not list
const WEB_SWITCH_PROPS = IS_WEB ? ({ activeThumbColor: colors.surface } as object) : {};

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
  loadingBox: { paddingVertical: spacing.xl * 2, alignItems: 'center', justifyContent: 'center' },
  errorBox: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  loadError: { fontSize: fontSize.subtitle, color: colors.error, textAlign: 'center' },
  intro: { fontSize: fontSize.subtitle, color: colors.muted, lineHeight: 21 },
  card: {
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    padding: 20,
    gap: spacing.sm,
    boxShadow: effects.cardShadow,
  },
  photoSection: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  avatar: {
    borderWidth: 4,
    borderColor: colors.surface,
    boxShadow: effects.raisedShadow,
  },
  photoControls: { flex: 1, minWidth: 180, gap: spacing.sm },
  photoButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  helpText: { fontSize: fontSize.small, color: colors.muted },
  helpError: { color: colors.error },
  fieldGroup: { marginBottom: 14, gap: 8 },
  fieldLabel: { fontSize: fontSize.label, fontWeight: fontWeight.medium, color: colors.text },
  yearGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  yearChip: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearChipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  yearChipText: { fontSize: fontSize.small, fontWeight: fontWeight.semibold, color: colors.text },
  yearChipTextSelected: { color: colors.onPrimary },
  counter: { fontSize: fontSize.small, color: colors.muted },
  counterOver: { color: colors.error, fontWeight: fontWeight.semibold },
  interestsHelp: { marginTop: -8, fontSize: fontSize.small, color: colors.muted },
  previewChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 10 },
  previewChip: {
    paddingHorizontal: 12,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: fontSize.small,
    lineHeight: 20,
    fontWeight: fontWeight.semibold,
  },
  visibilitySection: {
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    gap: spacing.xs,
  },
  sectionTitle: { fontSize: fontSize.lead, fontWeight: fontWeight.bold, color: colors.text },
  switchRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  switchRowNested: { paddingLeft: spacing.lg },
  switchLabelTarget: { flex: 1, minHeight: 48, justifyContent: 'center' },
  switchLabel: { fontSize: fontSize.subtitle, fontWeight: fontWeight.semibold, color: colors.text },
  switchLabelDisabled: { color: colors.muted },
  switchControl: { alignSelf: 'center' },
  // iOS and Android dim a disabled switch themselves; react-native-web does not once colours are set
  switchDisabledWeb: { opacity: 0.5 },
  alertBox: {
    marginTop: spacing.xs,
    borderRadius: radii.md,
    backgroundColor: colors.errorWash,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  alertText: { fontSize: fontSize.label, color: colors.error },
  actions: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 12,
  },
  pressed: { opacity: 0.75 },
});
