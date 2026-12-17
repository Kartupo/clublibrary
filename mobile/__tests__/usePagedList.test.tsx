import { act, renderHook } from '@testing-library/react-native';

import { ApiError } from '../src/api/client';
import { usePagedList, type Page } from '../src/hooks/usePagedList';

// usePagedList loads a list page by page (FR-69, FR-73): only the newest request changes the
// list, an item that moved to the next page is shown once, a failed refresh keeps the items
// already shown, and a 401 ends the session.

type Item = { id: number; title: string };
const item = (id: number): Item => ({ id, title: `Post ${id}` });
const ids = (items: Item[]) => items.map((each) => each.id);

const SESSION_ENDED = 'Your session has ended. Please log in again.';

// A page answer the test hands out when it wants to
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const loadPage = jest.fn<Promise<Page<Item>>, [number]>();
const onSessionEnded = jest.fn<void, [string]>();

function renderList(key = 'feed') {
  return renderHook((props: { listKey: string }) => usePagedList<Item>(props.listKey, loadPage, onSessionEnded), {
    initialProps: { listKey: key },
  });
}

// Lets the answered promises reach the hook
async function settle() {
  await act(async () => {});
}

beforeEach(() => {
  jest.clearAllMocks();
  loadPage.mockReset();
});

describe('usePagedList', () => {
  it('loads page 1 when mounted, busy until it answers', async () => {
    const first = deferred<Page<Item>>();
    loadPage.mockReturnValueOnce(first.promise);

    const { result } = await renderList();

    expect(loadPage).toHaveBeenCalledWith(1);
    expect(result.current).toMatchObject({ items: [], loading: true, loaded: false, error: '', failedPage: 0 });

    await act(async () => first.resolve({ items: [item(1), item(2)], hasNext: true }));

    expect(result.current).toMatchObject({ page: 1, hasNext: true, loading: false, loaded: true, error: '' });
    expect(ids(result.current.items)).toEqual([1, 2]);
  });

  it('appends the next page, showing an item that moved to it while loading only once (FR-73)', async () => {
    loadPage
      .mockResolvedValueOnce({ items: [item(30), item(29), item(28)], hasNext: true })
      // A new post was published meanwhile, so post 28 is now also the first of page 2
      .mockResolvedValueOnce({ items: [item(28), item(27)], hasNext: false });
    const { result } = await renderList();
    await settle();

    await act(async () => result.current.loadNext());
    await settle();

    expect(loadPage).toHaveBeenLastCalledWith(2);
    expect(ids(result.current.items)).toEqual([30, 29, 28, 27]);
    expect(result.current).toMatchObject({ page: 2, hasNext: false });
  });

  it('does not ask for a next page while one is loading, when there is none, or after a failure', async () => {
    const second = deferred<Page<Item>>();
    loadPage.mockResolvedValueOnce({ items: [item(1)], hasNext: true }).mockReturnValueOnce(second.promise);
    const { result } = await renderList();
    await settle();

    // A second end-of-list event while page 2 is loading
    await act(async () => result.current.loadNext());
    await act(async () => result.current.loadNext());
    expect(loadPage).toHaveBeenCalledTimes(2);

    await act(async () => second.reject(new ApiError(500, 'Server error')));
    await act(async () => result.current.loadNext());
    expect(loadPage).toHaveBeenCalledTimes(2);

    loadPage.mockResolvedValueOnce({ items: [item(2)], hasNext: false });
    await act(async () => result.current.retry());
    await settle();
    await act(async () => result.current.loadNext());
    expect(loadPage).toHaveBeenCalledTimes(3);
  });

  it('lets only the newest request change the list', async () => {
    const older = deferred<Page<Item>>();
    const newer = deferred<Page<Item>>();
    loadPage.mockResolvedValueOnce({ items: [item(1)], hasNext: false }).mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    const { result } = await renderList();
    await settle();

    // Two pull-to-refreshes; the second answers first
    await act(async () => void result.current.refresh());
    await act(async () => void result.current.refresh());
    await act(async () => newer.resolve({ items: [item(3), item(2), item(1)], hasNext: false }));
    await act(async () => older.resolve({ items: [item(2), item(1)], hasNext: false }));

    expect(ids(result.current.items)).toEqual([3, 2, 1]);
  });

  it('ignores a failure of an older request', async () => {
    const older = deferred<Page<Item>>();
    loadPage.mockResolvedValueOnce({ items: [item(1)], hasNext: false }).mockReturnValueOnce(older.promise).mockResolvedValueOnce({ items: [item(2), item(1)], hasNext: false });
    const { result } = await renderList();
    await settle();

    await act(async () => void result.current.refresh());
    await act(async () => void result.current.refresh());
    await settle();
    await act(async () => older.reject(new ApiError(500, 'Server error')));

    expect(result.current.error).toBe('');
    expect(ids(result.current.items)).toEqual([2, 1]);
  });

  it('keeps the items on a failed refresh and marks page 1 as failed; retry loads page 1 again', async () => {
    loadPage
      .mockResolvedValueOnce({ items: [item(2), item(1)], hasNext: false })
      .mockRejectedValueOnce(new ApiError(503, 'The service is busy. Try again.'))
      .mockResolvedValueOnce({ items: [item(3), item(2), item(1)], hasNext: false });
    const { result } = await renderList();
    await settle();

    await act(async () => result.current.refresh());

    expect(ids(result.current.items)).toEqual([2, 1]);
    expect(result.current).toMatchObject({ error: 'The service is busy. Try again.', failedPage: 1, loading: false, loaded: true });

    await act(async () => result.current.retry());
    await settle();

    expect(loadPage).toHaveBeenLastCalledWith(1);
    expect(ids(result.current.items)).toEqual([3, 2, 1]);
    expect(result.current).toMatchObject({ error: '', failedPage: 0 });
  });

  it('marks a failed next page, and retry asks for that page again', async () => {
    loadPage
      .mockResolvedValueOnce({ items: [item(2)], hasNext: true })
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValueOnce({ items: [item(1)], hasNext: false });
    const { result } = await renderList();
    await settle();

    await act(async () => result.current.loadNext());
    await settle();

    expect(result.current).toMatchObject({ error: 'Could not reach the server. Try again.', failedPage: 2, page: 1 });
    expect(ids(result.current.items)).toEqual([2]);

    await act(async () => result.current.retry());
    await settle();

    expect(loadPage.mock.calls.map(([pageNumber]) => pageNumber)).toEqual([1, 2, 2]);
    expect(ids(result.current.items)).toEqual([2, 1]);
  });

  it('shows the failure of the first page with nothing loaded; retry loads page 1', async () => {
    loadPage.mockRejectedValueOnce(new ApiError(500, '')).mockResolvedValueOnce({ items: [item(1)], hasNext: false });
    const { result } = await renderList();
    await settle();

    expect(result.current).toMatchObject({ items: [], loaded: true, failedPage: 1, error: 'The server could not complete the request. Try again.' });

    await act(async () => result.current.retry());
    await settle();

    expect(loadPage.mock.calls.map(([pageNumber]) => pageNumber)).toEqual([1, 1]);
    expect(ids(result.current.items)).toEqual([1]);
  });

  it.each<[string, string, string]>([
    ["with the server's words", 'Your token has expired.', 'Your token has expired.'],
    ['with the default words when the server sent none', '', SESSION_ENDED],
  ])('ends the session on a 401 %s, without showing an error', async (_case, message, said) => {
    loadPage.mockRejectedValueOnce(new ApiError(401, message));

    const { result } = await renderList();
    await settle();

    expect(onSessionEnded).toHaveBeenCalledTimes(1);
    expect(onSessionEnded).toHaveBeenCalledWith(said);
    expect(result.current.error).toBe('');
  });

  it('starts again from page 1 when the key changes, ignoring the answer for the old key', async () => {
    const oldAnswer = deferred<Page<Item>>();
    loadPage.mockReturnValueOnce(oldAnswer.promise).mockResolvedValueOnce({ items: [item(50)], hasNext: false });
    const { result, rerender } = await renderList('comments-1');

    await rerender({ listKey: 'comments-2' });
    await settle();
    await act(async () => oldAnswer.resolve({ items: [item(1)], hasNext: true }));

    expect(loadPage.mock.calls.map(([pageNumber]) => pageNumber)).toEqual([1, 1]);
    expect(ids(result.current.items)).toEqual([50]);
    expect(result.current.hasNext).toBe(false);
  });

  it('changes the shown items without asking the server (e.g. after a like)', async () => {
    loadPage.mockResolvedValueOnce({ items: [item(1), item(2)], hasNext: false });
    const { result } = await renderList();
    await settle();

    await act(async () => result.current.setItems((items) => items.map((each) => (each.id === 2 ? { ...each, title: 'Liked' } : each))));

    expect(result.current.items).toEqual([item(1), { id: 2, title: 'Liked' }]);
    expect(loadPage).toHaveBeenCalledTimes(1);
  });

  it('asks for the last shown page again after an item is removed, so the next page skips nothing', async () => {
    loadPage.mockResolvedValueOnce({ items: [item(1), item(2)], hasNext: true });
    loadPage.mockResolvedValueOnce({ items: [item(3), item(4)], hasNext: true });
    const { result } = await renderList();
    await settle();
    await act(async () => result.current.loadNext());

    // On the server 5 moves from page 3 to page 2 once 1 is gone
    loadPage.mockResolvedValueOnce({ items: [item(4), item(5)], hasNext: true });
    await act(async () => result.current.removeItem(1));
    expect(ids(result.current.items)).toEqual([2, 3, 4, 5]);
    expect(result.current).toMatchObject({ page: 2, hasNext: true });

    loadPage.mockResolvedValueOnce({ items: [item(6)], hasNext: false });
    await act(async () => result.current.loadNext());
    expect(ids(result.current.items)).toEqual([2, 3, 4, 5, 6]);
    expect(loadPage.mock.calls.map(([pageNumber]) => pageNumber)).toEqual([1, 2, 2, 3]);
  });

  it('only takes the item away when every page is already shown', async () => {
    loadPage.mockResolvedValueOnce({ items: [item(1), item(2)], hasNext: false });
    const { result } = await renderList();
    await settle();

    await act(async () => result.current.removeItem(1));

    expect(ids(result.current.items)).toEqual([2]);
    expect(loadPage).toHaveBeenCalledTimes(1);
  });

  it('does nothing with an answer that arrives after the list is gone', async () => {
    const late = deferred<Page<Item>>();
    loadPage.mockReturnValueOnce(late.promise);
    const { unmount } = await renderList();

    await unmount();
    await act(async () => late.reject(new ApiError(401, 'Expired')));

    expect(onSessionEnded).not.toHaveBeenCalled();
  });
});
