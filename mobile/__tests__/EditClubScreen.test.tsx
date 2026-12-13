import * as ImagePicker from 'expo-image-picker';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ClubDetail } from '../src/api/clubs';
import type { MembershipRole } from '../src/api/discover';
import EditClubScreen from '../src/screens/EditClubScreen';

// Edit club (FR-42): the Captain and Managers change the description, contact information and
// logo (JPEG, PNG or WebP, at most 10 MB). Only changed fields are sent.

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Automatic: 'automatic', Compatible: 'compatible', Current: 'current' },
}));

const OLD_LOGO = 'https://res.cloudinary.com/clublibrary/image/upload/v1/logos/robotics.png';

function club(role: MembershipRole, overrides: Partial<ClubDetail> = {}): ClubDetail {
  return {
    id: 2,
    name: 'ITU Robotics Team',
    kind: 'project_team',
    category: 'engineering',
    description: 'Autonomous mobile robots.',
    logo_url: null,
    contact_info: 'robotics@itu.edu.tr',
    member_count: 42,
    my_role: role,
    is_following: false,
    has_pending_membership_request: false,
    members: [],
    upcoming_events: [],
    past_events: [],
    ...overrides,
  };
}

const LOGO_SIGNATURE = {
  cloud_name: 'clublibrary',
  api_key: 'key-123',
  timestamp: 1765357200,
  signature: 'sig-club_logo',
  folder: 'clublibrary/logos',
  upload_type: 'upload',
  allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
  max_bytes: 10 * 1024 * 1024,
  upload_url: 'https://api.cloudinary.com/v1_1/clublibrary/image/upload',
};

// XMLHttpRequest does not exist in Jest: this stand-in plays Cloudinary and answers each upload
class FakeXHR {
  static sent: FakeXHR[] = [];
  static answer: (xhr: FakeXHR) => void = () => undefined;
  url = '';
  status = 0;
  responseText = '';
  upload: { onprogress: ((event: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = {
    onprogress: null,
  };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  open(_method: string, url: string) {
    this.url = url;
  }
  send() {
    FakeXHR.sent.push(this);
    FakeXHR.answer(this);
  }
  respond(status: number, body: unknown) {
    this.status = status;
    this.responseText = JSON.stringify(body);
    this.onload?.();
  }
}

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();
const realXhr = globalThis.XMLHttpRequest;

const requestKey = (input: RequestInfo | URL, init?: RequestInit) =>
  `${init?.method ?? 'GET'} ${String(input).replace(process.env.EXPO_PUBLIC_API_URL ?? '', '')}`;

function requests() {
  return fetchMock.mock.calls.map(([input, init]) => requestKey(input, init));
}

function sentBody(key: string): unknown {
  const call = fetchMock.mock.calls.filter(([input, init]) => requestKey(input, init) === key).at(-1);
  if (!call) throw new Error(`No ${key} request was made`);
  return JSON.parse(String(call[1]?.body));
}

type Handler = () => Response;
let routes: Record<string, Handler>;

beforeEach(() => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockReset();
  FakeXHR.sent = [];
  FakeXHR.answer = (xhr) =>
    xhr.respond(200, { secure_url: 'https://res.cloudinary.com/clublibrary/image/upload/v2/logos/new.png', public_id: 'clublibrary/logos/new' });
  globalThis.XMLHttpRequest = FakeXHR as unknown as typeof XMLHttpRequest;
  routes = {
    'GET /clubs/2': () => jsonResponse(200, { club: club('captain') }),
    'PATCH /clubs/2': () => jsonResponse(200, { club: { name: 'ITU Robotics Team' } }),
    'POST /uploads/sign': () => jsonResponse(200, LOGO_SIGNATURE),
  };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input, init) => {
    const handler = routes[requestKey(input, init)];
    if (!handler) throw new Error(`Unexpected request in test: ${requestKey(input, init)}`);
    return handler();
  });
  globalThis.fetch = fetchMock;
});

afterEach(() => {
  globalThis.XMLHttpRequest = realXhr;
});

