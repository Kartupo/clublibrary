import {
  clubInitials,
  eventDateBadge,
  eventTimes,
  eventYear,
  formatEventSchedule,
  formatPostDate,
  initials,
  interestList,
  studyYearLabel,
  weekKeys,
} from '../src/display';

// How profile data is shown on the profile card (FR-20, WBS-5.2)
describe('initials', () => {
  it('uses the first letters of the first and last name', () => {
    expect(initials('Elif Yılmaz')).toBe('EY');
    expect(initials('Ayşe Nur Çelik')).toBe('AÇ');
  });

  it('upper-cases with Turkish rules: i becomes İ and ı becomes I', () => {
    expect(initials('ilker işık')).toBe('İİ');
    expect(initials('ılgın ünal')).toBe('IÜ');
  });

  it('uses the first two letters of a single-word name', () => {
    expect(initials('Zeynep')).toBe('ZE');
    expect(initials('ılgın')).toBe('IL');
    expect(initials('a')).toBe('A');
  });

  it('ignores extra spaces around and between the words', () => {
    expect(initials('  Mehmet   Öz  ')).toBe('MÖ');
    expect(initials('Can\tDemir\n')).toBe('CD');
  });

  it('falls back to "?" when there is no name', () => {
    expect(initials('')).toBe('?');
    expect(initials('   ')).toBe('?');
  });
});

describe('studyYearLabel', () => {
  it('shows year 0 as the prep year (hazırlık)', () => {
    expect(studyYearLabel(0)).toBe('Prep year');
  });

  it.each([
    [1, '1st year'],
    [2, '2nd year'],
    [3, '3rd year'],
    [4, '4th year'],
    // The backend accepts study years 0 to 8 (backend/api/routes/users.py)
    [8, '8th year'],
  ])('shows year %i as "%s"', (year, label) => {
    expect(studyYearLabel(year)).toBe(label);
  });

  it('returns null when the year is not set', () => {
    expect(studyYearLabel(null)).toBeNull();
    expect(studyYearLabel(undefined)).toBeNull();
  });
});

describe('interestList', () => {
  it('splits the saved text on commas', () => {
    expect(interestList('AI, robotics, photography')).toEqual(['AI', 'robotics', 'photography']);
  });

  it('trims each interest and drops empty and blank entries', () => {
    expect(interestList(' AI ,robotics,, ,  photography , ')).toEqual(['AI', 'robotics', 'photography']);
  });

  it('keeps Turkish text and spaces inside an interest as they are', () => {
    expect(interestList('Müzik, İnovasyon, yapay zeka')).toEqual(['Müzik', 'İnovasyon', 'yapay zeka']);
  });

  it('returns no interests for missing or blank text', () => {
    expect(interestList(null)).toEqual([]);
    expect(interestList(undefined)).toEqual([]);
    expect(interestList('')).toEqual([]);
    expect(interestList(' , ,')).toEqual([]);
  });
});

