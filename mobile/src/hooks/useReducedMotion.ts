import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

// Whether Reduce Motion is on, shared by every component that animates (buttons, cards,
// skeletons, fade-ins). Unlike useAccessibilitySetting, which listens once per component, all
// of them share one system listener; it is added with the first user and removed with the last.
let enabled = false;
let generation = 0;
let subscription: { remove: () => void } | undefined;
const listeners = new Set<() => void>();

function update(value: boolean) {
  if (value === enabled) return;
  enabled = value;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    const current = ++generation;
    // A change event is newer than the first read, so a slow first answer must not overwrite it
    let changed = false;
    subscription = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (value: boolean) => {
      changed = true;
      update(value);
    });
    Promise.resolve(AccessibilityInfo.isReduceMotionEnabled?.())
      .then((value) => {
        if (current === generation && !changed) update(value === true);
      })
      .catch(() => {
        // Unknown: keep the last value
      });
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      generation++;
      subscription?.remove();
      subscription = undefined;
    }
  };
}

export function useReducedMotion() {
  return useSyncExternalStore(
    subscribe,
    () => enabled,
    () => false,
  );
}
