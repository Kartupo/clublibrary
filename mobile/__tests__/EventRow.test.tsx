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
