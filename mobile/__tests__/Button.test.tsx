import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, Text, View } from 'react-native';

import { Button, colors, TextField, TextLink } from '../src/components/ui';

describe('Button', () => {
  it('is a button named by its title that runs onPress', async () => {
    const onPress = jest.fn();
    await render(<Button title="Log in" onPress={onPress} />);

    const button = screen.getByRole('button', { name: 'Log in' });
    expect(button).toBeEnabled();
    expect(button).not.toBeBusy();

    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('can say more than its title to a screen reader', async () => {
    await render(<Button title="Follow" accessibilityLabel="Follow ITU Robotics Team" accessibilityHint="Shows its posts in your feed" onPress={jest.fn()} />);

    const button = screen.getByRole('button', { name: 'Follow ITU Robotics Team' });
    expect(button.props.accessibilityHint).toBe('Shows its posts in your feed');
    expect(screen.getByText('Follow')).toBeOnTheScreen();
  });

  it('keeps its name, and is busy and disabled, while loading', async () => {
    const onPress = jest.fn();
    await render(<Button title="Log in" onPress={onPress} loading />);

    // The spinner replaces the title text, so the label is what screen readers announce
    const button = screen.getByRole('button', { name: 'Log in' });
    expect(button).toBeBusy();
    expect(button).toBeDisabled();
    expect(screen.queryByText('Log in')).toBeNull();

    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('keeps its size while loading: the label stays in place, unseen', async () => {
    await render(<Button title="Request to join" onPress={jest.fn()} loading />);

    const label = screen.getByText('Request to join', { includeHiddenElements: true });
    expect(label.parent).toHaveStyle({ opacity: 0 });
    expect(label.parent).toHaveProp('aria-hidden', true);
  });

  it('is disabled but not busy when disabled', async () => {
    const onPress = jest.fn();
    await render(<Button title="Resend e-mail (30s)" onPress={onPress} disabled />);

    const button = screen.getByRole('button', { name: 'Resend e-mail (30s)' });
    expect(button).toBeDisabled();
    expect(button).not.toBeBusy();

    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  // StyleGuide §4 "Button (disabled)": clearly off, and still easy to read
  it.each(['primary', 'outline', 'danger', 'accent', 'soft'] as const)('turns sand with dark text when disabled in the %s variant', async (variant) => {
    await render(<Button title="Request sent" onPress={jest.fn()} variant={variant} icon="check" disabled />);

    const button = screen.getByRole('button', { name: 'Request sent' });
    expect(button).toHaveStyle({ backgroundColor: colors.sand });
    expect(button).not.toHaveStyle({ opacity: 0.6 });
    within(button)
      .getAllByText(/./, { includeHiddenElements: true })
      .forEach((text) => expect(text).toHaveStyle({ color: colors.text }));
  });

  it('keeps its own colours, faded, while it loads or waits for another action', async () => {
    const onPress = jest.fn();
    const view = await render(<Button title="Approve" onPress={onPress} loading />);
    const faded = { backgroundColor: colors.primary, opacity: 0.6 };
    expect(screen.getByRole('button', { name: 'Approve' })).toHaveStyle(faded);

    await view.rerender(<Button title="Approve" onPress={onPress} waiting />);
    const button = screen.getByRole('button', { name: 'Approve' });
    expect(button).toHaveStyle(faded);
    expect(button).toBeDisabled();
    expect(button).not.toBeBusy();
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('fades a disabled sand button, which would look the same otherwise', async () => {
    await render(<Button title="Resend e-mail (30s)" onPress={jest.fn()} variant="sand" disabled />);

    expect(screen.getByRole('button', { name: 'Resend e-mail (30s)' })).toHaveStyle({ backgroundColor: colors.sand, opacity: 0.6 });
  });

  it.each(['primary', 'link', 'outline', 'danger', 'accent', 'soft', 'softDanger'] as const)('shows the title as text in the %s variant', async (variant) => {
    await render(<Button title="Try again" onPress={jest.fn()} variant={variant} icon="refresh-cw" />);

    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
    expect(screen.getByText('Try again')).toBeOnTheScreen();
  });

  it('is filled terracotta with white text in the accent variant', async () => {
    await render(<Button title="Find a club to join" onPress={jest.fn()} variant="accent" icon="plus" />);

    expect(screen.getByRole('button', { name: 'Find a club to join' })).toHaveStyle({ backgroundColor: colors.accent });
    expect(screen.getByText('Find a club to join')).toHaveStyle({ color: colors.onPrimary });
  });

  it.each([
    ['soft', colors.successWash, colors.primary],
    ['softDanger', colors.errorWash, colors.error],
  ] as const)('is pale with text in its colour in the %s variant', async (variant, backgroundColor, color) => {
    await render(<Button title="Photo" onPress={jest.fn()} variant={variant} icon="camera" />);

    expect(screen.getByRole('button', { name: 'Photo' })).toHaveStyle({ backgroundColor });
    expect(screen.getByText('Photo')).toHaveStyle({ color });
  });

  it('draws the icon of a danger button but hides it from screen readers (DecorativeIcon)', async () => {
    await render(<Button title="Log out" onPress={jest.fn()} variant="danger" icon="log-out" />);
    const button = screen.getByRole('button', { name: 'Log out' });

    // Two texts are drawn: the icon glyph and the title...
    expect(within(button).getAllByText(/./, { includeHiddenElements: true })).toHaveLength(2);
    // ...but only the title is left for screen readers
    const announced = within(button).getAllByText(/./);
    expect(announced).toHaveLength(1);
    expect(announced[0]).toHaveTextContent('Log out');
  });

  it('draws the icon of a filled button too, hidden from screen readers, but none on a link', async () => {
    await render(<Button title="Request a new club" onPress={jest.fn()} icon="plus" />);
    const filled = screen.getByRole('button', { name: 'Request a new club' });
    expect(within(filled).getAllByText(/./, { includeHiddenElements: true })).toHaveLength(2);
    expect(within(filled).getAllByText(/./)).toHaveLength(1);

    await render(<Button title="Skip" onPress={jest.fn()} variant="link" icon="plus" />);
    const link = screen.getByRole('button', { name: 'Skip' });
    expect(within(link).getAllByText(/./, { includeHiddenElements: true })).toHaveLength(1);
  });
});

describe('TextField', () => {
  it('names its input after the visible label, so screen readers announce what to type', async () => {
    const onChangeText = jest.fn();
    await render(<TextField label="University e-mail" value="elif.yilmaz@itu.edu.tr" onChangeText={onChangeText} />);

    expect(screen.getByText('University e-mail')).toBeOnTheScreen();
    // The name is on the input itself, not only on the text drawn above it
    const input = screen.getByLabelText('University e-mail');
    expect(input).toHaveDisplayValue('elif.yilmaz@itu.edu.tr');

    await fireEvent.changeText(input, 'can.demir@itu.edu.tr');
    expect(onChangeText).toHaveBeenCalledWith('can.demir@itu.edu.tr');
  });
});

// Touch targets are at least 48 px tall (NFR-13)
describe('TextLink', () => {
  const minHeightOf = (element: { props: { style?: unknown } }) =>
    StyleSheet.flatten(element.props.style as Parameters<typeof StyleSheet.flatten>[0])?.minHeight;

  it('is a link named by its title that runs onPress', async () => {
    const onPress = jest.fn();
    await render(<TextLink title="Back to log in" onPress={onPress} />);

    const link = screen.getByRole('link', { name: 'Back to log in' });
    expect(link).toHaveProp('accessibilityLabel', 'Back to log in');
    expect(screen.getByText('Back to log in')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();

    await fireEvent.press(link);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it.each(['primary', 'light'] as const)(
    'is at least 48 px tall to touch on its own, although its text is small (%s tone)',
    async (tone) => {
      await render(<TextLink tone={tone} title="Request a new link" onPress={jest.fn()} />);

      const link = screen.getByRole('link', { name: 'Request a new link' });
      expect(minHeightOf(link)).toBeGreaterThanOrEqual(48);
      // The height is already in the layout, so the touch area is only widened
      expect(link.props.hitSlop).toEqual({ left: expect.any(Number), right: expect.any(Number) });
    },
  );

  it('keeps the height of its line of text when inline, and is taller to touch than it is drawn', async () => {
    const onPress = jest.fn();
    await render(
      <View>
        <Text>Password</Text>
        <TextLink inline tone="light" title="Forgot password?" onPress={onPress} />
      </View>,
    );

    const link = screen.getByRole('link', { name: 'Forgot password?' });
    expect(link).toHaveProp('accessibilityLabel', 'Forgot password?');
    // No 48 px box that would push the label row apart...
    expect(minHeightOf(link)).toBeUndefined();
    // ...the touch area grows above and below the text instead (and a little to the sides)
    const { top, bottom, left, right } = link.props.hitSlop as Record<'top' | 'bottom' | 'left' | 'right', number>;
    expect(top).toBeGreaterThan(0);
    expect(bottom).toBeGreaterThan(0);
    expect(left).toBeGreaterThan(0);
    expect(right).toBeGreaterThan(0);

    await fireEvent.press(link);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('TextField for a password', () => {
  it('shows and hides what is typed with the eye', async () => {
    await render(<TextField label="Password" value="robotics2026" secureTextEntry />);
    expect(screen.getByLabelText('Password')).toHaveProp('secureTextEntry', true);

    const eye = screen.getByRole('button', { name: 'Show password' });
    expect(eye).toHaveStyle({ width: 48 });
    await fireEvent.press(eye);
    expect(screen.getByLabelText('Password')).toHaveProp('secureTextEntry', false);

    await fireEvent.press(screen.getByRole('button', { name: 'Hide password' }));
    expect(screen.getByLabelText('Password')).toHaveProp('secureTextEntry', true);
  });

  // iOS empties the field at the first letter typed after it is hidden again
  it('keeps the password when iOS empties the field after hiding it', async () => {
    const onChangeText = jest.fn();
    await render(<TextField label="Password" value="robot" onChangeText={onChangeText} secureTextEntry />);
    await fireEvent.press(screen.getByRole('button', { name: 'Show password' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Hide password' }));

    await fireEvent.changeText(screen.getByLabelText('Password'), 's');
    expect(onChangeText).toHaveBeenLastCalledWith('robots');

    // Only that once: later the field says what is in it
    await fireEvent.changeText(screen.getByLabelText('Password'), 'r');
    expect(onChangeText).toHaveBeenLastCalledWith('r');
  });

  it('keeps the keyboard from changing a password that is shown', async () => {
    await render(<TextField label="Password" secureTextEntry />);

    expect(screen.getByLabelText('Password').props).toMatchObject({ autoCapitalize: 'none', autoCorrect: false });
  });

  it('has no eye on other fields', async () => {
    await render(<TextField label="Full name" />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says the rule before typing, and the error in its place', async () => {
    const view = await render(<TextField label="Password" hint="At least 8 characters" secureTextEntry />);
    expect(screen.getByText('At least 8 characters')).toBeOnTheScreen();
    expect(screen.getByLabelText('Password').props.accessibilityHint).toBe('At least 8 characters');

    await view.rerender(<TextField label="Password" hint="At least 8 characters" error="Enter a password" secureTextEntry />);
    expect(screen.queryByText('At least 8 characters')).toBeNull();
    expect(screen.getByText('Enter a password')).toBeOnTheScreen();
  });
});

describe('TextField with a limit', () => {
  it('counts what is typed without the spaces around it, in red once it is too long', async () => {
    const view = await render(<TextField label="Text" value="  robots " max={10} />);
    expect(screen.getByText('6/10')).toHaveStyle({ color: colors.muted });
    expect(screen.getByLabelText('6 of 10 characters')).toBeOnTheScreen();

    await view.rerender(<TextField label="Text" value="robots and more" max={10} />);
    expect(screen.getByText('15/10')).toHaveStyle({ color: colors.error });
  });
});
