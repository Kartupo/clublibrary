import * as ImagePicker from 'expo-image-picker';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { Post } from '../src/api/posts';
import type { MyClubs } from '../src/api/users';
import PostComposerScreen from '../src/screens/PostComposerScreen';

// New post and edit post (M-08, FR-63 to FR-66): text, photos and videos on behalf of a club
// the user is Captain or Manager of. Files are checked before they upload (FR-64) and go
// straight to media storage on Publish, each with a progress bar (FR-65).

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Automatic: 'automatic', Compatible: 'compatible', Current: 'current' },
}));

const AI = { id: 1, name: 'İTÜ Yapay Zeka Kulübü', kind: 'club', category: 'technology', logo_url: null } as const;
const ROBOTICS = { id: 2, name: 'ITU Robotics Team', kind: 'project_team', category: 'engineering', logo_url: null } as const;
const CHESS = { id: 3, name: 'İTÜ Satranç Kulübü', kind: 'club', category: 'social', logo_url: null } as const;

const CAPTAIN_OF_ROBOTICS: MyClubs = {
  memberships: [
    { club: ROBOTICS, role: 'captain', joined_at: null },
    { club: CHESS, role: 'member', joined_at: null },
  ],
  following: [],
  pending_requests: [],
};

const MANAGES_TWO: MyClubs = {
  memberships: [
    { club: ROBOTICS, role: 'captain', joined_at: null },
    { club: AI, role: 'manager', joined_at: null },
    { club: CHESS, role: 'member', joined_at: null },
  ],
  following: [],
  pending_requests: [],
};

const IMAGE_URL = 'https://res.cloudinary.com/clublibrary/image/upload/v1/clublibrary/posts/rover.jpg';
const VIDEO_URL = 'https://res.cloudinary.com/clublibrary/video/upload/v1/clublibrary/posts/launch.mp4';

// A post with a photo and a video, sent in storage order: the video comes first
const POST: Post = {
  id: 7,
  club_id: 2,
  body: 'Rover passed its outdoor test!',
  media: [
    { id: 11, media_type: 'image', url: IMAGE_URL, position: 1, public_id: 'clublibrary/posts/rover' },
    { id: 12, media_type: 'video', url: VIDEO_URL, position: 0, public_id: 'clublibrary/posts/launch' },
  ],
  like_count: 3,
  comment_count: 1,
  liked: false,
  created_at: '2026-12-06T12:00:00Z',
  updated_at: '2026-12-06T12:00:00Z',
  club: ROBOTICS,
};

function signature(purpose: string) {
  const video = purpose === 'post_video';
  return {
    cloud_name: 'clublibrary',
    api_key: 'key-123',
    timestamp: 1765357200,
    signature: `sig-${purpose}`,
    folder: 'clublibrary/posts',
    upload_type: 'upload',
    allowed_formats: video ? ['mp4', 'mov'] : ['jpg', 'jpeg', 'png', 'webp'],
    max_bytes: (video ? 50 : 10) * 1024 * 1024,
    upload_url: `https://api.cloudinary.com/v1_1/clublibrary/${video ? 'video' : 'image'}/upload`,
  };
}

type ProgressEventLike = { lengthComputable: boolean; loaded: number; total: number };

// XMLHttpRequest does not exist in Jest: this stand-in lets the test play Cloudinary
class FakeXHR {
  static sent: FakeXHR[] = [];
  // When set, each upload is answered as soon as it is sent
  static answer: ((xhr: FakeXHR, index: number) => void) | null = null;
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
    FakeXHR.answer?.(this, FakeXHR.sent.length);
  }
  progress(loaded: number, total: number) {
    this.upload.onprogress?.({ lengthComputable: true, loaded, total });
  }
  respond(status: number, body: unknown) {
    this.status = status;
    this.responseText = JSON.stringify(body);
    this.onload?.();
  }
  succeed(index: number) {
    this.respond(200, uploaded(index));
  }
}

