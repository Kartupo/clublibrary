import { isUniversityEmail, passwordProblem } from '../src/api/auth';
import { ApiError, errorMessage, request } from '../src/api/client';

function jsonResponse(status: number, body: unknown, statusText = ''): Response {
  return { ok: status >= 200 && status < 300, status, statusText, json: async () => body } as Response;
}

describe('passwordProblem (FR-05)', () => {
  it('rejects passwords shorter than 8 characters', () => {
    expect(passwordProblem('')).toBe('Password must be at least 8 characters');
    expect(passwordProblem('1234567')).toBe('Password must be at least 8 characters');
  });

  it('accepts passwords from 8 characters up to 72 bytes', () => {
    expect(passwordProblem('12345678')).toBeNull();
    expect(passwordProblem('a'.repeat(72))).toBeNull();
    // 36 Turkish letters are exactly 72 bytes in UTF-8
    expect(passwordProblem('ş'.repeat(36))).toBeNull();
  });

  it('rejects passwords over 72 bytes, where Turkish letters count double', () => {
    const tooLong = 'Password is too long. Use fewer characters (Turkish letters count double).';
    expect(passwordProblem('a'.repeat(73))).toBe(tooLong);
    expect(passwordProblem('ş'.repeat(37))).toBe(tooLong);
    expect(passwordProblem(`${'a'.repeat(71)}ğ`)).toBe(tooLong);
  });
});

describe('isUniversityEmail (FR-02, FR-03)', () => {
  it('accepts university addresses without regard to letter case or spaces around them', () => {
    expect(isUniversityEmail('elif@itu.edu.tr')).toBe(true);
    expect(isUniversityEmail('  Elif@ITU.edu.tr ')).toBe(true);
  });

  it('rejects other addresses', () => {
    expect(isUniversityEmail('elif@gmail.com')).toBe(false);
    expect(isUniversityEmail('elif@itu.edu.tr.example.com')).toBe(false);
    expect(isUniversityEmail('')).toBe(false);
  });
});

describe('request error messages (NFR-15)', () => {
  const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

  beforeEach(() => {
    fetchMock.mockReset();
    globalThis.fetch = fetchMock;
  });

  async function errorOf(response: Response) {
    fetchMock.mockResolvedValueOnce(response);
    const error = await request('/anything').catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }

  it('uses the message the server sends', async () => {
    const error = await errorOf(jsonResponse(401, { error: 'Invalid e-mail or password' }));
    expect(error.status).toBe(401);
    expect(error.message).toBe('Invalid e-mail or password');
  });

  it('falls back to the HTTP status text when there is no message', async () => {
    expect((await errorOf(jsonResponse(502, {}, 'Bad Gateway'))).message).toBe('Bad Gateway');
  });

  it('errorMessage never shows an empty line: HTTP/2 has no status text', async () => {
    const fallback = 'The server could not complete the request. Try again.';
    expect(errorMessage(await errorOf(jsonResponse(500, {})))).toBe(fallback);
    expect(errorMessage(await errorOf(jsonResponse(500, { error: '' })))).toBe(fallback);
    expect(errorMessage(await errorOf(jsonResponse(500, null)))).toBe(fallback);
    expect(errorMessage(await errorOf(jsonResponse(500, { error: { code: 1 } })), 'Could not save.')).toBe(
      'Could not save.',
    );
    // A body that is not JSON at all, e.g. an HTML error page
    const notJson = {
      ok: false,
      status: 504,
      statusText: '',
      json: async () => {
        throw new SyntaxError('Unexpected token <');
      },
    } as unknown as Response;
    expect(errorMessage(await errorOf(notJson))).toBe(fallback);
  });

  it('errorMessage keeps the words of the server, and names a connection problem as one', async () => {
    expect(errorMessage(await errorOf(jsonResponse(409, { error: 'This e-mail is already registered' })))).toBe(
      'This e-mail is already registered',
    );
    expect(errorMessage(new TypeError('Network request failed'))).toBe('Could not reach the server. Try again.');
  });

  it('gives up on a request that takes longer than its timeout', async () => {
    jest.useFakeTimers();
    try {
      fetchMock.mockImplementationOnce(
        (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
          }),
      );
      let settled = false;
      const outcome = request('/slow', { timeoutMs: 5000 })
        .catch((err: unknown) => err)
        .finally(() => {
          settled = true;
        });
      // Not a moment earlier than the timeout
      await jest.advanceTimersByTimeAsync(4999);
      expect(settled).toBe(false);
      expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(false);

      await jest.advanceTimersByTimeAsync(1);
      expect(await outcome).toEqual(new Error('Aborted'));
      expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('waits as long as it takes when the request has no timeout', async () => {
    jest.useFakeTimers();
    try {
      let answer!: (response: Response) => void;
      fetchMock.mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            answer = resolve;
          }),
      );
      const outcome = request<{ status: string }>('/slow');
      await jest.advanceTimersByTimeAsync(60_000);

      // No timer was started and nothing can abort the request
      expect(jest.getTimerCount()).toBe(0);
      expect(fetchMock.mock.calls[0][1]?.signal).toBeUndefined();
      answer(jsonResponse(200, { status: 'ok' }));
      await expect(outcome).resolves.toEqual({ status: 'ok' });
    } finally {
      jest.useRealTimers();
    }
  });
});
