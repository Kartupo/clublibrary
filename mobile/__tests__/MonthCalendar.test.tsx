import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { TestInstance } from 'test-renderer';

import MonthCalendar from '../src/components/MonthCalendar';

// The month grid of the Calendar tab and of the Date field (wireframe M-10, FR-61)

const styleOf = (element: TestInstance) =>
  StyleSheet.flatten(element.props.style as Parameters<typeof StyleSheet.flatten>[0]) as Record<string, unknown>;

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

async function renderMonth(year: number, month: number, onSelect = jest.fn()) {
  await render(<MonthCalendar year={year} month={month} selectedKey={null} onSelect={onSelect} onChangeMonth={jest.fn()} />);
  return onSelect;
}

const days = () => screen.getAllByRole('button').filter((button) => !/month$/.test(String(button.props.accessibilityLabel)));
const weeks = () => [...new Set(days().map((day) => day.parent!))];

describe('MonthCalendar', () => {
  // Starts on a Tuesday; on a Monday and fills four rows exactly; on a Sunday and needs six; a leap February
  it.each([
    ['December 2026', 2026, 11, 31, 5],
    ['February 2027', 2027, 1, 28, 4],
    ['August 2027', 2027, 7, 31, 6],
    ['February 2028', 2028, 1, 29, 5],
  ])('puts every day of %s under its own weekday', async (_name, year, month, count, rows) => {
    await renderMonth(year, month);

    expect(days()).toHaveLength(count);
    expect(weeks()).toHaveLength(rows);
    for (const week of weeks()) {
      expect(week.children).toHaveLength(7);
      week.children.forEach((cell, column) => {
        const label = (cell as TestInstance).props.accessibilityLabel as string | undefined;
        if (label) expect(label).toContain(WEEKDAYS[column]);
      });
    }
  });

  it('keeps the seven days of a week on one row at any screen width', async () => {
    await renderMonth(2026, 11);
    for (const week of weeks()) {
      expect(styleOf(week).flexWrap).toBeUndefined();
      // A share of the row and not a percentage, whose rounding could push Sunday to the next row
      for (const cell of week.children as TestInstance[]) {
        expect(styleOf(cell).flex).toBe(1);
        expect(styleOf(cell).width).toBeUndefined();
      }
    }
  });

  it('selects the day that is pressed', async () => {
    const onSelect = await renderMonth(2026, 11);
    await fireEvent.press(screen.getByRole('button', { name: /^Wednesday.*16/ }));
    expect(onSelect).toHaveBeenCalledWith('2026-12-16');
  });
});
