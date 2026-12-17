import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useReducedMotion } from '../src/hooks/useReducedMotion';

// useReducedMotion keeps one Reduce Motion value for the whole app. Everything that animates
// (buttons, cards, skeletons, fade-ins) reads it, and they all share one system listener: it is
// added with the first component that asks and removed with the last.

// The system setting, faked: AccessibilityInfo answers "off" unless a test says otherwise, and the
// listeners the app adds are kept here so a test can announce a change
type AccessibilityListener = Parameters<typeof AccessibilityInfo.addEventListener>[1];
let accessibilityListeners: Map<string, Set<AccessibilityListener>>;

async function changeReduceMotion(enabled: boolean) {
  await act(async () => {
    accessibilityListeners.get('reduceMotionChanged')?.forEach((listener) => listener(enabled));
  });
}

const listenerCount = () => accessibilityListeners.get('reduceMotionChanged')?.size ?? 0;

// Lets the answers of AccessibilityInfo (resolved promises) reach the components
async function settle() {
  await act(async () => {});
}

// A read of the setting that the test answers itself, when it chooses
function pendingRead() {
  let resolve!: (value: boolean) => void;
  const read = new Promise<boolean>((done) => {
    resolve = done;
  });
  const answer = async (value: boolean) => {
    await act(async () => resolve(value));
    await settle();
  };
  return { read, answer };
}

const unanswered = () => new Promise<boolean>(() => {});

const renderReducedMotion = () => renderHook(() => useReducedMotion());

beforeEach(async () => {
  accessibilityListeners = new Map();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((eventName, listener) => {
    const listeners = accessibilityListeners.get(eventName) ?? new Set<AccessibilityListener>();
    listeners.add(listener);
    accessibilityListeners.set(eventName, listeners);
    return {
      remove: () => {
        listeners.delete(listener);
      },
    };
  });

  // The value lives in the module for the whole file, as it does for the whole app. Each test
  // starts from "off": a component asks, the system says "off", and the component goes away.
  const { unmount } = await renderReducedMotion();
  await changeReduceMotion(false);
  await unmount();
  jest.clearAllMocks();
});

afterEach(() => {
  // The AccessibilityInfo methods are React Native's jest mocks, which jest.spyOn returns as they
  // are, so beforeEach sets their answers again
  jest.restoreAllMocks();
});

describe('useReducedMotion', () => {
  it('is false while the system has not answered yet', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockImplementation(unanswered);

    const { result } = await renderReducedMotion();
    await settle();

    expect(AccessibilityInfo.isReduceMotionEnabled).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(false);
  });

  it('is true once the system answers that Reduce Motion is on', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);

    const { result } = await renderReducedMotion();
    await settle();

    expect(result.current).toBe(true);
  });

  it('follows changes made in the system settings while the app is open', async () => {
    const { result } = await renderReducedMotion();
    await settle();
    expect(result.current).toBe(false);

    await changeReduceMotion(true);
    expect(result.current).toBe(true);

    await changeReduceMotion(false);
    expect(result.current).toBe(false);
  });

  it('keeps a change made while the first read is still pending (a late first answer is older)', async () => {
    const firstRead = pendingRead();
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockImplementation(() => firstRead.read);

    const { result } = await renderReducedMotion();
    await changeReduceMotion(true);
    expect(result.current).toBe(true);

    // The first read started before the change, so it answers with the old value
    await firstRead.answer(false);

    expect(result.current).toBe(true);
  });

  it('stays false when the system cannot answer, and still follows changes', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockRejectedValue(new Error('Accessibility settings unavailable'));

    const { result } = await renderReducedMotion();
    await settle();

    expect(AccessibilityInfo.isReduceMotionEnabled).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(false);

    await changeReduceMotion(true);
    expect(result.current).toBe(true);
  });

  it('adds one system listener for all the components that ask, and removes it when the last one goes away', async () => {
    expect(listenerCount()).toBe(0);

    const first = await renderReducedMotion();
    const second = await renderReducedMotion();
    await settle();

    // One listener and one read, however many components ask
    expect(listenerCount()).toBe(1);
    expect(AccessibilityInfo.addEventListener).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.addEventListener).toHaveBeenCalledWith('reduceMotionChanged', expect.any(Function));
    expect(AccessibilityInfo.isReduceMotionEnabled).toHaveBeenCalledTimes(1);

    await first.unmount();
    // The second component still needs it
    expect(listenerCount()).toBe(1);

    await second.unmount();
    expect(listenerCount()).toBe(0);
  });

  it('tells every component that asked when the setting changes, also after one of them went away', async () => {
    const first = await renderReducedMotion();
    const second = await renderReducedMotion();
    await settle();

    await changeReduceMotion(true);
    expect(first.result.current).toBe(true);
    expect(second.result.current).toBe(true);

    await first.unmount();
    await changeReduceMotion(false);

    expect(second.result.current).toBe(false);
  });

  it('listens and reads the setting again when a component asks after all the others have gone', async () => {
    const first = await renderReducedMotion();
    await settle();
    await first.unmount();
    expect(listenerCount()).toBe(0);

    // Reduce Motion was switched on while nothing on screen was listening
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const { result } = await renderReducedMotion();
    await settle();

    expect(AccessibilityInfo.addEventListener).toHaveBeenCalledTimes(2);
    expect(AccessibilityInfo.isReduceMotionEnabled).toHaveBeenCalledTimes(2);
    expect(listenerCount()).toBe(1);
    expect(result.current).toBe(true);
  });

  it('ignores a first answer that arrives after every component that asked has gone', async () => {
    const oldRead = pendingRead();
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockImplementation(() => oldRead.read);
    const first = await renderReducedMotion();
    await first.unmount();

    // A new screen asks again; its own read is still on its way
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockImplementation(unanswered);
    const { result } = await renderReducedMotion();

    // The answer to the first screen's read is older than the read now on its way
    await oldRead.answer(true);

    expect(result.current).toBe(false);
  });
});
