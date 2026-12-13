import { useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '../api/client';
import type { RsvpResponse } from '../api/discover';
import { deleteEvent, fetchEvent, hasStarted, setRsvp, type Attendee, type EventDetail } from '../api/events';
import { fetchMyClubRole } from '../api/posts';
import Avatar from '../components/Avatar';
import { Badge } from '../components/Badges';
import { ClubBadge } from '../components/ClubBadge';
import { cardShadowStyle, StateView } from '../components/Feedback';
import HeaderMenu, { type MenuAction } from '../components/HeaderMenu';
import { FadeIn } from '../components/Motion';
import { EventPageSkeleton } from '../components/Skeleton';
import ScreenHeader from '../components/ScreenHeader';
import { DecorativeIcon } from '../components/ui';
import { EVENT_TYPE, formatEventSchedule, studyYearLabel } from '../display';
import { useAction, type Feedback } from '../hooks/useAction';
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
  // On its own, so a failed delete is answered in its question and not under the card
  const deletion = useAction(onSessionEnded);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [openList, setOpenList] = useState<RsvpResponse | null>(null);
  const firstKey = useRef(refreshKey);

  useEffect(() => {
    if (refreshKey === firstKey.current) return;
    firstKey.current = refreshKey;
    void reload();
  }, [refreshKey, reload]);

  // Draws the page again when the event starts, so the answers close while it is open
  const [, redraw] = useState(0);
  const startsAt = state.status === 'ready' ? state.data.event.starts_at : null;
  useEffect(() => {
    if (!startsAt) return;
    const wait = new Date(startsAt).getTime() - Date.now();
    // A timer cannot wait longer than this (about 24 days)
    if (wait <= 0 || wait > 2 ** 31 - 1) return;
    const timer = setTimeout(() => redraw((count) => count + 1), wait);
    return () => clearTimeout(timer);
  }, [startsAt]);

  const page = state.status === 'ready' ? state.data : null;
  const event = page?.event ?? null;
  const manager = page?.role === 'captain' || page?.role === 'manager';
  const started = event ? hasStarted(event) : false;
  const canAnswer = page ? !isAdmin && page.role !== 'admin' : false;

  async function answer(response: RsvpResponse) {
    if (!event || event.my_rsvp === response || hasStarted(event)) return;
    const counts = await action.run(
      `rsvp-${response}`,
      () => setRsvp(event.id, response),
      response === 'going' ? 'You are going. It is highlighted in your calendar.' : 'You answered not going.',
    );
    if (!counts) return;
    update((data) => ({ ...data, event: { ...data.event, my_rsvp: response, rsvp_counts: counts } }));
    // The lists change too
    void reload();
  }

  async function remove() {
    if (!event) return;
    const done = await deletion.run('delete', async () => {
      await deleteEvent(event.id);
      return true;
    });
    if (!done) return;
    setConfirmDelete(false);
    onDeleted();
  }

  function closeDelete() {
    setConfirmDelete(false);
    deletion.clearFeedback();
  }

  // The answer is asked in a bar that stays in view; once the event has started it only says what it was
  const answerBar = canAnswer && !started;

  const menu: MenuAction[] = [
    // A started event cannot be edited: the form and the API both refuse a past start
    ...(started ? [] : [{ label: 'Edit event', icon: 'edit-2' as const, onPress: onEdit }]),
    { label: 'Delete event', icon: 'trash-2', destructive: true, onPress: () => setConfirmDelete(true) },
  ];

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Event"
        onBack={onBack}
        right={
          event && manager ? (
            <HeaderMenu
              label="Event options"
              actions={menu}
              confirm={
                confirmDelete
                  ? {
                      title: `Delete "${event.title}"?`,
                      message: "Everyone's answers to it are deleted too. This cannot be undone.",
                      confirmLabel: 'Delete event',
                      destructive: true,
                      busy: deletion.busy !== null,
                      error: deletion.feedback?.text,
                      onConfirm: () => void remove(),
                      onCancel: closeDelete,
                    }
                  : null
              }
            />
          ) : undefined
        }
      />
      <ScrollView
        style={styles.page}
        contentContainerStyle={[styles.content, { paddingBottom: (answerBar ? 0 : insets.bottom) + spacing.lg }]}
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

            {canAnswer && started ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle} accessibilityRole="header">
                  Your answer
                </Text>
                <View style={styles.closed}>
                  {event.my_rsvp ? (
                    <Badge label={event.my_rsvp === 'going' ? 'Going' : 'Not going'} tone={event.my_rsvp === 'going' ? 'accent' : 'neutral'} />
                  ) : null}
                  <Text style={[styles.muted, styles.closedText]}>
                    {event.my_rsvp ? '' : 'You did not answer. '}Answers closed when the event started.
                  </Text>
                </View>
                {/* The answer was on its way as the event started */}
                {action.feedback?.kind === 'error' ? <Text style={styles.barError}>{action.feedback.text}</Text> : null}
              </View>
            ) : null}

            <View style={styles.section}>
              <AttendeeList
                title="Going"
                count={event.rsvp_counts.going}
                people={event.going}
                open={openList === 'going'}
                onToggle={() => setOpenList(openList === 'going' ? null : 'going')}
                onOpenUser={onOpenUser}
              />
              <AttendeeList
                title="Not going"
                count={event.rsvp_counts.not_going}
                people={event.not_going}
                open={openList === 'not_going'}
                onToggle={() => setOpenList(openList === 'not_going' ? null : 'not_going')}
                onOpenUser={onOpenUser}
              />
            </View>
          </FadeIn>
        ) : null}
      </ScrollView>

      {event && answerBar ? (
        <AnswerBar
          chosen={event.my_rsvp}
          busy={action.busy}
          feedback={action.feedback}
          bottomInset={insets.bottom}
          onAnswer={(response) => void answer(response)}
        />
      ) : null}
    </View>
  );
}

