import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import { logout, type User } from '../src/api/auth';
import { request, setAccessToken } from '../src/api/client';
import { loadSession, saveSession } from '../src/api/session';
import { SessionProvider, useSession } from '../src/context/SessionContext';

// Secure storage is native; the tests keep it in memory (see beforeEach)
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

// The real logout(), wrapped in a mock so one test can make it fail
jest.mock('../src/api/auth', () => {
  const actual = jest.requireActual<typeof import('../src/api/auth')>('../src/api/auth');
  return { ...actual, logout: jest.fn(actual.logout) };
});

const USER: User = { id: 7, email: 'elif.yilmaz@itu.edu.tr', name: 'Elif Yılmaz', verified: true };
const SESSION_ENDED = 'Your session has ended. Please log in again.';

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();
let stored: Map<string, string>;

beforeEach(() => {
  jest.clearAllMocks();
  setAccessToken(null);

  stored = new Map();
  jest.mocked(SecureStore.getItemAsync).mockImplementation(async (key) => stored.get(key) ?? null);
  jest.mocked(SecureStore.setItemAsync).mockImplementation(async (key, value) => {
    stored.set(key, value);
  });
  jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async (key) => {
    stored.delete(key);
  });

  fetchMock.mockReset();
  fetchMock.mockResolvedValue(jsonResponse(200, {}));
  globalThis.fetch = fetchMock;
});

// The abort signal the last request was sent with (only requests with a timeout have one)
const sentSignal = () => fetchMock.mock.calls.at(-1)?.[1]?.signal;

function headersOfLastRequest() {
  const init = fetchMock.mock.calls.at(-1)?.[1];
  return init?.headers as Record<string, string>;
}

async function renderRestoredSession() {
  const hook = await renderHook(() => useSession(), { wrapper: SessionProvider });
  await waitFor(() => expect(hook.result.current.isRestoring).toBe(false));
  return hook;
}

describe('SessionProvider start-up', () => {
  it('is restoring until the saved session is read, then restores the user and the token', async () => {
    await saveSession('saved-token', USER);
    // Hold the first read of secure storage so the restoring state can be seen
    let releaseRead!: () => void;
    const readHeld = new Promise<void>((resolve) => {
      releaseRead = resolve;
    });
    jest.mocked(SecureStore.getItemAsync).mockImplementationOnce(async (key) => {
      await readHeld;
      return stored.get(key) ?? null;
    });

    const { result } = await renderHook(() => useSession(), { wrapper: SessionProvider });
    expect(result.current.isRestoring).toBe(true);
    expect(result.current.user).toBeNull();

    await act(async () => releaseRead());
    await waitFor(() => expect(result.current.isRestoring).toBe(false));
    expect(result.current.user).toEqual(USER);
    expect(result.current.notice).toBeNull();

    // Requests now carry the saved token
    await request('/users/me');
    expect(headersOfLastRequest()).toMatchObject({ Authorization: 'Bearer saved-token' });
  });

  it.each([
    ['nothing is saved', async () => {}],
    [
      'the saved user is not valid JSON',
      async () => {
        await SecureStore.setItemAsync('access_token', 'saved-token');
        await SecureStore.setItemAsync('user', '{"id": 7, "name": ');
      },
    ],
    [
      'secure storage cannot be read',
      async () => {
        jest.mocked(SecureStore.getItemAsync).mockRejectedValue(new Error('Keychain unavailable'));
      },
    ],
  ])('starts logged out when %s', async (_case, arrange) => {
    await arrange();

    const { result } = await renderRestoredSession();

    expect(result.current.user).toBeNull();
    expect(result.current.notice).toBeNull();
    await request('/users/me');
    expect(headersOfLastRequest()).not.toHaveProperty('Authorization');
  });
});

describe('SessionProvider signIn', () => {
  it('sets the user and clears the notice left by an ended session', async () => {
    await saveSession('saved-token', USER);
    const { result } = await renderRestoredSession();
    await act(() => result.current.endSession(SESSION_ENDED));
    expect(result.current.notice).toBe(SESSION_ENDED);

    const nextUser: User = { ...USER, id: 8, email: 'can.demir@itu.edu.tr', name: 'Can Demir' };
    await act(async () => result.current.signIn(nextUser));

    expect(result.current.user).toEqual(nextUser);
    expect(result.current.notice).toBeNull();
  });
});

describe('SessionProvider updateUser (FR-21)', () => {
  it('updates the user in memory and in secure storage while keeping the saved token', async () => {
    await saveSession('saved-token', USER);
    const { result } = await renderRestoredSession();

    const editedUser: User = { ...USER, name: 'Elif Demir' };
    await act(() => result.current.updateUser(editedUser));

    expect(result.current.user).toEqual(editedUser);
    await expect(loadSession()).resolves.toEqual({ token: 'saved-token', user: editedUser });
  });
});