// What Cloudinary answers for the n-th upload of a test
function uploaded(index: number) {
  return {
    secure_url: `https://res.cloudinary.com/clublibrary/image/upload/v1/clublibrary/posts/upload-${index}.jpg`,
    public_id: `clublibrary/posts/upload-${index}`,
    format: 'jpg',
    bytes: 1000 * index,
  };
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

type Handler = (init?: RequestInit) => Response | Promise<Response>;
let routes: Record<string, Handler>;

beforeEach(() => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockReset();
  FakeXHR.sent = [];
  FakeXHR.answer = (xhr, index) => xhr.succeed(index);
  globalThis.XMLHttpRequest = FakeXHR as unknown as typeof XMLHttpRequest;
  routes = {
    'GET /users/me/clubs': () => jsonResponse(200, CAPTAIN_OF_ROBOTICS),
    'POST /uploads/sign': (init) => jsonResponse(200, signature((JSON.parse(String(init?.body)) as { purpose: string }).purpose)),
    'POST /clubs/2/posts': () => jsonResponse(201, { post: { id: 77 } }),
    'POST /clubs/1/posts': () => jsonResponse(201, { post: { id: 78 } }),
    'GET /posts/7': () => jsonResponse(200, { post: POST }),
    'GET /clubs/2/my-role': () => jsonResponse(200, { role: 'manager' }),
    'PATCH /posts/7': () => jsonResponse(200, { post: { id: 7 } }),
  };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input, init) => {
    const handler = routes[requestKey(input, init)];
    if (!handler) throw new Error(`Unexpected request in test: ${requestKey(input, init)}`);
    return handler(init);
  });
  globalThis.fetch = fetchMock;
});

afterEach(() => {
  globalThis.XMLHttpRequest = realXhr;
});

type Asset = Partial<ImagePicker.ImagePickerAsset>;

function photo(name: string, size = 2 * 1024 * 1024): Asset {
  return { uri: `file:///cache/${name}`, fileName: name, mimeType: 'image/jpeg', fileSize: size, type: 'image' };
}

function video(name: string, size = 30 * 1024 * 1024): Asset {
  return { uri: `file:///cache/${name}`, fileName: name, mimeType: 'video/mp4', fileSize: size, type: 'video' };
}

function pickerReturns(...assets: Asset[]) {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
    canceled: false,
    assets: assets.map((asset) => ({ width: 800, height: 600, ...asset }) as ImagePicker.ImagePickerAsset),
  });
}

// The selection limit the last picker was opened with
function pickerLimit() {
  return jest.mocked(ImagePicker.launchImageLibraryAsync).mock.calls.at(-1)?.[0]?.selectionLimit;
}

function makeCallbacks() {
  return { onSaved: jest.fn(), onCancel: jest.fn(), onSessionEnded: jest.fn() };
}

async function renderCreate(clubId?: number, callbacks = makeCallbacks()) {
  await render(<PostComposerScreen mode="create" clubId={clubId} {...callbacks} />);
  await screen.findByLabelText('Text');
  return callbacks;
}

async function renderEdit(callbacks = makeCallbacks()) {
  await render(<PostComposerScreen mode="edit" postId={7} {...callbacks} />);
  await screen.findByDisplayValue('Rover passed its outdoor test!');
  return callbacks;
}

async function addMedia(...assets: Asset[]) {
  pickerReturns(...assets);
  await fireEvent.press(screen.getByRole('button', { name: 'Add photos or videos' }));
}

async function publish() {
  await fireEvent.press(screen.getByRole('button', { name: 'Publish' }));
}

// The header's Cancel (X); a dialog that is open has a Cancel button of its own after it
const headerCancel = () => screen.getAllByRole('button', { name: 'Cancel' })[0];

function confirmButton(name: string) {
  const buttons = screen.getAllByRole('button', { name });
  return buttons[buttons.length - 1];
}

const signRequests = () => requests().filter((key) => key === 'POST /uploads/sign');

