import { renderHook } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import { useAnnouncement } from '../src/hooks/useAnnouncement';

type Message = string | null | undefined;

// React Native's jest setup mocks AccessibilityInfo, so nothing is really spoken
const announce = jest.mocked(AccessibilityInfo.announceForAccessibility);

const renderAnnouncement = (message: Message) =>
  renderHook((props: { message: Message }) => useAnnouncement(props.message), { initialProps: { message } });

beforeEach(() => {
  announce.mockClear();
});

afterEach(() => {
  // Puts Platform.OS back after the Android and web tests (Jest runs as iOS)
  jest.restoreAllMocks();
});

// VoiceOver has no live regions, so messages that appear are spoken from the hook (NFR-13)
describe('useAnnouncement on iOS', () => {
  it('reads a message to screen-reader users when it appears', async () => {
    await renderAnnouncement('Invalid e-mail or password');

    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Invalid e-mail or password');
  });

  it.each<[string, Message]>([
    ['an empty message', ''],
    ['null', null],
    ['undefined', undefined],
  ])('announces nothing for %s', async (_case, message) => {
    await renderAnnouncement(message);

    expect(announce).not.toHaveBeenCalled();
  });

  it('announces a message once, not again each time the screen is drawn', async () => {
    const { rerender } = await renderAnnouncement('Verification e-mail sent.');

    await rerender({ message: 'Verification e-mail sent.' });
    await rerender({ message: 'Verification e-mail sent.' });

    expect(announce).toHaveBeenCalledTimes(1);
  });

  it('announces again when the message changes, and stays silent when it is cleared', async () => {
    const { rerender } = await renderAnnouncement('');
    expect(announce).not.toHaveBeenCalled();

    await rerender({ message: 'Could not reach the server. Try again.' });
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith('Could not reach the server. Try again.');

    // The form clears its error when it is sent again
    await rerender({ message: '' });
    expect(announce).toHaveBeenCalledTimes(1);

    await rerender({ message: 'Invalid e-mail or password' });
    expect(announce).toHaveBeenCalledTimes(2);
    expect(announce).toHaveBeenLastCalledWith('Invalid e-mail or password');

    // The same error after another try is a new appearance, so it is read again
    await rerender({ message: '' });
    await rerender({ message: 'Invalid e-mail or password' });
    expect(announce).toHaveBeenCalledTimes(3);
  });
});

// Android and the web read such text themselves (accessibilityLiveRegion, role="alert"):
// announcing it from the hook too would make the screen reader say it twice
describe.each(['android', 'web'] as const)('useAnnouncement on %s', (os) => {
  it('announces nothing, also when the message changes', async () => {
    jest.replaceProperty(Platform, 'OS', os);

    const { rerender } = await renderAnnouncement('Invalid e-mail or password');
    await rerender({ message: 'Could not reach the server. Try again.' });

    expect(announce).not.toHaveBeenCalled();
  });
});