describe('SessionProvider signOut (FR-15)', () => {
  it('logs out on this device: clears the user, the saved session and the token', async () => {
    await saveSession('saved-token', USER);
    const { result } = await renderRestoredSession();
    expect(result.current.user).toEqual(USER);

    await act(() => result.current.signOut());

    expect(logout).toHaveBeenCalledTimes(1);
    expect(result.current.user).toBeNull();
    expect(result.current.notice).toBeNull();
    await expect(loadSession()).resolves.toBeNull();
    await request('/users/me');
    expect(headersOfLastRequest()).not.toHaveProperty('Authorization');
  });

  it('still logs out on this device when logout() fails, and passes the error on', async () => {
    await saveSession('saved-token', USER);
    const { result } = await renderRestoredSession();
    jest.mocked(logout).mockRejectedValueOnce(new Error('Network request failed'));

    await act(async () => {
      await expect(result.current.signOut()).rejects.toThrow('Network request failed');
    });

    expect(result.current.user).toBeNull();
    expect(result.current.notice).toBeNull();
  });

  it('calls POST /auth/logout with the old token before forgetting it', async () => {
    await saveSession('saved-token', USER);
    const { result } = await renderRestoredSession();
    fetchMock.mockClear();

    await act(() => result.current.signOut());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/auth\/logout$/);
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer saved-token' });
    await expect(loadSession()).resolves.toBeNull();
  });

  it.each([
    ['the server cannot be reached', () => fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'))],
    [
      'the server refuses the token',
      () => fetchMock.mockResolvedValueOnce(jsonResponse(401, { error: 'Token has been revoked' })),
    ],
  ])('still logs out on this device without an error when %s', async (_case, arrange) => {
    await saveSession('saved-token', USER);
    const { result } = await renderRestoredSession();
    arrange();

    await act(() => result.current.signOut());

    expect(result.current.user).toBeNull();
    expect(result.current.notice).toBeNull();
    await expect(loadSession()).resolves.toBeNull();
    await request('/users/me');
    expect(headersOfLastRequest()).not.toHaveProperty('Authorization');
  });

  it('stops waiting for a server that never answers after 5 seconds, and still logs out on this device', async () => {
    await saveSession('saved-token', USER);
    const { result } = await renderRestoredSession();
    fetchMock.mockClear();
    // A stalled connection: the request only ends when the app gives it up
    fetchMock.mockImplementationOnce(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
        }),
    );

    jest.useFakeTimers();
    try {
      let finished = false;
      let signingOut!: Promise<void>;
      await act(async () => {
        signingOut = result.current.signOut().then(() => {
          finished = true;
        });
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/auth\/logout$/);

      // Just before 5 seconds the app is still waiting for the server
      await act(() => jest.advanceTimersByTimeAsync(4999));
      expect(finished).toBe(false);
      expect(sentSignal()?.aborted).toBe(false);
      expect(result.current.user).toEqual(USER);
      await expect(loadSession()).resolves.toEqual({ token: 'saved-token', user: USER });

      await act(() => jest.advanceTimersByTimeAsync(1));
      await act(() => signingOut);

      expect(finished).toBe(true);
      expect(sentSignal()?.aborted).toBe(true);
      expect(result.current.user).toBeNull();
      expect(result.current.notice).toBeNull();
      await expect(loadSession()).resolves.toBeNull();
    } finally {
      jest.useRealTimers();
    }

    // The request was not sent again, and later requests go out without the old token
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await request('/users/me');
    expect(headersOfLastRequest()).not.toHaveProperty('Authorization');
  });
});

describe('logout() (FR-15)', () => {
  it('clears the token and the saved session 5 seconds after a request the server never answers', async () => {
    await saveSession('saved-token', USER);
    setAccessToken('saved-token');
    fetchMock.mockImplementationOnce(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
        }),
    );

    jest.useFakeTimers();
    try {
      let finished = false;
      const loggingOut = logout().then(() => {
        finished = true;
      });

      await jest.advanceTimersByTimeAsync(4999);
      expect(finished).toBe(false);
      await expect(loadSession()).resolves.toEqual({ token: 'saved-token', user: USER });

      await jest.advanceTimersByTimeAsync(1);
      await expect(loggingOut).resolves.toBeUndefined();
      expect(finished).toBe(true);
    } finally {
      jest.useRealTimers();
    }

    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer saved-token' });
    await expect(loadSession()).resolves.toBeNull();
    await request('/users/me');
    expect(headersOfLastRequest()).not.toHaveProperty('Authorization');
  });

  it('does not keep the 5 second timer running after the server has answered', async () => {
    await saveSession('saved-token', USER);
    setAccessToken('saved-token');
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { message: 'Logged out' }));

    jest.useFakeTimers();
    try {
      await logout();
      expect(jest.getTimerCount()).toBe(0);
      await jest.advanceTimersByTimeAsync(5000);
    } finally {
      jest.useRealTimers();
    }

    // The answered request is never aborted afterwards
    expect(sentSignal()?.aborted).toBe(false);
    await expect(loadSession()).resolves.toBeNull();
  });
});

describe('SessionProvider endSession (FR-15, NFR-03)', () => {
  it('forgets the session on this device without calling the server and keeps the reason as a notice', async () => {
    await saveSession('saved-token', USER);
    const { result } = await renderRestoredSession();
    await request('/users/me');
    expect(headersOfLastRequest()).toMatchObject({ Authorization: 'Bearer saved-token' });
    fetchMock.mockClear();

    await act(() => result.current.endSession(SESSION_ENDED));

    // The server has already refused the token, so there is nothing to tell it
    expect(fetchMock).not.toHaveBeenCalled();
    expect(logout).not.toHaveBeenCalled();
    expect(result.current.user).toBeNull();
    expect(result.current.notice).toBe(SESSION_ENDED);
    await expect(loadSession()).resolves.toBeNull();

    // Later requests go out without the old token
    await request('/users/me');
    expect(headersOfLastRequest()).not.toHaveProperty('Authorization');
  });
});
