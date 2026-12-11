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
