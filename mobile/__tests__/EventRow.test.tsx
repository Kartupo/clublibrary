import { render, screen } from '@testing-library/react-native';

import EventRow, { type EventRowData } from '../src/components/EventRow';

// A member-only event seen by someone outside the club is a teaser (FR-55)
const TEASER: EventRowData = {
  id: 3,
  title: 'Team strategy meeting',
  event_type: 'meeting',
  starts_at: '2026-12-17T16:00:00Z',
  ends_at: '2026-12-17T18:00:00Z',
  visibility: 'members',
  is_teaser: true,
};

describe('EventRow teaser', () => {
  it('invites a student to join to see the details', async () => {
    await render(<EventRow event={TEASER} onPress={jest.fn()} />);
    expect(screen.getByText('Join the club to see details.')).toBeOnTheScreen();
  });

  it('only says the details are for members to a Platform Administrator, who cannot join (FR-40)', async () => {
    await render(<EventRow event={TEASER} onPress={jest.fn()} viewerCanJoin={false} />);
    expect(screen.getByText('Only members see the details.')).toBeOnTheScreen();
    expect(screen.queryByText('Join the club to see details.')).toBeNull();
  });

  it('never shows the place or the end time, even if the server sends them by mistake (FR-55)', async () => {
    await render(<EventRow event={{ ...TEASER, location: 'EEB 2104 Robotics Lab' }} onPress={jest.fn()} />);

    // 16:00 UTC is 19:00 in Istanbul; TEASER also carries an end, which stays hidden
    expect(screen.getByText('Meeting · Thu 17 Dec, 19:00')).toBeOnTheScreen();
    expect(screen.queryByText(/22:00|21:00/)).toBeNull();
    expect(screen.queryByText(/EEB 2104/)).toBeNull();
    // It cannot be opened either
    expect(screen.queryByRole('button')).toBeNull();
  });
});

const PAST: EventRowData = {
  id: 4,
  title: 'Rover field test',
  event_type: 'workshop',
  starts_at: '2025-03-10T09:00:00Z',
  ends_at: '2025-03-10T12:00:00Z',
  location: 'Ayazağa campus',
  visibility: 'public',
  is_teaser: false,
};

describe('EventRow for an ended event', () => {
  it('adds the year to the schedule and still opens the event', async () => {
    const onPress = jest.fn();
    await render(<EventRow event={PAST} onPress={onPress} ended />);

    // 09:00 UTC is 12:00 in Istanbul
    expect(screen.getByText('Workshop · Mon 10 Mar 2025, 12:00–15:00')).toBeOnTheScreen();
    expect(screen.getByText('Ayazağa campus')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /Rover field test/ })).toBeOnTheScreen();
  });

  it('adds the year to the start of a teaser, without an end time (FR-55)', async () => {
    await render(<EventRow event={{ ...TEASER, starts_at: '2025-12-17T16:00:00Z' }} onPress={jest.fn()} ended />);

    expect(screen.getByText('Meeting · Wed 17 Dec 2025, 19:00')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('leaves the year out of an upcoming event', async () => {
    await render(<EventRow event={PAST} onPress={jest.fn()} />);

    expect(screen.getByText('Workshop · Mon 10 Mar, 12:00–15:00')).toBeOnTheScreen();
  });
});

describe('EventRow in a list under its day (the calendar)', () => {
  const event = { id: 5, title: 'Film night', event_type: 'social', location: 'Culture centre', visibility: 'public' } as const;

  it('shows only the start of an event without an end', async () => {
    await render(<EventRow event={{ ...event, starts_at: '2026-12-15T18:00:00Z', ends_at: null }} underDay />);

    expect(screen.getByText('21:00')).toBeOnTheScreen();
    expect(screen.queryByText(/–/)).toBeNull();
    expect(screen.getByText('Social')).toBeOnTheScreen();
  });

  it('says the day of an end that is not on the same day', async () => {
    // 21:00 to 01:00 in Istanbul
    await render(<EventRow event={{ ...event, starts_at: '2026-12-15T18:00:00Z', ends_at: '2026-12-15T22:00:00Z' }} underDay />);

    expect(screen.getByText('21:00')).toBeOnTheScreen();
    expect(screen.getByText('Social · until Wed 16 Dec, 01:00')).toBeOnTheScreen();
  });
});
