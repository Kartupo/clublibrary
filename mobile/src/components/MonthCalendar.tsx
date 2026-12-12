import { Pressable, StyleSheet, Text, View } from 'react-native';

import { dayKey, monthTitle, spokenDay } from '../display';
import { colors, fontSize, fontWeight, iconSize, radii } from '../theme';
import { DecorativeIcon } from './ui';

export type DayMark = { count: number; going: boolean };

type Props = {
  year: number;
  // 0 = January
  month: number;
  selectedKey: string | null;
  // Days with events: a dot; days the user is going to something: a terracotta dot (FR-61)
  marks?: Record<string, DayMark>;
  // Days before this one cannot be chosen (the event form: no start in the past)
  minKey?: string;
  // The earliest month the back arrow can reach
  minMonth?: { year: number; month: number };
  onSelect: (key: string) => void;
  onChangeMonth: (year: number, month: number) => void;
};

const WEEKDAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

// A month grid, Monday first (wireframe M-10). Each day is a 48 px button read out in full.
export default function MonthCalendar({ year, month, selectedKey, marks = {}, minKey, minMonth, onSelect, onChangeMonth }: Props) {
  const first = new Date(year, month, 1);
  // Monday = 0 ... Sunday = 6
  const lead = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = dayKey(new Date());
  const cells: (string | null)[] = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(dayKey(new Date(year, month, day)));
  while (cells.length % 7 !== 0) cells.push(null);
  // One row per week, not one grid that wraps: seven widths of 1/7 can add up to a little more
  // than the row on some screens, and Sunday then moved down and every date to another weekday
  const weeks: (string | null)[][] = [];
  for (let start = 0; start < cells.length; start += 7) weeks.push(cells.slice(start, start + 7));

  const atMin = minMonth ? year < minMonth.year || (year === minMonth.year && month <= minMonth.month) : false;

  function step(delta: number) {
    const next = new Date(year, month + delta, 1);
    onChangeMonth(next.getFullYear(), next.getMonth());
  }

  return (
    <View style={styles.calendar}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          disabled={atMin}
          onPress={() => step(-1)}
          style={({ pressed }) => [styles.arrow, atMin && styles.disabled, pressed && styles.pressed]}
        >
          <DecorativeIcon name="chevron-left" size={iconSize.md} color={colors.text} />
        </Pressable>
        <Text style={styles.title} accessibilityRole="header" accessibilityLiveRegion="polite">
          {monthTitle(year, month)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          onPress={() => step(1)}
          style={({ pressed }) => [styles.arrow, pressed && styles.pressed]}
        >
          <DecorativeIcon name="chevron-right" size={iconSize.md} color={colors.text} />
        </Pressable>
      </View>

      <View style={styles.row} aria-hidden>
        {WEEKDAY_LETTERS.map((letter, index) => (
          <Text key={index} style={styles.weekday}>
            {letter}
          </Text>
        ))}
      </View>

      <View>
        {weeks.map((week, weekIndex) => (
          <View key={weekIndex} style={styles.row}>
            {week.map((key, index) => {
              if (!key) return <View key={`blank-${index}`} style={styles.cell} />;
              const mark = marks[key];
              const selected = key === selectedKey;
              const disabled = minKey ? key < minKey : false;
              const label = [
                spokenDay(key),
                key === todayKey ? 'today' : null,
                mark ? `${mark.count} ${mark.count === 1 ? 'event' : 'events'}` : null,
                mark?.going ? 'you are going' : null,
              ]
                .filter(Boolean)
                .join(', ');
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected, disabled }}
                  disabled={disabled}
                  onPress={() => onSelect(key)}
                  style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
                >
                  <View style={[styles.dayCircle, key === todayKey && styles.today, selected && styles.selected]}>
                    <Text style={[styles.dayText, disabled && styles.dayDisabled, selected && styles.dayTextSelected]}>
                      {Number(key.slice(8))}
                    </Text>
                  </View>
                  {mark ? <View style={[styles.dot, mark.going && styles.dotGoing]} /> : <View style={styles.dotSpace} />}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  calendar: { gap: 4 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 48, height: 48, borderRadius: radii.control, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: fontSize.lead, fontWeight: fontWeight.heavy, color: colors.text },
  row: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: fontSize.caption, fontWeight: fontWeight.bold, color: colors.muted },
  // An equal share of the row, like the weekday letters above
  cell: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 2 },
  dayCircle: { width: 36, height: 36, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 2, borderColor: colors.primary },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayText: { fontSize: fontSize.subtitle, fontWeight: fontWeight.semibold, color: colors.text },
  dayTextSelected: { color: colors.onPrimary },
  dayDisabled: { color: colors.border },
  dot: { width: 6, height: 6, borderRadius: radii.pill, backgroundColor: colors.primary },
  dotGoing: { backgroundColor: colors.accent, width: 8, height: 8, borderRadius: radii.pill },
  dotSpace: { height: 6 },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.6 },
});
