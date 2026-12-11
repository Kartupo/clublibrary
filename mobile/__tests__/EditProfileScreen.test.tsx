import * as ImagePicker from 'expo-image-picker';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { PHOTO_MAX_BYTES, type ClubVisibility, type UserProfile } from '../src/api/users';
import EditProfileScreen from '../src/screens/EditProfileScreen';

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Automatic: 'automatic', Compatible: 'compatible', Current: 'current' },
}));

const PROFILE: UserProfile = {
  id: 7,
  email: 'elif.yilmaz@itu.edu.tr',
  name: 'Elif Yılmaz',
  verified: true,
  is_admin: false,
  department: 'Computer Engineering',
  study_year: 3,
  interests: 'AI, robotics',
  photo_url: 'https://res.cloudinary.com/clublibrary/image/upload/v1/profiles/old.jpg',
  club_visibility: 'clubs_and_roles',
  created_at: '2026-10-15T10:00:00Z',
};

const SIGNATURE = {
  cloud_name: 'clublibrary',
  api_key: 'key-123',
  timestamp: 1765324800,
  signature: 'sig-abc',
  folder: 'clublibrary/profiles',
  allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
  max_bytes: PHOTO_MAX_BYTES,
  upload_url: 'https://api.cloudinary.com/v1_1/clublibrary/image/upload',
};

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

beforeEach(() => {
  jest.clearAllMocks();
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

async function renderEdit(overrides?: Partial<{ onSaved: jest.Mock; onCancel: jest.Mock; onSessionEnded: jest.Mock }>) {
  const onSaved = overrides?.onSaved ?? jest.fn();
  const onCancel = overrides?.onCancel ?? jest.fn();
  const onSessionEnded = overrides?.onSessionEnded ?? jest.fn();
  await render(<EditProfileScreen onSaved={onSaved} onCancel={onCancel} onSessionEnded={onSessionEnded} />);
  return { onSaved, onCancel, onSessionEnded };
}

describe('EditProfileScreen (UC-04, FR-21, WBS-5.2)', () => {
  it('loads the current profile and sends only the fields that changed', async () => {
    const updated: UserProfile = {
      ...PROFILE,
      name: 'Elif Demir',
      study_year: 4,
      interests: 'AI, photography',
    };
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { user: PROFILE }))
      .mockResolvedValueOnce(jsonResponse(200, { user: updated }));

    const { onSaved } = await renderEdit();

    expect(await screen.findByDisplayValue('Elif Yılmaz')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: '3rd year' })).toBeSelected();

    await fireEvent.changeText(screen.getByLabelText('Full name'), '  Elif Demir ');
    await fireEvent.press(screen.getByRole('radio', { name: '4th year' }));
    await fireEvent.changeText(screen.getByLabelText('Interests'), ' AI , , photography , ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, patchInit] = fetchMock.mock.calls[1];
    expect(patchInit?.method).toBe('PATCH');
    // Department was untouched, so it is omitted from the PATCH payload
    expect(JSON.parse(String(patchInit?.body))).toEqual({
      name: 'Elif Demir',
      study_year: 4,
      interests: 'AI, photography',
    });
  });

  it('tells screen readers which year of study is checked, and that the others are not (NFR-13)', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { user: PROFILE }));
    await renderEdit();
    await screen.findByDisplayValue('Elif Yılmaz');

    const names = ['Not set', 'Prep year', '1st year', '2nd year', '3rd year', '4th year', '5th year', '6th year', '7th year', '8th year'];
    const radio = (name: string) => screen.getByRole('radio', { name });
    // checked is always said, true or false: a radio without it is announced as neither
    const checkedStates = () =>
      Object.fromEntries(names.map((name) => [name, radio(name).props.accessibilityState.checked as unknown]));
    const allUnchecked = Object.fromEntries(names.map((name) => [name, false]));

    expect(screen.getAllByRole('radio')).toHaveLength(names.length);
    expect(checkedStates()).toEqual({ ...allUnchecked, '3rd year': true });
    expect(radio('3rd year')).toBeChecked();
    expect(radio('4th year')).not.toBeChecked();

    await fireEvent.press(radio('Prep year'));
    expect(checkedStates()).toEqual({ ...allUnchecked, 'Prep year': true });
    expect(radio('Prep year')).toBeChecked();
    expect(radio('3rd year')).not.toBeChecked();

    await fireEvent.press(radio('Not set'));
    expect(checkedStates()).toEqual({ ...allUnchecked, 'Not set': true });
  });

  it('checks "Not set" for a profile without a year of study', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { user: { ...PROFILE, study_year: null } }));
    await renderEdit();
    await screen.findByDisplayValue('Elif Yılmaz');

    expect(screen.getByRole('radio', { name: 'Not set' })).toBeChecked();
    expect(screen.getAllByRole('radio').filter((radio) => radio.props.accessibilityState.checked === true)).toHaveLength(1);
    expect(screen.getAllByRole('radio').filter((radio) => radio.props.accessibilityState.checked === false)).toHaveLength(9);
  });

  it('skips PATCH /users/me when nothing was changed', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { user: PROFILE }));
    const { onSaved } = await renderEdit();

    await screen.findByDisplayValue('Elif Yılmaz');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(PROFILE));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('validates an empty name before saving', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { user: PROFILE }));
    await renderEdit();

    await screen.findByDisplayValue('Elif Yılmaz');
    await fireEvent.changeText(screen.getByLabelText('Full name'), '   ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByText('Enter your full name')).toBeOnTheScreen();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('picks a photo, uploads to Cloudinary, and sends photo_url and photo_public_id', async () => {
    const newUrl = 'https://res.cloudinary.com/clublibrary/image/upload/v1/profiles/new.jpg';
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: 'file:///local/new.jpg',
          width: 400,
          height: 400,
          mimeType: 'image/jpeg',
          fileName: 'new.jpg',
          fileSize: 20_000,
        },
      ],
    });
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { user: { ...PROFILE, photo_url: null } }))
      .mockResolvedValueOnce(jsonResponse(200, SIGNATURE))
      .mockResolvedValueOnce(jsonResponse(200, { secure_url: newUrl, public_id: 'clublibrary/profiles/new' }))
      .mockResolvedValueOnce(jsonResponse(200, { user: { ...PROFILE, photo_url: newUrl } }));

    const { onSaved } = await renderEdit();
    await screen.findByDisplayValue('Elif Yılmaz');

    await fireEvent.press(screen.getByRole('button', { name: 'Add photo' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Change photo' })).toBeOnTheScreen());

    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ ...PROFILE, photo_url: newUrl }));
    const [, patchInit] = fetchMock.mock.calls[3];
    expect(JSON.parse(String(patchInit?.body))).toEqual({
      photo_url: newUrl,
      photo_public_id: 'clublibrary/profiles/new',
    });
  });

  it('removes an existing photo when Remove photo is pressed', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { user: PROFILE }))
      .mockResolvedValueOnce(jsonResponse(200, { user: { ...PROFILE, photo_url: null } }));

    const { onSaved } = await renderEdit();
    await screen.findByDisplayValue('Elif Yılmaz');

    await fireEvent.press(screen.getByRole('button', { name: 'Remove photo' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ ...PROFILE, photo_url: null }));
    const [, patchInit] = fetchMock.mock.calls[1];
    expect(JSON.parse(String(patchInit?.body))).toEqual({ remove_photo: true });
  });

  it('explains 503 when photo uploads are not configured on the server', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///local/new.png', width: 200, height: 200, mimeType: 'image/png', fileSize: 1024 }],
    });
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { user: PROFILE }))
      .mockResolvedValueOnce(jsonResponse(503, { error: 'Cloudinary is not configured.' }));

    await renderEdit();
    await screen.findByDisplayValue('Elif Yılmaz');

    await fireEvent.press(screen.getByRole('button', { name: 'Change photo' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText('Photo uploads are not available right now. Save without a new photo, or try again later.'),
    ).toBeOnTheScreen();
  });
});