// The longest text of the line under the answers
const CAN_CHANGE = 'You can change your answer until the event starts.';

// "Are you going?", pinned to the bottom of the screen like the comment box of a post, so it is in
// reach however long the description is. The line under the buttons is always there, first with
// what there is to know and then with how the answer went, and keeps room for its longest text:
// the buttons do not move as you tap. Only the reason of a refused answer may take more.
function AnswerBar({
  chosen,
  busy,
  feedback,
  bottomInset,
  onAnswer,
}: {
  chosen: RsvpResponse | null;
  busy: string | null;
  feedback: Feedback | null;
  bottomInset: number;
  onAnswer: (response: RsvpResponse) => void;
}) {
  const note = feedback ?? { kind: 'info' as const, text: chosen ? CAN_CHANGE : 'Answers close when the event starts.' };
  // While an answer is on its way the line stays as it was, so a screen reader hears only the result
  const [shown, setShown] = useState<{ kind: 'info' | Feedback['kind']; text: string }>(note);
  if (busy === null && (shown.text !== note.text || shown.kind !== note.kind)) setShown(note);
  const error = shown.kind === 'error';

  return (
    <View style={[styles.bar, { paddingBottom: bottomInset + 10 }]}>
      <View style={styles.barInner}>
        <Text style={styles.barTitle} accessibilityRole="header">
          Are you going?
        </Text>
        <View style={styles.answers} role="radiogroup" aria-label="Your answer">
          {(['going', 'not_going'] as const).map((response) => {
            const selected = chosen === response;
            return (
              <Pressable
                key={response}
                role="radio"
                aria-checked={selected}
                aria-busy={busy === `rsvp-${response}`}
                disabled={busy !== null}
                onPress={() => onAnswer(response)}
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
        <View>
          {error ? null : (
            <Text style={[styles.barNote, styles.unseen]} accessible={false} aria-hidden>
              {CAN_CHANGE}
            </Text>
          )}
          <Text
            style={[styles.barNote, error ? styles.barError : styles.barNoteOver, shown.kind === 'success' && styles.barSuccess]}
            accessibilityLiveRegion="polite"
            role={error ? 'alert' : undefined}
          >
            {shown.text}
          </Text>
        </View>
      </View>
    </View>
  );
}

function AttendeeList({
  title,
  count,
  people,
  open,
  onToggle,
  onOpenUser,
}: {
  title: string;
  // The server's count, which changes with your answer before the new list arrives
  count: number;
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
        accessibilityLabel={`${title}, ${count} ${count === 1 ? 'person' : 'people'}`}
        disabled={people.length === 0}
        onPress={onToggle}
        style={({ pressed }) => [styles.listHead, pressed && styles.pressed]}
      >
        <Text style={styles.listTitle}>
          {title} ({count})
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
  page: { flex: 1 },
  content: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', padding: spacing.md, gap: spacing.lg },
  // Fades the page in as one block, keeping the gap of `content` between its parts
  fadeGroup: { gap: spacing.lg },
  card: { padding: spacing.md, borderRadius: radii.card, backgroundColor: colors.surface, gap: spacing.sm },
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
  closed: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  closedText: { flexShrink: 1 },
  bar: {
    paddingTop: 10,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  barInner: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', gap: spacing.sm },
  barTitle: { fontSize: fontSize.label, fontWeight: fontWeight.bold, color: colors.text },
  barNote: { fontSize: fontSize.small, lineHeight: 18, color: colors.muted },
  barNoteOver: { position: 'absolute', top: 0, left: 0, right: 0 },
  unseen: { opacity: 0 },
  barSuccess: { color: colors.success },
  barError: { fontSize: fontSize.small, color: colors.error },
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
  list: { borderRadius: radii.row, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, overflow: 'hidden' },
  listHead: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  listTitle: { fontSize: fontSize.subtitle, fontWeight: fontWeight.bold, color: colors.text },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: colors.hairline },
  personText: { flex: 1 },
  personName: { fontSize: fontSize.subtitle, fontWeight: fontWeight.semibold, color: colors.text },
  pressed: { opacity: 0.7 },
});
