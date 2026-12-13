import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, RefreshControl, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { fetchCalendar, type CalendarEvent } from '../api/events';
import EventRow from '../components/EventRow';
import { cardShadowStyle, EmptyState, StateView } from '../components/Feedback';
import { FadeIn } from '../components/Motion';
import { Bone, RowSkeleton } from '../components/Skeleton';
import { SwitchingCalendar, type DayMark } from '../components/MonthCalendar';
import { Button } from '../components/ui';
import { dayKey, dayKeyOf, formatDayHeading, keyToDate, spokenDay, todayKey, weekKeys } from '../display';
import { useAnnouncement } from '../hooks/useAnnouncement';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useRemoteData } from '../hooks/useRemoteData';
import { colors, contentMaxWidth, fontSize, fontWeight, radii, spacing } from '../theme';

type Props = {
  onSessionEnded: (message: string) => void;
  onOpenEvent: (eventId: number) => void;
  onDiscover: () => void;
  refreshKey?: number;
  // Goes up each time Today is tapped in the header: back to today
  todayRequest?: number;
  // A Platform Administrator cannot join clubs or answer events (FR-40)
  isAdmin?: boolean;
  bottomInset?: number;
};

// How many days with events Coming up shows, and adds with "Show more days"
const DAYS_AT_A_TIME = 6;

