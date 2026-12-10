import * as SecureStore from 'expo-secure-store';

import { clearSession } from '../src/api/session';
import {
  countDropdownFilters,
  INITIAL_DISCOVER_FILTERS,
  parseSavedDiscoverFilters,
  serializeDiscoverFilters,
} from '../src/api/discover';
import { forgetKnownPreferences, knownPreference, readPreference, writePreference } from '../src/preferences';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const stored = new Map<string, string>();

beforeEach(() => {
  stored.clear();
  forgetKnownPreferences();
  jest.mocked(SecureStore.getItemAsync).mockReset().mockImplementation(async (key) => stored.get(key) ?? null);
  jest.mocked(SecureStore.setItemAsync).mockReset().mockImplementation(async (key, value) => {
    stored.set(key, value);
  });
});

describe('preferences (device store for small choices)', () => {
  it('reads the device store once, then answers from memory', async () => {
    stored.set('discover_filters', 'saved');
    expect(knownPreference('discover_filters')).toBeUndefined();
    await expect(readPreference('discover_filters')).resolves.toBe('saved');
    await expect(readPreference('discover_filters')).resolves.toBe('saved');
    expect(SecureStore.getItemAsync).toHaveBeenCalledTimes(1);
    expect(knownPreference('discover_filters')).toBe('saved');
  });

  it('remembers that nothing is saved, so a second screen does not wait for the store again', async () => {
    await expect(readPreference('discover_filters')).resolves.toBeNull();
    expect(knownPreference('discover_filters')).toBeNull();
  });

  it('writes to the device store, but not the same value twice', async () => {
    await writePreference('discover_filters', 'a');
    await writePreference('discover_filters', 'a');
    await writePreference('discover_filters', 'b');
    expect(jest.mocked(SecureStore.setItemAsync).mock.calls).toEqual([
      ['discover_filters', 'a'],
      ['discover_filters', 'b'],
    ]);
  });

  it('keeps a choice for this run when the device store fails', async () => {
    jest.mocked(SecureStore.setItemAsync).mockRejectedValue(new Error('keychain locked'));
    jest.mocked(SecureStore.getItemAsync).mockRejectedValue(new Error('keychain locked'));
    await expect(writePreference('discover_filters', 'kept')).resolves.toBeUndefined();
    await expect(readPreference('discover_filters')).resolves.toBe('kept');
    forgetKnownPreferences();
    await expect(readPreference('discover_filters')).resolves.toBeNull();
  });
});

describe('saved Discover filters', () => {
  it('keeps the tab and the dropdown choices, never the search word', () => {
    const raw = serializeDiscoverFilters({
      tab: 'events',
      query: 'robots',
      category: 'engineering',
      kind: null,
      eventType: 'workshop',
    });
    expect(JSON.parse(raw)).toEqual({ tab: 'events', category: 'engineering', kind: null, eventType: 'workshop' });
    expect(parseSavedDiscoverFilters(raw)).toEqual({ tab: 'events', category: 'engineering', kind: null, eventType: 'workshop' });
  });

  it('drops unknown values and starts from All for damaged data', () => {
    expect(parseSavedDiscoverFilters(null)).toBeNull();
    expect(parseSavedDiscoverFilters('{not json')).toBeNull();
    expect(parseSavedDiscoverFilters('"clubs"')).toBeNull();
    expect(parseSavedDiscoverFilters(JSON.stringify({ tab: 'people', category: 'cooking', kind: 'club', eventType: 3 }))).toEqual({
      tab: 'clubs',
      category: null,
      kind: 'club',
      eventType: null,
    });
  });

  it('counts only the dropdown choices that narrow the current tab', () => {
    const all = { ...INITIAL_DISCOVER_FILTERS, query: 'ai', category: 'music' as const, kind: 'club' as const, eventType: 'social' as const };
    expect(countDropdownFilters({ ...all, tab: 'clubs' })).toBe(2);
    expect(countDropdownFilters({ ...all, tab: 'events' })).toBe(2);
    expect(countDropdownFilters({ ...all, tab: 'posts' })).toBe(1);
    expect(countDropdownFilters(INITIAL_DISCOVER_FILTERS)).toBe(0);
  });
});

describe('logging out', () => {
  it('forgets the saved Discover filters, on the device and in memory', async () => {
    stored.set('discover_filters', '{"tab":"events"}');
    await expect(readPreference('discover_filters')).resolves.toBe('{"tab":"events"}');
    jest.mocked(SecureStore.deleteItemAsync).mockReset().mockImplementation(async (key) => {
      stored.delete(key);
    });

    await clearSession();

    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('discover_filters');
    expect(stored.has('discover_filters')).toBe(false);
    await expect(readPreference('discover_filters')).resolves.toBeNull();
  });
});
