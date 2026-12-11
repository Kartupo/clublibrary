import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Keyboard, ScrollView, type EmitterSubscription } from 'react-native';
import type { TestInstance } from 'test-renderer';

import type { Comment, Post } from '../src/api/posts';
import { usePostDeleted } from '../src/postEvents';
import PostScreen from '../src/screens/PostScreen';

// Post detail (M-07): likes (FR-68), comments (FR-69, FR-70), edit and delete (FR-66)

const POST: Post = {
  id: 7,
  club_id: 2,
  author_id: 5,
  body: 'Rover passed its outdoor test!',
  media: [],
  like_count: 3,
  comment_count: 1,
  liked: false,
  created_at: '2026-12-06T12:00:00Z',
  updated_at: '2026-12-06T12:00:00Z',
  club: { id: 2, name: 'ITU Robotics Team', logo_url: null, kind: 'project_team', category: 'engineering' },
};

const COMMENT: Comment = {
  id: 31,
  post_id: 7,
  body: 'Congratulations!',
  created_at: '2026-12-06T13:00:00Z',
  author: { id: 9, name: 'Ayşe Demir', photo_url: null },
  can_delete: true,
};

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

function requests() {
  return fetchMock.mock.calls.map(
    ([input, init]) => `${init?.method ?? 'GET'} ${String(input).replace(process.env.EXPO_PUBLIC_API_URL ?? '', '')}`,
  );
}

// Answers the screen's requests; `extra` answers the rest (POST, DELETE) by "METHOD path"
function answer(role: string, extra: Record<string, () => Response> = {}, comments: Comment[] = [COMMENT]) {
  fetchMock.mockImplementation(async (input, init) => {
    const key = `${init?.method ?? 'GET'} ${String(input).replace(process.env.EXPO_PUBLIC_API_URL ?? '', '')}`;
    if (extra[key]) return extra[key]();
    if (key === 'GET /posts/7') return jsonResponse(200, { post: POST });
    if (key === 'GET /clubs/2/my-role') return jsonResponse(200, { role });
    if (key === 'GET /posts/7/comments?page=1&per_page=20') {
      return jsonResponse(200, {
        comments,
        comment_count: comments.length,
        total: comments.length,
        page: 1,
        per_page: 20,
        total_pages: 1,
        has_next: false,
      });
    }
    throw new Error(`Unexpected request in test: ${key}`);
  });
}

// Whether the element is drawn inside the scrolling part of the screen
function insideScrollView(element: TestInstance) {
  for (let node: TestInstance | null = element.parent; node; node = node.parent) {
    if (node.type === 'RCTScrollView') return true;
  }
  return false;
}

// The scrolling part of the screen (the host view the ScrollView draws)
function scrollViewOf(element: TestInstance) {
  for (let node: TestInstance | null = element.parent; node; node = node.parent) {
    if (node.type === 'RCTScrollView') return node;
  }
  throw new Error('Not inside a ScrollView');
}

// The confirm button of the dialog, drawn after the button that opened it
function confirmButton(name: string) {
  const buttons = screen.getAllByRole('button', { name });
  return buttons[buttons.length - 1];
}

// The keyboard listeners the screen adds, so a test can open and close the keyboard
const keyboardListeners = new Map<string, Array<() => void>>();

// Fires the platform's show or hide events (iOS "will", Android "did")
async function keyboard(change: 'Show' | 'Hide') {
  await act(async () => {
    for (const event of [`keyboardWill${change}`, `keyboardDid${change}`]) {
      keyboardListeners.get(event)?.forEach((listener) => listener());
    }
  });
}

// The test renderer's ScrollView shares one scrollTo mock between all scroll views
const scrollTo = (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } }).prototype.scrollTo;
const scrollToEnd = (ScrollView as unknown as { prototype: { scrollToEnd: jest.Mock } }).prototype.scrollToEnd;
const layout = (height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width: 400, height } } });

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
  scrollTo.mockClear();
  keyboardListeners.clear();
  jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, listener: () => void) => {
    keyboardListeners.set(event, [...(keyboardListeners.get(event) ?? []), listener]);
    return { remove: jest.fn() } as unknown as EmitterSubscription;
  }) as unknown as typeof Keyboard.addListener);
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function renderPost() {
  const props = {
    onBack: jest.fn(),
    onSessionEnded: jest.fn(),
    onOpenClub: jest.fn(),
    onOpenUser: jest.fn(),
    onEdit: jest.fn(),
    onDeleted: jest.fn(),
  };
  await render(<PostScreen postId={7} {...props} />);
  await screen.findByText('Rover passed its outdoor test!');
  await screen.findByText('Congratulations!');
  return props;
}

