import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Keyboard, ScrollView, type EmitterSubscription } from 'react-native';
import type { TestInstance } from 'test-renderer';

import type { Comment, Post } from '../src/api/posts';
import { announcePostLiked, usePostDeleted, usePostLiked } from '../src/postEvents';
import PostScreen from '../src/screens/PostScreen';
import { colors } from '../src/theme';

// Post detail (M-07): likes (FR-68), comments (FR-69, FR-70), edit and delete (FR-66)

const POST: Post = {
  id: 7,
  club_id: 2,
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

// Opens the three dots in the header and presses one of its rows
async function choose(action: string) {
  await fireEvent.press(screen.getByRole('button', { name: 'Post options' }));
  await fireEvent.press(screen.getByRole('button', { name: action }));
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
    // Nothing to send yet: sand, like every button that cannot be pressed
    expect(send).toBeDisabled();
    expect(send).toHaveStyle({ backgroundColor: colors.sand });

    await fireEvent.changeText(screen.getByLabelText('Add a comment'), '  See you at the finals  ');
    expect(screen.getByRole('button', { name: 'Send comment' })).toHaveStyle({ backgroundColor: colors.primary });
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
    // In the bar at the bottom, in view wherever the page is scrolled to
    expect(insideScrollView(screen.getByText('Comment deleted.'))).toBe(false);
    expect(screen.getByRole('text', { name: '0 comments' })).toBeOnTheScreen();
  });

  it('keeps the comment and says why, at the bottom of the screen, when deleting it fails', async () => {
    answer('member', { 'DELETE /posts/7/comments/31': () => jsonResponse(500, { error: 'The comment was not deleted.' }) });
    await renderPost();

    await fireEvent.press(screen.getByRole('button', { name: 'Delete comment by Ayşe Demir' }));
    await fireEvent.press(confirmButton('Delete comment'));

    expect(insideScrollView(await screen.findByText('The comment was not deleted.'))).toBe(false);
    expect(screen.getByText('Congratulations!')).toBeOnTheScreen();
    expect(screen.getByRole('text', { name: '1 comment' })).toBeOnTheScreen();
  });

  it('leaves the screen once a Manager deletes the post (FR-66)', async () => {
    answer('manager', { 'DELETE /posts/7': () => jsonResponse(200, { message: 'Post deleted.' }) });
    const { onDeleted } = await renderPost();

    await choose('Delete post');
    await fireEvent.press(confirmButton('Delete post'));

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(requests()).toContain('DELETE /posts/7');
  });

  it('stays on the post and says why when deleting fails', async () => {
    answer('captain', {
      'DELETE /posts/7': () => jsonResponse(403, { error: 'Only the Captain or a Manager can delete this post.' }),
    });
    const { onDeleted } = await renderPost();

    await choose('Delete post');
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
    expect(screen.queryByRole('button', { name: 'Post options' })).toBeNull();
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

    await choose('Delete post');
    await fireEvent.press(confirmButton('Delete post'));
    expect(await screen.findByText('Try again later.')).toBeOnTheScreen();
    expect(deleted).not.toHaveBeenCalled();

    // The question is still open, to try again
    ok = true;
    await fireEvent.press(confirmButton('Delete post'));
    await waitFor(() => expect(callbacks.onDeleted).toHaveBeenCalledTimes(1));
    expect(deleted).toHaveBeenCalledWith(7);
  });
});

