import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { EventType } from '../api/discover';
import { eventDateBadge, EVENT_TYPE, formatEventSchedule } from '../display';
import { colors, spacing } from '../theme';
import { Badge } from './Badges';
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
  onPress?: () => void;
  // false for a Platform Administrator, who cannot join clubs (FR-40): the teaser says why
  // the details are hidden instead of inviting them to join
  viewerCanJoin?: boolean;
};

// One upcoming event: date badge, title, type, time and place. A member-only event seen by
// a non-member is only a teaser: title, type and start, with no place or details (FR-55).
export default function EventRow({ event, clubName, going, onPress, viewerCanJoin = true }: Props) {
  const badge = eventDateBadge(event.starts_at);
  const schedule = formatEventSchedule(event.starts_at, event.is_teaser ? null : event.ends_at);
  const membersOnly = event.visibility === 'members';
  const teaser = Boolean(event.is_teaser);

  const content = (
    <>
      <View style={[styles.date, going && styles.dateGoing]} aria-hidden>
        <Text style={[styles.day, going && styles.dateGoingText]}>{badge?.day ?? '–'}</Text>
        <Text style={[styles.month, going && styles.dateGoingText]}>{badge?.month ?? ''}</Text>
      </View>
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={2}>
          {event.title}
        </Text>
        {clubName ? (
          <Text style={styles.meta} numberOfLines={1}>
            {clubName}
          </Text>
        ) : null}
        <Text style={styles.meta}>
          {EVENT_TYPE[event.event_type] ?? event.event_type}
          {schedule ? ` · ${schedule}` : ''}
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
        {teaser ? (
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
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens the event"
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        {content}
      </Pressable>
    );
  }
  return <View style={[styles.row, teaser && styles.teaser]}>{content}</View>;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    minHeight: 72,
  },
  // Style guide "Teaser card": background fill instead of white
  teaser: { backgroundColor: colors.background },
  // Pressed rows turn the page colour, where grey text still reaches 4.5:1 (NFR-13); on wash it fell to 4.2:1
  pressed: { backgroundColor: colors.background },
  date: {
    width: 52,
    paddingVertical: 6,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: colors.wash,
  },
  dateGoing: { backgroundColor: colors.accent },
  dateGoingText: { color: colors.onPrimary },
  day: { fontSize: 20, fontWeight: '800', color: colors.text },
  month: { fontSize: 12, fontWeight: '700', color: colors.text, textTransform: 'uppercase' },
  body: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  meta: { fontSize: 14, color: colors.muted },
  place: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  badges: { flexDirection: 'row', gap: spacing.xs, marginTop: 4 },
  teaserNote: { fontSize: 14, color: colors.muted, marginTop: 2 },
});
