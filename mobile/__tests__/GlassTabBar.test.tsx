import { Tabs, useBottomTabBarHeight } from 'expo-router/js-tabs';
import { act, fireEvent, renderHook, renderRouter, screen, within } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';
import type { TestInstance } from 'test-renderer';

import type { User } from '../src/api/auth';
import { setAccessToken } from '../src/api/client';
import { saveSession } from '../src/api/session';
import GlassTabBar from '../src/components/GlassTabBar';
import { useAccessibilitySetting } from '../src/hooks/useAccessibilitySetting';
import { colors, spacing } from '../src/theme';

// The real route files of the app (src/app), relative to mobile/ where Jest runs
const APP_DIR = './src/app';

// Secure storage is native; the tests keep it in memory (see beforeEach)
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

// jest-expo's native module mock says Liquid Glass (iOS 26) is available, and GlassTabBar checks
// that once, when it is loaded. This file tests the bar of devices without Liquid Glass (a blur on
// iOS); navigation.test.tsx keeps the default and covers the Liquid Glass bar.
jest.mock('expo-glass-effect', () => ({
  ...jest.requireActual<typeof import('expo-glass-effect')>('expo-glass-effect'),
  isLiquidGlassAvailable: () => false,
}));

const USER: User = { id: 7, email: 'elif.yilmaz@itu.edu.tr', name: 'Elif Yılmaz', verified: true };

// The host views React Native draws for expo-blur's BlurView and expo-glass-effect's GlassView
const BLUR_VIEW = 'ViewManagerAdapter_ExpoBlur';
const GLASS_VIEW = 'ViewManagerAdapter_ExpoGlassEffect';
// The white veil over the blur that keeps the labels readable
const VEIL = 'rgba(255, 255, 255, 0.45)';
// The teal pill behind a tab's icon: grown in on the active tab, shrunk away on the others
const PILL_SHOWN = { opacity: 1, transform: [{ scaleX: 1 }] };
const PILL_HIDDEN = { opacity: 0, transform: [{ scaleX: 0.5 }] };

// The system accessibility settings, faked: AccessibilityInfo answers "off" unless a test says
// otherwise, and the listeners the app adds are kept here so a test can announce a change
type AccessibilityListener = Parameters<typeof AccessibilityInfo.addEventListener>[1];
let accessibilityListeners: Map<string, Set<AccessibilityListener>>;

async function changeSystemSetting(eventName: 'reduceMotionChanged' | 'reduceTransparencyChanged', enabled: boolean) {
  await act(async () => {
    accessibilityListeners.get(eventName)?.forEach((listener) => listener(enabled));
  });
}

const listenerCount = () => [...accessibilityListeners.values()].reduce((count, listeners) => count + listeners.size, 0);

// GlassTabBar springs the pill on the native animation driver, which Jest only mocks: the values
// would never move and the drawn pills would keep their old state. Like React Native's own
// AnimatedMock, this stand-in jumps a spring straight to its end value.
type SpringArgs = Parameters<typeof Animated.spring>;
function jumpToEnd(value: SpringArgs[0], config: SpringArgs[1]): ReturnType<typeof Animated.spring> {
  return {
    start: (callback) => {
      if (value instanceof Animated.Value && typeof config.toValue === 'number') value.setValue(config.toValue);
      callback?.({ finished: true });
    },
    stop: () => {},
    reset: () => {},
  };
}

// A two-tab app around the real GlassTabBar, for what the app's own routes cannot set up:
// tabPress listeners, other safe-area insets, and screens that show the bar height they get
const tabPressed = jest.fn<void, [string]>();
const tabLongPressed = jest.fn<void, [string]>();
let blockedTabs: string[];
let tabBarInsets: { bottom: number } | undefined;

// Records every tabPress and tabLongPress of a tab; a blocked tab cancels the switch
function listenersFor(name: string) {
  return {
    tabPress: (event: { preventDefault: () => void }) => {
      tabPressed(name);
      if (blockedTabs.includes(name)) event.preventDefault();
    },
    tabLongPress: () => tabLongPressed(name),
  };
}

function TestTabsLayout() {
  return (
    <Tabs tabBar={(props) => <GlassTabBar {...props} />} safeAreaInsets={tabBarInsets} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} listeners={listenersFor('index')} />
      <Tabs.Screen name="discover" options={{ title: 'Discover' }} listeners={listenersFor('discover')} />
    </Tabs>
  );
}

