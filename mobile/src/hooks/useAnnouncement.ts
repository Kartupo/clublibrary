import { useEffect } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// Reads a message that appears on the screen (an error, a confirmation) to screen-reader users.
// Android and the web announce such text themselves through accessibilityLiveRegion and
// role="alert"; VoiceOver on iOS has no live regions, so there the message is spoken from here.
export function useAnnouncement(message: string | null | undefined) {
  useEffect(() => {
    if (Platform.OS === 'ios' && message) AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
}
