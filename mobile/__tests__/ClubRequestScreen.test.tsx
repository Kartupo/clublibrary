import * as DocumentPicker from 'expo-document-picker';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import ClubRequestScreen from '../src/screens/ClubRequestScreen';
import { colors } from '../src/theme';

// Request a club or project team (M-17, FR-23, FR-24): name, type, category, description,
// contact and a proof (PDF, JPEG or PNG, at most 10 MB) that goes privately to media storage
// with a progress bar (FR-25, FR-65); a name an approved club already uses is refused (409).

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));

const PROOF_SIGNATURE = {
  cloud_name: 'clublibrary',
  api_key: 'key-123',
  timestamp: 1765357200,
  signature: 'sig-club_proof',
  folder: 'clublibrary/proofs',
  upload_type: 'authenticated',
  allowed_formats: ['pdf', 'jpg', 'jpeg', 'png'],
  max_bytes: 10 * 1024 * 1024,
  upload_url: 'https://api.cloudinary.com/v1_1/clublibrary/auto/upload',
};

type ProgressEventLike = { lengthComputable: boolean; loaded: number; total: number };

// XMLHttpRequest does not exist in Jest: this stand-in lets the test play Cloudinary
class FakeXHR {
  static sent: FakeXHR[] = [];
  static answer: ((xhr: FakeXHR) => void) | null = null;
  url = '';
  status = 0;
  responseText = '';
  upload: { onprogress: ((event: ProgressEventLike) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  open(_method: string, url: string) {
    this.url = url;
  }
  send() {
    FakeXHR.sent.push(this);
    FakeXHR.answer?.(this);
  }
  progress(loaded: number, total: number) {
    this.upload.onprogress?.({ lengthComputable: true, loaded, total });
  }
  respond(status: number, body: unknown) {
    this.status = status;
    this.responseText = JSON.stringify(body);
    this.onload?.();
  }
}

const UPLOADED = { secure_url: 'https://res.cloudinary.com/clublibrary/raw/authenticated/s--x--/proofs/approval.pdf', public_id: 'clublibrary/proofs/approval', bytes: 245760 };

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
  jest.mocked(DocumentPicker.getDocumentAsync).mockReset();
  FakeXHR.sent = [];
  FakeXHR.answer = (xhr) => xhr.respond(200, UPLOADED);
  globalThis.XMLHttpRequest = FakeXHR as unknown as typeof XMLHttpRequest;
  routes = {
    'POST /uploads/sign': () => jsonResponse(200, PROOF_SIGNATURE),
    'POST /club-requests': () =>
      jsonResponse(201, {
        club_request: { id: 81, name: 'İTÜ Drone Takımı', kind: 'project_team', category: 'engineering', status: 'pending' },
      }),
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

function pickerReturns(asset: Partial<DocumentPicker.DocumentPickerAsset>) {
  jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [
      {
        uri: 'file:///cache/approval.pdf',
        name: 'approval.pdf',
        mimeType: 'application/pdf',
        size: 245760,
        lastModified: 0,
        ...asset,
      } as DocumentPicker.DocumentPickerAsset,
    ],
  });
}

function makeCallbacks() {
  return { onSent: jest.fn(), onCancel: jest.fn(), onSessionEnded: jest.fn() };
}

async function renderRequest(callbacks = makeCallbacks()) {
  await render(<ClubRequestScreen {...callbacks} />);
  return callbacks;
}

async function fillForm() {
  await fireEvent.press(screen.getByRole('radio', { name: 'Project Team' }));
  await fireEvent.changeText(screen.getByLabelText('Name'), '  İTÜ Drone Takımı ');
  await fireEvent.press(screen.getByRole('button', { name: /^Category: / }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Engineering' }));
  await fireEvent.changeText(screen.getByLabelText('Description'), ' Autonomous drones for search and rescue. ');
  await fireEvent.changeText(screen.getByLabelText('Contact information (optional)'), 'drone@itu.edu.tr');
  pickerReturns({});
  await fireEvent.press(screen.getByRole('button', { name: 'Add proof' }));
}

async function send() {
  await fireEvent.press(screen.getByRole('button', { name: 'Send request' }));
}

describe('ClubRequestScreen (M-17, FR-23, FR-24)', () => {
  it('groups the fields into one card per topic', async () => {
    await renderRequest();

    expect(screen.getAllByRole('header').map((header) => header.props.children)).toEqual(['New club or team', 'The club or team', 'Proof']);
  });

  it('uploads the proof privately, then sends the request and leaves the form', async () => {
    const { onSent } = await renderRequest();
    expect(screen.getByRole('header', { name: 'New club or team' })).toBeOnTheScreen();
    // A club unless the user chooses a project team
    expect(screen.getByRole('radio', { name: 'Club' })).toBeChecked();

    await fillForm();
    expect(jest.mocked(DocumentPicker.getDocumentAsync)).toHaveBeenCalledWith(
      expect.objectContaining({ type: ['application/pdf', 'image/jpeg', 'image/png'], multiple: false }),
    );
    expect(screen.getByRole('radio', { name: 'Project Team' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Category: Engineering' })).toBeOnTheScreen();
    // The file takes the place of the button
    expect(screen.getByText('approval.pdf')).toBeOnTheScreen();
    expect(screen.getByText('0.2 MB')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Add proof' })).toBeNull();
    await send();

    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1));
    expect(sentBody('POST /uploads/sign')).toEqual({ purpose: 'club_proof' });
    expect(FakeXHR.sent.map((xhr) => xhr.url)).toEqual([PROOF_SIGNATURE.upload_url]);
    expect(sentBody('POST /club-requests')).toEqual({
      name: 'İTÜ Drone Takımı',
      kind: 'project_team',
      category: 'engineering',
      description: 'Autonomous drones for search and rescue.',
      contact_info: 'drone@itu.edu.tr',
      proof_url: UPLOADED.secure_url,
      proof_public_id: UPLOADED.public_id,
      proof_size_bytes: UPLOADED.bytes,
    });
  });

  it('shows the progress of the proof upload and is busy until the request is sent (FR-65)', async () => {
    FakeXHR.answer = null;
    const { onSent } = await renderRequest();
    await fillForm();

    await send();
    await waitFor(() => expect(FakeXHR.sent).toHaveLength(1));

    expect(screen.getByRole('button', { name: 'Send request' })).toBeBusy();
    expect(screen.getByRole('progressbar', { name: 'approval.pdf upload' })).toHaveAccessibilityValue({ now: 0 });
    await act(async () => FakeXHR.sent[0].progress(98304, 245760));
    expect(screen.getByRole('progressbar', { name: 'approval.pdf upload' })).toHaveAccessibilityValue({ now: 40 });
    expect(screen.getByText('40%')).toBeOnTheScreen();
    expect(requests()).not.toContain('POST /club-requests');

    await act(async () => FakeXHR.sent[0].respond(200, UPLOADED));

    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1));
  });

  it('names every missing field before uploading anything', async () => {
    const { onSent } = await renderRequest();

    await send();

    expect(screen.getByText('Enter the club or team name')).toBeOnTheScreen();
    // The dropdown's placeholder and, under it, the error
    expect(screen.getAllByText('Choose a category')).toHaveLength(2);
    expect(screen.getByText('Attach a proof: a PDF, JPEG or PNG of at most 10 MB')).toBeOnTheScreen();
    expect(requests()).toEqual([]);
    expect(FakeXHR.sent).toHaveLength(0);
    expect(onSent).not.toHaveBeenCalled();
  });

  it('refuses a name over 150 characters', async () => {
    await renderRequest();
    await fillForm();

    await fireEvent.changeText(screen.getByLabelText('Name'), 'a'.repeat(151));
    await send();

    expect(screen.getByText('At most 150 characters')).toBeOnTheScreen();
    expect(requests()).toEqual([]);
  });

  it.each([
    ['a Word document', { name: 'approval.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }, 'The proof must be a PDF, JPEG or PNG file.'],
    ['a PDF over 10 MB', { name: 'scan.pdf', size: 12 * 1024 * 1024 }, 'The proof is 12 MB. Choose a file of at most 10 MB.'],
  ])('refuses %s as the proof before uploading it (FR-24)', async (_case, asset, message) => {
    await renderRequest();
    pickerReturns(asset);

    await fireEvent.press(screen.getByRole('button', { name: 'Add proof' }));

    expect(screen.getByText(message)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Add proof' })).toBeOnTheScreen();
    expect(FakeXHR.sent).toHaveLength(0);
  });

  it('adds the proof with a terracotta button, and brings it back when the file is removed', async () => {
    await renderRequest();
    expect(screen.getByRole('button', { name: 'Add proof' })).toHaveStyle({ backgroundColor: colors.accent });

    pickerReturns({});
    await fireEvent.press(screen.getByRole('button', { name: 'Add proof' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Remove approval.pdf' }));

    expect(screen.queryByText('approval.pdf')).toBeNull();
    expect(screen.getByRole('button', { name: 'Add proof' })).toBeOnTheScreen();
    // Removed, so the request has no proof any more
    await send();
    expect(screen.getByText('Attach a proof: a PDF, JPEG or PNG of at most 10 MB')).toBeOnTheScreen();
  });

  it('drops the category error once one is chosen from the dropdown', async () => {
    await renderRequest();
    await send();

    await fireEvent.press(screen.getByRole('button', { name: 'Category: not chosen' }));
    expect(screen.getAllByRole('radio', { name: /^(?!Club$|Project Team$)/ })).toHaveLength(11);
    await fireEvent.press(screen.getByRole('radio', { name: 'Music' }));

    expect(screen.getByRole('button', { name: 'Category: Music' })).toBeOnTheScreen();
    expect(screen.queryByText('Choose a category')).toBeNull();
  });

  it('says so when the file picker cannot be opened', async () => {
    jest.mocked(DocumentPicker.getDocumentAsync).mockRejectedValueOnce(new Error('No picker'));
    await renderRequest();

    await fireEvent.press(screen.getByRole('button', { name: 'Add proof' }));

    expect(await screen.findByText('Could not open your files. Try again.')).toBeOnTheScreen();
  });

  it('shows the server reason under the name when an approved club already uses it (FR-24)', async () => {
    routes['POST /club-requests'] = () => jsonResponse(409, { error: 'A club with this name already exists.' });
    const { onSent } = await renderRequest();
    await fillForm();

    await send();

    await waitFor(() => expect(screen.getByLabelText('Name').props.accessibilityHint).toBe('A club with this name already exists.'));
    // Under the Name field, and in the message of the Send button
    expect(screen.getAllByText('A club with this name already exists.')).toHaveLength(2);
    expect(onSent).not.toHaveBeenCalled();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('stays on the form and says why when the proof cannot be uploaded', async () => {
    FakeXHR.answer = (xhr) => xhr.respond(400, { error: { message: 'Invalid file' } });
    const { onSent } = await renderRequest();
    await fillForm();

    await send();

    expect(await screen.findByText('approval.pdf could not be uploaded. Try another file.')).toBeOnTheScreen();
    expect(requests()).not.toContain('POST /club-requests');
    expect(onSent).not.toHaveBeenCalled();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByRole('button', { name: 'Send request' })).toBeEnabled();
  });

  it('ends the session when sending answers 401 (FR-15)', async () => {
    routes['POST /uploads/sign'] = () => jsonResponse(401, { error: 'Your session has ended. Please log in again.' });
    const { onSessionEnded, onSent } = await renderRequest();
    await fillForm();

    await send();

    await waitFor(() => expect(onSessionEnded).toHaveBeenCalledWith('Your session has ended. Please log in again.'));
    expect(onSent).not.toHaveBeenCalled();
  });

  it('closes with Cancel', async () => {
    const { onCancel } = await renderRequest();

    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('ClubRequestScreen sending again', () => {
  it('sends the proof it already uploaded when the request is sent again, without uploading it twice', async () => {
    routes['POST /club-requests'] = () => jsonResponse(409, { error: 'A club with this name already exists.' });
    const { onSent } = await renderRequest();
    await fillForm();
    await send();
    await waitFor(() => expect(screen.getByLabelText('Name').props.accessibilityHint).toBe('A club with this name already exists.'));
    expect(FakeXHR.sent).toHaveLength(1);

    // A new name, and the same proof
    routes['POST /club-requests'] = () =>
      jsonResponse(201, {
        club_request: { id: 82, name: 'ITU Rocket Team', kind: 'project_team', category: 'engineering', status: 'pending' },
      });
    await fireEvent.changeText(screen.getByLabelText('Name'), 'ITU Rocket Team');
    await send();

    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1));
    expect(FakeXHR.sent).toHaveLength(1);
    expect(requests().filter((key) => key === 'POST /club-requests')).toHaveLength(2);
  });
});
