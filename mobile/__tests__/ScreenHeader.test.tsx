import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import ScreenHeader from '../src/components/ScreenHeader';
import { scene } from '../src/theme';

// The bar at the top of the screens opened over the tabs. While a form saves, leaving is not
// offered (backDisabled), so the request does not go on unseen (M-08, M-12, M-17).

// The teal band: the header's ancestor that keeps clear of the status bar
function headerBar() {
  for (let node = screen.getByRole('header').parent; node; node = node.parent) {
    const style = [node.props.style].flat(Infinity) as Array<{ paddingTop?: number } | undefined>;
    if (style.some((part) => part?.paddingTop !== undefined)) return node;
  }
  throw new Error('No header bar');
}

describe('ScreenHeader', () => {
  it('names the screen as a header, without a back button when there is nowhere to go', async () => {
    await render(<ScreenHeader title="Edit club" />);

    expect(screen.getByRole('header', { name: 'Edit club' })).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it.each([
    ['an arrow named Back', {}, 'Back'],
    ['an X named Close', { backIcon: 'x' as const }, 'Close'],
    ['the label it is given', { backIcon: 'x' as const, backLabel: 'Cancel' }, 'Cancel'],
  ])('offers %s, 48 px wide and tall, that goes back', async (_case, props, name) => {
    const onBack = jest.fn();
    await render(<ScreenHeader title="New post" onBack={onBack} {...props} />);

    const back = screen.getByRole('button', { name });
    expect(back).toBeEnabled();
    expect(back).toHaveStyle({ width: 48, height: 48 });
    await fireEvent.press(back);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('cannot be pressed and looks faded with backDisabled', async () => {
    const onBack = jest.fn();
    await render(<ScreenHeader title="New post" onBack={onBack} backIcon="x" backLabel="Cancel" backDisabled />);

    const back = screen.getByRole('button', { name: 'Cancel' });
    expect(back).toBeDisabled();
    expect(back).toHaveStyle({ opacity: 0.4 });
    await fireEvent.press(back);
    expect(onBack).not.toHaveBeenCalled();
  });

  it('can be pressed again once backDisabled is lifted', async () => {
    const onBack = jest.fn();
    const view = await render(<ScreenHeader title="New post" onBack={onBack} backDisabled />);

    await view.rerender(<ScreenHeader title="New post" onBack={onBack} backDisabled={false} />);

    const back = screen.getByRole('button', { name: 'Back' });
    expect(back).toBeEnabled();
    expect(back).not.toHaveStyle({ opacity: 0.4 });
    await fireEvent.press(back);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('shows the action given for the right end', async () => {
    await render(<ScreenHeader title="Edit event" right={<Text>Save</Text>} />);

    expect(screen.getByText('Save')).toBeOnTheScreen();
  });

  it('keeps clear of the status bar and the notch', async () => {
    await render(
      <SafeAreaInsetsContext.Provider value={{ top: 47, bottom: 34, left: 0, right: 0 }}>
        <ScreenHeader title="Event" onBack={jest.fn()} />
      </SafeAreaInsetsContext.Provider>,
    );

    // The safe area and 6 px more
    expect(headerBar()).toHaveStyle({ paddingTop: 53 });
  });

  it('is the same teal band as the tabs, with a white title', async () => {
    await render(<ScreenHeader title="Post" onBack={jest.fn()} />);

    expect(headerBar()).toHaveStyle({ backgroundColor: scene.background });
    expect(screen.getByRole('header', { name: 'Post' })).toHaveStyle({ color: scene.text });
  });

  it('has no top padding outside a safe area provider', async () => {
    await render(<ScreenHeader title="Event" />);

    expect(headerBar()).toHaveStyle({ paddingTop: 6 });
  });
});