describe('PostComposerScreen: new post (M-08, FR-63)', () => {
  it('groups the text and the files into two cards, and counts the files beside the title', async () => {
    await renderCreate();

    expect(screen.getAllByRole('header').map((header) => header.props.children)).toEqual(['New post', 'The post', 'Photos and videos']);
    expect(screen.getByText('0/10')).toBeOnTheScreen();
  });

  it('posts as the only club the user manages, and publishes text', async () => {
    const { onSaved } = await renderCreate();

    expect(screen.getByRole('header', { name: 'New post' })).toBeOnTheScreen();
    expect(screen.getByText('Posting as ITU Robotics Team')).toBeOnTheScreen();
    expect(screen.queryByRole('radiogroup')).toBeNull();

    await fireEvent.changeText(screen.getByLabelText('Text'), '  The rover drives itself now!  ');
    expect(screen.getByText('28/10000')).toBeOnTheScreen();
    await publish();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(77));
    expect(sentBody('POST /clubs/2/posts')).toEqual({ body: 'The rover drives itself now!', media: [] });
  });

  it('asks for the club to post as only after Publish is pressed, when the user manages several', async () => {
    routes['GET /users/me/clubs'] = () => jsonResponse(200, MANAGES_TWO);
    const { onSaved } = await renderCreate();

    // Only the clubs the user is Captain or Manager of
    expect(screen.getByRole('radio', { name: 'ITU Robotics Team' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'İTÜ Yapay Zeka Kulübü' })).not.toBeChecked();
    expect(screen.queryByRole('radio', { name: 'İTÜ Satranç Kulübü' })).toBeNull();
    // Not flagged on arrival
    expect(screen.queryByText('Choose the club to post as')).toBeNull();

    await fireEvent.changeText(screen.getByLabelText('Text'), 'Seminar on Friday');
    await publish();

    expect(screen.getByText('Choose the club to post as')).toBeOnTheScreen();
    expect(requests()).toEqual(['GET /users/me/clubs']);

    await fireEvent.press(screen.getByRole('radio', { name: 'İTÜ Yapay Zeka Kulübü' }));
    expect(screen.queryByText('Choose the club to post as')).toBeNull();
    await publish();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(78));
    expect(sentBody('POST /clubs/1/posts')).toEqual({ body: 'Seminar on Friday', media: [] });
  });

  it('starts on the club it was opened from', async () => {
    routes['GET /users/me/clubs'] = () => jsonResponse(200, MANAGES_TWO);
    const { onSaved } = await renderCreate(AI.id);

    expect(screen.getByRole('radio', { name: 'İTÜ Yapay Zeka Kulübü' })).toBeChecked();
    await fireEvent.changeText(screen.getByLabelText('Text'), 'Hello');
    await publish();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(78));
  });

  it('tells a user who manages no club that only Captains and Managers can post (FR-40)', async () => {
    routes['GET /users/me/clubs'] = () =>
      jsonResponse(200, { memberships: [{ club: CHESS, role: 'member', joined_at: null }], following: [], pending_requests: [] });
    await render(<PostComposerScreen mode="create" {...makeCallbacks()} />);

    expect(
      await screen.findByText('Only the Captain and Managers of a club can post. You do not manage a club yet.'),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
    expect(screen.queryByLabelText('Text')).toBeNull();
  });

  it('refuses an empty post before sending anything', async () => {
    await renderCreate();

    await fireEvent.changeText(screen.getByLabelText('Text'), '   ');
    await publish();

    expect(screen.getByText('Write something or add a photo or video')).toBeOnTheScreen();
    expect(requests()).toEqual(['GET /users/me/clubs']);

    // Typing takes the message away
    await fireEvent.changeText(screen.getByLabelText('Text'), 'H');
    expect(screen.queryByText('Write something or add a photo or video')).toBeNull();
  });

  it('refuses a text over 10000 characters', async () => {
    await renderCreate();

    await fireEvent.changeText(screen.getByLabelText('Text'), 'a'.repeat(10001));
    expect(screen.getByText('At most 10000 characters')).toBeOnTheScreen();
    expect(screen.getByText('10001/10000')).toBeOnTheScreen();
    await publish();

    expect(screen.getByText('A post can be at most 10000 characters')).toBeOnTheScreen();
    expect(requests()).toEqual(['GET /users/me/clubs']);
  });
});

