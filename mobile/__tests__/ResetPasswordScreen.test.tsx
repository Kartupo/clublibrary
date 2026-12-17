import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import ResetPasswordScreen from '../src/screens/ResetPasswordScreen';

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

async function renderReset(initialToken?: string) {
  const onDone = jest.fn();
  const onRequestNew = jest.fn();
  await render(<ResetPasswordScreen initialToken={initialToken} onDone={onDone} onRequestNew={onRequestNew} />);
  return { onDone, onRequestNew };
}

async function fill(label: string, value: string) {
  await fireEvent.changeText(screen.getByLabelText(label), value);
}

const submit = () => fireEvent.press(screen.getByRole('button', { name: 'Update password' }));

describe('ResetPasswordScreen (FR-18, FR-19)', () => {
  it('shows the code and the two password fields, and the way back to a new link', async () => {
    const { onRequestNew } = await renderReset();

    expect(screen.getByRole('header', { name: 'Choose a new password' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Reset code')).toBeOnTheScreen();
    expect(screen.getByLabelText('New password')).toBeOnTheScreen();
    expect(screen.getByLabelText('Confirm new password')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('link', { name: 'Request a new link' }));
    expect(onRequestNew).toHaveBeenCalledTimes(1);
  });

  it('shows each problem under its own field and does not call the API', async () => {
    await renderReset();

    await fill('New password', 'short');
    await fill('Confirm new password', 'different');
    await submit();

    expect(screen.getByText('Paste the reset code from the e-mail')).toBeOnTheScreen();
    expect(screen.getByText('Password must be at least 8 characters')).toBeOnTheScreen();
    expect(screen.getByText('Passwords do not match')).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a password over 72 bytes, counting Turkish letters double (FR-05)', async () => {
    await renderReset();
    // 37 letters, 74 bytes in UTF-8
    const tooLong = 'ğ'.repeat(37);

    await fill('Reset code', 'abc123');
    await fill('New password', tooLong);
    await fill('Confirm new password', tooLong);
    await submit();

    expect(
      screen.getByText('Password is too long. Use fewer characters (Turkish letters count double).'),
    ).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the trimmed code with the new password, confirms, and then goes to log in', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { message: 'Your password has been changed.' }));
    const { onDone } = await renderReset();

    await fill('Reset code', '  abc123  ');
    await fill('New password', 'new-password-1');
    await fill('Confirm new password', 'new-password-1');
    await submit();

    expect(await screen.findByText('Your password has been changed.')).toBeOnTheScreen();
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/auth\/reset-password$/);
    expect(JSON.parse(String(init?.body))).toEqual({ token: 'abc123', password: 'new-password-1' });
    // The form is gone; the user confirms before leaving
    expect(screen.queryByLabelText('New password')).toBeNull();
    expect(onDone).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Log in' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('uses the code from the reset link and hides the code field', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { message: 'Your password has been changed.' }));
    await renderReset('link-token');

    expect(screen.queryByLabelText('Reset code')).toBeNull();
    await fill('New password', 'new-password-1');
    await fill('Confirm new password', 'new-password-1');
    await submit();

    expect(await screen.findByText('Your password has been changed.')).toBeOnTheScreen();
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      token: 'link-token',
      password: 'new-password-1',
    });
  });

  it('announces an expired or used code and keeps the form for another try (FR-19)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(400, { error: 'This reset link is invalid or has expired.' }));
    await renderReset();

    await fill('Reset code', 'old-code');
    await fill('New password', 'new-password-1');
    await fill('Confirm new password', 'new-password-1');
    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('This reset link is invalid or has expired.');
    expect(screen.getByRole('button', { name: 'Update password' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Request a new link' })).toBeOnTheScreen();
  });

  it('shows words when the server sends an error without a message, or cannot be reached (NFR-15)', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, {}));
    await renderReset('link-token');
    await fill('New password', 'new-password-1');
    await fill('Confirm new password', 'new-password-1');

    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not update the password. Try again.');

    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    await submit();
    expect(await screen.findByText('Could not reach the server. Try again.')).toBeOnTheScreen();
    // The new error took the place of the old one
    expect(screen.getByRole('alert')).toHaveTextContent('Could not reach the server. Try again.');
    expect(screen.queryByText('Could not update the password. Try again.')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('asks for the code when the link carried only spaces instead of a code', async () => {
    await renderReset('   ');

    // Not treated as a code from a link: the field is shown, and it is empty
    expect(screen.getByLabelText('Reset code')).toHaveDisplayValue('');
    expect(screen.getByText('Paste the code from your reset e-mail. It is valid for 30 minutes.')).toBeOnTheScreen();

    await fill('New password', 'new-password-1');
    await fill('Confirm new password', 'new-password-1');
    await submit();

    expect(screen.getByText('Paste the reset code from the e-mail')).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('removes the spaces around a code from the reset link', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { message: 'Your password has been changed.' }));
    await renderReset('  link-token ');

    expect(screen.queryByLabelText('Reset code')).toBeNull();
    expect(screen.getByText('Enter your new password twice.')).toBeOnTheScreen();
    await fill('New password', 'new-password-1');
    await fill('Confirm new password', 'new-password-1');
    await submit();

    expect(await screen.findByText('Your password has been changed.')).toBeOnTheScreen();
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      token: 'link-token',
      password: 'new-password-1',
    });
  });

  it('sends one request when the keyboard\'s "go" key is pressed again while the first is on its way', async () => {
    let answer!: (response: Response) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    await renderReset('link-token');
    await fill('New password', 'new-password-1');
    await fill('Confirm new password', 'new-password-1');

    // Not awaited: fireEvent waits for the handler, which ends only when the request is answered
    const firstSubmit = submit();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Update password' })).toBeBusy());
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // The button is locked while it is busy, but the "go" key of the last field also sends the form
    await fireEvent(screen.getByLabelText('Confirm new password'), 'submitEditing');
    await fireEvent(screen.getByLabelText('Confirm new password'), 'submitEditing');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      answer(jsonResponse(200, { message: 'Your password has been changed.' }));
      await firstSubmit;
    });
    expect(await screen.findByText('Your password has been changed.')).toBeOnTheScreen();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('can be sent again after a request that failed', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(400, { error: 'This reset link is invalid or has expired.' }))
      .mockResolvedValueOnce(jsonResponse(200, { message: 'Your password has been changed.' }));
    await renderReset();
    await fill('Reset code', 'old-code');
    await fill('New password', 'new-password-1');
    await fill('Confirm new password', 'new-password-1');

    await fireEvent(screen.getByLabelText('Confirm new password'), 'submitEditing');
    expect(await screen.findByRole('alert')).toHaveTextContent('This reset link is invalid or has expired.');

    await fill('Reset code', 'new-code');
    await fireEvent(screen.getByLabelText('Confirm new password'), 'submitEditing');

    expect(await screen.findByText('Your password has been changed.')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      token: 'new-code',
      password: 'new-password-1',
    });
  });
});

