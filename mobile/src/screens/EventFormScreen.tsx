import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { canManageClub, fetchClub } from '../api/clubs';
import { EVENT_TYPE_OPTIONS, type EventType } from '../api/discover';
import {
  createEvent,
  EVENT_DESCRIPTION_MAX,
  EVENT_LOCATION_MAX,
  EVENT_TITLE_MAX,
  fetchEvent,
  updateEvent,
  type EventInput,
  type EventVisibility,
} from '../api/events';
import { fetchMyClubRole } from '../api/posts';
import SelectField from '../components/SelectField';
import DateField from '../components/DateField';
import { FeedbackText, StateView } from '../components/Feedback';
import FormSection from '../components/FormSection';
import ScreenHeader from '../components/ScreenHeader';
import { Button, TextField, TextLink } from '../components/ui';
import { dayKey, dayKeyOf, formatClock, keyToDate } from '../display';
import { useLeaveGuard } from '../context/LeaveGuard';
import { useAction } from '../hooks/useAction';
import { useAnnouncement } from '../hooks/useAnnouncement';
import { useRemoteData } from '../hooks/useRemoteData';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { colors, contentMaxWidth, fontSize, fontWeight, radii, spacing } from '../theme';

// New event (clubId) or edit (eventId), wireframe M-12
type Props =
  | { mode: 'create'; clubId: number; onSaved: (eventId: number) => void; onCancel: () => void; onSessionEnded: (message: string) => void }
  | { mode: 'edit'; eventId: number; onSaved: (eventId: number) => void; onCancel: () => void; onSessionEnded: (message: string) => void };

type Loaded = { clubName: string; canManage: boolean; event: (EventInput & { id: number }) | null };

type Errors = Partial<Record<'title' | 'type' | 'startDate' | 'startTime' | 'endDate' | 'endTime' | 'location' | 'description', string>>;

const VISIBILITY_CHOICES = [
  { value: 'members', label: 'Members only' },
  { value: 'public', label: 'Everyone' },
] as const;

// 00:00, 00:15, … 23:45
const TIMES = Array.from(
  { length: 24 * 4 },
  (_, quarter) => `${String(Math.floor(quarter / 4)).padStart(2, '0')}:${String((quarter % 4) * 15).padStart(2, '0')}`,
);

// An event saved at another minute, e.g. 18:10, keeps its time as one more answer, also after
// another one was chosen
function timeChoices(saved: string | null | undefined) {
  const own = saved ? formatClock(new Date(saved)) : null;
  const times = own && !TIMES.includes(own) ? [...TIMES, own].sort() : TIMES;
  return times.map((time) => ({ value: time, label: time }));
}

// Where the list of end times opens: about an hour after the start
function hourAfter(time: string) {
  const upToStart = TIMES.filter((each) => each <= time).length;
  return TIMES[Math.min(TIMES.length, upToStart + 4) - 1];
}

// The day key `days` days after `key` (before it when negative)
function shiftDay(key: string, days: number): string {
  const date = keyToDate(key);
  date.setDate(date.getDate() + days);
  return dayKey(date);
}

// Whole days from one day key to another (a daylight-saving day is still one day)
function daysBetween(from: string, to: string): number {
  return Math.round((keyToDate(to).getTime() - keyToDate(from).getTime()) / 86_400_000);
}

// "18:00" + a day key -> the moment in the device's time zone (FR-56), or null
function combine(key: string | null, time: string | null): Date | null {
  if (!key || !time) return null;
  const [hours, minutes] = time.split(':').map(Number);
  const date = keyToDate(key);
  date.setHours(hours, minutes, 0, 0);
  return date;
}

async function load(props: Props): Promise<Loaded> {
  if (props.mode === 'create') {
    const club = await fetchClub(props.clubId);
    return { clubName: club.name, canManage: canManageClub(club.my_role), event: null };
  }
  const event = await fetchEvent(props.eventId);
  const role = await fetchMyClubRole(event.club_id);
  return {
    clubName: event.club.name,
    canManage: role === 'captain' || role === 'manager',
    event: {
      id: event.id,
      title: event.title,
      event_type: event.event_type,
      starts_at: event.starts_at,
      ends_at: event.ends_at,
      location: event.location,
      visibility: event.visibility,
      description: event.description,
    },
  };
}