describe('formatEventSchedule and eventDateBadge', () => {
  it('shows weekday, day, month and 24-hour time in the device time zone', () => {
    // The tests run as a device in Istanbul, UTC+3 (jest.global-setup.js)
    expect(formatEventSchedule('2026-11-12T15:00:00Z')).toBe('Thu 12 Nov, 18:00');
    expect(eventDateBadge('2026-11-12T15:00:00Z')).toEqual({ day: '12', month: 'Nov' });
  });

  it('adds the end time, and the end day when the event ends on another day', () => {
    expect(formatEventSchedule('2026-11-12T15:00:00Z', '2026-11-12T17:00:00Z')).toBe('Thu 12 Nov, 18:00–20:00');
    expect(formatEventSchedule('2026-11-12T15:00:00Z', '2026-11-13T07:00:00Z')).toBe(
      'Thu 12 Nov, 18:00 – Fri 13 Nov, 10:00',
    );
  });

  it('follows the time zone, so the same moment can fall on another day', () => {
    // 22:30 UTC is already the next day in Istanbul, and still the afternoon in New York
    expect(formatEventSchedule('2026-11-12T22:30:00Z')).toBe('Fri 13 Nov, 01:30');
    expect(formatEventSchedule('2026-11-12T22:30:00Z', null, 'America/New_York')).toBe('Thu 12 Nov, 17:30');
    expect(eventDateBadge('2026-11-12T22:30:00Z')).toEqual({ day: '13', month: 'Nov' });
    expect(eventDateBadge('2026-11-12T22:30:00Z', 'America/New_York')).toEqual({ day: '12', month: 'Nov' });
  });

  it('reads a time without a zone as UTC, as the API means it', () => {
    expect(formatEventSchedule('2026-11-12T15:00:00')).toBe('Thu 12 Nov, 18:00');
  });

  it('returns null for a missing or invalid start', () => {
    expect(formatEventSchedule(null)).toBeNull();
    expect(formatEventSchedule('not-a-date')).toBeNull();
    expect(formatEventSchedule('')).toBeNull();
    expect(formatEventSchedule('   ')).toBeNull();
    expect(eventDateBadge(undefined)).toBeNull();
    expect(eventDateBadge('not-a-date')).toBeNull();
  });

  it('shows only the start when the end is missing or invalid', () => {
    expect(formatEventSchedule('2026-11-12T15:00:00Z', null)).toBe('Thu 12 Nov, 18:00');
    expect(formatEventSchedule('2026-11-12T15:00:00Z', 'not-a-date')).toBe('Thu 12 Nov, 18:00');
  });

  // Phones disagree on short month names ("Sep" or "Sept"), so the app has its own list
  it.each([
    ['2026-01-15T09:00:00Z', 'Jan'],
    ['2026-02-15T09:00:00Z', 'Feb'],
    ['2026-03-15T09:00:00Z', 'Mar'],
    ['2026-04-15T09:00:00Z', 'Apr'],
    ['2026-05-15T09:00:00Z', 'May'],
    ['2026-06-15T09:00:00Z', 'Jun'],
    ['2026-07-15T09:00:00Z', 'Jul'],
    ['2026-08-15T09:00:00Z', 'Aug'],
    ['2026-09-15T09:00:00Z', 'Sep'],
    ['2026-10-15T09:00:00Z', 'Oct'],
    ['2026-11-15T09:00:00Z', 'Nov'],
    ['2026-12-15T09:00:00Z', 'Dec'],
  ])('names the month of %s with the three letters "%s"', (startsAt, month) => {
    expect(eventDateBadge(startsAt)).toEqual({ day: '15', month });
    expect(formatEventSchedule(startsAt)).toMatch(new RegExp(`^[A-Z][a-z]{2} 15 ${month}, 12:00$`));
  });

  it('writes September as "Sep", never "Sept", in every text with a date', () => {
    expect(formatEventSchedule('2026-09-15T09:00:00Z')).toBe('Tue 15 Sep, 12:00');
    expect(formatEventSchedule('2026-09-15T09:00:00Z', '2026-09-16T09:00:00Z')).toBe(
      'Tue 15 Sep, 12:00 – Wed 16 Sep, 12:00',
    );
    expect(eventDateBadge('2026-09-15T09:00:00Z', 'America/New_York')).toEqual({ day: '15', month: 'Sep' });
    expect(formatPostDate('2026-09-15T09:00:00Z', new Date('2026-12-10T12:00:00Z'))).toBe('15 Sep');
    expect(formatPostDate('2025-09-15T09:00:00Z', new Date('2026-12-10T12:00:00Z'))).toBe('15 Sep 2025');
  });

  it('takes the month from the time zone, not from UTC', () => {
    // 22:30 UTC on 31 August is already September in Istanbul
    expect(eventDateBadge('2026-08-31T22:30:00Z')).toEqual({ day: '1', month: 'Sep' });
    expect(eventDateBadge('2026-08-31T22:30:00Z', 'America/New_York')).toEqual({ day: '31', month: 'Aug' });
  });

  it('shows the hour after midnight as 00, never as 24', () => {
    // 21:00 UTC is midnight in Istanbul
    expect(formatEventSchedule('2026-11-12T21:00:00Z')).toBe('Fri 13 Nov, 00:00');
    expect(formatEventSchedule('2026-11-12T21:05:00Z')).toBe('Fri 13 Nov, 00:05');
    expect(formatEventSchedule('2026-11-12T21:59:00Z')).toBe('Fri 13 Nov, 00:59');
    expect(formatEventSchedule('2026-11-12T20:59:00Z')).toBe('Thu 12 Nov, 23:59');
    // Midnight in New York is 05:00 UTC in winter
    expect(formatEventSchedule('2026-11-12T05:05:00Z', null, 'America/New_York')).toBe('Thu 12 Nov, 00:05');
  });

  it('shows an event that ends at midnight as ending at 00:00 on the next day', () => {
    expect(formatEventSchedule('2026-11-12T18:00:00Z', '2026-11-12T21:00:00Z')).toBe(
      'Thu 12 Nov, 21:00 – Fri 13 Nov, 00:00',
    );
    // An event wholly after midnight stays on one day
    expect(formatEventSchedule('2026-11-12T21:05:00Z', '2026-11-12T22:30:00Z')).toBe('Fri 13 Nov, 00:05–01:30');
  });

  it('adds the end day for an event that ends on another day of the same month, or in another month', () => {
    expect(formatEventSchedule('2026-11-12T15:00:00Z', '2026-11-20T07:00:00Z')).toBe(
      'Thu 12 Nov, 18:00 – Fri 20 Nov, 10:00',
    );
    // The same day number a month later is not the same day
    expect(formatEventSchedule('2026-11-12T15:00:00Z', '2026-12-12T17:00:00Z')).toBe(
      'Thu 12 Nov, 18:00 – Sat 12 Dec, 20:00',
    );
  });

  it('adds the end day for an event that crosses the year boundary', () => {
    // New Year's Eve in Istanbul: 23:00 on 31 December to 03:00 on 1 January
    expect(formatEventSchedule('2026-12-31T20:00:00Z', '2027-01-01T00:00:00Z')).toBe(
      'Thu 31 Dec, 23:00 – Fri 1 Jan, 03:00',
    );
    // The same day and month a year later is not the same day
    expect(formatEventSchedule('2026-12-31T10:00:00Z', '2027-12-31T12:00:00Z')).toBe(
      'Thu 31 Dec, 13:00 – Fri 31 Dec, 15:00',
    );
  });

  it('decides whether the end is on the same day in the time zone, not in UTC', () => {
    // 20:00 to 22:00 UTC crosses midnight in Istanbul, and stays on one afternoon in New York
    expect(formatEventSchedule('2026-11-12T20:00:00Z', '2026-11-12T22:00:00Z')).toBe(
      'Thu 12 Nov, 23:00 – Fri 13 Nov, 01:00',
    );
    expect(formatEventSchedule('2026-11-12T20:00:00Z', '2026-11-12T22:00:00Z', 'America/New_York')).toBe(
      'Thu 12 Nov, 15:00–17:00',
    );
  });
});

