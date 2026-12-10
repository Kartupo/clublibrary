import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

type Setting = 'reduceMotion' | 'reduceTransparency';

// Whether the user turned on Reduce Motion or Reduce Transparency in the system
// settings (Reduce Transparency exists on iOS only; elsewhere it stays false).
// Follows changes made while the app is open.
export function useAccessibilitySetting(setting: Setting) {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    // A change event is newer than the first read, so a slow first answer must not overwrite it
    let changed = false;
    const read =
      setting === 'reduceMotion'
        ? AccessibilityInfo.isReduceMotionEnabled
        : AccessibilityInfo.isReduceTransparencyEnabled;
    Promise.resolve(read?.call(AccessibilityInfo))
      .then((value) => {
        if (active && !changed) setEnabled(value === true);
      })
      .catch(() => {
        // Unknown: keep the default
      });

    const subscription = AccessibilityInfo.addEventListener?.(
      setting === 'reduceMotion' ? 'reduceMotionChanged' : 'reduceTransparencyChanged',
      (value: boolean) => {
        changed = true;
        setEnabled(value);
      },
    );
    return () => {
      active = false;
      subscription?.remove();
    };
  }, [setting]);

  return enabled;
}
