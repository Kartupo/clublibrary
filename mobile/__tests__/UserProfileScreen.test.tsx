import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { PublicUser } from '../src/api/users';
import UserProfileScreen from '../src/screens/UserProfileScreen';

const STUDENT: PublicUser = {
  id: 12,
  name: 'Can Demir',
  department: 'Industrial Engineering',
  study_year: 2,
  interests: 'Music, Hiking',
  photo_url: null,
  is_own_profile: false,
};

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

async function renderUserProfile(
  userId: number,
  overrides?: Partial<{ onOwnProfile: jest.Mock; onSessionEnded: jest.Mock; onBack: jest.Mock }>,
) {
  const onOwnProfile = overrides?.onOwnProfile ?? jest.fn();
  const onSessionEnded = overrides?.onSessionEnded ?? jest.fn();
  const onBack = overrides?.onBack ?? jest.fn();
  await render(
    <UserProfileScreen
      userId={userId}
      onOwnProfile={onOwnProfile}
      onSessionEnded={onSessionEnded}
      onBack={onBack}
    />,
  );
  return { onOwnProfile, onSessionEnded, onBack };
}

describe('UserProfileScreen (FR-22, WBS-5.2)', () => {
  it('shows only public profile fields with no Edit profile or Log out actions', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { user: STUDENT }));

    await renderUserProfile(12);

    expect(await screen.findByRole('header', { name: 'Can Demir' })).toBeOnTheScreen();
    expect(screen.getByText('Industrial Engineering, 2nd year')).toBeOnTheScreen();
    expect(screen.getByLabelText('Interests: Music, Hiking')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Edit profile' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
    expect(screen.queryByRole('header', { name: 'My clubs' })).toBeNull();
  });

  it('calls onOwnProfile when the server marks the profile as your own', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { user: { ...STUDENT, id: 7, is_own_profile: true } }));

    const { onOwnProfile } = await renderUserProfile(7);

    await waitFor(() => expect(onOwnProfile).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('header', { name: 'Can Demir' })).toBeNull();
  });

  it('shows "This profile does not exist." on 404 or an invalid user id without crashing', async () => {
    await renderUserProfile(Number.NaN);
    expect(screen.getByText('This profile does not exist.')).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(jsonResponse(404, { error: 'User not found.' }));
    await renderUserProfile(999);
    expect(await screen.findByText('This profile does not exist.')).toBeOnTheScreen();
  });

  it('ends the session on 401 and lets the user retry on transient errors', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { error: 'Your session has ended. Please log in again.' }));
    const { onSessionEnded } = await renderUserProfile(12);
    await waitFor(() =>
      expect(onSessionEnded).toHaveBeenCalledWith('Your session has ended. Please log in again.'),
    );

    fetchMock
      .mockResolvedValueOnce(jsonResponse(500, { error: 'Server busy.' }))
      .mockResolvedValueOnce(jsonResponse(200, { user: STUDENT }));
    await renderUserProfile(12);

    expect(await screen.findByText('Server busy.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('header', { name: 'Can Demir' })).toBeOnTheScreen();
  });
});