// The year on a past event row of the club page
describe('eventYear', () => {
  it('gives the four-digit year of the start', () => {
    expect(eventYear('2026-03-10T09:00:00Z')).toBe('2026');
    expect(eventYear('2025-11-20T15:00:00Z')).toBe('2025');
  });

  it('reads the year in Istanbul time by default, and in the given time zone', () => {
    // 22:30 UTC on 31 December is already 01:30 on 1 January in Istanbul
    expect(eventYear('2025-12-31T22:30:00Z')).toBe('2026');
    expect(eventYear('2025-12-31T22:30:00Z', 'America/New_York')).toBe('2025');
  });

  it('reads a start without a zone as UTC, like the other date helpers', () => {
    expect(eventYear('2025-12-31T22:30:00')).toBe('2026');
  });

  it('gives null for a missing or broken start', () => {
    expect(eventYear(null)).toBeNull();
    expect(eventYear(undefined)).toBeNull();
    expect(eventYear('')).toBeNull();
    expect(eventYear('not-a-date')).toBeNull();
  });
});

// Post dates: relative under one week, then day and month (FR-67, StyleGuide §2)
describe('formatPostDate', () => {
  const now = new Date('2026-12-10T12:00:00Z');

  it.each([
    ['2026-12-10T11:59:30Z', 'Just now'],
    ['2026-12-10T11:55:00Z', '5 min ago'],
    ['2026-12-10T11:00:01Z', '59 min ago'],
    ['2026-12-10T10:00:00Z', '2h ago'],
    ['2026-12-09T12:00:01Z', '23h ago'],
    ['2026-12-07T12:00:00Z', '3d ago'],
    ['2026-12-03T12:00:01Z', '6d ago'],
  ])('shows %s as "%s"', (createdAt, label) => {
    expect(formatPostDate(createdAt, now)).toBe(label);
  });

  it('shows the day and month from one week on, with the year when it is not this year', () => {
    expect(formatPostDate('2026-12-03T12:00:00Z', now)).toBe('3 Dec');
    expect(formatPostDate('2026-11-12T09:00:00Z', now)).toBe('12 Nov');
    expect(formatPostDate('2025-11-12T09:00:00Z', now)).toBe('12 Nov 2025');
  });

  it('never shows a post in the future when the phone clock is behind', () => {
    expect(formatPostDate('2026-12-10T12:03:00Z', now)).toBe('Just now');
  });

  it.each([
    ['one minute', '2026-12-10T11:59:00.001Z', 'Just now', '2026-12-10T11:59:00Z', '1 min ago'],
    ['one hour', '2026-12-10T11:00:00.001Z', '59 min ago', '2026-12-10T11:00:00Z', '1h ago'],
    ['one day', '2026-12-09T12:00:00.001Z', '23h ago', '2026-12-09T12:00:00Z', '1d ago'],
    // From exactly 7 days on the date is shown instead of "7d ago"
    ['seven days', '2026-12-03T12:00:00.001Z', '6d ago', '2026-12-03T12:00:00Z', '3 Dec'],
  ])('changes at exactly %s: "%s" is "%s" and "%s" is "%s"', (_case, justUnder, before, exactly, after) => {
    expect(formatPostDate(justUnder, now)).toBe(before);
    expect(formatPostDate(exactly, now)).toBe(after);
  });

  describe('around the new year', () => {
    const tenthOfJanuary = new Date('2027-01-10T12:00:00Z');

    it('shows the year of a post from late December when it is seen in January', () => {
      expect(formatPostDate('2026-12-28T09:00:00Z', tenthOfJanuary)).toBe('28 Dec 2026');
      // A post of this year has no year
      expect(formatPostDate('2027-01-02T09:00:00Z', tenthOfJanuary)).toBe('2 Jan');
    });

    it('stays relative for a post from last year that is under a week old', () => {
      expect(formatPostDate('2026-12-30T12:00:00Z', new Date('2027-01-02T12:00:00Z'))).toBe('3d ago');
      expect(formatPostDate('2026-12-31T23:59:30Z', new Date('2027-01-01T00:00:10Z'))).toBe('Just now');
    });

    it('takes the year from the time zone: 22:00 UTC on 31 December is already 1 January in Istanbul', () => {
      expect(formatPostDate('2026-12-31T22:00:00Z', tenthOfJanuary)).toBe('1 Jan');
      expect(formatPostDate('2026-12-31T22:00:00Z', tenthOfJanuary, 'America/New_York')).toBe('31 Dec 2026');
    });
  });

  it('reads a time without a zone as UTC, as the API means it', () => {
    expect(formatPostDate('2026-12-10T11:55:00', now)).toBe('5 min ago');
    expect(formatPostDate('2026-11-12T22:30:00', now)).toBe('13 Nov');
  });

  it('returns null for a missing or invalid date', () => {
    expect(formatPostDate(null, now)).toBeNull();
    expect(formatPostDate('not-a-date', now)).toBeNull();
  });
});

