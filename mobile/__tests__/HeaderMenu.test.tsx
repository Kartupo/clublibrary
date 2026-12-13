import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import HeaderMenu, { type MenuAction } from '../src/components/HeaderMenu';
import type { ConfirmProps } from '../src/components/ConfirmDialog';
import { colors, radii } from '../src/theme';

// The three dots in the header of an event, a post and a club: a sheet with what the user can do,
// and the question one of the actions asks first

const onEdit = jest.fn();
const onDelete = jest.fn();
const ACTIONS: MenuAction[] = [
  { label: 'Edit event', icon: 'edit-2', onPress: onEdit },
  { label: 'Delete event', icon: 'trash-2', destructive: true, onPress: onDelete },
];

const onConfirm = jest.fn();
const onCancel = jest.fn();
const QUESTION: ConfirmProps = { title: 'Delete "Workshop"?', confirmLabel: 'Delete event', destructive: true, onConfirm, onCancel };

const dots = () => screen.getByRole('button', { name: 'Event options' });
// What the Android back button asks of the Modal
const back = () => fireEvent(screen.container.queryAll((node) => Boolean(node.props.onRequestClose))[0], 'requestClose');

beforeEach(() => jest.clearAllMocks());

describe('HeaderMenu', () => {
  it('is a sand button like Save, 48 px square, that opens the actions', async () => {
    await render(<HeaderMenu label="Event options" actions={ACTIONS} />);

    expect(dots()).toHaveStyle({ backgroundColor: colors.sand, borderRadius: radii.md, width: 48, minHeight: 48 });
    expect(screen.queryByRole('button', { name: 'Edit event' })).toBeNull();

    await fireEvent.press(dots());
    expect(screen.getByText('Edit event')).toHaveStyle({ color: colors.text });
    // Deleting stands out in red
    expect(screen.getByText('Delete event')).toHaveStyle({ color: colors.error });
  });

  it('closes and runs the pressed action', async () => {
    await render(<HeaderMenu label="Event options" actions={ACTIONS} />);

    await fireEvent.press(dots());
    await fireEvent.press(screen.getByRole('button', { name: 'Edit event' }));

    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Edit event' })).toBeNull();
  });

  it('closes with Cancel and with the back button, without doing anything', async () => {
    await render(<HeaderMenu label="Event options" actions={ACTIONS} />);

    await fireEvent.press(dots());
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: 'Edit event' })).toBeNull();

    await fireEvent.press(dots());
    await back();
    expect(screen.queryByRole('button', { name: 'Edit event' })).toBeNull();
    expect(onEdit).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('says a note under the actions', async () => {
    await render(<HeaderMenu label="Club options" actions={ACTIONS} note="Hand over the Captain role first." />);

    await fireEvent.press(screen.getByRole('button', { name: 'Club options' }));
    expect(screen.getByText('Hand over the Captain role first.')).toBeOnTheScreen();
  });

  it('asks its question in the same Modal, with why it did not work', async () => {
    const view = await render(<HeaderMenu label="Event options" actions={ACTIONS} confirm={QUESTION} />);
    const modals = () => screen.container.queryAll((node) => Boolean(node.props.onRequestClose));
    expect(modals()).toHaveLength(1);
    expect(screen.getByRole('header', { name: 'Delete "Workshop"?' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Delete event' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await view.rerender(<HeaderMenu label="Event options" actions={ACTIONS} confirm={{ ...QUESTION, error: 'The server is busy.' }} />);
    expect(screen.getByRole('alert')).toHaveTextContent('The server is busy.');
    await back();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('takes a screen reader to the question, which replaces the actions in an open Modal', async () => {
    const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
    const view = await render(<HeaderMenu label="Event options" actions={ACTIONS} />);
    await fireEvent.press(dots());
    expect(focus).not.toHaveBeenCalled();

    await view.rerender(<HeaderMenu label="Event options" actions={ACTIONS} confirm={QUESTION} />);
    await waitFor(() => expect(focus).toHaveBeenCalledWith(expect.anything(), 'focus'));
  });

  it('keeps the question open while its request runs', async () => {
    await render(<HeaderMenu label="Event options" actions={ACTIONS} confirm={{ ...QUESTION, busy: true }} />);

    await back();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Delete event' })).toBeBusy();
  });
});
