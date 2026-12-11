import { useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '../api/client';
import type { RsvpResponse } from '../api/discover';
import { deleteEvent, fetchEvent, hasStarted, setRsvp, type Attendee, type EventDetail } from '../api/events';
import { fetchMyClubRole } from '../api/posts';
import Avatar from '../components/Avatar';
import { Badge } from '../components/Badges';
import { ClubBadge } from '../components/ClubBadge';
import ConfirmDialog from '../components/ConfirmDialog';
import { cardShadowStyle, FeedbackText, StateView } from '../components/Feedback';
import { FadeIn } from '../components/Motion';
import { EventPageSkeleton } from '../components/Skeleton';
import ScreenHeader from '../components/ScreenHeader';
import { Button, DecorativeIcon } from '../components/ui';
import { EVENT_TYPE, formatEventSchedule, studyYearLabel } from '../display';
import { useAction } from '../hooks/useAction';
import { useRemoteData } from '../hooks/useRemoteData';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { colors, contentMaxWidth, fontSize, fontWeight, radii, spacing } from '../theme';

type Props = {
  eventId: number;
  onBack: () => void;
  onSessionEnded: (message: string) => void;
  onOpenClub: (clubId: number) => void;
  onOpenUser: (userId: number) => void;
  onEdit: () => void;
  onDeleted: () => void;
  // From the session: a Platform Administrator cannot answer (FR-40), also when the role check fails
  isAdmin?: boolean;
  refreshKey?: number;
};

type EventPage = { event: EventDetail; role: string };

async function loadEvent(eventId: number): Promise<EventPage> {
  const event = await fetchEvent(eventId);
  let role = 'student';
  try {
    role = await fetchMyClubRole(event.club_id);
  } catch (err) {
    // Without the role the page still shows; only the Edit and Delete buttons need it
    if (err instanceof ApiError && err.status === 401) throw err;
  }
  return { event, role };
}

// An event's page (M-11, FR-54): club, title, type, time, place, visibility and details;
// going / not going until it starts (FR-57) with both counts and lists (FR-59); the Captain
// and Managers edit or delete it (FR-53). A member-only event is refused to non-members.
export default function EventScreen({
  eventId,
  onBack,
  onSessionEnded,
  onOpenClub,
  onOpenUser,
  onEdit,
  onDeleted,
  isAdmin = false,
  refreshKey = 0,
}: Props) {
  const insets = useSafeInsets();
  const { state, refreshing, refresh, retry, update, reload } = useRemoteData<EventPage>(
    `event-${eventId}`,
    () => loadEvent(eventId),
    onSessionEnded,
  );
  const action = useAction(onSessionEnded);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [openList, setOpenList] = useState<RsvpResponse | null>(null);
  const firstKey = useRef(refreshKey);

  useEffect(() => {
    if (refreshKey === firstKey.current) return;
    firstKey.current = refreshKey;
    void reload();
  }, [refreshKey, reload]);

  const page = state.status === 'ready' ? state.data : null;
  const event = page?.event ?? null;
  const manager = page?.role === 'captain' || page?.role === 'manager';
  const started = event ? hasStarted(event) : false;
  const canAnswer = page ? !isAdmin && page.role !== 'admin' : false;

  async function answer(response: RsvpResponse) {
    if (!event || event.my_rsvp === response) return;
    const counts = await action.run(
      `rsvp-${response}`,
      () => setRsvp(event.id, response),
      response === 'going' ? 'You are going. The event is highlighted in your calendar.' : 'You answered not going.',
    );
    if (!counts) return;
    update((data) => ({ ...data, event: { ...data.event, my_rsvp: response, rsvp_counts: counts } }));
    // The lists change too
    void reload();
  }

  async function remove() {
    if (!event) return;
    const done = await action.run('delete', async () => {
      await deleteEvent(event.id);
      return true;
    });
    setConfirmDelete(false);
    if (done) onDeleted();
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Event" onBack={onBack} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />
        }
      >
        <StateView state={state} onRetry={retry} loadingLabel="Loading the event" missingText="This event does not exist or was deleted." skeleton={<EventPageSkeleton />} />
        {state.status === 'ready' && state.refreshError ? <Text style={styles.error}>{state.refreshError}</Text> : null}

        {event ? (
          <FadeIn style={styles.fadeGroup}>
            <View style={[styles.card, cardShadowStyle]}>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`Organised by ${event.club.name}`}
                onPress={() => onOpenClub(event.club.id)}
                style={({ pressed }) => [styles.club, pressed && styles.pressed]}
              >
                <ClubBadge club={event.club} size={36} />
                <Text style={styles.clubName} numberOfLines={1}>
                  {event.club.name}
                </Text>
              </Pressable>
              <Text style={styles.title} accessibilityRole="header">
                {event.title}
              </Text>
              <View style={styles.badges}>
                <Badge label={EVENT_TYPE[event.event_type] ?? event.event_type} />
                <Badge label={event.visibility === 'members' ? 'Members only' : 'Public'} />
              </View>
              <View style={styles.line}>
                <DecorativeIcon name="clock" color={colors.muted} />
                <Text style={styles.lineText}>{formatEventSchedule(event.starts_at, event.ends_at)}</Text>
              </View>
              <View style={styles.line}>
                <DecorativeIcon name="map-pin" color={colors.muted} />
                <Text style={styles.lineText}>{event.location}</Text>
              </View>
              {event.description ? <Text style={styles.description}>{event.description}</Text> : null}
            </View>

            <FeedbackText feedback={action.feedback} />

            {canAnswer ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle} accessibilityRole="header">
                  Are you going?
                </Text>
                {started ? (
                  <>
                    <Button title="RSVP closed" disabled onPress={() => undefined} />
                    <Text style={styles.muted}>Answers closed when the event started.</Text>
                  </>
                ) : (
                  <View style={styles.answers} role="radiogroup" aria-label="Your answer">
                    {(['going', 'not_going'] as const).map((response) => {
                      const selected = event.my_rsvp === response;
                      return (
                        <Pressable
                          key={response}
                          role="radio"
                          aria-checked={selected}
                          aria-busy={action.busy === `rsvp-${response}`}
                          disabled={action.busy !== null}
                          onPress={() => void answer(response)}
                          style={({ pressed }) => [
                            styles.answer,
                            selected && (response === 'going' ? styles.answerGoing : styles.answerNotGoing),
                            pressed && styles.pressed,
                          ]}
                        >
                          {selected ? <DecorativeIcon name="check" color={colors.onPrimary} /> : null}
                          <Text style={[styles.answerText, selected && styles.answerTextSelected]}>
                            {response === 'going' ? 'Going' : 'Not going'}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            ) : null}

            <View style={styles.section}>
              <Text style={styles.counts} accessibilityRole="header">
                {event.rsvp_counts.going} going · {event.rsvp_counts.not_going} not going
              </Text>
              <AttendeeList
                title="Going"
                people={event.going}
                open={openList === 'going'}
                onToggle={() => setOpenList(openList === 'going' ? null : 'going')}
                onOpenUser={onOpenUser}
              />
              <AttendeeList
                title="Not going"
                people={event.not_going}
                open={openList === 'not_going'}
                onToggle={() => setOpenList(openList === 'not_going' ? null : 'not_going')}
                onOpenUser={onOpenUser}
              />
            </View>

            {manager ? (
              <View style={[styles.section, styles.manage]}>
                {/* A started event cannot be edited: the form and the API both refuse a past start */}
                {!started ? <Button title="Edit event" variant="outline" icon="edit-2" onPress={onEdit} /> : null}
                <Button title="Delete event" variant="danger" icon="trash-2" onPress={() => setConfirmDelete(true)} />
              </View>
            ) : null}
          </FadeIn>
        ) : null}
      </ScrollView>

      <ConfirmDialog
        visible={confirmDelete}
        title={event ? `Delete "${event.title}"?` : 'Delete the event?'}
        message="Everyone's answers to it are deleted too. This cannot be undone."
        confirmLabel="Delete event"
        destructive
        busy={action.busy === 'delete'}
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      />
    </View>
  );
}

function AttendeeList({
  title,
  people,
  open,
  onToggle,
  onOpenUser,
}: {
  title: string;
  people: Attendee[];
  open: boolean;
  onToggle: () => void;
  onOpenUser: (userId: number) => void;
}) {
  return (
    <View style={styles.list}>
      <Pressable
        accessibilityRole="button"
        aria-expanded={open}
        accessibilityLabel={`${title}, ${people.length} ${people.length === 1 ? 'person' : 'people'}`}
        disabled={people.length === 0}
        onPress={onToggle}
        style={({ pressed }) => [styles.listHead, pressed && styles.pressed]}
      >
        <Text style={styles.listTitle}>
          {title} ({people.length})
        </Text>
        {people.length > 0 ? <DecorativeIcon name={open ? 'chevron-up' : 'chevron-down'} color={colors.muted} /> : null}
      </Pressable>
      {open
        ? people.map((person) => (
            <Pressable
              key={person.user_id}
              accessibilityRole="link"
              accessibilityLabel={person.name}
              onPress={() => onOpenUser(person.user_id)}
              style={({ pressed }) => [styles.person, pressed && styles.pressed]}
            >
              <Avatar name={person.name} photoUrl={person.photo_url} size={36} />
              <View style={styles.personText}>
                <Text style={styles.personName}>{person.name}</Text>
                {person.department || person.study_year !== null ? (
                  <Text style={styles.muted}>
                    {[person.department, studyYearLabel(person.study_year)].filter(Boolean).join(', ')}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', padding: spacing.md, gap: spacing.md },
  // Fades the page in as one block, keeping the gap of `content` between its parts
  fadeGroup: { gap: spacing.md },
  card: { padding: 20, borderRadius: radii.card, backgroundColor: colors.surface, gap: spacing.sm },
  club: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  clubName: { flex: 1, fontSize: fontSize.body, fontWeight: fontWeight.bold, color: colors.text },
  title: { fontSize: fontSize.headline, fontWeight: fontWeight.heavy, letterSpacing: -0.5, color: colors.text },
  badges: { flexDirection: 'row', gap: spacing.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  lineText: { flex: 1, fontSize: fontSize.subtitle, color: colors.text },
  description: { marginTop: spacing.xs, fontSize: fontSize.subtitle, lineHeight: 22, color: colors.text },
  error: { fontSize: fontSize.subtitle, color: colors.error, textAlign: 'center' },
  section: { gap: spacing.sm },
  sectionTitle: { fontSize: fontSize.lead, fontWeight: fontWeight.heavy, color: colors.text },
  muted: { fontSize: fontSize.label, color: colors.muted },
  answers: { flexDirection: 'row', gap: spacing.sm },
  answer: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  // Style guide: the accent fill marks "Going"
  answerGoing: { backgroundColor: colors.accent, borderColor: colors.accent },
  answerNotGoing: { backgroundColor: colors.primary, borderColor: colors.primary },
  answerText: { fontSize: fontSize.body, fontWeight: fontWeight.bold, color: colors.text },
  answerTextSelected: { color: colors.onPrimary },
  counts: { fontSize: fontSize.body, fontWeight: fontWeight.bold, color: colors.text },
  list: { borderRadius: radii.row, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, overflow: 'hidden' },
  listHead: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  listTitle: { fontSize: fontSize.subtitle, fontWeight: fontWeight.bold, color: colors.text },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: colors.hairline },
  personText: { flex: 1 },
  personName: { fontSize: fontSize.subtitle, fontWeight: fontWeight.semibold, color: colors.text },
  manage: { marginTop: spacing.sm, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.hairline },
  pressed: { opacity: 0.7 },
});
