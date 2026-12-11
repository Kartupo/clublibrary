import { usePreventRemove } from 'expo-router';
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';

// Keeps a form open while it saves or holds unsaved changes, also against the iOS swipe back,
// the Android back button and the browser's back button (FR-63, NFR-15).
//
// The route wraps its form in <LeaveGuardProvider>, which talks to the navigator. The form calls
// useLeaveGuard, which does nothing without a provider (e.g. a form rendered alone in a test).

type Blocked = (leave: () => void) => void;
type Guard = { register: (active: boolean, onBlocked: Blocked) => void; release: () => void };

const LeaveGuardContext = createContext<Guard | null>(null);

export function LeaveGuardProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(false);
  const onBlocked = useRef<Blocked>(() => {});
  const disablePrevention = usePreventRemove(active, ({ repeat }) => onBlocked.current(repeat));
  const guard = useMemo<Guard>(
    () => ({
      register: (nextActive, nextOnBlocked) => {
        onBlocked.current = nextOnBlocked;
        setActive(nextActive);
      },
      release: () => {
        setActive(false);
        disablePrevention();
      },
    }),
    [disablePrevention],
  );
  return <LeaveGuardContext.Provider value={guard}>{children}</LeaveGuardContext.Provider>;
}

// While `active`, leaving the screen is stopped and `onBlocked` is called with `leave`, which
// goes on with the navigation that was stopped (e.g. after "Discard" in a dialog). Returns
// `release`, to call right before the form leaves on purpose (after saving, or after Discard
// from its own Cancel button), so that navigation is not stopped.
export function useLeaveGuard(active: boolean, onBlocked: Blocked): () => void {
  const guard = useContext(LeaveGuardContext);
  const latest = useRef(onBlocked);
  useLayoutEffect(() => {
    latest.current = onBlocked;
  });
  useLayoutEffect(() => {
    guard?.register(active, (leave) => latest.current(leave));
  }, [guard, active]);
  return useCallback(() => guard?.release(), [guard]);
}