// Shows its name and how much of the bottom of the screen the tab bar covers
function StandInScreen({ name }: { name: string }) {
  const barHeight = useBottomTabBarHeight();
  return (
    <View>
      <Text accessibilityRole="header">{name}</Text>
      <Text>{`Covered by the tab bar: ${barHeight}`}</Text>
    </View>
  );
}

const TEST_APP = {
  _layout: TestTabsLayout,
  index: () => <StandInScreen name="Home screen" />,
  discover: () => <StandInScreen name="Discover screen" />,
};
const HOME_TAB = 'Home, tab, 1 of 2';
const DISCOVER_TAB = 'Discover, tab, 2 of 2';

const tab = (name: string) => screen.getByRole('button', { name });

const style = (node: TestInstance) => StyleSheet.flatten(node.props.style) ?? {};

// The bar: the row of tabs (role tablist), with the background layers behind them
function tabList(): TestInstance {
  const [bar] = screen.container.queryAll((node) => node.props.role === 'tablist');
  if (!bar) throw new Error('The screen has no tab bar');
  return bar;
}

const hostViews = (type: string) => screen.container.queryAll((node) => node.type === type);

// Views of the bar filled with this colour: the solid background, the veil over the blur
const barLayers = (backgroundColor: string) =>
  tabList().queryAll((node) => node.type === 'View' && style(node).backgroundColor === backgroundColor);

// The teal pill behind a tab's icon
function pillOf(tabButton: TestInstance): TestInstance {
  const [pill] = tabButton.queryAll((node) => node.type === 'View' && style(node).backgroundColor === colors.primary);
  if (!pill) throw new Error('The tab has no pill');
  return pill;
}

// How far up from the bottom edge of the screen the bar reaches: the gap under its floating
// wrapper (the absolutely positioned view around it) plus the bar's own height
function barTop(): number {
  const bar = tabList();
  let wrapper = bar.parent;
  while (wrapper && style(wrapper).position !== 'absolute') wrapper = wrapper.parent;
  if (!wrapper) throw new Error('The tab bar does not float');
  const { bottom } = style(wrapper);
  const { height } = style(bar);
  if (typeof bottom !== 'number' || typeof height !== 'number') throw new Error('The tab bar has no fixed position');
  return bottom + height;
}

// The bottom padding of the content of the ScrollView that `element` scrolls in
function scrollPaddingBottom(element: TestInstance): unknown {
  let scrollView: TestInstance | null = element;
  while (scrollView && scrollView.type !== 'RCTScrollView') scrollView = scrollView.parent;
  if (!scrollView) throw new Error('The element is not in a ScrollView');
  return StyleSheet.flatten(scrollView.props.contentContainerStyle)?.paddingBottom;
}

// Lets the answers of AccessibilityInfo (resolved promises) reach the components
async function settle() {
  await act(async () => {});
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();
let stored: Map<string, string>;

// The answers the real Home tab (HomeFeedScreen: first feed page and the user's clubs) and
// Calendar tab (CalendarScreen) need to show their empty states. Paths follow the API URL.
const API_ANSWERS: Record<string, unknown> = {
  'GET /feed?page=1&per_page=20': { posts: [], total: 0, page: 1, per_page: 20, total_pages: 0, has_next: false },
  'GET /users/me/clubs': { memberships: [], following: [], pending_requests: [] },
  'GET /calendar': { events: [] },
};
// What the Home and Calendar tabs show once their (empty) lists have loaded
const HOME_FEED_EMPTY = 'Your feed is empty';
const CALENDAR_EMPTY = 'Your calendar is empty';

beforeEach(() => {
  jest.clearAllMocks();
  // client.ts keeps the token in memory between tests of this file
  setAccessToken(null);

  stored = new Map();
  jest.mocked(SecureStore.getItemAsync).mockImplementation(async (key) => stored.get(key) ?? null);
  jest.mocked(SecureStore.setItemAsync).mockImplementation(async (key, value) => {
    stored.set(key, value);
  });
  jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async (key) => {
    stored.delete(key);
  });

  // Only the lists of the real Home and Calendar tabs are answered: any other request fails
  // instead of leaving the machine
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input, init) => {
    const key = `${init?.method ?? 'GET'} ${String(input).replace(process.env.EXPO_PUBLIC_API_URL ?? '', '')}`;
    if (!(key in API_ANSWERS)) throw new Error(`Unexpected request in test: ${key}`);
    return { ok: true, status: 200, statusText: '', json: async () => API_ANSWERS[key] } as Response;
  });
  globalThis.fetch = fetchMock;

  accessibilityListeners = new Map();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(false);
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

  jest.spyOn(Animated, 'spring').mockImplementation(jumpToEnd);

  blockedTabs = [];
  tabBarInsets = undefined;
});