describe('PostComposerScreen photos and videos (FR-64, FR-65)', () => {
  it('uploads each file with a progress bar on Publish, then sends them in order', async () => {
    FakeXHR.answer = null;
    const { onSaved } = await renderCreate();

    await addMedia(photo('rover.jpg'), video('launch.mp4'));
    expect(pickerLimit()).toBe(10);
    expect(screen.getByLabelText('Photo 1')).toBeOnTheScreen();
    expect(screen.getByLabelText('Video 2')).toBeOnTheScreen();
    expect(screen.getByText('2/10')).toBeOnTheScreen();
    // Nothing goes up before Publish
    expect(FakeXHR.sent).toHaveLength(0);

    await publish();
    await waitFor(() => expect(FakeXHR.sent).toHaveLength(1));
    expect(screen.getByRole('progressbar', { name: 'Photo 1 upload' })).toHaveAccessibilityValue({ now: 0 });
    await act(async () => FakeXHR.sent[0].progress(1, 2));
    expect(screen.getByRole('progressbar', { name: 'Photo 1 upload' })).toHaveAccessibilityValue({ now: 50 });
    await act(async () => FakeXHR.sent[0].succeed(1));

    await waitFor(() => expect(FakeXHR.sent).toHaveLength(2));
    expect(FakeXHR.sent[1].url).toBe('https://api.cloudinary.com/v1_1/clublibrary/video/upload');
    expect(screen.getByRole('progressbar', { name: 'Video 2 upload' })).toBeOnTheScreen();
    expect(screen.queryByRole('progressbar', { name: 'Photo 1 upload' })).toBeNull();
    await act(async () => FakeXHR.sent[1].succeed(2));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(77));
    expect(fetchMock.mock.calls.filter(([input, init]) => requestKey(input, init) === 'POST /uploads/sign').map(([, init]) => JSON.parse(String(init?.body)))).toEqual([
      { purpose: 'post_image' },
      { purpose: 'post_video' },
    ]);
    expect(sentBody('POST /clubs/2/posts')).toEqual({
      body: null,
      media: [
        { media_type: 'image', url: uploaded(1).secure_url, public_id: uploaded(1).public_id, format: 'jpg', file_size: 1000, position: 0 },
        { media_type: 'video', url: uploaded(2).secure_url, public_id: uploaded(2).public_id, format: 'jpg', file_size: 2000, position: 1 },
      ],
    });
  });

  it('disables the Cancel (X) button and the file controls while publishing', async () => {
    FakeXHR.answer = null;
    const { onCancel, onSaved } = await renderCreate();
    await fireEvent.changeText(screen.getByLabelText('Text'), 'Photos from the finals');
    await addMedia(photo('rover.jpg'));
    expect(headerCancel()).toBeEnabled();

    await publish();
    await waitFor(() => expect(FakeXHR.sent).toHaveLength(1));

    expect(headerCancel()).toBeDisabled();
    await fireEvent.press(headerCancel());
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.queryByRole('header', { name: 'Discard this post?' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeBusy();
    expect(screen.queryByRole('button', { name: 'Remove photo 1' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Add photos or videos' })).toBeDisabled();
    expect(screen.getByLabelText('Text').props.editable).toBe(false);

    await act(async () => FakeXHR.sent[0].succeed(1));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(77));
  });

  it('keeps Cancel disabled until a text-only post has been sent', async () => {
    let answerPost!: (response: Response) => void;
    routes['POST /clubs/2/posts'] = () =>
      new Promise<Response>((resolve) => {
        answerPost = resolve;
      });
    const { onCancel, onSaved } = await renderCreate();
    await fireEvent.changeText(screen.getByLabelText('Text'), 'Hello');

    await publish();
    await waitFor(() => expect(requests()).toContain('POST /clubs/2/posts'));

    expect(headerCancel()).toBeDisabled();
    await act(async () => answerPost(jsonResponse(500, { error: 'Could not save the post.' })));

    expect(await screen.findByText('Could not save the post.')).toBeOnTheScreen();
    expect(headerCancel()).toBeEnabled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('marks a file whose upload failed, and the next Publish does not upload the others again', async () => {
    FakeXHR.answer = (xhr, index) => (index === 2 ? xhr.respond(400, { error: { message: 'Invalid image file' } }) : xhr.succeed(index));
    const { onSaved } = await renderCreate();
    await addMedia(photo('rover.jpg'), photo('beach.jpg'));

    await publish();

    expect(await screen.findByText('beach.jpg could not be uploaded. Try another file.')).toBeOnTheScreen();
    expect(screen.getAllByText('Upload failed')).toHaveLength(1);
    expect(requests()).not.toContain('POST /clubs/2/posts');
    expect(headerCancel()).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Remove photo 2' })).toBeOnTheScreen();

    // The second try only uploads the file that failed
    await publish();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(77));
    expect(FakeXHR.sent).toHaveLength(3);
    expect(signRequests()).toHaveLength(3);
    expect(screen.queryByText('Upload failed')).toBeNull();
    expect((sentBody('POST /clubs/2/posts') as { media: { public_id: string }[] }).media.map((item) => item.public_id)).toEqual([
      uploaded(1).public_id,
      uploaded(3).public_id,
    ]);
  });

  it('can publish without the file that failed once it is removed', async () => {
    FakeXHR.answer = (xhr, index) => (index === 2 ? xhr.respond(400, {}) : xhr.succeed(index));
    const { onSaved } = await renderCreate();
    await addMedia(photo('rover.jpg'), photo('beach.jpg'));
    await publish();
    await screen.findByText('Upload failed');

    await fireEvent.press(screen.getByRole('button', { name: 'Remove photo 2' }));
    expect(screen.queryByText('Upload failed')).toBeNull();
    await publish();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(77));
    expect(FakeXHR.sent).toHaveLength(2);
    expect((sentBody('POST /clubs/2/posts') as { media: unknown[] }).media).toHaveLength(1);
  });

  it('refuses files of the wrong type or size when they are picked, and keeps the good ones (FR-64)', async () => {
    await renderCreate();

    await addMedia(
      { uri: 'file:///cache/party.gif', fileName: 'party.gif', mimeType: 'image/gif', fileSize: 1000, type: 'image' },
      photo('huge.jpg', 11 * 1024 * 1024),
      video('long.mp4', 60 * 1024 * 1024),
      { uri: 'file:///cache/clip.avi', fileName: 'clip.avi', mimeType: 'video/x-msvideo', fileSize: 1000, type: 'video' },
      photo('rover.jpg'),
    );

    expect(screen.getByText(/party\.gif: photos must be JPEG, PNG or WebP\./)).toBeOnTheScreen();
    expect(screen.getByText(/huge\.jpg is 11 MB\. Photos can be at most 10 MB\./)).toBeOnTheScreen();
    expect(screen.getByText(/long\.mp4 is 60 MB\. Videos can be at most 50 MB\./)).toBeOnTheScreen();
    expect(screen.getByText(/clip\.avi: videos must be MP4 or MOV\./)).toBeOnTheScreen();
    expect(screen.getByLabelText('Photo 1')).toBeOnTheScreen();
    expect(screen.getByText('1/10')).toBeOnTheScreen();
  });

  it('opens the picker for the room left, and stops at 10 files (FR-64)', async () => {
    await renderCreate();

    await addMedia(photo('1.jpg'), photo('2.jpg'), photo('3.jpg'));
    expect(pickerLimit()).toBe(10);
    await addMedia(...['4', '5', '6', '7', '8', '9', '10'].map((name) => photo(`${name}.jpg`)));
    expect(pickerLimit()).toBe(7);

    expect(screen.getByText('10/10')).toBeOnTheScreen();
    const full = screen.getByRole('button', { name: 'You added the most (10)' });
    expect(full).toBeDisabled();
    await fireEvent.press(full);
    expect(jest.mocked(ImagePicker.launchImageLibraryAsync)).toHaveBeenCalledTimes(2);

    await fireEvent.press(screen.getByRole('button', { name: 'Remove photo 10' }));
    expect(screen.getByRole('button', { name: 'Add photos or videos' })).toBeEnabled();
    expect(screen.getByText('9/10')).toBeOnTheScreen();
  });

  it('says so when the photo library cannot be opened', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockRejectedValueOnce(new Error('No library'));
    await renderCreate();

    await fireEvent.press(screen.getByRole('button', { name: 'Add photos or videos' }));

    expect(await screen.findByText('Could not open your photos and videos. Try again.')).toBeOnTheScreen();
  });

  it('ends the session when an upload is refused with 401, without marking the file (FR-15)', async () => {
    routes['POST /uploads/sign'] = () => jsonResponse(401, { error: 'Your session has ended. Please log in again.' });
    const { onSessionEnded, onSaved } = await renderCreate();
    await addMedia(photo('rover.jpg'));

    await publish();

    await waitFor(() => expect(onSessionEnded).toHaveBeenCalledWith('Your session has ended. Please log in again.'));
    expect(screen.queryByText('Upload failed')).toBeNull();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe('PostComposerScreen leaving the form', () => {
  it('closes at once when nothing was written', async () => {
    const { onCancel } = await renderCreate();

    await fireEvent.press(headerCancel());
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('asks before discarding a post that has text or files', async () => {
    const { onCancel } = await renderCreate();
    await fireEvent.changeText(screen.getByLabelText('Text'), 'Draft');

    await fireEvent.press(headerCancel());
    expect(screen.getByRole('header', { name: 'Discard this post?' })).toBeOnTheScreen();
    expect(onCancel).not.toHaveBeenCalled();

    // The dialog's own Cancel keeps the draft
    await fireEvent.press(confirmButton('Cancel'));
    expect(screen.queryByRole('header', { name: 'Discard this post?' })).toBeNull();
    expect(screen.getByDisplayValue('Draft')).toBeOnTheScreen();

    await fireEvent.press(headerCancel());
    await fireEvent.press(screen.getByRole('button', { name: 'Discard' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('PostComposerScreen: edit post (FR-66)', () => {
  it('fills in the text and the files in their order, and saves them with their storage ids', async () => {
    const { onSaved } = await renderEdit();

    expect(requests()).toEqual(['GET /posts/7', 'GET /clubs/2/my-role']);
    expect(screen.getByRole('header', { name: 'Edit post' })).toBeOnTheScreen();
    expect(screen.getByText('Posting as ITU Robotics Team')).toBeOnTheScreen();
    expect(screen.getByLabelText('Video 1')).toBeOnTheScreen();
    expect(screen.getByLabelText('Photo 2')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Text'), 'Rover passed its outdoor test! Video inside.');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(7));
    // Files already in storage are not uploaded again
    expect(FakeXHR.sent).toHaveLength(0);
    expect(sentBody('PATCH /posts/7')).toEqual({
      body: 'Rover passed its outdoor test! Video inside.',
      media: [
        { media_type: 'video', url: VIDEO_URL, public_id: 'clublibrary/posts/launch', position: 0 },
        { media_type: 'image', url: IMAGE_URL, public_id: 'clublibrary/posts/rover', position: 1 },
      ],
    });
  });

  it('leaves out a removed file, which the server then deletes from storage', async () => {
    const { onSaved } = await renderEdit();

    await fireEvent.press(screen.getByRole('button', { name: 'Remove video 1' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(7));
    expect(sentBody('PATCH /posts/7')).toEqual({
      body: 'Rover passed its outdoor test!',
      media: [{ media_type: 'image', url: IMAGE_URL, public_id: 'clublibrary/posts/rover', position: 0 }],
    });
  });

  it('refuses to edit a post whose files come without their storage ids, so saving cannot delete them', async () => {
    const { public_id: _dropped, ...withoutId } = POST.media[0];
    routes['GET /posts/7'] = () => jsonResponse(200, { post: { ...POST, media: [withoutId, POST.media[1]] } });
    await render(<PostComposerScreen mode="edit" postId={7} {...makeCallbacks()} />);

    expect(await screen.findByText('The server sent an unexpected answer. Try again.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.queryByLabelText('Text')).toBeNull();
    expect(requests()).toEqual(['GET /posts/7']);
  });

  it('keeps a file whose storage id is null as null', async () => {
    routes['GET /posts/7'] = () =>
      jsonResponse(200, { post: { ...POST, media: [{ ...POST.media[0], position: 0, public_id: null }] } });
    const { onSaved } = await renderEdit();

    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(7));
    expect(sentBody('PATCH /posts/7')).toMatchObject({ media: [{ url: IMAGE_URL, public_id: null, position: 0 }] });
  });

  it('asks before discarding changes to a post', async () => {
    const { onCancel } = await renderEdit();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove photo 2' }));

    await fireEvent.press(headerCancel());

    expect(screen.getByRole('header', { name: 'Discard your changes?' })).toBeOnTheScreen();
    expect(screen.getByText('The post stays as it was.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Discard' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it.each(['member', 'student'])('does not let a %s edit the post (FR-40)', async (role) => {
    routes['GET /clubs/2/my-role'] = () => jsonResponse(200, { role });
    await render(<PostComposerScreen mode="edit" postId={7} {...makeCallbacks()} />);

    expect(await screen.findByText('Only the Captain and Managers of the club can edit this post.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('says the post does not exist for a 404', async () => {
    routes['GET /posts/7'] = () => jsonResponse(404, { error: 'Post not found.' });
    await render(<PostComposerScreen mode="edit" postId={7} {...makeCallbacks()} />);

    expect(await screen.findByText('This post does not exist or was deleted.')).toBeOnTheScreen();
  });
});

describe('PostComposerScreen when the picker gives more files than fit (FR-64)', () => {
  it('adds what fits and says how many were not added', async () => {
    await renderCreate();
    // Some Android pickers ignore the selection limit
    await addMedia(...Array.from({ length: 12 }, (_, index) => photo(`p${index + 1}.jpg`)));

    expect(await screen.findByText('A post holds at most 10 photos and videos: 2 were not added.')).toBeOnTheScreen();
    expect(screen.getAllByRole('button', { name: /^Remove / })).toHaveLength(10);
  });

  it('says "was" for a single file', async () => {
    await renderCreate();
    await addMedia(...Array.from({ length: 9 }, (_, index) => photo(`a${index + 1}.jpg`)));
    await addMedia(photo('b1.jpg'), photo('b2.jpg'));

    expect(await screen.findByText('A post holds at most 10 photos and videos: 1 was not added.')).toBeOnTheScreen();
    expect(screen.getAllByRole('button', { name: /^Remove / })).toHaveLength(10);
  });
});