// Personal calendar (M-10): upcoming events of joined clubs (also member-only), public events
// of followed clubs, and events the user is going to (FR-60), ordered by start; days and
// events the user is going to are marked in terracotta (FR-61); an event opens its page (FR-62).
// It opens with the week of the chosen day; the title opens the whole month.
export default function CalendarScreen({
  onSessionEnded,
  onOpenEvent,
  onDiscover,
  refreshKey = 0,
  todayRequest = 0,
  isAdmin = false,
  bottomInset = 0,
}: Props) {
  const { state, refreshing, refresh, retry, reload } = useRemoteData<CalendarEvent[]>('calendar', () => fetchCalendar(), onSessionEnded);
  const today = todayKey();
  // The week and the month shown are always those of the chosen day
  const [selected, setSelected] = useState(today);
  const [monthOpen, setMonthOpen] = useState(false);
  const [shownDays, setShownDays] = useState(DAYS_AT_A_TIME);
  const firstKey = useRef(refreshKey);
  const firstTodayRequest = useRef(todayRequest);
  const reduceMotion = useReducedMotion();
  const scrollRef = useRef<ScrollViewInstance>(null);
  // The day an arrow led to: its title changes below, where VoiceOver would not notice it
  const [steppedTo, setSteppedTo] = useState<string | null>(null);
  useAnnouncement(steppedTo && spokenDay(steppedTo));

  useEffect(() => {
    if (todayRequest === firstTodayRequest.current) return;
    firstTodayRequest.current = todayRequest;
    setSelected(todayKey());
    setSteppedTo(null);
    setMonthOpen(false);
    // The button is in reach from anywhere on the page, but today's events are at the top
    scrollRef.current?.scrollTo({ y: 0, animated: !reduceMotion });
  }, [todayRequest, reduceMotion]);

  // Back in the app: the events may have changed, and it may be another day. Today stays chosen
  // if it was, and a day that has passed has nothing left to show.
  const lastToday = useRef(today);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      if (status !== 'active') return;
      const before = lastToday.current;
      const now = todayKey();
      lastToday.current = now;
      setSelected((current) => (current === before || current < now ? now : current));
      void reload();
    });
    return () => subscription.remove();
  }, [reload]);

  useEffect(() => {
    if (refreshKey === firstKey.current) return;
    firstKey.current = refreshKey;
    void reload();
  }, [refreshKey, reload]);

  // The list under the calendar follows it: today in this week or month, else its first day.
  // Keeping the old day left its events under days that are not shown.
  function step(delta: number) {
    const day = keyToDate(selected);
    let next: string;
    if (monthOpen) {
      const first = dayKey(new Date(day.getFullYear(), day.getMonth() + delta, 1));
      next = first.slice(0, 7) === today.slice(0, 7) ? today : first;
    } else {
      const week = weekKeys(dayKey(new Date(day.getFullYear(), day.getMonth(), day.getDate() + 7 * delta)));
      next = week.includes(today) ? today : week[0];
    }
    setSelected(next);
    setSteppedTo(next);
  }

  // The calendar only holds upcoming events (FR-60), so earlier weeks and months are always empty
  const atMin = monthOpen ? selected.slice(0, 7) <= today.slice(0, 7) : selected <= weekKeys(today)[6];

  // A day chosen in the month closes it, so its events are in view
  function choose(key: string) {
    setSelected(key);
    setSteppedTo(null);
    setMonthOpen(false);
  }

  const events = useMemo(() => (state.status === 'ready' ? state.data : []), [state]);

  const byDay = useMemo(() => {
    const groups = new Map<string, CalendarEvent[]>();
    for (const event of events) {
      const key = dayKeyOf(event.starts_at);
      if (!key) continue;
      groups.set(key, [...(groups.get(key) ?? []), event]);
    }
    return groups;
  }, [events]);

  const marks = useMemo(() => {
    const result: Record<string, DayMark> = {};
    for (const [key, list] of byDay) result[key] = { count: list.length, going: list.some((event) => event.highlighted) };
    return result;
  }, [byDay]);

  const selectedEvents = byDay.get(selected) ?? [];
  // The next days with events after the chosen day, some at a time
  const daysAfter = [...byDay.entries()].filter(([key]) => key > selected);
  const comingUp = daysAfter.slice(0, shownDays);

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.lg + bottomInset }]}
      scrollIndicatorInsets={{ bottom: bottomInset }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />
      }
    >
      <View style={[styles.card, cardShadowStyle]}>
        <SwitchingCalendar
          selectedKey={selected}
          marks={marks}
          monthOpen={monthOpen}
          onToggle={() => setMonthOpen(!monthOpen)}
          atMin={atMin}
          onSelect={choose}
          onStep={step}
        />
        {monthOpen ? (
          <View style={styles.legend} aria-hidden>
            <View style={[styles.dot, styles.dotGoing]} />
            <Text style={styles.legendText}>You are going</Text>
            <View style={styles.dot} />
            <Text style={styles.legendText}>Other events</Text>
          </View>
        ) : null}
      </View>

      <StateView
        state={state}
        onRetry={retry}
        loadingLabel="Loading your calendar"
        skeleton={
          <View style={styles.section}>
            <Bone width={160} height={18} />
            <RowSkeleton leading="date" />
            <RowSkeleton leading="date" />
            <RowSkeleton leading="date" />
          </View>
        }
      />
      {state.status === 'ready' && state.refreshError ? <Text style={styles.error}>{state.refreshError}</Text> : null}

      {state.status === 'ready' && events.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="Your calendar is empty"
          message={
            isAdmin
              ? 'Upcoming public events of the clubs you follow show up here.'
              : 'Upcoming events of the clubs you join or follow, and events you are going to, show up here.'
          }
          actionLabel="Discover events"
          onAction={onDiscover}
        />
      ) : null}

      {state.status === 'ready' && events.length > 0 ? (
        <FadeIn style={styles.fadeGroup}>
          <View style={styles.section}>
            <Text style={styles.heading} accessibilityRole="header" accessibilityLiveRegion="polite">
              {selected === today ? `Today, ${formatDayHeading(selected)}` : formatDayHeading(selected)}
            </Text>
            {selectedEvents.length === 0 ? <Text style={styles.muted}>No events on this day.</Text> : null}
            {selectedEvents.map((event) => (
              <EventRow
                key={event.id}
                event={event}
                clubName={event.club.name}
                going={event.highlighted}
                underDay
                onPress={onOpenEvent}
              />
            ))}
          </View>

          {comingUp.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.heading} accessibilityRole="header">
                Coming up
              </Text>
              {comingUp.map(([key, list]) => (
                <View key={key} style={styles.day}>
                  {/* The rows below say only the time */}
                  <Text style={styles.dayTitle} accessibilityRole="header" accessibilityLabel={spokenDay(key)}>
                    {formatDayHeading(key)}
                  </Text>
                  {list.map((event) => (
                    <EventRow
                      key={event.id}
                      event={event}
                      clubName={event.club.name}
                      going={event.highlighted}
                      underDay
                      onPress={onOpenEvent}
                    />
                  ))}
                </View>
              ))}
              {daysAfter.length > comingUp.length ? (
                <Button title="Show more days" variant="outline" onPress={() => setShownDays(shownDays + DAYS_AT_A_TIME)} />
              ) : null}
            </View>
          ) : null}
        </FadeIn>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', padding: spacing.md, gap: spacing.lg },
  // Less at the top and bottom: the arrows and the days have room of their own
  card: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.card, backgroundColor: colors.surface },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center', marginTop: 4 },
  legendText: { fontSize: fontSize.caption, color: colors.muted, marginRight: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: radii.pill, backgroundColor: colors.primary },
  dotGoing: { backgroundColor: colors.accent },
  error: { fontSize: fontSize.subtitle, color: colors.error, textAlign: 'center' },
  section: { gap: spacing.sm },
  // Fades the event lists in as one block, keeping the gap of `content` between them
  fadeGroup: { gap: spacing.lg },
  heading: { fontSize: fontSize.lead, fontWeight: fontWeight.heavy, color: colors.text },
  muted: { fontSize: fontSize.subtitle, color: colors.muted },
  day: { gap: spacing.sm },
  dayTitle: { fontSize: fontSize.label, fontWeight: fontWeight.bold, color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.4 },
});