afterEach(() => {
  // renderRouter switches to fake timers
  jest.useRealTimers();
  // Puts Animated.spring back. The AccessibilityInfo methods are React Native's jest mocks, which
  // jest.spyOn returns as they are, so beforeEach sets their answers again instead.
  jest.restoreAllMocks();
});

describe('GlassTabBar in the app (StyleGuide §5)', () => {
  async function renderLoggedIn() {
    await saveSession('saved-token', USER);
    await renderRouter(APP_DIR, { initialUrl: '/' });
    await screen.findByText(HOME_FEED_EMPTY);
  }

  it('opens an inactive tab on press and marks it selected, with the bold teal label and the pill behind its icon', async () => {
    await renderLoggedIn();
    expect(tab('Home, tab, 1 of 5')).toBeSelected();
    expect(pillOf(tab('Calendar, tab, 3 of 5'))).toHaveStyle(PILL_HIDDEN);

    await fireEvent.press(tab('Calendar, tab, 3 of 5'));

    expect(await screen.findByText(CALENDAR_EMPTY)).toBeOnTheScreen();
    expect(screen).toHavePathname('/calendar');
    const calendar = tab('Calendar, tab, 3 of 5');
    const home = tab('Home, tab, 1 of 5');
    expect(calendar).toBeSelected();
    expect(home).not.toBeSelected();
    expect(within(calendar).getByText('Calendar')).toHaveStyle({ fontWeight: '800', color: colors.primary });
    expect(pillOf(calendar)).toHaveStyle(PILL_SHOWN);
    // The tab left behind loses its bold teal label and its pill
    expect(within(home).getByText('Home')).not.toHaveStyle({ fontWeight: '800' });
    expect(within(home).getByText('Home')).not.toHaveStyle({ color: colors.primary });
    expect(pillOf(home)).toHaveStyle(PILL_HIDDEN);
  });

  it('pads the Home tab by the height the bar reports, so the content can scroll clear of the floating bar', async () => {
    await renderLoggedIn();

    // Jest has no screen, so there is no safe area: expo-router's ExpoRoot starts with zero insets
    // when NODE_ENV is 'test' (react-native-safe-area-context's initialWindowMetrics is null).
    // With no bottom inset the bar floats 16 above the bottom edge and reports 16 + 64 = 80.
    expect(barTop()).toBe(16 + 64);
    expect(scrollPaddingBottom(screen.getByText(HOME_FEED_EMPTY))).toBe(spacing.lg + 16 + 64);
  });
});

