import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { setAccessToken } from '../src/api/client';
import LoginScreen from '../src/screens/LoginScreen';

const NOTICE = 'Your session has ended. Please log in again.';

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

beforeEach(() => {
  fetchMock.mockReset();
  // The API status line under the form calls GET /health once
  fetchMock.mockResolvedValue(jsonResponse(200, { status: 'ok' }));
  globalThis.fetch = fetchMock;
});

afterEach(() => {
  // A successful log in keeps its token in memory (src/api/client.ts)
  setAccessToken(null);
});

function loginScreen(notice?: string | null) {
  return (
    <LoginScreen
      notice={notice}
      onLoggedIn={jest.fn()}
      onUnverified={jest.fn()}
      onForgotPassword={jest.fn()}
      onGoToSignUp={jest.fn()}
    />
  );
}

describe('LoginScreen log in (FR-12 to FR-14)', () => {
  type Callbacks = { onLoggedIn: jest.Mock; onUnverified: jest.Mock };

  async function renderLogin(): Promise<Callbacks> {
    const callbacks = { onLoggedIn: jest.fn(), onUnverified: jest.fn() };
    await render(
      <LoginScreen {...callbacks} onForgotPassword={jest.fn()} onGoToSignUp={jest.fn()} />,
    );
    await screen.findByText('API: online');
    return callbacks;
  }

  async function logIn(email: string, password: string) {
    await fireEvent.changeText(screen.getByLabelText('University e-mail'), email);
    await fireEvent.changeText(screen.getByLabelText('Password'), password);
    await fireEvent.press(screen.getByRole('button', { name: 'Log in' }));
  }

  const loginCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/auth/login'));

  it('checks the address and the password before calling the API', async () => {
    await renderLogin();

    await logIn('elif@gmail.com', '');

    expect(screen.getByText('Use your @itu.edu.tr e-mail address')).toBeOnTheScreen();
    expect(screen.getByText('Enter your password')).toBeOnTheScreen();
    expect(loginCalls()).toHaveLength(0);
  });

  it('shows the one message of the server for a wrong e-mail or password (FR-14)', async () => {
    const { onLoggedIn, onUnverified } = await renderLogin();
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { error: 'Invalid e-mail or password' }));

    await logIn('elif.yilmaz@itu.edu.tr', 'wrong-password');

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid e-mail or password');
    expect(onLoggedIn).not.toHaveBeenCalled();
    expect(onUnverified).not.toHaveBeenCalled();
  });

  it('sends an unverified account to the e-mail check with the normalized address (FR-12)', async () => {
    const { onLoggedIn, onUnverified } = await renderLogin();
    fetchMock.mockResolvedValueOnce(jsonResponse(403, { error: 'Please verify your e-mail first' }));

    await logIn('  Elif.Yilmaz@ITU.edu.tr ', 'correct-password');

    await waitFor(() => expect(onUnverified).toHaveBeenCalledWith('elif.yilmaz@itu.edu.tr'));
    expect(onLoggedIn).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows words when the server sends an error without a message, or cannot be reached (NFR-15)', async () => {
    await renderLogin();

    fetchMock.mockResolvedValueOnce(jsonResponse(500, {}));
    await logIn('elif.yilmaz@itu.edu.tr', 'correct-password');
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not log in. Try again.');

    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    await fireEvent.press(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Could not reach the server. Try again.')).toBeOnTheScreen();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not reach the server. Try again.');
    expect(loginCalls()).toHaveLength(2);
  });

  it('sends one request when the keyboard\'s "go" key is pressed again while the first is on its way', async () => {
    const user = { id: 7, email: 'elif.yilmaz@itu.edu.tr', name: 'Elif Yılmaz', verified: true };
    const { onLoggedIn } = await renderLogin();
    let answer!: (response: Response) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );

    // Not awaited: fireEvent waits for the handler, which ends only when the request is answered
    const firstSubmit = logIn('elif.yilmaz@itu.edu.tr', 'correct-password');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Log in' })).toBeBusy());
    expect(loginCalls()).toHaveLength(1);

    // The button is locked while it is busy, but the "go" key of the password field also sends the form
    await fireEvent(screen.getByLabelText('Password'), 'submitEditing');
    await fireEvent(screen.getByLabelText('Password'), 'submitEditing');
    expect(loginCalls()).toHaveLength(1);

    await act(async () => {
      answer(jsonResponse(200, { access_token: 'fresh-token', user }));
      await firstSubmit;
    });
    await waitFor(() => expect(onLoggedIn).toHaveBeenCalledTimes(1));
    expect(onLoggedIn).toHaveBeenCalledWith(user);
    expect(loginCalls()).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Log in' })).not.toBeBusy();
  });
});

describe('LoginScreen notice', () => {
  it('tells the user why they were logged out and announces it to screen readers (FR-15)', async () => {
    await render(loginScreen(NOTICE));

    const notice = screen.getByText(NOTICE);
    expect(notice).toBeOnTheScreen();
    expect(notice).toHaveProp('accessibilityLiveRegion', 'polite');
    // The form is still there to log in again
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled();
    expect(await screen.findByText('API: online')).toBeOnTheScreen();
  });

  it('shows no notice when there is none', async () => {
    await render(loginScreen(NOTICE));
    await screen.rerender(loginScreen(null));

    expect(screen.queryByText(NOTICE)).toBeNull();
    expect(screen.getByText('Welcome back to Clublibrary.')).toBeOnTheScreen();
    expect(await screen.findByText('API: online')).toBeOnTheScreen();
  });
});
