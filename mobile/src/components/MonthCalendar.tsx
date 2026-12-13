import { Pressable, StyleSheet, Text, View } from 'react-native';

import { dayKey, keyToDate, monthTitle, spokenDay, todayKey, weekKeys } from '../display';
import { colors, fontSize, fontWeight, iconSize, radii, spacing } from '../theme';
import { DecorativeIcon } from './ui';

export type DayMark = { count: number; going: boolean };

type MonthProps = {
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

// The month grid of the Date field, Monday first. Each day is a 48 px button read out in full.
export default function MonthCalendar({
  year,
  month,
  selectedKey,
  marks = {},
  minKey,
  minMonth,
  onSelect,
  onChangeMonth,
}: MonthProps) {
  const atMin = minMonth ? year < minMonth.year || (year === minMonth.year && month <= minMonth.month) : false;

  function step(delta: number) {
    const next = new Date(year, month + delta, 1);
    onChangeMonth(next.getFullYear(), next.getMonth());
  }

  return (
    <View style={styles.calendar}>
      <Header title={monthTitle(year, month)} unit="month" atMin={atMin} onStep={step} />
      <WeekdayLetters />
      <Weeks weeks={monthWeeks(year, month)} selectedKey={selectedKey} marks={marks} minKey={minKey} onSelect={onSelect} />
    </View>
  );
}

type SwitchingProps = {
  // The week or the month with this day is shown
  selectedKey: string;
  marks?: Record<string, DayMark>;
  monthOpen: boolean;
  onToggle: () => void;
  // Already at the earliest week or month
  atMin: boolean;
  onSelect: (key: string) => void;
  // One week, or one month while it is open, back (-1) or forward (1)
  onStep: (delta: number) => void;
};

// The calendar tab's: only the week of the chosen day, which leaves the screen to its events, and
// the whole month once its title is pressed (wireframe M-10). One component for both, so the
// pressed button stays where it is for the keyboard and for screen readers.
export function SwitchingCalendar({ selectedKey, marks = {}, monthOpen, onToggle, atMin, onSelect, onStep }: SwitchingProps) {
  const day = keyToDate(selectedKey);
  const [year, month] = [day.getFullYear(), day.getMonth()];
  return (
    <View style={styles.calendar}>
      <Header
        title={monthTitle(year, month)}
        unit={monthOpen ? 'month' : 'week'}
        atMin={atMin}
        onStep={onStep}
        toggle={{ open: monthOpen, onPress: onToggle }}
      />
      <WeekdayLetters />
      <Weeks weeks={monthOpen ? monthWeeks(year, month) : [weekKeys(selectedKey)]} selectedKey={selectedKey} marks={marks} onSelect={onSelect} />
    </View>
  );
}

// The weeks of a month, Monday first; null before the 1st and after the last day. One row per
// week, not one grid that wraps: seven widths of 1/7 can add up to a little more than the row on
// some screens, and Sunday then moved down and every date to another weekday.
function monthWeeks(year: number, month: number): (string | null)[][] {
  const weeks: (string | null)[][] = [];
  const last = dayKey(new Date(year, month + 1, 0));
  for (let key = dayKey(new Date(year, month, 1)); key <= last; ) {
    const week = weekKeys(key);
    weeks.push(week.map((each) => (keyToDate(each).getMonth() === month ? each : null)));
    const sunday = keyToDate(week[6]);
    key = dayKey(new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + 1));
  }
  return weeks;
}

type WeeksProps = {
  weeks: (string | null)[][];
  selectedKey: string | null;
  marks: Record<string, DayMark>;
  minKey?: string;
  onSelect: (key: string) => void;
};

function Weeks({ weeks, ...row }: WeeksProps) {
  return (
    <View>
      {weeks.map((week) => (
        // Named by its Monday: the same row in the week and in the month
        <WeekRow key={weekKeys(week.find((key) => key !== null) ?? '')[0]} week={week} {...row} />
      ))}
    </View>
  );
}

function Header({
  title,
  unit,
  atMin,
  onStep,
  toggle,
}: {
  title: string;
  unit: 'month' | 'week';
  atMin: boolean;
  onStep: (delta: number) => void;
  // On the calendar tab the title switches between one week and the whole month
  toggle?: { open: boolean; onPress: () => void };
}) {
  const previous = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Previous ${unit}`}
      disabled={atMin}
      onPress={() => onStep(-1)}
      style={({ pressed }) => [styles.arrow, atMin && styles.disabled, pressed && styles.pressed]}
    >
      <DecorativeIcon name="chevron-left" size={iconSize.md} color={colors.text} />
    </Pressable>
  );
  const next = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Next ${unit}`}
      onPress={() => onStep(1)}
      style={({ pressed }) => [styles.arrow, pressed && styles.pressed]}
    >
      <DecorativeIcon name="chevron-right" size={iconSize.md} color={colors.text} />
    </Pressable>
  );

  if (toggle) {
    return (
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={title}
          accessibilityHint={toggle.open ? 'Shows one week' : 'Shows the whole month'}
          accessibilityLiveRegion="polite"
          aria-expanded={toggle.open}
          onPress={toggle.onPress}
          style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
        >
          <Text style={styles.title}>{title}</Text>
          <DecorativeIcon name={toggle.open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.muted} />
        </Pressable>
        <View style={styles.arrows}>
          {previous}
          {next}
        </View>
      </View>
    );
  }
  return (
    <View style={styles.header}>
      {previous}
      <Text style={[styles.title, styles.titleCentred]} accessibilityRole="header" accessibilityLiveRegion="polite">
        {title}
      </Text>
      {next}
    </View>
  );
}

function WeekdayLetters() {
  return (
    <View style={styles.row} aria-hidden>
      {WEEKDAY_LETTERS.map((letter, index) => (
        <Text key={index} style={styles.weekday}>
          {letter}
        </Text>
      ))}
    </View>
  );
}

// Seven days; null leaves a blank (before the 1st and after the last day of a month)
function WeekRow({
  week,
  selectedKey,
  marks,
  minKey,
  onSelect,
}: Omit<WeeksProps, 'weeks'> & { week: (string | null)[] }) {
  const today = todayKey();
  return (
    <View style={styles.row}>
      {week.map((key, index) => {
        if (!key) return <View key={`blank-${index}`} style={styles.cell} />;
        const mark = marks[key];
        const selected = key === selectedKey;
        const disabled = minKey ? key < minKey : false;
        const label = [
          spokenDay(key),
          key === today ? 'today' : null,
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
            <View style={[styles.dayCircle, key === today && styles.today, selected && styles.selected]}>
              <Text style={[styles.dayText, disabled && styles.dayDisabled, selected && styles.dayTextSelected]}>
                {Number(key.slice(8))}
              </Text>
            </View>
            {mark ? <View style={[styles.dot, mark.going && styles.dotGoing]} /> : <View style={styles.dotSpace} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  calendar: { gap: 4 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 48, height: 48, borderRadius: radii.control, alignItems: 'center', justifyContent: 'center' },
  arrows: { flexDirection: 'row' },
  toggle: { flexShrink: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: spacing.xs },
  // Wraps with very large text, so the arrow to the next month stays on the screen
  title: { flexShrink: 1, fontSize: fontSize.lead, fontWeight: fontWeight.heavy, color: colors.text },
  titleCentred: { textAlign: 'center' },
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