describe('GlassTabBar tab events', () => {
  it('emits tabPress for every press, and pressing the active tab again stays on it', async () => {
    await renderRouter(TEST_APP, { initialUrl: '/' });

    await fireEvent.press(tab(HOME_TAB));

    expect(tabPressed.mock.calls).toEqual([['index']]);
    expect(screen).toHavePathname('/');
    expect(screen.getByRole('header', { name: 'Home screen' })).toBeOnTheScreen();
    expect(tab(HOME_TAB)).toBeSelected();

    await fireEvent.press(tab(DISCOVER_TAB));

    expect(tabPressed.mock.calls).toEqual([['index'], ['discover']]);
    expect(await screen.findByRole('header', { name: 'Discover screen' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/discover');
    expect(tab(DISCOVER_TAB)).toBeSelected();
  });

  it('stays on the current tab when a tabPress listener calls preventDefault', async () => {
    blockedTabs = ['discover'];
    await renderRouter(TEST_APP, { initialUrl: '/' });

    await fireEvent.press(tab(DISCOVER_TAB));

    expect(tabPressed.mock.calls).toEqual([['discover']]);
    expect(screen).toHavePathname('/');
    expect(tab(HOME_TAB)).toBeSelected();
    expect(tab(DISCOVER_TAB)).not.toBeSelected();
    expect(pillOf(tab(DISCOVER_TAB))).toHaveStyle(PILL_HIDDEN);
  });

  it('emits tabLongPress on a long press without switching tabs', async () => {
    await renderRouter(TEST_APP, { initialUrl: '/' });

    await fireEvent(tab(DISCOVER_TAB), 'longPress');

    expect(tabLongPressed.mock.calls).toEqual([['discover']]);
    expect(tabPressed).not.toHaveBeenCalled();
    expect(screen).toHavePathname('/');
    expect(tab(HOME_TAB)).toBeSelected();
  });
});

describe('GlassTabBar height (useBottomTabBarHeight)', () => {
  // With no bottom inset the bar floats 16 above the bottom edge; above an inset it floats 8 lower
  // than the inset, but never less than 12 above the edge. The bar itself is 64 high.
  it.each<[string, number, number]>([
    ['no bottom inset', 0, 16 + 64],
    ["an iPhone's home indicator (34)", 34, 34 - 8 + 64],
    ['a thin gesture bar (15)', 15, 12 + 64],
  ])('reports the covered height to the tab screens with %s, exactly as high as the bar reaches', async (_case, bottomInset, covered) => {
    tabBarInsets = { bottom: bottomInset };

    await renderRouter(TEST_APP, { initialUrl: '/' });

    expect(screen.getByText(`Covered by the tab bar: ${covered}`)).toBeOnTheScreen();
    expect(barTop()).toBe(covered);
  });
});

describe('GlassTabBar background (Reduce Transparency)', () => {
  it('blurs what is behind the bar under a white veil when Reduce Transparency is off', async () => {
    await renderRouter(TEST_APP, { initialUrl: '/' });
    await settle();

    const blurs = hostViews(BLUR_VIEW);
    expect(blurs).toHaveLength(1);
    expect(blurs[0]).toHaveProp('tint', 'systemChromeMaterialLight');
    expect(blurs[0]).toHaveProp('intensity', 80);
    expect(barLayers(VEIL)).toHaveLength(1);
    expect(barLayers(colors.surface)).toHaveLength(0);
    expect(hostViews(GLASS_VIEW)).toHaveLength(0);
    // A hairline edge outlines the see-through bar
    expect(tabList()).toHaveStyle({ borderWidth: 1 });
  });

  it('draws a solid white bar with no blur and no glass when Reduce Transparency is on', async () => {
    jest.mocked(AccessibilityInfo.isReduceTransparencyEnabled).mockResolvedValue(true);

    await renderRouter(TEST_APP, { initialUrl: '/' });
    await settle();

    const solid = barLayers(colors.surface);
    expect(solid).toHaveLength(1);
    expect(solid[0]).toHaveStyle({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 });
    expect(hostViews(BLUR_VIEW)).toHaveLength(0);
    expect(hostViews(GLASS_VIEW)).toHaveLength(0);
    expect(barLayers(VEIL)).toHaveLength(0);
  });

  it('turns solid when Reduce Transparency is switched on while the app is open', async () => {
    await renderRouter(TEST_APP, { initialUrl: '/' });
    await settle();
    expect(hostViews(BLUR_VIEW)).toHaveLength(1);

    await changeSystemSetting('reduceTransparencyChanged', true);

    expect(hostViews(BLUR_VIEW)).toHaveLength(0);
    expect(barLayers(VEIL)).toHaveLength(0);
    expect(barLayers(colors.surface)).toHaveLength(1);
  });
});

describe('GlassTabBar pill (Reduce Motion)', () => {
  // The bar mounts before the system answers, so its first springs (each pill to the value it
  // already has, which moves nothing) are cleared before the tab switch

  it('springs the pill over to the new tab when Reduce Motion is off', async () => {
    await renderRouter(TEST_APP, { initialUrl: '/' });
    await settle();
    jest.mocked(Animated.spring).mockClear();

    await fireEvent.press(tab(DISCOVER_TAB));

    // One spring shrinks the old pill away, the other grows the new one in
    expect(Animated.spring).toHaveBeenCalledTimes(2);
    expect(Animated.spring).toHaveBeenCalledWith(expect.any(Animated.Value), expect.objectContaining({ toValue: 0 }));
    expect(Animated.spring).toHaveBeenCalledWith(expect.any(Animated.Value), expect.objectContaining({ toValue: 1 }));
    expect(pillOf(tab(DISCOVER_TAB))).toHaveStyle(PILL_SHOWN);
    expect(pillOf(tab(HOME_TAB))).toHaveStyle(PILL_HIDDEN);
  });

  it('moves the pill to the new tab without a spring when Reduce Motion is on', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await renderRouter(TEST_APP, { initialUrl: '/' });
    await settle();
    jest.mocked(Animated.spring).mockClear();

    await fireEvent.press(tab(DISCOVER_TAB));

    expect(tab(DISCOVER_TAB)).toBeSelected();
    expect(Animated.spring).not.toHaveBeenCalled();
    expect(pillOf(tab(DISCOVER_TAB))).toHaveStyle(PILL_SHOWN);
    expect(pillOf(tab(HOME_TAB))).toHaveStyle(PILL_HIDDEN);
  });
});

describe('useAccessibilitySetting', () => {
  // Both settings at once, to show that each one reads its own system setting
  const renderSettings = () =>
    renderHook(() => ({
      reduceMotion: useAccessibilitySetting('reduceMotion'),
      reduceTransparency: useAccessibilitySetting('reduceTransparency'),
    }));

  it('is false while the system has not answered yet', async () => {
    const unanswered = () => new Promise<boolean>(() => {});
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockImplementation(unanswered);
    jest.mocked(AccessibilityInfo.isReduceTransparencyEnabled).mockImplementation(unanswered);

    const { result } = await renderSettings();
    await settle();

    expect(result.current).toEqual({ reduceMotion: false, reduceTransparency: false });
  });

  it.each([
    { setting: 'reduceMotion', method: 'isReduceMotionEnabled', other: 'reduceTransparency' },
    { setting: 'reduceTransparency', method: 'isReduceTransparencyEnabled', other: 'reduceMotion' },
  ] as const)('is true for $setting when AccessibilityInfo.$method says so, and stays false for $other', async ({ setting, method, other }) => {
    jest.mocked(AccessibilityInfo[method]).mockResolvedValue(true);

    const { result } = await renderSettings();
    await settle();

    expect(result.current[setting]).toBe(true);
    expect(result.current[other]).toBe(false);
  });

  it('follows changes made in the system settings while the app is open', async () => {
    const { result } = await renderSettings();
    await settle();

    await changeSystemSetting('reduceMotionChanged', true);
    expect(result.current).toEqual({ reduceMotion: true, reduceTransparency: false });

    await changeSystemSetting('reduceTransparencyChanged', true);
    expect(result.current).toEqual({ reduceMotion: true, reduceTransparency: true });

    await changeSystemSetting('reduceMotionChanged', false);
    expect(result.current).toEqual({ reduceMotion: false, reduceTransparency: true });
  });

  it('keeps a change made while the first read is still pending (a late first answer is older)', async () => {
    let answerFirstRead!: (value: boolean) => void;
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          answerFirstRead = resolve;
        }),
    );

    const { result } = await renderSettings();
    await changeSystemSetting('reduceMotionChanged', true);
    expect(result.current.reduceMotion).toBe(true);

    // The first read started before the change, so it answers with the old value
    await act(async () => answerFirstRead(false));
    await settle();

    expect(result.current.reduceMotion).toBe(true);
  });

  it('stays false when AccessibilityInfo cannot answer, and still follows changes', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockRejectedValue(new Error('Accessibility settings unavailable'));

    const { result } = await renderSettings();
    await settle();

    expect(AccessibilityInfo.isReduceMotionEnabled).toHaveBeenCalledTimes(1);
    expect(result.current.reduceMotion).toBe(false);

    await changeSystemSetting('reduceMotionChanged', true);
    expect(result.current.reduceMotion).toBe(true);
  });

  it('stops listening for changes when unmounted', async () => {
    const { unmount } = await renderSettings();
    expect(listenerCount()).toBe(2);

    await unmount();

    expect(listenerCount()).toBe(0);
  });
});
