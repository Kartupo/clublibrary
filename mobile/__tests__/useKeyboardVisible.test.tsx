import { act, renderHook } from '@testing-library/react-native';
import { DeviceEventEmitter, Keyboard, Platform, type KeyboardEvent } from 'react-native';

import { useKeyboardVisible } from '../src/hooks/useKeyboardVisible';

// Whether the on-screen keyboard is open, for the comment bar pinned above it (PostScreen).
// iOS says so as the keyboard starts to move (keyboardWill...), Android once it has moved
// (keyboardDid...). React Native delivers keyboard events through the device event emitter.

const KEYBOARD: KeyboardEvent = {
  duration: 250,
  easing: 'keyboard',
  endCoordinates: { screenX: 0, screenY: 500, width: 400, height: 300 },
  startCoordinates: { screenX: 0, screenY: 800, width: 400, height: 300 },
  isEventFromThisApp: true,
};

async function keyboard(event: 'keyboardWillShow' | 'keyboardWillHide' | 'keyboardDidShow' | 'keyboardDidHide') {
  await act(async () => {
    DeviceEventEmitter.emit(event, KEYBOARD);
  });
}

afterEach(async () => {
  // React Native's Keyboard remembers the last keyboardDidShow / keyboardDidHide
  DeviceEventEmitter.emit('keyboardDidHide', KEYBOARD);
  // Puts Platform.OS back after the Android tests (Jest runs as iOS)
  jest.restoreAllMocks();
});

describe('useKeyboardVisible on iOS', () => {
  it('starts closed, opens as the keyboard starts to show and closes as it starts to hide', async () => {
    const { result } = await renderHook(() => useKeyboardVisible());
    expect(result.current).toBe(false);

    await keyboard('keyboardWillShow');
    expect(result.current).toBe(true);

    await keyboard('keyboardWillHide');
    expect(result.current).toBe(false);
  });

  it('waits for the keyboardWill events, which iOS sends before the keyboard moves', async () => {
    const { result } = await renderHook(() => useKeyboardVisible());

    await keyboard('keyboardDidShow');

    expect(result.current).toBe(false);
  });

  it('starts open when the keyboard is already open', async () => {
    DeviceEventEmitter.emit('keyboardDidShow', KEYBOARD);
    expect(Keyboard.isVisible()).toBe(true);

    const { result } = await renderHook(() => useKeyboardVisible());

    expect(result.current).toBe(true);
  });

  it('stops listening when the screen closes', async () => {
    const before = DeviceEventEmitter.listenerCount('keyboardWillShow');
    const { unmount } = await renderHook(() => useKeyboardVisible());
    expect(DeviceEventEmitter.listenerCount('keyboardWillShow')).toBe(before + 1);
    expect(DeviceEventEmitter.listenerCount('keyboardWillHide')).toBeGreaterThan(0);

    await unmount();

    expect(DeviceEventEmitter.listenerCount('keyboardWillShow')).toBe(before);
  });
});

describe('useKeyboardVisible on Android', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
  });

  it('opens and closes once the keyboard has moved', async () => {
    const { result } = await renderHook(() => useKeyboardVisible());
    expect(result.current).toBe(false);

    await keyboard('keyboardDidShow');
    expect(result.current).toBe(true);

    await keyboard('keyboardDidHide');
    expect(result.current).toBe(false);
  });

  it('ignores the keyboardWill events, which Android does not send', async () => {
    const { result } = await renderHook(() => useKeyboardVisible());

    await keyboard('keyboardWillShow');

    expect(result.current).toBe(false);
  });

  it('stops listening when the screen closes', async () => {
    const before = DeviceEventEmitter.listenerCount('keyboardDidShow');
    const { unmount } = await renderHook(() => useKeyboardVisible());
    expect(DeviceEventEmitter.listenerCount('keyboardDidShow')).toBe(before + 1);

    await unmount();

    expect(DeviceEventEmitter.listenerCount('keyboardDidShow')).toBe(before);
  });
});
