import { act, render } from '@testing-library/react-native';
import { usePreventRemove } from 'expo-router';
import { Text } from 'react-native';

import { LeaveGuardProvider, useLeaveGuard } from '../src/context/LeaveGuard';

// The navigator part of expo-router is replaced: the test plays the stopped navigation
const disablePrevention = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  usePreventRemove: jest.fn(),
}));

type Blocked = (options: { data: { action: unknown }; repeat: () => void }) => void;

// The last `preventRemove` value and callback the provider gave expo-router
function lastPreventRemove() {
  const calls = jest.mocked(usePreventRemove).mock.calls;
  const [active, callback] = calls[calls.length - 1];
  return { active, callback: callback as Blocked };
}

let release: () => void = () => {};

function Form({ active, onBlocked }: { active: boolean; onBlocked: (leave: () => void) => void }) {
  release = useLeaveGuard(active, onBlocked);
  return <Text>Form</Text>;
}

beforeEach(() => {
  disablePrevention.mockReset();
  jest.mocked(usePreventRemove).mockReset().mockReturnValue(disablePrevention);
});

describe('useLeaveGuard without a provider (a screen rendered on its own)', () => {
  it('does nothing, and release is safe to call', async () => {
    const onBlocked = jest.fn();
    await render(<Form active onBlocked={onBlocked} />);

    expect(() => release()).not.toThrow();
    expect(usePreventRemove).not.toHaveBeenCalled();
    expect(onBlocked).not.toHaveBeenCalled();
  });
});

describe('LeaveGuardProvider', () => {
  it('stops leaving only while the form asks for it', async () => {
    const view = await render(
      <LeaveGuardProvider>
        <Form active={false} onBlocked={jest.fn()} />
      </LeaveGuardProvider>,
    );
    expect(lastPreventRemove().active).toBe(false);

    await view.rerender(
      <LeaveGuardProvider>
        <Form active onBlocked={jest.fn()} />
      </LeaveGuardProvider>,
    );
    expect(lastPreventRemove().active).toBe(true);

    await view.rerender(
      <LeaveGuardProvider>
        <Form active={false} onBlocked={jest.fn()} />
      </LeaveGuardProvider>,
    );
    expect(lastPreventRemove().active).toBe(false);
  });

  it('hands the stopped navigation to the form, which can go on with it', async () => {
    const onBlocked = jest.fn();
    await render(
      <LeaveGuardProvider>
        <Form active onBlocked={onBlocked} />
      </LeaveGuardProvider>,
    );

    const repeat = jest.fn();
    await act(async () => lastPreventRemove().callback({ data: { action: { type: 'GO_BACK' } }, repeat }));
    expect(onBlocked).toHaveBeenCalledTimes(1);

    // The form's "Discard" goes on with the navigation that was stopped
    const leave = onBlocked.mock.calls[0][0] as () => void;
    leave();
    expect(repeat).toHaveBeenCalledTimes(1);
  });

  it('uses the newest onBlocked of the form', async () => {
    const first = jest.fn();
    const second = jest.fn();
    const view = await render(
      <LeaveGuardProvider>
        <Form active onBlocked={first} />
      </LeaveGuardProvider>,
    );
    await view.rerender(
      <LeaveGuardProvider>
        <Form active onBlocked={second} />
      </LeaveGuardProvider>,
    );

    await act(async () => lastPreventRemove().callback({ data: { action: {} }, repeat: jest.fn() }));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('lets the form leave on purpose: release turns prevention off at once', async () => {
    await render(
      <LeaveGuardProvider>
        <Form active onBlocked={jest.fn()} />
      </LeaveGuardProvider>,
    );
    expect(lastPreventRemove().active).toBe(true);

    await act(async () => release());
    expect(disablePrevention).toHaveBeenCalledTimes(1);
    expect(lastPreventRemove().active).toBe(false);
  });
});