describe('clubInitials', () => {
  it('skips generic campus words such as İTÜ, ITU, Kulübü, Club and Team', () => {
    expect(clubInitials('İTÜ Yapay Zeka Kulübü')).toBe('YZ');
    expect(clubInitials('ITU Robotics Team')).toBe('RO');
    expect(clubInitials('ITU Solar Car Team')).toBe('SC');
  });

  it('falls back to the raw words when every word is generic', () => {
    expect(clubInitials('ITU Club')).toBe('IC');
  });
});

describe('weekKeys', () => {
  it.each([
    ['2026-12-07', 'a Monday'],
    ['2026-12-10', 'a Thursday'],
    ['2026-12-13', 'a Sunday'],
  ])('gives Monday to Sunday around %s (%s)', (key) => {
    expect(weekKeys(key)).toEqual(['07', '08', '09', '10', '11', '12', '13'].map((day) => `2026-12-${day}`));
  });

  it('goes over the end of a month and a year', () => {
    expect(weekKeys('2027-01-01')).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
    ]);
  });
});

describe('eventTimes', () => {
  const ZONE = 'Europe/Istanbul';

  it('gives the start and the end of one day', () => {
    expect(eventTimes('2026-12-15T15:00:00Z', '2026-12-15T17:00:00Z', ZONE)).toEqual({ start: '18:00', end: '20:00', until: null });
  });

  it('names the day of an end on another day, and leaves out an end that is not set', () => {
    expect(eventTimes('2026-12-15T18:00:00Z', '2026-12-15T22:00:00Z', ZONE)).toEqual({ start: '21:00', end: null, until: 'Wed 16 Dec, 01:00' });
    expect(eventTimes('2026-12-15T18:00:00Z', null, ZONE)).toEqual({ start: '21:00', end: null, until: null });
    expect(eventTimes(null)).toBeNull();
  });
});