function pickerReturns(asset: Partial<ImagePicker.ImagePickerAsset>) {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [{ uri: 'file:///cache/logo.png', width: 512, height: 512, type: 'image', ...asset } as ImagePicker.ImagePickerAsset],
  });
}

function makeCallbacks() {
  return { onSaved: jest.fn(), onCancel: jest.fn(), onSessionEnded: jest.fn() };
}

async function renderEdit(callbacks = makeCallbacks()) {
  await render(<EditClubScreen clubId={2} {...callbacks} />);
  await screen.findByDisplayValue('Autonomous mobile robots.');
  return callbacks;
}

async function save() {
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
}

describe('EditClubScreen (FR-42)', () => {
  it('puts the fields in a card of their own, under the card with the logo', async () => {
    await renderEdit();

    expect(screen.getAllByRole('header').map((header) => header.props.children)).toEqual(['Edit club', 'About the club']);
  });

  it('counts the characters of the description', async () => {
    await renderEdit();

    await fireEvent.changeText(screen.getByLabelText('Description'), '  Robots  ');
    expect(screen.getByText('6/5000')).toBeOnTheScreen();
  });

  it('fills in the club and sends only the description when only it changed', async () => {
    const { onSaved } = await renderEdit();
    expect(screen.getByText('ITU Robotics Team')).toBeOnTheScreen();
    expect(screen.getByLabelText('Contact information')).toHaveDisplayValue('robotics@itu.edu.tr');

    await fireEvent.changeText(screen.getByLabelText('Description'), '  Autonomous robots and rovers.  ');
    await save();

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(sentBody('PATCH /clubs/2')).toEqual({ description: 'Autonomous robots and rovers.' });
  });

  it('sends null for a contact that was emptied', async () => {
    const { onSaved } = await renderEdit();

    await fireEvent.changeText(screen.getByLabelText('Contact information'), '   ');
    await save();

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(sentBody('PATCH /clubs/2')).toEqual({ contact_info: null });
  });

  it('sends nothing when nothing changed', async () => {
    const { onSaved } = await renderEdit();

    await save();

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(requests()).toEqual(['GET /clubs/2']);
  });

  it('refuses a description over 5000 characters and a contact over 255 before sending', async () => {
    const { onSaved } = await renderEdit();

    await fireEvent.changeText(screen.getByLabelText('Description'), 'a'.repeat(5001));
    expect(screen.getByText('At most 5000 characters.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText('Description'), 'a'.repeat(5000));
    await fireEvent.changeText(screen.getByLabelText('Contact information'), 'b'.repeat(256));
    expect(screen.getByText('At most 255 characters.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await save();

    expect(onSaved).not.toHaveBeenCalled();
    expect(requests()).toEqual(['GET /clubs/2']);
  });

  it('uploads a new logo to media storage and saves its address (FR-42)', async () => {
    pickerReturns({ uri: 'file:///cache/new-logo.png', fileName: 'new-logo.png', mimeType: 'image/png', fileSize: 200_000 });
    const { onSaved } = await renderEdit();

    await fireEvent.press(screen.getByRole('link', { name: 'Choose a logo' }));
    expect(screen.getByLabelText('Club logo').props.source).toEqual({ uri: 'file:///cache/new-logo.png' });
    // Nothing is uploaded before Save
    expect(FakeXHR.sent).toHaveLength(0);
    await save();

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(sentBody('POST /uploads/sign')).toEqual({ purpose: 'club_logo' });
    expect(FakeXHR.sent.map((xhr) => xhr.url)).toEqual([LOGO_SIGNATURE.upload_url]);
    expect(sentBody('PATCH /clubs/2')).toEqual({
      logo_url: 'https://res.cloudinary.com/clublibrary/image/upload/v2/logos/new.png',
      logo_public_id: 'clublibrary/logos/new',
    });
  });

  it('removes the current logo with remove_logo', async () => {
    routes['GET /clubs/2'] = () => jsonResponse(200, { club: club('manager', { logo_url: OLD_LOGO }) });
    const { onSaved } = await renderEdit();
    expect(screen.getByLabelText('Club logo').props.source).toEqual({ uri: OLD_LOGO });

    await fireEvent.press(screen.getByRole('link', { name: 'Remove logo' }));
    expect(screen.queryByLabelText('Club logo')).toBeNull();
    expect(screen.getByRole('link', { name: 'Choose a logo' })).toBeOnTheScreen();
    await save();

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(sentBody('PATCH /clubs/2')).toEqual({ remove_logo: true });
  });

  it.each([
    ['a GIF', { fileName: 'party.gif', mimeType: 'image/gif', fileSize: 1000 }, 'Choose a JPEG, PNG or WebP image.'],
    ['an image over 10 MB', { fileName: 'huge.jpg', mimeType: 'image/jpeg', fileSize: 11 * 1024 * 1024 }, 'The logo is 11 MB. Choose an image of at most 10 MB.'],
  ])('refuses %s as the logo before uploading it', async (_case, asset, message) => {
    pickerReturns(asset);
    await renderEdit();

    await fireEvent.press(screen.getByRole('link', { name: 'Choose a logo' }));

    expect(screen.getByText(message)).toBeOnTheScreen();
    expect(screen.queryByLabelText('Club logo')).toBeNull();
    await save();
    expect(requests()).toEqual(['GET /clubs/2']);
  });

  it('says so when the photo library cannot be opened', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockRejectedValueOnce(new Error('No library'));
    await renderEdit();

    await fireEvent.press(screen.getByRole('link', { name: 'Choose a logo' }));

    expect(await screen.findByText('Could not open your photos. Try again.')).toBeOnTheScreen();
  });

  it('changes nothing when the picker is cancelled', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({ canceled: true, assets: null });
    await renderEdit();

    await fireEvent.press(screen.getByRole('link', { name: 'Choose a logo' }));

    expect(screen.queryByLabelText('Club logo')).toBeNull();
    expect(screen.getByRole('link', { name: 'Choose a logo' })).toBeOnTheScreen();
  });

  it("stays on the form and shows the server's reason when saving fails", async () => {
    routes['PATCH /clubs/2'] = () => jsonResponse(403, { error: 'Only the Captain or a Manager can edit this club.' });
    const { onSaved } = await renderEdit();

    await fireEvent.changeText(screen.getByLabelText('Description'), 'New text');
    await save();

    expect(await screen.findByText('Only the Captain or a Manager can edit this club.')).toBeOnTheScreen();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('says so and saves nothing when the logo upload fails', async () => {
    pickerReturns({ fileName: 'logo.png', mimeType: 'image/png', fileSize: 1000 });
    FakeXHR.answer = (xhr) => xhr.respond(400, { error: { message: 'Invalid image file' } });
    const { onSaved } = await renderEdit();

    await fireEvent.press(screen.getByRole('link', { name: 'Choose a logo' }));
    await save();

    expect(await screen.findByText('logo.png could not be uploaded. Try another file.')).toBeOnTheScreen();
    expect(onSaved).not.toHaveBeenCalled();
    expect(requests()).not.toContain('PATCH /clubs/2');
  });

  it.each<MembershipRole>(['member', 'student'])('tells a %s that only the Captain and Managers can edit (FR-40)', async (role) => {
    routes['GET /clubs/2'] = () => jsonResponse(200, { club: club(role) });
    await render(<EditClubScreen clubId={2} {...makeCallbacks()} />);

    expect(await screen.findByText('Only the Captain and Managers can edit this club.')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Description')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Choose a logo' })).toBeNull();
    // No Save that would only pretend to save
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('says the club does not exist for a 404', async () => {
    routes['GET /clubs/2'] = () => jsonResponse(404, { error: 'Club not found.' });
    await render(<EditClubScreen clubId={2} {...makeCallbacks()} />);

    expect(await screen.findByText('This club does not exist.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('closes with Cancel', async () => {
    const { onCancel } = await renderEdit();

    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
