import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Small choices the app remembers on this device, such as the Discover filters. They are not
// secret: the apps keep them with expo-secure-store (already used for the session), the web
// app in localStorage. When storage is missing or fails, a choice lasts until the app closes.
// Keys may only use letters, digits, ".", "-" and "_" (an expo-secure-store rule).

// Every key in use, so logging out can forget them all
export const PREFERENCE_KEYS = {
  // The Discover tab and its dropdown filters (screens/DiscoverScreen)
  discoverFilters: 'discover_filters',
} as const;

// What was read or written this run: null means "read, nothing saved"
const memory = new Map<string, string | null>();

function webStorage(): Storage | null {
  try {
    return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
  } catch {
    // Some browsers throw when site data is blocked
    return null;
  }
}

// The value already known this run, without waiting: undefined when it has not been read yet
export function knownPreference(key: string): string | null | undefined {
  return memory.get(key);
}

export async function readPreference(key: string): Promise<string | null> {
  const known = memory.get(key);
  if (known !== undefined) return known;
  let value: string | null = null;
  try {
    value = Platform.OS === 'web' ? (webStorage()?.getItem(key) ?? null) : await SecureStore.getItemAsync(key);
  } catch {
    value = null;
  }
  // A write made while reading is newer than what storage had
  if (!memory.has(key)) memory.set(key, value ?? null);
  return memory.get(key) ?? null;
}

export async function writePreference(key: string, value: string): Promise<void> {
  if (memory.get(key) === value) return;
  memory.set(key, value);
  try {
    if (Platform.OS === 'web') webStorage()?.setItem(key, value);
    else await SecureStore.setItemAsync(key, value);
  } catch {
    // Kept for this run only
  }
}

// Logging out forgets every choice, so the next person on this phone starts from the defaults
export async function clearPreferences(): Promise<void> {
  for (const key of Object.values(PREFERENCE_KEYS)) {
    memory.set(key, null);
    try {
      if (Platform.OS === 'web') webStorage()?.removeItem(key);
      else await SecureStore.deleteItemAsync(key);
    } catch {
      // Gone from memory at least; storage is tried again at the next log out
    }
  }
}

// Forgets what this run read and wrote (storage is left as it is). For tests.
export function forgetKnownPreferences() {
  memory.clear();
}
