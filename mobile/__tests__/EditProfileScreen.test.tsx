import * as ImagePicker from 'expo-image-picker';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { AccessibilityInfo, ScrollView } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { PHOTO_MAX_BYTES, type ClubVisibility, type UserProfile } from '../src/api/users';
import EditProfileScreen from '../src/screens/EditProfileScreen';
import { colors, spacing } from '../src/theme';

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

async function renderEdit(
  overrides?: Partial<{ onSaved: jest.Mock; onCancel: jest.Mock; onSessionEnded: jest.Mock; focusSection: 'visibility' }>,
) {
  const onSaved = overrides?.onSaved ?? jest.fn();
  const onCancel = overrides?.onCancel ?? jest.fn();
  const onSessionEnded = overrides?.onSessionEnded ?? jest.fn();
  await render(
    <EditProfileScreen
      onSaved={onSaved}
      onCancel={onCancel}
      onSessionEnded={onSessionEnded}
      focusSection={overrides?.focusSection}
    />,
  );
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

    await fireEvent.changeText(screen.getByLabelText('Full name'), '  Elif Demir ');
    await fireEvent.press(screen.getByRole('button', { name: 'Year of study: 3rd year' }));
    await fireEvent.press(screen.getByRole('radio', { name: '4th year' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Remove robotics' }));
    // Typed but not added with Add: Save takes it along
    await fireEvent.changeText(screen.getByLabelText('Add an interest'), ' photography ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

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

  it('offers the years of study in a dropdown with the current one checked', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { user: PROFILE }));
    await renderEdit();
    await screen.findByDisplayValue('Elif Yılmaz');

    // Closed: one field with the answer instead of a button per year
    expect(screen.queryByRole('radio')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Year of study: 3rd year' }));

    const names = ['Not set', 'Prep year', '1st year', '2nd year', '3rd year', '4th year', '5th year', '6th year', '7th year', '8th year'];
    expect(screen.getAllByRole('radio')).toHaveLength(names.length);
    for (const name of names) {
      const radio = screen.getByRole('radio', { name });
      if (name === '3rd year') expect(radio).toBeChecked();
      else expect(radio).not.toBeChecked();
    }
  });

  // 0 is a year of its own (prep), not the same as no year
  it.each<[string, number | null, string, number | null]>([
    ['Not set', null, 'Prep year', 0],
    ['Prep year', 0, 'Not set', null],
  ])('changes the year of study from "%s" (%s) to "%s" (%s)', async (from, before, to, after) => {
    const profile: UserProfile = { ...PROFILE, study_year: before };
    const updated: UserProfile = { ...PROFILE, study_year: after };
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { user: profile }))
      .mockResolvedValueOnce(jsonResponse(200, { user: updated }));
    const { onSaved } = await renderEdit();
    await screen.findByDisplayValue('Elif Yılmaz');

    await fireEvent.press(screen.getByRole('button', { name: `Year of study: ${from}` }));
    await fireEvent.press(screen.getByRole('radio', { name: to }));
    expect(screen.getByRole('button', { name: `Year of study: ${to}` })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ study_year: after });
  });

  it('skips PATCH /users/me when nothing was changed', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { user: PROFILE }));
    const { onSaved } = await renderEdit();

    await screen.findByDisplayValue('Elif Yılmaz');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(PROFILE));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('validates an empty name before saving', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { user: PROFILE }));
    await renderEdit();

    await screen.findByDisplayValue('Elif Yılmaz');
    await fireEvent.changeText(screen.getByLabelText('Full name'), '   ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByText('Enter your full name')).toBeOnTheScreen();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows the interests as tags with their number, and saves the ones added and removed', async () => {
    const updated: UserProfile = { ...PROFILE, interests: 'robotics, Music' };
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { user: PROFILE }))
      .mockResolvedValueOnce(jsonResponse(200, { user: updated }));
    const { onSaved } = await renderEdit();
    await screen.findByDisplayValue('Elif Yılmaz');
    expect(screen.getByRole('header', { name: 'Interests' })).toBeOnTheScreen();
    expect(screen.getByText('2 tags')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Remove AI' }));
    expect(screen.getByText('1 tag')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add Music' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ interests: 'robotics, Music' });
  });

  it('refuses interests that are too long together and scrolls to them, since Save is in the header', async () => {
    const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { user: PROFILE }));
    await renderEdit();
    await screen.findByDisplayValue('Elif Yılmaz');
    const interestsSection = screen.getByRole('header', { name: 'Interests' }).parent!.parent!;
    await fireEvent.layout(interestsSection, { y: 500, width: 360, height: 300 });

    await fireEvent.changeText(screen.getByLabelText('Add an interest'), 'a'.repeat(500));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByText('Use at most 500 characters')).toBeOnTheScreen();
    expect(scrollTo).toHaveBeenCalledWith({ y: 500 - spacing.md, animated: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('has Save and Cancel in the header, and colours the photo buttons', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { user: PROFILE }));
    const { onCancel } = await renderEdit();
    // Nothing to save until the profile has loaded
    await screen.findByDisplayValue('Elif Yılmaz');

    const header = screen.getByRole('header', { name: 'Edit profile' }).parent!.parent!;
    expect(within(header).getByRole('button', { name: 'Save' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Change photo' })).toHaveStyle({ backgroundColor: colors.successWash });
    expect(screen.getByRole('button', { name: 'Remove photo' })).toHaveStyle({ backgroundColor: colors.errorWash });

    await fireEvent.press(within(header).getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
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

    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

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
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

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
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('Photo uploads are not available right now. Save without a new photo, or try again later.'),
    ).toBeOnTheScreen();
  });
});

