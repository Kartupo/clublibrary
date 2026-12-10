import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import VerifyEmailScreen from '../src/screens/VerifyEmailScreen';

const EMAIL = 'elif.yilmaz@itu.edu.tr';

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

beforeEach(() => {
  jest.useFakeTimers();
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

afterEach(() => {
  jest.useRealTimers();
});

async function renderVerify(emailSent?: boolean) {
  const onGoToLogin = jest.fn();
  const onChangeEmail = jest.fn();
  await render(
    <VerifyEmailScreen email={EMAIL} emailSent={emailSent} onGoToLogin={onGoToLogin} onChangeEmail={onChangeEmail} />,
  );
  return { onGoToLogin, onChangeEmail };
}

// Let the 30 one-second steps of the cooldown run
async function waitOutCooldown() {
  for (let second = 0; second < 30; second += 1) {
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
  }
}

describe('VerifyEmailScreen after sign up (FR-07, FR-09 to FR-11)', () => {
  it('names the address, says the link is valid for 24 hours and locks resend for 30 seconds', async () => {
    await renderVerify();

    expect(screen.getByRole('header', { name: 'Check your e-mail' })).toBeOnTheScreen();
    expect(screen.getByText(EMAIL)).toBeOnTheScreen();
    expect(screen.getByText(/The link is valid for 24 hours\./)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Resend e-mail (30s)' })).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('counts the cooldown down second by second and unlocks resend after 30 seconds (FR-11)', async () => {
    await renderVerify();

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByRole('button', { name: 'Resend e-mail (29s)' })).toBeDisabled();

    // 29 seconds in, one second is left
    for (let second = 1; second < 29; second += 1) {
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
    }
    expect(screen.getByRole('button', { name: 'Resend e-mail (1s)' })).toBeDisabled();

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByRole('button', { name: 'Resend e-mail' })).toBeEnabled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('resends once the cooldown is over, shows the confirmation and starts the cooldown again', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { message: 'Verification e-mail sent.' }));
    await renderVerify();

    await waitOutCooldown();
    await fireEvent.press(screen.getByRole('button', { name: 'Resend e-mail' }));

    expect(await screen.findByText('Verification e-mail sent.')).toBeOnTheScreen();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/auth\/resend-verification$/);
    expect(JSON.parse(String(init?.body))).toEqual({ email: EMAIL });
    expect(screen.getByRole('button', { name: 'Resend e-mail (30s)' })).toBeDisabled();
  });

  it('announces a server error such as the rate limit and lets the user try again', async () => {
    fetchMock.mockResolvedValue(jsonResponse(429, { error: 'Please wait before requesting another e-mail.' }));
    await renderVerify();

    await waitOutCooldown();
    await fireEvent.press(screen.getByRole('button', { name: 'Resend e-mail' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Please wait before requesting another e-mail.');
    expect(screen.getByRole('button', { name: 'Resend e-mail' })).toBeEnabled();
  });

  it('shows words, not an empty line, when the server sends an error without a message (NFR-15)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(500, {}));
    await renderVerify();

    await waitOutCooldown();
    await fireEvent.press(screen.getByRole('button', { name: 'Resend e-mail' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not send the e-mail. Try again.');
  });

  it('says so when the server cannot be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));
    await renderVerify();

    await waitOutCooldown();
    await fireEvent.press(screen.getByRole('button', { name: 'Resend e-mail' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server. Try again.');
  });

  it('goes to log in or back to sign up from the links', async () => {
    const { onGoToLogin, onChangeEmail } = await renderVerify();

    await fireEvent.press(screen.getByRole('link', { name: 'I have verified, log in' }));
    expect(onGoToLogin).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('link', { name: 'Use a different e-mail' }));
    expect(onChangeEmail).toHaveBeenCalledTimes(1);
  });
});

describe('VerifyEmailScreen after a refused log in (FR-12)', () => {
  it('does not claim an e-mail was sent and offers to send one at once', async () => {
    await renderVerify(false);

    expect(screen.getByRole('header', { name: 'Verify your e-mail' })).toBeOnTheScreen();
    expect(screen.queryByText(/We sent a verification link/)).toBeNull();
    expect(screen.getByText(EMAIL)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Send verification e-mail' })).toBeEnabled();
  });

  it('switches to the sent text and the cooldown after sending', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { message: 'Verification e-mail sent.' }));
    await renderVerify(false);

    await fireEvent.press(screen.getByRole('button', { name: 'Send verification e-mail' }));

    expect(await screen.findByText('Verification e-mail sent.')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Check your e-mail' })).toBeOnTheScreen();
    expect(screen.getByText(/We sent a verification link/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Resend e-mail (30s)' })).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ email: EMAIL });
  });

  it('stays ready to send again when sending failed: no cooldown and no claim that an e-mail was sent', async () => {
    fetchMock.mockResolvedValue(jsonResponse(429, { error: 'Please wait before requesting another e-mail.' }));
    await renderVerify(false);

    await fireEvent.press(screen.getByRole('button', { name: 'Send verification e-mail' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Please wait before requesting another e-mail.');
    expect(screen.getByRole('header', { name: 'Verify your e-mail' })).toBeOnTheScreen();
    expect(screen.queryByText(/We sent a verification link/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Send verification e-mail' })).toBeEnabled();
  });
});

// VoiceOver has no live regions: on iOS the messages are spoken through AccessibilityInfo
// (src/hooks/useAnnouncement.ts). Jest runs as iOS.
describe('VerifyEmailScreen announcements to screen readers on iOS (NFR-13)', () => {
  const announce = jest.mocked(AccessibilityInfo.announceForAccessibility);

  beforeEach(() => {
    announce.mockClear();
  });

  it('speaks the error of the server, and the confirmation once sending works', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(429, { error: 'Please wait before requesting another e-mail.' }))
      .mockResolvedValueOnce(jsonResponse(200, { message: 'Verification e-mail sent.' }));
    await renderVerify(false);
    // Nothing to say before the user asks for an e-mail
    expect(announce).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Send verification e-mail' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Please wait before requesting another e-mail.');
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith('Please wait before requesting another e-mail.');

    await fireEvent.press(screen.getByRole('button', { name: 'Send verification e-mail' }));
    expect(await screen.findByText('Verification e-mail sent.')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(announce).toHaveBeenCalledTimes(2);
    expect(announce).toHaveBeenLastCalledWith('Verification e-mail sent.');

    // The cooldown redraws the screen every second without saying the message again
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(announce).toHaveBeenCalledTimes(2);
  });
});
