import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  type ScrollViewInstance,
  type TextInstance,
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
  type ClubVisibility,
  type PickedPhoto,
  type ProfileChanges,
  type UserProfile,
} from '../api/users';
import Avatar from '../components/Avatar';
import InterestsField, { withInterests } from '../components/InterestsField';
import ScreenHeader from '../components/ScreenHeader';
import SelectField from '../components/SelectField';
import { Button, TextField } from '../components/ui';
import { useLeaveGuard } from '../context/LeaveGuard';
import { interestList, studyYearLabel } from '../display';
import { useAnnouncement } from '../hooks/useAnnouncement';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { colors, contentMaxWidth, effects, fontSize, fontWeight, radii, spacing } from '../theme';

type Props = {
  onSaved: (profile: UserProfile) => void | Promise<void>;
  onCancel: () => void;
  onSessionEnded: (message: string) => void;
  // Opens the form scrolled to this section, e.g. "Who can see my clubs" from the Profile tab
  focusSection?: 'visibility';
};

type Errors = Partial<Record<'name' | 'department' | 'interests' | 'photo', string>>;

const SESSION_ENDED = 'Your session has ended. Please log in again.';
const AVATAR_SIZE = 96;

// What other students see on the profile with each setting of the two switches (T-05, FR-80)
const VISIBLE_TO_OTHERS: Record<ClubVisibility, string> = {
  clubs_and_roles: 'Other students see your name, photo, department, year, interests, clubs and roles.',
  clubs_only: 'Other students see your name, photo, department, year, interests and clubs, but not your roles.',
  hidden: 'Other students see your name, photo, department, year and interests, but not your clubs.',
};

// The dropdown works with texts, so "no year" needs a value of its own (0 is the prep year)
const NO_YEAR = 'none';
const YEAR_CHOICES = [
  { value: NO_YEAR, label: 'Not set' },
  ...STUDY_YEARS.map((year) => ({ value: String(year), label: studyYearLabel(year) ?? String(year) })),
];

