import { memo } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import type { EventType } from '../api/discover';
import { eventDateBadge, eventTimes, EVENT_TYPE, formatEventSchedule } from '../display';
import { colors, fontSize, fontWeight, radii, spacing } from '../theme';
import { Badge } from './Badges';
import { usePressScale } from './Motion';
import { DecorativeIcon } from './ui';

export type EventRowData = {
  id: number;
  title: string;
  event_type: EventType;
  starts_at: string;
  ends_at?: string | null;
  location?: string;
  visibility: 'public' | 'members';
  is_teaser?: boolean;
};

type Props = {
  event: EventRowData;
  // Shown on the calendar, where events of several clubs are listed together
  clubName?: string;
  // FR-61: the user answered going
  going?: boolean;
  // Gets the event's id, so a list can pass one handler to every row
  onPress?: (eventId: number) => void;
  // false for a Platform Administrator, who cannot join clubs (FR-40): the teaser says why
  // the details are hidden instead of inviting them to join
  viewerCanJoin?: boolean;
  // A past event on the club page: page-colour fill and grey title instead of fading the
  // row, so the text keeps its contrast (NFR-13); the date carries the year
  ended?: boolean;
  // In a list with the day as its title (the calendar): the box shows the time, and the date is
  // not said again
  underDay?: boolean;
};

// One upcoming event: date badge, title, type, time and place. A member-only event seen by
// a non-member is only a teaser: title, type and start, with no place or details (FR-55).
// Memoised, so a long calendar does not redraw every row when one thing on the screen changes.
export default memo(EventRow);

function EventRow({ event, clubName, going, onPress, viewerCanJoin = true, ended = false, underDay = false }: Props) {
  const badge = eventDateBadge(event.starts_at);
  const schedule = formatEventSchedule(event.starts_at, event.is_teaser ? null : event.ends_at, undefined, ended);
  const times = underDay ? eventTimes(event.starts_at, event.is_teaser ? null : event.ends_at) : null;
  // Under its day, only an end on another day is left to say
  const when = times ? times.until && `until ${times.until}` : schedule;
  const membersOnly = event.visibility === 'members';
  const teaser = Boolean(event.is_teaser);
  const press = usePressScale();

  const content = (
    <>
      {times ? (
        // Read out, unlike the date below: the time is written nowhere else
        <View style={[styles.date, styles.times, going && styles.dateGoing]}>
          <Text style={[styles.start, going && styles.dateGoingText]} maxFontSizeMultiplier={1.4}>
            {times.start}
          </Text>
          {times.end ? (
            <Text style={[styles.end, going && styles.dateGoingText]} maxFontSizeMultiplier={1.4} accessibilityLabel={`until ${times.end}`}>
              –{times.end}
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={[styles.date, going && styles.dateGoing]} aria-hidden>
          <Text style={[styles.day, going && styles.dateGoingText]}>{badge?.day ?? '–'}</Text>
          <Text style={[styles.month, going && styles.dateGoingText]}>{badge?.month ?? ''}</Text>
        </View>
      )}
      <View style={styles.body}>
        <Text style={[styles.title, ended && styles.endedTitle]} numberOfLines={2}>
          {event.title}
        </Text>
        {clubName ? (
          <Text style={styles.meta} numberOfLines={1}>
            {clubName}
          </Text>
        ) : null}
        <Text style={styles.meta}>
          {EVENT_TYPE[event.event_type] ?? event.event_type}
          {when ? ` · ${when}` : ''}
        </Text>
        {!teaser && event.location ? (
          <View style={styles.place}>
            <DecorativeIcon name="map-pin" size={14} color={colors.muted} />
            <Text style={styles.meta} numberOfLines={1}>
              {event.location}
            </Text>
          </View>
        ) : null}
        <View style={styles.badges}>
          {membersOnly ? <Badge label="Members only" /> : null}
          {going ? <Badge label="Going" tone="accent" /> : null}
        </View>
        {teaser && !ended ? (
          <Text style={styles.teaserNote}>
            {viewerCanJoin ? 'Join the club to see details.' : 'Only members see the details.'}
          </Text>
        ) : null}
      </View>
      {onPress && !teaser ? <DecorativeIcon name="chevron-right" color={colors.muted} /> : null}
    </>
  );

  if (onPress && !teaser) {
    return (
      <Animated.View style={press.style}>
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Opens the event"
          onPress={() => onPress(event.id)}
          {...press.handlers}
          style={({ pressed }) => [styles.row, ended && styles.ended, pressed && styles.pressed]}
        >
          {content}
        </Pressable>
      </Animated.View>
    );
  }
  return <View style={[styles.row, (teaser || ended) && styles.teaser]}>{content}</View>;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radii.row,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    minHeight: 72,
  },
  // Style guide "Teaser card": background fill instead of white
  teaser: { backgroundColor: colors.background },
  ended: { backgroundColor: colors.background },
  endedTitle: { color: colors.muted },
  // Pressed rows turn the page colour, where grey text still reaches 4.5:1 (NFR-13); on wash it fell to 4.2:1
  pressed: { backgroundColor: colors.background },
  date: {
    minWidth: 52,
    paddingVertical: 6,
    borderRadius: radii.control,
    alignItems: 'center',
    backgroundColor: colors.wash,
  },
  // Grows with large text, all rows alike: every time has five characters
  times: { paddingVertical: 8, paddingHorizontal: 5 },
  start: { fontSize: fontSize.subtitle, fontWeight: fontWeight.heavy, color: colors.text },
  end: { fontSize: fontSize.caption, fontWeight: fontWeight.bold, color: colors.text },
  dateGoing: { backgroundColor: colors.accent },
  dateGoingText: { color: colors.onPrimary },
  day: { fontSize: fontSize.heading, fontWeight: fontWeight.heavy, color: colors.text },
  month: { fontSize: fontSize.caption, fontWeight: fontWeight.bold, color: colors.text, textTransform: 'uppercase' },
  body: { flex: 1, gap: 2 },
  title: { fontSize: fontSize.body, fontWeight: fontWeight.bold, color: colors.text },
  meta: { fontSize: fontSize.label, color: colors.muted },
  place: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  badges: { flexDirection: 'row', gap: spacing.xs, marginTop: 4 },
  teaserNote: { fontSize: fontSize.label, color: colors.muted, marginTop: 2 },
});