// "Who can see my clubs": two switches that make one club_visibility value (clubVisibilityFrom)
describe('EditProfileScreen club visibility (T-05, FR-80)', () => {
  const SHOW_CLUBS = 'Show my clubs on my profile';
  const SHOW_ROLES = 'Show my role in each club';
  const HELP = 'This only affects your profile. Club pages still list their members.';

  type SwitchState = { checked: boolean; disabled: boolean };

  // Finds each switch the way a screen reader does: by its name, on or off, and whether it can be used
  function expectSwitches(clubs: SwitchState, roles: SwitchState) {
    expect(screen.getByRole('switch', { name: SHOW_CLUBS, ...clubs })).toBeOnTheScreen();
    expect(screen.getByRole('switch', { name: SHOW_ROLES, ...roles })).toBeOnTheScreen();
  }

  // Flips a switch as the user would; a disabled switch cannot be flipped on a device
  async function flip(name: string) {
    const toggle = screen.getByRole('switch', { name });
    expect(toggle).toBeEnabled();
    await fireEvent(toggle, 'valueChange', !toggle.props.value);
  }

  async function renderWith(visibility: ClubVisibility) {
    const profile: UserProfile = { ...PROFILE, club_visibility: visibility };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { user: profile }));
    const callbacks = await renderEdit();
    await screen.findByDisplayValue('Elif Yılmaz');
    return { ...callbacks, profile };
  }

  function patchBody(): unknown {
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    if (!patch) throw new Error('PATCH /users/me was not sent');
    return JSON.parse(String(patch[1]?.body));
  }

  it('shows the section with both switches and says club pages still list members', async () => {
    await renderWith('clubs_and_roles');

    expect(screen.getByRole('header', { name: 'Who can see my clubs' })).toBeOnTheScreen();
    expect(screen.getAllByRole('switch')).toHaveLength(2);
    expect(screen.getByText(HELP)).toBeOnTheScreen();
  });

  it.each<[ClubVisibility, SwitchState, SwitchState]>([
    ['clubs_and_roles', { checked: true, disabled: false }, { checked: true, disabled: false }],
    ['clubs_only', { checked: true, disabled: false }, { checked: false, disabled: false }],
    ['hidden', { checked: false, disabled: false }, { checked: false, disabled: true }],
  ])('starts the switches from the saved setting "%s"', async (visibility, clubs, roles) => {
    await renderWith(visibility);

    expectSwitches(clubs, roles);
  });

  it.each<[ClubVisibility, boolean]>([
    ['clubs_and_roles', true],
    ['clubs_only', false],
  ])(
    'from "%s", turning the clubs off turns the roles switch off and greys it out; turning them on brings roles back to %s',
    async (visibility, rolesWereOn) => {
      await renderWith(visibility);

      await flip(SHOW_CLUBS);
      expectSwitches({ checked: false, disabled: false }, { checked: false, disabled: true });

      await flip(SHOW_CLUBS);
      expectSwitches({ checked: true, disabled: false }, { checked: rolesWereOn, disabled: false });
    },
  );

  it.each<[ClubVisibility, string[], ClubVisibility]>([
    ['clubs_and_roles', [SHOW_ROLES], 'clubs_only'],
    ['clubs_and_roles', [SHOW_CLUBS], 'hidden'],
    ['clubs_only', [SHOW_ROLES], 'clubs_and_roles'],
    ['clubs_only', [SHOW_CLUBS], 'hidden'],
    ['hidden', [SHOW_CLUBS], 'clubs_and_roles'],
    ['hidden', [SHOW_CLUBS, SHOW_ROLES], 'clubs_only'],
  ])('from "%s", flipping %j and saving sends club_visibility "%s" only', async (start, switches, expected) => {
    const { onSaved, profile } = await renderWith(start);
    const updated: UserProfile = { ...profile, club_visibility: expected };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { user: updated }));

    for (const name of switches) {
      await flip(name);
    }
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe('PATCH');
    expect(patchBody()).toEqual({ club_visibility: expected });
  });

  it.each<[ClubVisibility]>([['clubs_and_roles'], ['clubs_only'], ['hidden']])(
    'does not send club_visibility when the switches were not touched (saved setting "%s")',
    async (visibility) => {
      const { onSaved, profile } = await renderWith(visibility);
      const updated: UserProfile = { ...profile, name: 'Elif Demir' };
      fetchMock.mockResolvedValueOnce(jsonResponse(200, { user: updated }));

      await fireEvent.changeText(screen.getByLabelText('Full name'), 'Elif Demir');
      await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

      await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
      expect(patchBody()).toEqual({ name: 'Elif Demir' });
      expect(patchBody()).not.toHaveProperty('club_visibility');
    },
  );

  it('sends nothing when the switches are flipped back to where they started', async () => {
    const { onSaved, profile } = await renderWith('clubs_and_roles');

    await flip(SHOW_ROLES);
    await flip(SHOW_CLUBS);
    await flip(SHOW_CLUBS);
    await flip(SHOW_ROLES);
    expectSwitches({ checked: true, disabled: false }, { checked: true, disabled: false });
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(profile));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('names each switch for screen readers and flips it when its text is tapped, except the greyed-out one (NFR-13)', async () => {
    // Roles start off, so a tap that wrongly got through to the greyed-out switch would show later
    await renderWith('clubs_only');
    const label = (text: string) => screen.getByText(text, { includeHiddenElements: true });

    // The text is hidden from screen readers, which find the switch by the same words instead
    expect(screen.queryByText(SHOW_CLUBS)).toBeNull();
    expect(screen.queryByText(SHOW_ROLES)).toBeNull();

    await fireEvent.press(label(SHOW_CLUBS));
    expectSwitches({ checked: false, disabled: false }, { checked: false, disabled: true });

    // With the clubs hidden, tapping the roles text does nothing: roles are still off when the clubs come back
    await fireEvent.press(label(SHOW_ROLES));
    await fireEvent.press(label(SHOW_CLUBS));
    expectSwitches({ checked: true, disabled: false }, { checked: false, disabled: false });

    await fireEvent.press(label(SHOW_ROLES));
    expectSwitches({ checked: true, disabled: false }, { checked: true, disabled: false });
  });

  it('locks both switches while the profile is saving', async () => {
    const { onSaved, profile } = await renderWith('clubs_and_roles');
    let answerPatch!: (response: Response) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          answerPatch = resolve;
        }),
    );

    await flip(SHOW_ROLES);
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    expectSwitches({ checked: true, disabled: true }, { checked: false, disabled: true });

    const updated: UserProfile = { ...profile, club_visibility: 'clubs_only' };
    await act(async () => answerPatch(jsonResponse(200, { user: updated })));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
    expect(patchBody()).toEqual({ club_visibility: 'clubs_only' });
  });
});
