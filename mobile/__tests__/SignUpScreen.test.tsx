import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import SignUpScreen from '../src/screens/SignUpScreen';

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

async function renderSignUp(overrides?: Partial<{ onRegistered: jest.Mock; onGoToLogin: jest.Mock }>) {
  const onRegistered = overrides?.onRegistered ?? jest.fn();
  const onGoToLogin = overrides?.onGoToLogin ?? jest.fn();
  await render(<SignUpScreen onRegistered={onRegistered} onGoToLogin={onGoToLogin} />);
  return { onRegistered, onGoToLogin };
}

describe('SignUpScreen', () => {
  it('shows the heading, subtitle, form fields, and Log in link', async () => {
    await renderSignUp();

    expect(screen.getByRole('header', { name: 'Create account' })).toBeOnTheScreen();
    expect(screen.getByText('Sign up with your university e-mail address.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Full name')).toBeOnTheScreen();
    expect(screen.getByLabelText('University e-mail')).toBeOnTheScreen();
    expect(screen.getByLabelText('Password')).toBeOnTheScreen();
    expect(screen.getByLabelText('Confirm password')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sign up' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Log in' })).toBeOnTheScreen();
  });

  it('validates fields locally before calling the API', async () => {
    await renderSignUp();

    await fireEvent.changeText(screen.getByLabelText('University e-mail'), 'student@example.com');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'short');
    await fireEvent.changeText(screen.getByLabelText('Confirm password'), 'different');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign up' }));

    expect(screen.getByText('Enter your name')).toBeOnTheScreen();
    expect(screen.getByText('Use your @itu.edu.tr e-mail address')).toBeOnTheScreen();
    expect(screen.getByText('Password must be at least 8 characters')).toBeOnTheScreen();
    expect(screen.getByText('Passwords do not match')).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('registers with trimmed name and normalized e-mail, then calls onRegistered', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { message: 'Verification e-mail sent' }));
    const { onRegistered } = await renderSignUp();

    await fireEvent.changeText(screen.getByLabelText('Full name'), '  Deniz Kara  ');
    await fireEvent.changeText(screen.getByLabelText('University e-mail'), '  Deniz.Kara@ITU.edu.tr ');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'strong-pass-1');
    await fireEvent.changeText(screen.getByLabelText('Confirm password'), 'strong-pass-1');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign up' }));

    await waitFor(() => expect(onRegistered).toHaveBeenCalledWith('deniz.kara@itu.edu.tr'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(init?.body))).toEqual({
      name: 'Deniz Kara',
      email: 'deniz.kara@itu.edu.tr',
      password: 'strong-pass-1',
    });
  });

  it('announces server errors with role alert and falls back when the error message is empty', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(409, { error: 'Account already exists' }));
    await renderSignUp();

    await fireEvent.changeText(screen.getByLabelText('Full name'), 'Deniz Kara');
    await fireEvent.changeText(screen.getByLabelText('University e-mail'), 'deniz@itu.edu.tr');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'strong-pass-1');
    await fireEvent.changeText(screen.getByLabelText('Confirm password'), 'strong-pass-1');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign up' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Account already exists');

    fetchMock.mockResolvedValueOnce(jsonResponse(500, {}));
    await fireEvent.press(screen.getByRole('button', { name: 'Sign up' }));

    expect(await screen.findByText('Could not create account. Try again.')).toBeOnTheScreen();
  });

  it('sends one request when the keyboard\'s "go" key is pressed again while the first is on its way', async () => {
    let answer!: (response: Response) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    const { onRegistered } = await renderSignUp();
    await fireEvent.changeText(screen.getByLabelText('Full name'), 'Deniz Kara');
    await fireEvent.changeText(screen.getByLabelText('University e-mail'), 'deniz.kara@itu.edu.tr');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'strong-pass-1');
    await fireEvent.changeText(screen.getByLabelText('Confirm password'), 'strong-pass-1');

    // Not awaited: fireEvent waits for the handler, which ends only when the request is answered
    const firstSubmit = fireEvent.press(screen.getByRole('button', { name: 'Sign up' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign up' })).toBeBusy());
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // The button is locked while it is busy, but the "go" key of the last field also sends the form
    await fireEvent(screen.getByLabelText('Confirm password'), 'submitEditing');
    await fireEvent(screen.getByLabelText('Confirm password'), 'submitEditing');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      answer(jsonResponse(201, { message: 'Verification e-mail sent' }));
      await firstSubmit;
    });
    await waitFor(() => expect(onRegistered).toHaveBeenCalledTimes(1));
    expect(onRegistered).toHaveBeenCalledWith('deniz.kara@itu.edu.tr');
    // One account was asked for, not two
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('calls onGoToLogin when Log in is pressed', async () => {
    const { onGoToLogin } = await renderSignUp();

    await fireEvent.press(screen.getByRole('link', { name: 'Log in' }));

    expect(onGoToLogin).toHaveBeenCalledTimes(1);
  });
});
