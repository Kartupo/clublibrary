import { act, renderHook } from '@testing-library/react-native';

import { ApiError } from '../src/api/client';
import { SESSION_ENDED, useRemoteData } from '../src/hooks/useRemoteData';

// useRemoteData loads what a screen shows: only the newest request may change the screen, a
// 401 ends the session (FR-15, FR-35), and a failed refresh keeps the data already shown.

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const load = jest.fn<Promise<string>, []>();
const onSessionEnded = jest.fn<void, [string]>();

function renderData(key = 'club-5') {
  return renderHook((props: { dataKey: string }) => useRemoteData<string>(props.dataKey, load, onSessionEnded), {
    initialProps: { dataKey: key },
  });
}

async function settle() {
  await act(async () => {});
}

beforeEach(() => {
  jest.clearAllMocks();
  load.mockReset();
});

describe('useRemoteData', () => {
  it('is loading until the data arrives, then ready', async () => {
    const first = deferred<string>();
    load.mockReturnValueOnce(first.promise);

    const { result } = await renderData();
    expect(result.current.state).toEqual({ status: 'loading' });

    await act(async () => first.resolve('ITU Robotics Team'));

    expect(result.current.state).toEqual({ status: 'ready', data: 'ITU Robotics Team' });
  });

  it.each<[string, unknown, { message: string; reason: string }]>([
    ['a 404 as not found', new ApiError(404, 'Club not found.'), { message: 'Club not found.', reason: 'not_found' }],
    ['a 403 as forbidden (a member-only event)', new ApiError(403, 'Members only.'), { message: 'Members only.', reason: 'forbidden' }],
    ['a 500 as failed', new ApiError(500, ''), { message: 'The server could not complete the request. Try again.', reason: 'failed' }],
    ['no connection as failed', new TypeError('Network request failed'), { message: 'Could not reach the server. Try again.', reason: 'failed' }],
  ])('reports %s', async (_case, error, expected) => {
    load.mockRejectedValueOnce(error);

    const { result } = await renderData();
    await settle();

    expect(result.current.state).toEqual({ status: 'error', ...expected });
  });

  it('ends the session on a 401 and stays loading instead of showing an error', async () => {
    load.mockRejectedValueOnce(new ApiError(401, ''));

    const { result } = await renderData();
    await settle();

    expect(onSessionEnded).toHaveBeenCalledWith(SESSION_ENDED);
    expect(result.current.state).toEqual({ status: 'loading' });
  });

  it('keeps the shown data when a refresh fails, with the reason beside it', async () => {
    load.mockResolvedValueOnce('first').mockRejectedValueOnce(new ApiError(500, 'Server error'));
    const { result } = await renderData();
    await settle();

    await act(async () => result.current.refresh());

    expect(result.current.state).toEqual({ status: 'ready', data: 'first', refreshError: 'Server error' });
    expect(result.current.refreshing).toBe(false);
  });

  it('shows the pull-to-refresh spinner while refreshing, and the new data after', async () => {
    const second = deferred<string>();
    load.mockResolvedValueOnce('first').mockReturnValueOnce(second.promise);
    const { result } = await renderData();
    await settle();

    await act(async () => void result.current.refresh());
    expect(result.current.refreshing).toBe(true);

    await act(async () => second.resolve('second'));

    expect(result.current.refreshing).toBe(false);
    expect(result.current.state).toEqual({ status: 'ready', data: 'second' });
  });

  it('lets only the newest request change the screen', async () => {
    const older = deferred<string>();
    const newer = deferred<string>();
    load.mockResolvedValueOnce('first').mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    const { result } = await renderData();
    await settle();

    await act(async () => void result.current.refresh());
    await act(async () => void result.current.refresh());
    await act(async () => newer.resolve('newest'));
    await act(async () => older.reject(new ApiError(401, 'Old token')));

    expect(result.current.state).toEqual({ status: 'ready', data: 'newest' });
    expect(onSessionEnded).not.toHaveBeenCalled();
  });

  it('retry starts from loading again after a failure', async () => {
    load.mockRejectedValueOnce(new ApiError(500, 'Server error')).mockResolvedValueOnce('loaded');
    const { result } = await renderData();
    await settle();

    await act(async () => result.current.retry());
    await settle();

    expect(load).toHaveBeenCalledTimes(2);
    expect(result.current.state).toEqual({ status: 'ready', data: 'loaded' });
  });

  it('changes the data after an action without asking the server again', async () => {
    load.mockResolvedValueOnce('Follow');
    const { result } = await renderData();
    await settle();

    await act(async () => result.current.update((data) => `${data}ing`));

    expect(result.current.state).toEqual({ status: 'ready', data: 'Following' });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('loads from scratch when the key changes (another club)', async () => {
    load.mockResolvedValueOnce('club 5').mockResolvedValueOnce('club 6');
    const { result, rerender } = await renderData('club-5');
    await settle();

    await rerender({ dataKey: 'club-6' });
    await settle();

    expect(load).toHaveBeenCalledTimes(2);
    expect(result.current.state).toEqual({ status: 'ready', data: 'club 6' });
  });

  it('reload refreshes without the pull-to-refresh spinner', async () => {
    const second = deferred<string>();
    load.mockResolvedValueOnce('first').mockReturnValueOnce(second.promise);
    const { result } = await renderData();
    await settle();

    await act(async () => void result.current.reload());

    expect(result.current.refreshing).toBe(false);
    await act(async () => second.resolve('second'));
    expect(result.current.state).toEqual({ status: 'ready', data: 'second' });
  });
});