// VoiceOver has no live regions: on iOS the messages are spoken through AccessibilityInfo.
// Android reads them itself from accessibilityLiveRegion (src/hooks/useAnnouncement.ts).
describe('ResetPasswordScreen announcements to screen readers (NFR-13)', () => {
  const announce = jest.mocked(AccessibilityInfo.announceForAccessibility);

  beforeEach(() => {
    announce.mockClear();
  });

  afterEach(() => {
    // Puts Platform.OS back (Jest runs as iOS)
    jest.restoreAllMocks();
  });

  async function sendForm() {
    await fill('New password', 'new-password-1');
    await fill('Confirm new password', 'new-password-1');
    await submit();
  }

  it('speaks the error of the server on iOS, and then the confirmation', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(400, { error: 'This reset link is invalid or has expired.' }))
      .mockResolvedValueOnce(jsonResponse(200, { message: 'Your password has been changed.' }));
    await renderReset('link-token');
    // Nothing to say before the form is sent
    expect(announce).not.toHaveBeenCalled();

    await sendForm();
    expect(await screen.findByRole('alert')).toHaveTextContent('This reset link is invalid or has expired.');
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith('This reset link is invalid or has expired.');

    await submit();
    expect(await screen.findByText('Your password has been changed.')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledTimes(2);
    expect(announce).toHaveBeenLastCalledWith('Your password has been changed.');
  });

  it('does not speak the problems shown under the fields, which no request was sent for', async () => {
    await renderReset();

    await submit();

    expect(screen.getByText('Paste the reset code from the e-mail')).toBeOnTheScreen();
    expect(announce).not.toHaveBeenCalled();
  });

  it('leaves the error to the live region on Android instead of speaking it twice', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    fetchMock.mockResolvedValueOnce(jsonResponse(400, { error: 'This reset link is invalid or has expired.' }));
    await renderReset('link-token');

    await sendForm();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('This reset link is invalid or has expired.');
    expect(alert).toHaveProp('accessibilityLiveRegion', 'polite');
    expect(announce).not.toHaveBeenCalled();
  });
});
