import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { fetchCalendar, type CalendarEvent } from '../api/events';
import EventRow from '../components/EventRow';
import { cardShadowStyle, EmptyState, StateView } from '../components/Feedback';
import { FadeIn } from '../components/Motion';
import { Bone, RowSkeleton } from '../components/Skeleton';
import MonthCalendar, { type DayMark } from '../components/MonthCalendar';
import { dayKey, dayKeyOf, formatDayHeading } from '../display';
import { useRemoteData } from '../hooks/useRemoteData';
import { colors, contentMaxWidth, fontSize, fontWeight, radii, spacing } from '../theme';

type Props = {
  onSessionEnded: (message: string) => void;
  onOpenEvent: (eventId: number) => void;
  onDiscover: () => void;
  refreshKey?: number;
  // Goes up each time Today is tapped in the header: back to this month and today
  todayRequest?: number;
  // A Platform Administrator cannot join clubs or answer events (FR-40)
  isAdmin?: boolean;
  bottomInset?: number;
};

// Personal calendar (M-10): upcoming events of joined clubs (also member-only), public events
// of followed clubs, and events the user is going to (FR-60), ordered by start; days and
// events the user is going to are marked in terracotta (FR-61); an event opens its page (FR-62).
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
  const today = new Date();
  const todayKey = dayKey(today);
  const thisMonth = { year: today.getFullYear(), month: today.getMonth() };
  const [month, setMonth] = useState(thisMonth);
  const [selected, setSelected] = useState(todayKey);
  const firstKey = useRef(refreshKey);
  const firstTodayRequest = useRef(todayRequest);

  useEffect(() => {
    if (todayRequest === firstTodayRequest.current) return;
    firstTodayRequest.current = todayRequest;
    const now = new Date();
    setMonth({ year: now.getFullYear(), month: now.getMonth() });
    setSelected(dayKey(now));
  }, [todayRequest]);

  useEffect(() => {
    if (refreshKey === firstKey.current) return;
    firstKey.current = refreshKey;
    void reload();
  }, [refreshKey, reload]);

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
  // The next days with events after the chosen day
  const comingUp = [...byDay.entries()].filter(([key]) => key > selected).slice(0, 6);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.lg + bottomInset }]}
      scrollIndicatorInsets={{ bottom: bottomInset }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />
      }
    >
      <View style={[styles.card, cardShadowStyle]}>
        <MonthCalendar
          year={month.year}
          month={month.month}
          selectedKey={selected}
          marks={marks}
          onSelect={setSelected}
          // The calendar only holds upcoming events (FR-60), so earlier months are always empty
          minMonth={thisMonth}
          onChangeMonth={(year, next) => setMonth({ year, month: next })}
        />
        <View style={styles.legend} aria-hidden>
          <View style={[styles.dot, styles.dotGoing]} />
          <Text style={styles.legendText}>You are going</Text>
          <View style={styles.dot} />
          <Text style={styles.legendText}>Other events</Text>
        </View>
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
            <Text style={styles.heading} accessibilityRole="header">
              {selected === todayKey ? `Today, ${formatDayHeading(selected)}` : formatDayHeading(selected)}
            </Text>
            {selectedEvents.length === 0 ? <Text style={styles.muted}>No events on this day.</Text> : null}
            {selectedEvents.map((event) => (
              <EventRow
                key={event.id}
                event={event}
                clubName={event.club.name}
                going={event.highlighted}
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
                  <Text style={styles.dayTitle}>{formatDayHeading(key)}</Text>
                  {list.map((event) => (
                    <EventRow
                      key={event.id}
                      event={event}
                      clubName={event.club.name}
                      going={event.highlighted}
                      onPress={onOpenEvent}
                    />
                  ))}
                </View>
              ))}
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
  card: { padding: 12, borderRadius: radii.card, backgroundColor: colors.surface },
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