// Edit your own profile (M-20, UC-04, WBS-5.2, FR-21), matching
// frontend/components/profile/edit-profile-form.tsx: photo upload/removal, name,
// department, year of study, interests as tags, and who can see your clubs (T-05). One card per
// topic, with Save in the header like the app's other forms. Only changed fields are sent.
export default function EditProfileScreen({ onSaved, onCancel, onSessionEnded, focusSection }: Props) {
  const insets = useSafeInsets();
  const reduceMotion = useReducedMotion();
  const mounted = useRef(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [studyYear, setStudyYear] = useState<number | null>(null);
  const [interests, setInterests] = useState<string[]>([]);
  // An interest typed but not added yet; Save includes it
  const [interestDraft, setInterestDraft] = useState('');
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
  useAnnouncement(formError || Object.values(errors).find(Boolean));
  // While saving, the screen cannot be left by a swipe or the back button
  const release = useLeaveGuard(saving, () => {});

  const scrollRef = useRef<ScrollViewInstance>(null);
  const visibilityTitleRef = useRef<TextInstance>(null);
  // Where each section starts in the page, from its onLayout
  const sectionY = useRef<Partial<Record<'about' | 'interests' | 'visibility', number>>>({});
  // focusSection scrolls once per visit; later layout changes (typing, errors) must not move the page
  const scrolledToSection = useRef(false);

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
      setInterests(interestList(me.interests));
      setInterestDraft('');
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

  function scrollToFocusSection() {
    if (focusSection !== 'visibility' || scrolledToSection.current) return;
    if (sectionY.current.visibility === undefined) return;
    scrolledToSection.current = true;
    // A little space above the heading, so it does not touch the header
    const y = Math.max(0, sectionY.current.visibility - spacing.md);
    // A frame later, once the loaded form is drawn: Android runs a scroll sent in the same frame
    // before the new content is in place, and would stop at the end of the loading spinner
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y, animated: !reduceMotion });
      // A screen reader would otherwise start at the top of the form. react-native-web has no
      // such method, hence the ?.
      if (visibilityTitleRef.current) {
        AccessibilityInfo.sendAccessibilityEvent?.(visibilityTitleRef.current, 'focus');
      }
    });
  }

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

  const allInterests = withInterests(interests, interestDraft);

  function validate(): Errors {
    const next: Errors = {};
    if (!name.trim()) next.name = 'Enter your full name';
    else if (name.trim().length > NAME_MAX) next.name = `Use at most ${NAME_MAX} characters`;
    if (department.trim().length > DEPARTMENT_MAX) next.department = `Use at most ${DEPARTMENT_MAX} characters`;
    if (allInterests.join(', ').length > INTERESTS_MAX) next.interests = `Use at most ${INTERESTS_MAX} characters`;
    return next;
  }

  async function handleSubmit() {
    if (!profile) return;
    const next = validate();
    setErrors((current) => ({ ...next, photo: current.photo }));
    setFormError('');
    if (Object.keys(next).length > 0) {
      // Save is in the header, so the field to correct may be out of sight
      const y = sectionY.current[next.name || next.department ? 'about' : 'interests'];
      if (y !== undefined) scrollRef.current?.scrollTo({ y: Math.max(0, y - spacing.md), animated: !reduceMotion });
      return;
    }

    const changes: ProfileChanges = {};
    if (name.trim() !== profile.name) changes.name = name.trim();
    if ((department.trim() || null) !== profile.department) changes.department = department.trim() || null;
    if (studyYear !== profile.study_year) changes.study_year = studyYear;
    const cleanInterests = allInterests.join(', ') || null;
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

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Edit profile"
        onBack={onCancel}
        backIcon="x"
        backLabel="Cancel"
        backDisabled={saving}
        right={
          profile && !loading ? (
            <Button title="Save" variant="sand" loading={saving} onPress={() => void handleSubmit()} />
          ) : null
        }
      />
      {/* Not in the scrolling part: Save is in the header, so its answer must be in sight from anywhere */}
      {formError ? (
        <View style={styles.alertBox}>
          <Text style={styles.alertText} role="alert" accessibilityLiveRegion="polite">
            {formError}
          </Text>
        </View>
      ) : null}

      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          ref={scrollRef}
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
              <View style={styles.card}>
                <View style={styles.photoSection}>
                  <Avatar
                    name={name || profile.name}
                    photoUrl={shownPhoto}
                    size={AVATAR_SIZE}
                    style={styles.avatar}
                  />
                  <View style={styles.photoButtons}>
                    <Button
                      title={shownPhoto ? 'Change photo' : 'Add photo'}
                      variant="soft"
                      icon="camera"
                      disabled={saving}
                      onPress={() => void handlePickPhoto()}
                    />
                    {shownPhoto ? (
                      <Button
                        title="Remove photo"
                        variant="softDanger"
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
                </View>
                <Text
                  style={[styles.helpText, errors.photo ? styles.helpError : null]}
                  role={errors.photo ? 'alert' : undefined}
                >
                  {errors.photo ?? 'JPG, PNG or WebP, up to 10 MB.'}
                </Text>
              </View>

              <View
                style={styles.section}
                onLayout={(event) => {
                  sectionY.current.about = event.nativeEvent.layout.y;
                }}
              >
                <Text style={styles.sectionTitle} accessibilityRole="header">
                  About you
                </Text>
                <View style={[styles.card, styles.fieldsCard]}>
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

                  <SelectField
                    label="Year of study"
                    choices={YEAR_CHOICES}
                    value={studyYear === null ? NO_YEAR : String(studyYear)}
                    onChange={(value) => setStudyYear(value === NO_YEAR ? null : Number(value))}
                  />
                </View>
              </View>

              <View
                style={styles.section}
                onLayout={(event) => {
                  sectionY.current.interests = event.nativeEvent.layout.y;
                }}
              >
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle} accessibilityRole="header">
                    Interests
                  </Text>
                  {interests.length > 0 ? (
                    <Text style={styles.sectionHint} accessibilityLiveRegion="polite">
                      {`${interests.length} ${interests.length === 1 ? 'tag' : 'tags'}`}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.card}>
                  <InterestsField
                    interests={interests}
                    onChange={(value) => {
                      setInterests(value);
                      setErrors((current) => ({ ...current, interests: undefined }));
                    }}
                    draft={interestDraft}
                    onChangeDraft={setInterestDraft}
                    error={errors.interests}
                    disabled={saving}
                  />
                </View>
              </View>

              <View
                style={styles.section}
                onLayout={(event) => {
                  sectionY.current.visibility = event.nativeEvent.layout.y;
                  scrollToFocusSection();
                }}
              >
                <Text ref={visibilityTitleRef} style={styles.sectionTitle} accessibilityRole="header">
                  Who can see my clubs
                </Text>
                <View style={[styles.card, styles.switchesCard]}>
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
                  {/* Follows the switches, also before saving */}
                  <Text style={styles.visibleSummary} accessibilityLiveRegion="polite">
                    {VISIBLE_TO_OTHERS[clubVisibilityFrom(showClubs, showRoles)]}
                  </Text>
                  <Text style={styles.helpText}>
                    Club member lists follow this too, but a club&apos;s Captain is always listed. Captains and Managers still see
                    all their members.
                  </Text>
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
        trackColor={{ false: colors.switchOff, true: colors.primary }}
        thumbColor={colors.surface}
        ios_backgroundColor={colors.switchOff}
        // iOS gives every Switch alignSelf: 'flex-start'; keep it centred with its label
        style={[styles.switchControl, disabled && Platform.OS !== 'ios' && styles.switchDisabled]}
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
    gap: spacing.lg,
  },
  loadingBox: { paddingVertical: spacing.xl * 2, alignItems: 'center', justifyContent: 'center' },
  errorBox: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  loadError: { fontSize: fontSize.subtitle, color: colors.error, textAlign: 'center' },
  card: {
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    padding: 18,
    boxShadow: effects.cardShadow,
  },
  // Each field already leaves 14 px below itself
  fieldsCard: { paddingBottom: spacing.xs },
  switchesCard: { paddingTop: spacing.sm, gap: spacing.xs },
  section: { gap: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  // The headings of the Profile page
  sectionTitle: { fontSize: fontSize.heading, fontWeight: fontWeight.heavy, letterSpacing: -0.4, color: colors.text },
  sectionHint: { fontSize: fontSize.small, fontWeight: fontWeight.semibold, color: colors.muted },
  photoSection: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md, marginBottom: 12 },
  avatar: {
    borderWidth: 4,
    borderColor: colors.surface,
    boxShadow: effects.raisedShadow,
  },
  // Both as wide as the longer one
  photoButtons: { gap: spacing.sm },
  visibleSummary: { fontSize: fontSize.label, lineHeight: 20, color: colors.text },
  helpText: { fontSize: fontSize.small, color: colors.muted },
  helpError: { color: colors.error },
  switchRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  switchRowNested: { paddingLeft: spacing.lg },
  switchLabelTarget: { flex: 1, minHeight: 48, justifyContent: 'center' },
  switchLabel: { fontSize: fontSize.subtitle, fontWeight: fontWeight.semibold, color: colors.text },
  switchLabelDisabled: { color: colors.muted },
  switchControl: { alignSelf: 'center' },
  // iOS dims a disabled switch itself; Android and react-native-web do not once colours are set
  switchDisabled: { opacity: 0.5 },
  alertBox: {
    marginTop: spacing.md,
    marginHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.errorWash,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  alertText: { fontSize: fontSize.label, color: colors.error },
});