describe('PostScreen (M-07)', () => {
  it('pins the comment box under the scrolling page, so it rides up with the keyboard', async () => {
    answer('member');
    await renderPost();

    expect(insideScrollView(screen.getByText('Rover passed its outdoor test!'))).toBe(true);
    expect(insideScrollView(screen.getByLabelText('Add a comment'))).toBe(false);
    expect(insideScrollView(screen.getByRole('button', { name: 'Send comment' }))).toBe(false);
  });

  it('slides the page up by the room the keyboard takes, so the comments above the box stay in view', async () => {
    answer('member');
    await renderPost();
    const page = scrollViewOf(screen.getByText('Rover passed its outdoor test!'));

    await fireEvent(page, 'layout', layout(700));
    await fireEvent.scroll(page, { nativeEvent: { contentOffset: { x: 0, y: 120 } } });
    expect(scrollTo).not.toHaveBeenCalled();

    // The keyboard opens: the page is 300 px shorter, so it scrolls 300 px further
    await keyboard('Show');
    await fireEvent(page, 'layout', layout(400));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo.mock.calls[0][0]).toEqual(expect.objectContaining({ y: 420 }));

    // The keyboard closes: the page grows back without jumping
    await keyboard('Hide');
    await fireEvent(page, 'layout', layout(700));
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('slides the page up as soon as the comment box takes focus, before the keyboard is reported (Android)', async () => {
    answer('member');
    await renderPost();
    const page = scrollViewOf(screen.getByText('Rover passed its outdoor test!'));
    await fireEvent(page, 'layout', layout(700));
    await fireEvent.scroll(page, { nativeEvent: { contentOffset: { x: 0, y: 120 } } });

    // Android shrinks the window for the keyboard first and says so only afterwards
    await fireEvent(screen.getByLabelText('Add a comment'), 'focus');
    await fireEvent(page, 'layout', layout(400));

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo.mock.calls[0][0]).toEqual(expect.objectContaining({ y: 420 }));
  });

  it('brings the last comments back into view once the keyboard is open, if they were in view before', async () => {
    answer('member');
    await renderPost();
    const page = scrollViewOf(screen.getByText('Rover passed its outdoor test!'));
    // Scrolled to the end: 200 + 700 = the 900 px of content
    await fireEvent(page, 'contentSizeChange', 400, 900);
    await fireEvent(page, 'layout', layout(700));
    await fireEvent.scroll(page, { nativeEvent: { contentOffset: { x: 0, y: 200 } } });
    scrollToEnd.mockClear();

    await fireEvent(screen.getByLabelText('Add a comment'), 'focus');
    await keyboard('Show');

    expect(scrollToEnd).toHaveBeenCalledTimes(1);
  });

  it('leaves the page where it is once the keyboard is open, if the reader was further up', async () => {
    answer('member');
    await renderPost();
    const page = scrollViewOf(screen.getByText('Rover passed its outdoor test!'));
    await fireEvent(page, 'contentSizeChange', 400, 2000);
    await fireEvent(page, 'layout', layout(700));
    await fireEvent.scroll(page, { nativeEvent: { contentOffset: { x: 0, y: 200 } } });
    scrollToEnd.mockClear();

    await fireEvent(screen.getByLabelText('Add a comment'), 'focus');
    await keyboard('Show');

    expect(scrollToEnd).not.toHaveBeenCalled();
  });

  it('opens at the top: the comment bar appearing under the page does not scroll it', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    answer('member');
    const answered = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, init) => {
      await gate;
      return answered(input, init);
    });
    await render(
      <PostScreen
        postId={7}
        onBack={jest.fn()}
        onSessionEnded={jest.fn()}
        onOpenClub={jest.fn()}
        onOpenUser={jest.fn()}
        onEdit={jest.fn()}
        onDeleted={jest.fn()}
      />,
    );

    // First layout while the post loads, before the comment bar exists
    const page = scrollViewOf(screen.getByLabelText('Loading the post'));
    await fireEvent(page, 'layout', layout(700));
    release();
    await screen.findByText('Rover passed its outdoor test!');

    // The bar takes about 70 px at the bottom; the keyboard is closed, so nothing scrolls
    await fireEvent(page, 'layout', layout(630));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('sends a comment from the box and shows it at the end of the list', async () => {
    answer('member', {
      'POST /posts/7/comments': () =>
        jsonResponse(201, {
          comment: { ...COMMENT, id: 32, body: 'See you at the finals', author: { id: 1, name: 'Melih', photo_url: null } },
          comment_count: 2,
        }),
    });
    await renderPost();

    const send = screen.getByRole('button', { name: 'Send comment' });
    // Nothing to send yet
    expect(send).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText('Add a comment'), '  See you at the finals  ');
    await fireEvent.press(screen.getByRole('button', { name: 'Send comment' }));

    expect(await screen.findByText('See you at the finals')).toBeOnTheScreen();
    expect(screen.getByText('Comment added.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Add a comment')).toHaveDisplayValue('');
    expect(screen.getByRole('text', { name: '2 comments' })).toBeOnTheScreen();
    const sent = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(sent?.[1]?.body))).toEqual({ body: 'See you at the finals' });
  });

  it('refuses a comment over 2000 characters before sending it', async () => {
    answer('member');
    await renderPost();

    await fireEvent.changeText(screen.getByLabelText('Add a comment'), 'a'.repeat(2001));
    expect(screen.getByText('A comment can be at most 2000 characters')).toBeOnTheScreen();
    expect(screen.getByText('2001/2000')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Send comment' }));
    expect(requests().some((request) => request.startsWith('POST'))).toBe(false);
  });

  it('deletes a comment and takes it off the list (FR-70)', async () => {
    answer('member', { 'DELETE /posts/7/comments/31': () => jsonResponse(200, { message: 'Comment deleted.' }) });
    await renderPost();

    await fireEvent.press(screen.getByRole('button', { name: 'Delete comment by Ayşe Demir' }));
    await fireEvent.press(confirmButton('Delete comment'));

    await waitFor(() => expect(screen.queryByText('Congratulations!')).toBeNull());
    expect(screen.getByText('Comment deleted.')).toBeOnTheScreen();
    expect(screen.getByRole('text', { name: '0 comments' })).toBeOnTheScreen();
  });

  it('leaves the screen once a Manager deletes the post (FR-66)', async () => {
    answer('manager', { 'DELETE /posts/7': () => jsonResponse(200, { message: 'Post deleted.' }) });
    const { onDeleted } = await renderPost();

    await fireEvent.press(screen.getByRole('button', { name: 'Delete post' }));
    await fireEvent.press(confirmButton('Delete post'));

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(requests()).toContain('DELETE /posts/7');
  });

  it('stays on the post and says why when deleting fails', async () => {
    answer('captain', {
      'DELETE /posts/7': () => jsonResponse(403, { error: 'Only the Captain or a Manager can delete this post.' }),
    });
    const { onDeleted } = await renderPost();

    await fireEvent.press(screen.getByRole('button', { name: 'Delete post' }));
    await fireEvent.press(confirmButton('Delete post'));

    expect(await screen.findByText('Only the Captain or a Manager can delete this post.')).toBeOnTheScreen();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('shows a Platform Administrator the likes and comments without the like button or the comment box (FR-40)', async () => {
    answer('admin');
    await renderPost();

    expect(screen.queryByLabelText('Add a comment')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Like/ })).toBeNull();
    expect(screen.getByRole('text', { name: '3 likes' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Delete post' })).toBeNull();
  });
});

describe('PostScreen for a Platform Administrator, and telling the lists about a delete', () => {
  function props() {
    return {
      onBack: jest.fn(),
      onSessionEnded: jest.fn(),
      onOpenClub: jest.fn(),
      onOpenUser: jest.fn(),
      onEdit: jest.fn(),
      onDeleted: jest.fn(),
    };
  }

  it('shows an administrator no Like and no comment box, also when the role check fails (FR-40)', async () => {
    answer('student', { 'GET /clubs/2/my-role': () => jsonResponse(500, { error: 'Database unavailable.' }) });
    await render(<PostScreen postId={7} {...props()} isAdmin />);
    await screen.findByText('Rover passed its outdoor test!');

    expect(screen.queryByLabelText('Add a comment')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Like/ })).toBeNull();
    expect(screen.getByRole('text', { name: '3 likes' })).toBeOnTheScreen();
  });

  it('tells the lists about the deleted post only once the delete went through', async () => {
    const deleted = jest.fn();
    function Lists() {
      usePostDeleted(deleted);
      return null;
    }
    let ok = false;
    answer('manager', {
      'DELETE /posts/7': () => (ok ? jsonResponse(200, { message: 'Post deleted.' }) : jsonResponse(500, { error: 'Try again later.' })),
    });
    const callbacks = props();
    await render(
      <>
        <PostScreen postId={7} {...callbacks} />
        <Lists />
      </>,
    );
    await screen.findByText('Congratulations!');

    await fireEvent.press(screen.getByRole('button', { name: 'Delete post' }));
    await fireEvent.press(confirmButton('Delete post'));
    expect(await screen.findByText('Try again later.')).toBeOnTheScreen();
    expect(deleted).not.toHaveBeenCalled();

    ok = true;
    await fireEvent.press(screen.getByRole('button', { name: 'Delete post' }));
    await fireEvent.press(confirmButton('Delete post'));
    await waitFor(() => expect(callbacks.onDeleted).toHaveBeenCalledTimes(1));
    expect(deleted).toHaveBeenCalledWith(7);
  });
});
