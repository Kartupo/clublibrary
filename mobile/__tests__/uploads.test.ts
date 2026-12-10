import { ApiError, setAccessToken } from '../src/api/client';
import { uploadClubLogo, uploadClubProof } from '../src/api/clubs';
import { uploadPostMedia, type PickedMedia } from '../src/api/posts';
import { megabytes, signUpload, uploadFile, type PickedFile, type UploadPurpose } from '../src/api/uploads';

// Files go from the phone straight to Cloudinary with a one-time signature from the API
// (NFR-24). The signature answer is shaped like backend/api/services/media_service.py
// generate_upload_signature; the upload itself uses XMLHttpRequest for its progress (FR-65).
const API_URL = process.env.EXPO_PUBLIC_API_URL;
const UNEXPECTED_ANSWER = 'The server sent an unexpected answer. Try again.';

function signature(purpose: UploadPurpose) {
  const policy = {
    club_logo: { folder: 'clublibrary/logos', resource_type: 'image', upload_type: 'upload', allowed_formats: ['jpg', 'jpeg', 'png', 'webp'] },
    club_proof: { folder: 'clublibrary/proofs', resource_type: 'auto', upload_type: 'authenticated', allowed_formats: ['pdf', 'jpg', 'jpeg', 'png'] },
    post_image: { folder: 'clublibrary/posts', resource_type: 'image', upload_type: 'upload', allowed_formats: ['jpg', 'jpeg', 'png', 'webp'] },
    post_video: { folder: 'clublibrary/posts', resource_type: 'video', upload_type: 'upload', allowed_formats: ['mp4', 'mov'] },
  }[purpose];
  return {
    purpose,
    cloud_name: 'clublibrary',
    api_key: 'key-123',
    timestamp: 1765357200,
    signature: `sig-${purpose}`,
    max_bytes: purpose === 'post_video' ? 50 * 1024 * 1024 : 10 * 1024 * 1024,
    upload_url: `https://api.cloudinary.com/v1_1/clublibrary/${policy.resource_type}/upload`,
    ...policy,
  };
}

const PROOF: PickedFile = { uri: 'file:///cache/approval.pdf', name: 'approval.pdf', mimeType: 'application/pdf', size: 245760 };
const PHOTO: PickedMedia = { uri: 'file:///cache/rover.jpg', name: 'rover.jpg', mimeType: 'image/jpeg', size: 2 * 1024 * 1024, kind: 'image' };
const VIDEO: PickedMedia = { uri: 'file:///cache/launch.mov', name: 'launch.mov', mimeType: 'video/quicktime', size: 30 * 1024 * 1024, kind: 'video' };

// Cloudinary's answer to a finished upload
function cloudinaryAnswer(publicId: string, extra: Record<string, unknown> = {}) {
  return { secure_url: `https://res.cloudinary.com/clublibrary/${publicId}`, public_id: publicId, ...extra };
}

type ProgressEventLike = { lengthComputable: boolean; loaded: number; total: number };

// XMLHttpRequest does not exist in Jest. This stand-in records what the app sends and lets
// the test play Cloudinary: report progress, answer, or drop the connection.
class FakeXHR {
  static sent: FakeXHR[] = [];
  // When set, every request is answered as soon as it is sent
  static autoAnswer: ((xhr: FakeXHR) => void) | null = null;

