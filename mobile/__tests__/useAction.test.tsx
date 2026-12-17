import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { ApiError } from '../src/api/client';
import { useAction } from '../src/hooks/useAction';

// useAction runs one button's request at a time and always says how it went (NFR-15)

const SESSION_ENDED = 'Your session has ended. Please log in again.';
const onSessionEnded = jest.fn<void, [string]>();

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

beforeEach(() => {
  jest.clearAllMocks();
});

const renderAction = () => renderHook(() => useAction(onSessionEnded));

describe('useAction', () => {
  it('names the busy button while the request runs, and returns its result with a success message', async () => {
    const answer = deferred<number>();
    const { result } = await renderAction();

    let outcome: Promise<number | undefined> | undefined;
    await act(async () => {
      outcome = result.current.run('follow', () => answer.promise, 'You follow ITU Robotics Team.');
    });
    expect(result.current.busy).toBe('follow');

    await act(async () => answer.resolve(42));

    await expect(outcome).resolves.toBe(42);
    expect(result.current.busy).toBeNull();
    expect(result.current.feedback).toEqual({ kind: 'success', text: 'You follow ITU Robotics Team.' });
    // Screen-reader users hear it too (iOS has no live regions)
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('You follow ITU Robotics Team.');
  });

  it("shows the server's reason when the request fails, and resolves to undefined", async () => {
    const { result } = await renderAction();

    let outcome: unknown = 'not run';
    await act(async () => {
      outcome = await result.current.run('join', () => Promise.reject(new ApiError(409, 'You already have a pending membership request for this club.')));
    });

    expect(outcome).toBeUndefined();
    expect(result.current.feedback).toEqual({ kind: 'error', text: 'You already have a pending membership request for this club.' });
    expect(result.current.busy).toBeNull();
  });

  it('ends the session on a 401 instead of showing an error', async () => {
    const { result } = await renderAction();

    await act(async () => {
      await result.current.run('leave', () => Promise.reject(new ApiError(401, '')));
    });

    expect(onSessionEnded).toHaveBeenCalledWith(SESSION_ENDED);
    expect(result.current.feedback).toBeNull();
  });

  it('does not send the same request twice for a double tap', async () => {
    const answer = deferred<boolean>();
    const action = jest.fn(() => answer.promise);
    const { result } = await renderAction();

    let second: unknown = 'not run';
    await act(async () => {
      void result.current.run('delete', action);
      second = await result.current.run('delete', action);
    });
    await act(async () => answer.resolve(true));

    expect(action).toHaveBeenCalledTimes(1);
    expect(second).toBeUndefined();
  });

  it('clears the last message when another action starts, and on request', async () => {
    const { result } = await renderAction();
    await act(async () => {
      await result.current.run('rsvp', () => Promise.resolve(true), 'You are going.');
    });

    const answer = deferred<boolean>();
    await act(async () => {
      void result.current.run('rsvp', () => answer.promise, 'You answered not going.');
    });
    expect(result.current.feedback).toBeNull();
    await act(async () => answer.resolve(true));
    expect(result.current.feedback?.text).toBe('You answered not going.');

    await act(async () => result.current.clearFeedback());
    expect(result.current.feedback).toBeNull();
  });
});