// "Who can see my clubs": two switches that make one club_visibility value (clubVisibilityFrom)
describe('EditProfileScreen club visibility (T-05, FR-80)', () => {
  const SHOW_CLUBS = 'Show my clubs on my profile';
  const SHOW_ROLES = 'Show my role in each club';
  const HELP =
    "Club member lists follow this too, but a club's Captain is always listed. Captains and Managers still see all their members.";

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
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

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
      await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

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
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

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
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expectSwitches({ checked: true, disabled: true }, { checked: false, disabled: true });

    const updated: UserProfile = { ...profile, club_visibility: 'clubs_only' };
    await act(async () => answerPatch(jsonResponse(200, { user: updated })));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
    expect(patchBody()).toEqual({ club_visibility: 'clubs_only' });
  });
});

describe('EditProfileScreen summary of what others see (T-05, FR-80)', () => {
  const BOTH = 'Other students see your name, photo, department, year, interests, clubs and roles.';
  const CLUBS = 'Other students see your name, photo, department, year, interests and clubs, but not your roles.';
  const NONE = 'Other students see your name, photo, department, year and interests, but not your clubs.';

  it.each<[UserProfile['club_visibility'], string]>([
    ['clubs_and_roles', BOTH],
    ['clubs_only', CLUBS],
    ['hidden', NONE],
  ])('says what others see under the switches when the setting is %s', async (club_visibility, text) => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { user: { ...PROFILE, club_visibility } }));
    await renderEdit();
    await screen.findByDisplayValue('Elif Yılmaz');

    const section = screen.getByRole('header', { name: 'Who can see my clubs' }).parent!.parent!;
    expect(within(section).getByText(text)).toBeOnTheScreen();
    expect(screen.getAllByText(/^Other students see/)).toHaveLength(1);
  });

  it('follows the switches before anything is saved', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { user: PROFILE }));
    await renderEdit();
    await screen.findByDisplayValue('Elif Yılmaz');

    await fireEvent(screen.getByRole('switch', { name: 'Show my role in each club' }), 'valueChange', false);
    expect(screen.getByText(CLUBS)).toBeOnTheScreen();
    await fireEvent(screen.getByRole('switch', { name: 'Show my clubs on my profile' }), 'valueChange', false);
    expect(screen.getByText(NONE)).toBeOnTheScreen();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

// The Profile tab can open the form at "Who can see my clubs" (/profile/edit?section=visibility)
describe('EditProfileScreen opened at the club visibility section (T-05, FR-80)', () => {
  // React Native's Jest preset mocks ScrollView with one jest.fn scrollTo shared by every
  // ScrollView; jest.clearAllMocks() in beforeEach empties it between tests
  const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
  const SECTION_Y = 640;
  const SCROLLED_Y = SECTION_Y - spacing.md;

  // Jest draws nothing, so the tests report the layout as React Native does once the form is
  // drawn: the section's place in the page
  function section(): TestInstance {
    const found = screen.getByRole('header', { name: 'Who can see my clubs' }).parent?.parent;
    if (!found) throw new Error('The "Who can see my clubs" header is not in a section');
    return found;
  }
  const measure = (y = SECTION_Y) => fireEvent.layout(section(), { y, width: 320, height: 190 });

  // The scroll waits a frame for the form to be drawn; requestAnimationFrame is a 0 ms timer in Jest
  async function nextFrame() {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }

  async function renderLoaded(focusSection?: 'visibility') {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { user: PROFILE }));
    await renderEdit({ focusSection });
    await screen.findByDisplayValue('Elif Yılmaz');
    // The right View was found: the switches are in the section
    expect(within(section()).getByRole('switch', { name: 'Show my clubs on my profile' })).toBeOnTheScreen();
  }

  it('scrolls once the section is measured, leaving a gap above it', async () => {
    await renderLoaded('visibility');
    expect(scrollTo).not.toHaveBeenCalled();

    await measure();
    await nextFrame();
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ y: SCROLLED_Y, animated: true });
    // Screen readers move there too, not to the top of the form
    expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledWith(expect.anything(), 'focus');
  });

  it('does not scroll again when the form changes size later, e.g. while typing', async () => {
    await renderLoaded('visibility');
    await measure();
    await nextFrame();
    expect(scrollTo).toHaveBeenCalledTimes(1);

    // More interests make the field above taller, and the section moves down
    await fireEvent.changeText(screen.getByLabelText('Add an interest'), 'photography, volleyball, chess,');
    await measure(SECTION_Y + 48);
    await nextFrame();

    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('stays at the top when opened without a section', async () => {
    await renderLoaded();
    await measure();
    await nextFrame();

    expect(scrollTo).not.toHaveBeenCalled();
    expect(AccessibilityInfo.sendAccessibilityEvent).not.toHaveBeenCalled();
  });

  it('jumps to the section without animating when Reduce Motion is on', async () => {
    // Asked once, when the screen appears; the setting is asked again (and is off) in later tests
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValueOnce(true);
    await renderLoaded('visibility');

    await measure();
    await nextFrame();

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ y: SCROLLED_Y, animated: false });
  });
});