  method = '';
  url = '';
  body: unknown = null;
  status = 0;
  responseText = '';
  upload: { onprogress: ((event: ProgressEventLike) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }

  send(body: unknown) {
    this.body = body;
    FakeXHR.sent.push(this);
    FakeXHR.autoAnswer?.(this);
  }

  progress(loaded: number, total: number, lengthComputable = true) {
    this.upload.onprogress?.({ lengthComputable, loaded, total });
  }

  respond(status: number, body: unknown) {
    this.status = status;
    this.responseText = typeof body === 'string' ? body : JSON.stringify(body);
    this.onload?.();
  }

  dropConnection() {
    this.onerror?.();
  }
}

function lastXhr(): FakeXHR {
  const xhr = FakeXHR.sent.at(-1);
  if (!xhr) throw new Error('No upload was sent');
  return xhr;
}

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();
let appended: [string, unknown][];
const realXhr = globalThis.XMLHttpRequest;

// The fields of the multipart form, in the order the app added them
const formFields = () => appended.map(([name]) => name);
const formValue = (name: string) => appended.find(([field]) => field === name)?.[1];

beforeEach(() => {
  setAccessToken('saved-token');
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
  FakeXHR.sent = [];
  FakeXHR.autoAnswer = null;
  globalThis.XMLHttpRequest = FakeXHR as unknown as typeof XMLHttpRequest;
  appended = [];
  jest.spyOn(FormData.prototype, 'append').mockImplementation(function record(name: string, value: unknown) {
    appended.push([name, value]);
  } as typeof FormData.prototype.append);
});

afterEach(() => {
  jest.restoreAllMocks();
  globalThis.XMLHttpRequest = realXhr;
});

// The error a call fails with; fails the test when the call succeeds instead
function errorOf(call: Promise<unknown>): Promise<unknown> {
  return call.then(
    (value) => {
      throw new Error(`Expected the call to fail, but it returned ${JSON.stringify(value)}`);
    },
    (error: unknown) => error,
  );
}

describe('signUpload (NFR-24)', () => {
  it('asks POST /uploads/sign for a signature for the purpose, with the session token', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, signature('post_image')));

    await expect(signUpload('post_image')).resolves.toMatchObject({ signature: 'sig-post_image', folder: 'clublibrary/posts' });

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/uploads/sign`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ purpose: 'post_image' }),
        headers: expect.objectContaining({ Authorization: 'Bearer saved-token' }),
      }),
    );
  });

  it.each<[string, Record<string, unknown>]>([
    ['no upload_url', { upload_url: undefined }],
    ['a timestamp that is not a number', { timestamp: '1765357200' }],
    ['no signature', { signature: undefined }],
    ['no upload_type', { upload_type: undefined }],
    ['allowed_formats that is not a list', { allowed_formats: 'jpg,png' }],
  ])('throws ApiError 502 for a signature with %s', async (_case, change) => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ...signature('club_logo'), ...change }));

    const error = await errorOf(signUpload('club_logo'));

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 502, message: UNEXPECTED_ANSWER });
  });

  it('passes a refusal of the API on, e.g. media storage not configured (503)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(503, { error: 'Media upload service is not configured.' }));

    await expect(signUpload('post_video')).rejects.toMatchObject({ status: 503, message: 'Media upload service is not configured.' });
  });
});

describe('uploadFile (FR-65)', () => {
  it('posts the file and the signed fields to the upload URL, without a type field for public files', async () => {
    const upload = uploadFile(PHOTO, signature('post_image'));
    const xhr = lastXhr();
    xhr.respond(200, cloudinaryAnswer('clublibrary/posts/rover', { format: 'jpg', bytes: 2097152 }));

    await expect(upload).resolves.toEqual({
      url: 'https://res.cloudinary.com/clublibrary/clublibrary/posts/rover',
      publicId: 'clublibrary/posts/rover',
      format: 'jpg',
      bytes: 2097152,
    });
    expect(xhr.method).toBe('POST');
    expect(xhr.url).toBe('https://api.cloudinary.com/v1_1/clublibrary/image/upload');
    expect(xhr.body).toBeInstanceOf(FormData);
    expect(formFields()).toEqual(['file', 'api_key', 'timestamp', 'signature', 'folder', 'allowed_formats']);
    // On a phone the file is sent by its uri, with the name and type the picker gave
    expect(formValue('file')).toEqual({ uri: 'file:///cache/rover.jpg', name: 'rover.jpg', type: 'image/jpeg' });
    expect(formValue('api_key')).toBe('key-123');
    expect(formValue('timestamp')).toBe('1765357200');
    expect(formValue('signature')).toBe('sig-post_image');
    expect(formValue('folder')).toBe('clublibrary/posts');
    expect(formValue('allowed_formats')).toBe('jpg,jpeg,png,webp');
    // The API is not involved in the upload itself
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('adds type=authenticated for a club proof, which the signature covers (FR-25)', async () => {
    const upload = uploadFile(PROOF, signature('club_proof'));
    lastXhr().respond(200, cloudinaryAnswer('clublibrary/proofs/approval'));

    await expect(upload).resolves.toMatchObject({ publicId: 'clublibrary/proofs/approval', format: null, bytes: null });
    expect(formValue('type')).toBe('authenticated');
    expect(formFields()).toEqual(['file', 'api_key', 'timestamp', 'signature', 'folder', 'allowed_formats', 'type']);
    expect(lastXhr().url).toBe('https://api.cloudinary.com/v1_1/clublibrary/auto/upload');
  });

  it("sends the browser's File itself on the web", async () => {
    const file = new File(['%PDF-1.7'], 'approval.pdf', { type: 'application/pdf' });

    const upload = uploadFile({ ...PROOF, uri: 'blob:https://app/1', file }, signature('club_proof'));
    lastXhr().respond(200, cloudinaryAnswer('clublibrary/proofs/approval'));
    await upload;

    expect(formValue('file')).toBe(file);
  });

  it('reports the share sent from 0 to 1, skips progress it cannot measure, and ends at 1', async () => {
    const onProgress = jest.fn<void, [number]>();

    const upload = uploadFile(VIDEO, signature('post_video'), onProgress);
    const xhr = lastXhr();
    xhr.progress(0, 4000);
    xhr.progress(1000, 4000);
    xhr.progress(500, 0, false);
    xhr.progress(3000, 4000);
    // Some platforms report a little more than the total
    xhr.progress(4100, 4000);
    xhr.respond(200, cloudinaryAnswer('clublibrary/posts/launch'));
    await upload;

    expect(onProgress.mock.calls.map(([fraction]) => fraction)).toEqual([0, 0.25, 0.75, 1, 1]);
  });

  it('refuses with the file name when Cloudinary rejects the file', async () => {
    const upload = uploadFile(PHOTO, signature('post_image'));
    lastXhr().respond(400, { error: { message: 'Invalid image file' } });

    const error = await errorOf(upload);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, message: 'rover.jpg could not be uploaded. Try another file.' });
  });

  it.each<[string, unknown]>([
    ['a body that is not JSON', '<html>Gateway</html>'],
    ['no secure_url', { public_id: 'clublibrary/posts/rover' }],
    ['no public_id', { secure_url: 'https://res.cloudinary.com/clublibrary/rover.jpg' }],
  ])('refuses a 200 answer with %s', async (_case, body) => {
    const onProgress = jest.fn<void, [number]>();
    const upload = uploadFile(PHOTO, signature('post_image'), onProgress);
    lastXhr().respond(200, body);

    const error = await errorOf(upload);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ message: 'rover.jpg could not be uploaded. Try another file.' });
    // A failed upload never claims to be complete
    expect(onProgress).not.toHaveBeenCalledWith(1);
  });

  it('says to check the connection when the upload cannot reach Cloudinary', async () => {
    const upload = uploadFile(PHOTO, signature('post_image'));
    lastXhr().dropConnection();

    const error = await errorOf(upload);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 0, message: 'Could not upload the file. Check your connection and try again.' });
  });
});

describe('uploads by purpose: sign first, then upload', () => {
  beforeEach(() => {
    FakeXHR.autoAnswer = (xhr) => xhr.respond(200, cloudinaryAnswer('clublibrary/uploaded', { format: 'pdf', bytes: 245760 }));
  });

  function signedPurpose() {
    const [, init] = fetchMock.mock.calls[0] ?? [];
    return typeof init?.body === 'string' ? (JSON.parse(init.body) as { purpose: string }).purpose : undefined;
  }

  it('uploads a club proof privately and reports its progress (FR-23, FR-25)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, signature('club_proof')));
    const onProgress = jest.fn<void, [number]>();

    await expect(uploadClubProof(PROOF, onProgress)).resolves.toMatchObject({ publicId: 'clublibrary/uploaded', bytes: 245760 });

    expect(signedPurpose()).toBe('club_proof');
    expect(formValue('type')).toBe('authenticated');
    expect(onProgress).toHaveBeenLastCalledWith(1);
  });

  it('uploads a club logo as a public image (FR-42)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, signature('club_logo')));

    await uploadClubLogo({ uri: 'file:///cache/logo.png', name: 'logo.png', mimeType: 'image/png', size: 1000 });

    expect(signedPurpose()).toBe('club_logo');
    expect(formFields()).not.toContain('type');
  });

  it.each<[string, PickedMedia, UploadPurpose]>([
    ['a photo', PHOTO, 'post_image'],
    ['a video', VIDEO, 'post_video'],
  ])('signs %s of a post for its own purpose and returns the media item for the post (FR-63)', async (_case, file, purpose) => {
    fetchMock.mockResolvedValue(jsonResponse(200, signature(purpose)));

    const item = await uploadPostMedia(file);

    expect(signedPurpose()).toBe(purpose);
    expect(item).toEqual({
      media_type: file.kind,
      url: 'https://res.cloudinary.com/clublibrary/clublibrary/uploaded',
      public_id: 'clublibrary/uploaded',
      format: 'pdf',
      file_size: 245760,
    });
  });

  it('keeps the size the picker gave when Cloudinary does not report one', async () => {
    FakeXHR.autoAnswer = (xhr) => xhr.respond(200, cloudinaryAnswer('clublibrary/posts/rover'));
    fetchMock.mockResolvedValue(jsonResponse(200, signature('post_image')));

    await expect(uploadPostMedia(PHOTO)).resolves.toMatchObject({ format: null, file_size: PHOTO.size });
  });
});

describe('megabytes', () => {
  it.each<[number, string]>([
    [10 * 1024 * 1024, '10 MB'],
    [10.46 * 1024 * 1024, '10.5 MB'],
    [52428801, '50 MB'],
    [245760, '0.2 MB'],
  ])('shows %i bytes as %s', (bytes, text) => {
    expect(megabytes(bytes)).toBe(text);
  });
});