// Create or edit an event (M-12, FR-51 to FR-53): title, type, start, optional end, place,
// visibility and details. A start in the past or an end before the start is refused here and
// by the server; changing an event to member-only removes the answers of non-members.
export default function EventFormScreen(props: Props) {
  const { onSaved, onCancel, onSessionEnded } = props;
  const insets = useSafeInsets();
  const key = props.mode === 'create' ? `event-new-${props.clubId}` : `event-edit-${props.eventId}`;
  const { state, retry } = useRemoteData<Loaded>(key, () => load(props), onSessionEnded);
  const action = useAction(onSessionEnded);
  const { fontScale } = useWindowDimensions();
  // Wide enough for their text: side by side where both fit, else under each other
  const dateCol = { flexGrow: 3, flexBasis: 140 * fontScale };
  const timeCol = { flexGrow: 2, flexBasis: 108 * fontScale };

  const [title, setTitle] = useState('');
  const [type, setType] = useState<EventType | null>(null);
  const [startDate, setStartDate] = useState<string | null>(null);
  const [startTime, setStartTime] = useState<string | null>(null);
  const [hasEnd, setHasEnd] = useState(false);
  const [endDate, setEndDate] = useState<string | null>(null);
  const [endTime, setEndTime] = useState<string | null>(null);
  const [location, setLocation] = useState('');
  const [visibility, setVisibility] = useState<EventVisibility | null>('members');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [filled, setFilled] = useState(false);

  const loaded = state.status === 'ready' ? state.data : null;
  const original = loaded?.event ?? null;

  useEffect(() => {
    if (!loaded || filled) return;
    if (original) {
      setTitle(original.title);
      setType(original.event_type);
      setStartDate(dayKeyOf(original.starts_at));
      setStartTime(formatClock(new Date(original.starts_at)));
      if (original.ends_at) {
        setHasEnd(true);
        setEndDate(dayKeyOf(original.ends_at));
        setEndTime(formatClock(new Date(original.ends_at)));
      }
      setLocation(original.location);
      setVisibility(original.visibility);
      setDescription(original.description ?? '');
    }
    setFilled(true);
  }, [loaded, original, filled]);

  const firstError = Object.values(errors).find(Boolean);
  useAnnouncement(firstError);

  // Moving the start date moves a chosen end date by as many days, so the event keeps its
  // length (an end left on "same day" already follows the start)
  function changeStartDate(next: string | null) {
    if (startDate && next && endDate) setEndDate(shiftDay(endDate, daysBetween(startDate, next)));
    setStartDate(next);
  }

  function validate(): { errors: Errors; start: Date | null; end: Date | null } {
    const next: Errors = {};
    if (!title.trim()) next.title = 'Enter a title';
    else if (title.trim().length > EVENT_TITLE_MAX) next.title = `At most ${EVENT_TITLE_MAX} characters`;
    if (!type) next.type = 'Choose the type';
    if (!startDate) next.startDate = 'Choose the date';
    if (!startTime) next.startTime = 'Choose the time';
    const start = combine(startDate, startTime);
    if (start && start.getTime() <= Date.now()) next.startTime = 'The start must be in the future';
    let end: Date | null = null;
    if (hasEnd) {
      if (!endTime) next.endTime = 'Choose the time';
      end = combine(endDate ?? startDate, endTime);
      if (start && end && end.getTime() < start.getTime()) next.endTime = 'The end cannot be before the start';
    }
    if (!location.trim()) next.location = 'Enter the place';
    else if (location.trim().length > EVENT_LOCATION_MAX) next.location = `At most ${EVENT_LOCATION_MAX} characters`;
    if (description.trim().length > EVENT_DESCRIPTION_MAX) next.description = `At most ${EVENT_DESCRIPTION_MAX} characters`;
    return { errors: next, start, end };
  }

  // While saving, the screen cannot be left by a swipe or the back button
  const saving = action.busy === 'save';
  const release = useLeaveGuard(saving, () => {});

  async function save() {
    const checked = validate();
    setErrors(checked.errors);
    if (Object.keys(checked.errors).length > 0 || !checked.start || !type || !visibility) return;
    const input: EventInput = {
      title: title.trim(),
      event_type: type,
      starts_at: checked.start.toISOString(),
      ends_at: checked.end ? checked.end.toISOString() : null,
      location: location.trim(),
      visibility,
      description: description.trim() || null,
    };
    const savedId = await action.run('save', async () => {
      if (props.mode === 'create') return (await createEvent(props.clubId, input)).id;
      await updateEvent(props.eventId, input);
      return props.eventId;
    });
    if (savedId !== undefined) {
      release();
      onSaved(savedId);
    }
  }

  const losesAnswers = original?.visibility === 'public' && visibility === 'members';
  const ready = loaded && loaded.canManage;

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={props.mode === 'create' ? 'New event' : 'Edit event'}
        onBack={onCancel}
        backIcon="x"
        backLabel="Cancel"
        backDisabled={saving}
        right={ready ? <Button title="Save" variant="sand" loading={saving} onPress={() => void save()} /> : null}
      />
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
          keyboardShouldPersistTaps="handled"
        >
          <StateView state={state} onRetry={retry} loadingLabel="Loading" missingText="This club or event does not exist." />
          {loaded && !loaded.canManage ? (
            <Text style={styles.error}>Only the Captain and Managers of {loaded.clubName} can manage its events.</Text>
          ) : null}
          {ready ? (
            <>
              <Text style={styles.club}>{loaded.clubName}</Text>
              <FormSection title="The event" endsWithField>
                <TextField label="Title" value={title} onChangeText={setTitle} error={errors.title} />
                <SelectField label="Type" choices={EVENT_TYPE_OPTIONS} value={type} onChange={setType} placeholder="Choose a type" error={errors.type} />
              </FormSection>

              <FormSection title="Time and place" endsWithField>
                <View style={styles.row}>
                  <View style={dateCol}>
                    <DateField label="Date" value={startDate} onChange={changeStartDate} minKey={dayKey(new Date())} error={errors.startDate} />
                  </View>
                  <View style={timeCol}>
                    <SelectField
                      label="Start"
                      choices={timeChoices(original?.starts_at)}
                      value={startTime}
                      onChange={setStartTime}
                      placeholder="Choose"
                      openAt="18:00"
                      rows={6}
                      error={errors.startTime}
                    />
                  </View>
                </View>
                {hasEnd ? (
                  <View style={styles.row}>
                    <View style={dateCol}>
                      <DateField
                        label="End date"
                        value={endDate ?? startDate}
                        onChange={setEndDate}
                        minKey={startDate ?? dayKey(new Date())}
                        error={errors.endDate}
                      />
                    </View>
                    <View style={timeCol}>
                      <SelectField
                        label="End"
                        choices={timeChoices(original?.ends_at)}
                        value={endTime}
                        onChange={setEndTime}
                        placeholder="Choose"
                        openAt={startTime ? hourAfter(startTime) : '20:00'}
                        rows={6}
                        error={errors.endTime}
                      />
                    </View>
                  </View>
                ) : null}
                <View style={styles.link}>
                  <TextLink
                    title={hasEnd ? 'Remove the end time' : 'Add an end time (optional)'}
                    onPress={() => {
                      setHasEnd(!hasEnd);
                      setErrors((current) => ({ ...current, endTime: undefined, endDate: undefined }));
                    }}
                  />
                </View>
                <Text style={styles.hint}>Times are in your phone's time zone. A start time in the past is refused.</Text>
                <TextField label="Place" value={location} onChangeText={setLocation} error={errors.location} placeholder="e.g. EEB building, room 3" />
              </FormSection>

              <FormSection title="Visibility and details" endsWithField>
                <SelectField label="Visible to" choices={VISIBILITY_CHOICES} value={visibility} onChange={setVisibility} />
                {losesAnswers ? (
                  <Text style={styles.warning} accessibilityLiveRegion="polite">
                    Changing to Members only removes the answers of people who are not members.
                  </Text>
                ) : null}
                <TextField
                  label="Details (optional)"
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  textAlignVertical="top"
                  style={styles.multiline}
                  error={errors.description}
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
  // Whose event it is: close to the first card, which it belongs to
  club: { fontSize: fontSize.body, fontWeight: fontWeight.bold, color: colors.muted, marginBottom: -spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm },
  link: { alignItems: 'flex-start', marginTop: -6, marginBottom: spacing.sm },
  multiline: { minHeight: 120, paddingTop: 12 },
  warning: { fontSize: fontSize.label, color: colors.text, backgroundColor: colors.wash, padding: 10, borderRadius: radii.md, overflow: 'hidden', marginBottom: 14 },
  hint: { marginBottom: 14, fontSize: fontSize.caption, color: colors.muted },
  error: { fontSize: fontSize.subtitle, color: colors.error },
});
