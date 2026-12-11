import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import ForgotPasswordScreen from '../src/screens/ForgotPasswordScreen';

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

async function renderForgot(overrides?: Partial<{ onHaveToken: jest.Mock; onBack: jest.Mock }>) {
  const onHaveToken = overrides?.onHaveToken ?? jest.fn();
  const onBack = overrides?.onBack ?? jest.fn();
  await render(<ForgotPasswordScreen onHaveToken={onHaveToken} onBack={onBack} />);
  return { onHaveToken, onBack };
}

describe('ForgotPasswordScreen', () => {
  it('shows the heading, e-mail field, primary button, and navigation links', async () => {
    await renderForgot();

    expect(screen.getByRole('header', { name: 'Reset password' })).toBeOnTheScreen();
    expect(
      screen.getByText('Enter your university e-mail address and we will send you a reset link.'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('University e-mail')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Send reset link' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'I have a reset code' })).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Back to log in' })).toBeOnTheScreen();
  });

  it('validates the university e-mail before calling the API', async () => {
    await renderForgot();

    await fireEvent.changeText(screen.getByLabelText('University e-mail'), 'user@gmail.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Send reset link' }));

    expect(screen.getByText('Use your @itu.edu.tr e-mail address')).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the normalized e-mail and switches to the confirmation view (FR-16, FR-17)', async () => {
    const sent = 'If an account exists for this e-mail, a password reset link has been sent.';
    fetchMock.mockResolvedValue(jsonResponse(200, { message: sent }));
    const { onHaveToken, onBack } = await renderForgot();

    await fireEvent.changeText(screen.getByLabelText('University e-mail'), '  Bora.Demir@ITU.edu.tr ');
    await fireEvent.press(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByText(sent)).toBeOnTheScreen();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(init?.body))).toEqual({ email: 'bora.demir@itu.edu.tr' });

    // Form is replaced by the confirmation step with "I have a reset code" promoted to primary button
    expect(screen.queryByLabelText('University e-mail')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'I have a reset code' }));
    expect(onHaveToken).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('link', { name: 'Back to log in' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('announces server errors with role alert and falls back when empty', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(429, { error: 'Please wait 30 seconds before requesting again.' }));
    await renderForgot();

    await fireEvent.changeText(screen.getByLabelText('University e-mail'), 'bora@itu.edu.tr');
    await fireEvent.press(screen.getByRole('button', { name: 'Send reset link' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Please wait 30 seconds before requesting again.');

    fetchMock.mockResolvedValueOnce(jsonResponse(500, {}));
    await fireEvent.press(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByText('Could not send reset link. Try again.')).toBeOnTheScreen();
  });

  it('sends one request when the keyboard\'s "send" key is pressed again while the first is on its way', async () => {
    const sent = 'If an account exists for this e-mail, a password reset link has been sent.';
    let answer!: (response: Response) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    await renderForgot();
    await fireEvent.changeText(screen.getByLabelText('University e-mail'), 'bora.demir@itu.edu.tr');

    // Not awaited: fireEvent waits for the handler, which ends only when the request is answered
    const firstSubmit = fireEvent.press(screen.getByRole('button', { name: 'Send reset link' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send reset link' })).toBeBusy());
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // The button is locked while it is busy, but the "send" key of the field also sends the form
    await fireEvent(screen.getByLabelText('University e-mail'), 'submitEditing');
    await fireEvent(screen.getByLabelText('University e-mail'), 'submitEditing');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      answer(jsonResponse(200, { message: sent }));
      await firstSubmit;
    });
    expect(await screen.findByText(sent)).toBeOnTheScreen();
    // One reset e-mail was asked for, not two
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('navigates via the links before submitting', async () => {
    const { onHaveToken, onBack } = await renderForgot();

    await fireEvent.press(screen.getByRole('link', { name: 'I have a reset code' }));
    expect(onHaveToken).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('link', { name: 'Back to log in' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