describe('PostScreen loading, errors and links', () => {
  const SESSION_ENDED = 'Your session has ended. Please log in again.';
  const PAGE_1 = 'GET /posts/7/comments?page=1&per_page=20';
  const PAGE_2 = 'GET /posts/7/comments?page=2&per_page=20';

  function makeProps() {
    return {
      onBack: jest.fn(),
      onSessionEnded: jest.fn(),
      onOpenClub: jest.fn(),
      onOpenUser: jest.fn(),
      onEdit: jest.fn(),
      onDeleted: jest.fn(),
    };
  }

  const commentsPage = (page: number, comments: Comment[], hasNext: boolean, total: number) =>
    jsonResponse(200, { comments, comment_count: total, page, per_page: 20, total_pages: hasNext ? page + 1 : page, has_next: hasNext });

  it('shows a placeholder while the post loads, and no comment box yet', async () => {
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
    await render(<PostScreen postId={7} {...makeProps()} />);

    expect(screen.getByLabelText('Loading the post')).toBeBusy();
    expect(screen.queryByLabelText('Add a comment')).toBeNull();

    await act(async () => release());
    expect(await screen.findByText('Rover passed its outdoor test!')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Loading the post')).toBeNull();
    expect(screen.getByLabelText('Add a comment')).toBeOnTheScreen();
  });

  it('says the post does not exist for a 404, without a retry or a comment box', async () => {
    answer('member', { 'GET /posts/7': () => jsonResponse(404, { error: 'Post not found.' }) });
    const props = makeProps();
    await render(<PostScreen postId={7} {...props} />);

    expect(await screen.findByText('This post does not exist or was deleted.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.queryByLabelText('Add a comment')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(props.onBack).toHaveBeenCalledTimes(1);
  });

  it('offers Try again when the post cannot be loaded, which loads it', async () => {
    let up = false;
    answer('member', {
      'GET /posts/7': () => (up ? jsonResponse(200, { post: POST }) : jsonResponse(500, { error: 'The server is busy.' })),
    });
    await render(<PostScreen postId={7} {...makeProps()} />);
    expect(await screen.findByText('The server is busy.')).toBeOnTheScreen();

    up = true;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Rover passed its outdoor test!')).toBeOnTheScreen();
    expect(screen.queryByText('The server is busy.')).toBeNull();
  });

  it.each(['GET /posts/7', 'GET /clubs/2/my-role', PAGE_1])('ends the session when %s answers 401 (FR-15)', async (key) => {
    answer('member', { [key]: () => jsonResponse(401, { error: SESSION_ENDED }) });
    const props = makeProps();
    await render(<PostScreen postId={7} {...props} />);

    await waitFor(() => expect(props.onSessionEnded).toHaveBeenCalledWith(SESSION_ENDED));
  });

  it('still shows the post with its like and comment box, without Edit and Delete, when the role cannot be loaded', async () => {
    answer('captain', { 'GET /clubs/2/my-role': () => jsonResponse(500, { error: 'Database unavailable.' }) });
    await renderPost();

    expect(screen.getByRole('button', { name: 'Like. 3 likes' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Add a comment')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Post options' })).toBeNull();
  });

  it('keeps the post when the comments cannot be loaded, and loads them with Try again', async () => {
    let up = false;
    answer('member', {
      [PAGE_1]: () => (up ? commentsPage(1, [COMMENT], false, 1) : jsonResponse(500, { error: 'Comments are not available right now.' })),
    });
    await render(<PostScreen postId={7} {...makeProps()} />);

    expect(await screen.findByText('Comments are not available right now.')).toBeOnTheScreen();
    expect(screen.getByText('Rover passed its outdoor test!')).toBeOnTheScreen();
    // A failed list is not an empty one
    expect(screen.queryByText(/^No comments yet/)).toBeNull();

    up = true;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Congratulations!')).toBeOnTheScreen();
    expect(screen.queryByText('Comments are not available right now.')).toBeNull();
  });

  it('loads the next comments on request, and shows one that moved pages once (FR-69)', async () => {
    const later: Comment = { ...COMMENT, id: 32, body: 'See you at the finals', author: { id: 12, name: 'Can Öztürk', photo_url: null } };
    answer('member', {
      [PAGE_1]: () => commentsPage(1, [COMMENT], true, 21),
      [PAGE_2]: () => commentsPage(2, [COMMENT, later], false, 21),
    });
    await renderPost();
    expect(screen.getByRole('text', { name: '21 comments' })).toBeOnTheScreen();
    expect(requests()).not.toContain(PAGE_2);

    await fireEvent.press(screen.getByRole('button', { name: 'Show more comments' }));

    expect(await screen.findByText('See you at the finals')).toBeOnTheScreen();
    // Oldest first, as the server sends them
    const bodies = screen.getAllByText(/^(Congratulations!|See you at the finals)$/);
    expect(bodies.map((body) => body.children.join(''))).toEqual(['Congratulations!', 'See you at the finals']);
    // Nothing more to load
    expect(screen.queryByRole('button', { name: 'Show more comments' })).toBeNull();
  });

  it('skips no comment when one is deleted before the rest is loaded (FR-69, FR-70)', async () => {
    const [second, third] = ['See you at the finals', 'Great work'].map(
      (body, index): Comment => ({ ...COMMENT, id: 32 + index, body, author: { id: 12, name: 'Can Öztürk', photo_url: null } }),
    );
    // Two comments a page, as the server would send them before and after the delete
    let deleted = false;
    answer('member', {
      [PAGE_1]: () => (deleted ? commentsPage(1, [second, third], false, 2) : commentsPage(1, [COMMENT, second], true, 3)),
      [PAGE_2]: () => (deleted ? commentsPage(2, [], false, 2) : commentsPage(2, [third], false, 3)),
      'DELETE /posts/7/comments/31': () => {
        deleted = true;
        return jsonResponse(200, { message: 'Comment deleted.' });
      },
    });
    await renderPost();

    await fireEvent.press(screen.getByRole('button', { name: 'Delete comment by Ayşe Demir' }));
    await fireEvent.press(confirmButton('Delete comment'));

    expect(await screen.findByText('Great work')).toBeOnTheScreen();
    expect(screen.getByText('See you at the finals')).toBeOnTheScreen();
    expect(screen.queryByText('Congratulations!')).toBeNull();
    expect(screen.getByRole('text', { name: '2 comments' })).toBeOnTheScreen();
  });

  it('cannot delete a comment while another one is being sent', async () => {
    let finish!: (response: Response) => void;
    answer('member');
    const answered = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((input, init) =>
      init?.method === 'POST' ? new Promise<Response>((resolve) => (finish = resolve)) : answered(input, init),
    );
    await renderPost();
    await fireEvent.changeText(screen.getByLabelText('Add a comment'), 'See you at the finals');
    await fireEvent.press(screen.getByRole('button', { name: 'Send comment' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Delete comment by Ayşe Demir' }));
    expect(confirmButton('Delete comment')).toBeDisabled();

    await act(async () => finish(jsonResponse(201, { comment: { ...COMMENT, id: 32, body: 'See you at the finals' } })));
    expect(confirmButton('Delete comment')).toBeEnabled();
  });

  it('says a delete failed also while the draft is too long to send, until the user types on', async () => {
    const tooLong = 'A comment can be at most 2000 characters';
    answer('member', { 'DELETE /posts/7/comments/31': () => jsonResponse(500, { error: 'The comment was not deleted.' }) });
    await renderPost();
    await fireEvent.changeText(screen.getByLabelText('Add a comment'), 'a'.repeat(2001));
    expect(screen.getByText(tooLong)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Delete comment by Ayşe Demir' }));
    await fireEvent.press(confirmButton('Delete comment'));
    expect(await screen.findByText('The comment was not deleted.')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Add a comment'), 'a'.repeat(2002));
    expect(screen.getByText(tooLong)).toBeOnTheScreen();
    expect(screen.queryByText('The comment was not deleted.')).toBeNull();
  });

  it('shows a comment sent while the list reloads after a delete', async () => {
    const second: Comment = { ...COMMENT, id: 32, body: 'Great work' };
    let deleted = false;
    let reload!: () => void;
    let finishSend!: () => void;
    answer('member', {
      [PAGE_1]: () => commentsPage(1, [COMMENT], true, 2),
      'DELETE /posts/7/comments/31': () => {
        deleted = true;
        return jsonResponse(200, { message: 'Comment deleted.' });
      },
    });
    const answered = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((input, init) => {
      if (init?.method === 'POST') {
        return new Promise((resolve) => {
          finishSend = () => resolve(jsonResponse(201, { comment: { ...COMMENT, id: 33, body: 'See you at the finals' } }));
        });
      }
      if (deleted && String(input).includes('/comments?page=1')) {
        return new Promise((resolve) => {
          reload = () => resolve(commentsPage(1, [second], false, 1));
        });
      }
      return answered(input, init);
    });
    await renderPost();
    await fireEvent.changeText(screen.getByLabelText('Add a comment'), 'See you at the finals');
    await fireEvent.press(screen.getByRole('button', { name: 'Delete comment by Ayşe Demir' }));
    await fireEvent.press(confirmButton('Delete comment'));
    await screen.findByText('Comment deleted.');

    // Sent while more comments still seemed to be waiting; the reload then shows them all
    await fireEvent.press(screen.getByRole('button', { name: 'Send comment' }));
    await act(async () => reload());
    expect(screen.getByText('Great work')).toBeOnTheScreen();
    await act(async () => finishSend());

    expect(screen.getByText('See you at the finals')).toBeOnTheScreen();
    expect(screen.getByText('Comment added.')).toBeOnTheScreen();
  });

  it('scrolls to a new comment without an animation when Reduce Motion is on (NFR-13)', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValueOnce(true);
    answer('member', {
      'POST /posts/7/comments': () => jsonResponse(201, { comment: { ...COMMENT, id: 32, body: 'See you at the finals' } }),
    });
    await renderPost();
    const page = scrollViewOf(screen.getByText('Rover passed its outdoor test!'));
    await fireEvent.changeText(screen.getByLabelText('Add a comment'), 'See you at the finals');
    await fireEvent.press(screen.getByRole('button', { name: 'Send comment' }));
    await screen.findByText('Comment added.');
    scrollToEnd.mockClear();

    await fireEvent(page, 'contentSizeChange', 400, 1200);

    expect(scrollToEnd).toHaveBeenCalledWith({ animated: false });
  });

  it("opens the club, a comment author's profile and the editor", async () => {
    answer('captain');
    const props = await renderPost();

    await fireEvent.press(screen.getByRole('link', { name: /^ITU Robotics Team, .*Open the club$/ }));
    expect(props.onOpenClub).toHaveBeenCalledWith(2);
    await fireEvent.press(screen.getByRole('link', { name: 'Ayşe Demir. Open the profile' }));
    expect(props.onOpenUser).toHaveBeenCalledWith(9);
    await choose('Edit post');
    expect(props.onEdit).toHaveBeenCalledTimes(1);
  });

  it('shows a comment that comes without its author as "Deleted user", without a profile to open', async () => {
    answer('member', {}, [{ ...COMMENT, author: null, can_delete: false }]);
    await renderPost();

    expect(screen.getByText('Deleted user')).toBeOnTheScreen();
    expect(screen.queryByRole('link', { name: /Open the profile/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Delete comment/ })).toBeNull();
  });

  it('likes the post and takes the like back (FR-68)', async () => {
    answer('student', {
      'POST /posts/7/like': () => jsonResponse(201, { post_id: 7, liked: true, like_count: 4 }),
      'DELETE /posts/7/like': () => jsonResponse(200, { post_id: 7, liked: false, like_count: 3 }),
    });
    await renderPost();
    expect(screen.getByRole('button', { name: 'Like. 3 likes' })).not.toBeSelected();

    await fireEvent.press(screen.getByRole('button', { name: 'Like. 3 likes' }));
    const unlike = await screen.findByRole('button', { name: 'Unlike. 4 likes' });
    expect(unlike).toBeSelected();
    await waitFor(() => expect(unlike).not.toBeBusy());

    await fireEvent.press(screen.getByRole('button', { name: 'Unlike. 4 likes' }));
    expect(await screen.findByRole('button', { name: 'Like. 3 likes' })).not.toBeSelected();
    expect(requests()).toEqual(expect.arrayContaining(['POST /posts/7/like', 'DELETE /posts/7/like']));
  });

  it('tells the lists about a like, and shows one given in a list opened over the post', async () => {
    const liked = jest.fn();
    function List() {
      usePostLiked(liked);
      return null;
    }
    answer('student', { 'POST /posts/7/like': () => jsonResponse(201, { post_id: 7, liked: true, like_count: 4 }) });
    await render(
      <>
        <PostScreen postId={7} {...makeProps()} />
        <List />
      </>,
    );
    await fireEvent.press(await screen.findByRole('button', { name: 'Like. 3 likes' }));
    await screen.findByRole('button', { name: 'Unlike. 4 likes' });
    await waitFor(() => expect(liked).toHaveBeenCalledWith(7, true, 4));

    await act(async () => announcePostLiked(7, false, 3));
    expect(screen.getByRole('button', { name: 'Like. 3 likes' })).not.toBeSelected();
    await act(async () => announcePostLiked(8, true, 99));
    expect(screen.getByRole('button', { name: 'Like. 3 likes' })).not.toBeSelected();
  });

  it('undoes a like the server refuses and says why', async () => {
    answer('student', { 'POST /posts/7/like': () => jsonResponse(500, { error: 'Your like was not saved.' }) });
    await renderPost();

    await fireEvent.press(screen.getByRole('button', { name: 'Like. 3 likes' }));

    expect(await screen.findByText('Your like was not saved.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Like. 3 likes' })).not.toBeSelected();
  });

  it('keeps what was typed when a comment is refused, and says why', async () => {
    answer('student', { 'POST /posts/7/comments': () => jsonResponse(500, { error: 'Your comment was not saved.' }) });
    await renderPost();

    await fireEvent.changeText(screen.getByLabelText('Add a comment'), 'See you at the finals');
    await fireEvent.press(screen.getByRole('button', { name: 'Send comment' }));

    expect(await screen.findByText('Your comment was not saved.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Add a comment')).toHaveDisplayValue('See you at the finals');
    expect(screen.getByRole('text', { name: '1 comment' })).toBeOnTheScreen();
  });

  it('keeps the comment when the delete dialog is cancelled', async () => {
    answer('member');
    await renderPost();

    await fireEvent.press(screen.getByRole('button', { name: 'Delete comment by Ayşe Demir' }));
    expect(screen.getByRole('header', { name: 'Delete this comment?' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('header', { name: 'Delete this comment?' })).toBeNull());
    expect(screen.getByText('Congratulations!')).toBeOnTheScreen();
    expect(requests().some((request) => request.startsWith('DELETE'))).toBe(false);
  });
});
