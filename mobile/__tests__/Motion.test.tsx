import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { FadeIn, usePressScale } from '../src/components/Motion';
import { useReducedMotion } from '../src/hooks/useReducedMotion';
import { motion } from '../src/theme';

// The system accessibility settings, faked: AccessibilityInfo answers "off" unless a test says
// otherwise, and the listeners the app adds are kept here so a test can announce a change
type AccessibilityListener = Parameters<typeof AccessibilityInfo.addEventListener>[1];
let accessibilityListeners: Map<string, Set<AccessibilityListener>>;

async function changeReduceMotion(enabled: boolean) {
  await act(async () => {
    accessibilityListeners.get('reduceMotionChanged')?.forEach((listener) => listener(enabled));
  });
}

// Lets the answers of AccessibilityInfo (resolved promises) reach the components
async function settle() {
  await act(async () => {});
}

// usePressScale springs and FadeIn fades on the native animation driver, which Jest only mocks:
// the values would never move. Like React Native's own AnimatedMock, this stand-in jumps a spring
// straight to its end value.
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

// A fade instead is held at its first frame, so a test can see where it starts. finishFades()
// then plays the fades that are still running to their end, as the native driver would.
type TimingArgs = Parameters<typeof Animated.timing>;
let runningFades: Set<() => void>;

function heldFade(value: TimingArgs[0], config: TimingArgs[1]): ReturnType<typeof Animated.timing> {
  let end: (() => void) | undefined;
  return {
    start: (callback) => {
      const finish = () => {
        if (value instanceof Animated.Value && typeof config.toValue === 'number') value.setValue(config.toValue);
        callback?.({ finished: true });
      };
      end = finish;
      runningFades.add(finish);
    },
    stop: () => {
      if (end) runningFades.delete(end);
    },
    reset: () => {},
  };
}

async function finishFades() {
  const fades = [...runningFades];
  runningFades.clear();
  await act(async () => fades.forEach((end) => end()));
}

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

  jest.spyOn(Animated, 'spring').mockImplementation(jumpToEnd);
  runningFades = new Set();
  jest.spyOn(Animated, 'timing').mockImplementation(heldFade);

  // useReducedMotion keeps the setting in its module for the whole file, as it does for the
  // whole app. Each test starts from "off": a component asks, the system says "off", and the
  // component goes away.
  const { unmount } = await renderHook(() => useReducedMotion());
  await changeReduceMotion(false);
  await unmount();
  jest.clearAllMocks();
});

afterEach(() => {
  // Puts Animated.spring and Animated.timing back. The AccessibilityInfo methods are React
  // Native's jest mocks, which jest.spyOn returns as they are, so beforeEach sets their answers again.
  jest.restoreAllMocks();
});

describe('usePressScale', () => {
  // A tappable card as the app builds them (PostCard, Discover's cards): the handlers on the
  // Pressable, the scale on the view that is drawn
  function ClubCard() {
    const press = usePressScale();
    return (
      <Pressable accessibilityRole="button" accessibilityLabel="Robotics Club" {...press.handlers}>
        <Animated.View style={press.style}>
          <Text>Robotics Club</Text>
        </Animated.View>
      </Pressable>
    );
  }

  const card = () => screen.getByRole('button', { name: 'Robotics Club' });

  // The drawn face of the card: the view inside the button with the transform
  function cardFace(): TestInstance {
    const [face] = card().queryAll((node) => StyleSheet.flatten(node.props.style)?.transform !== undefined);
    if (!face) throw new Error('The card has no scaled view');
    return face;
  }

  it('shrinks the card to motion.pressScale while it is held and springs it back to full size when released', async () => {
    await render(<ClubCard />);
    await settle();
    expect(cardFace()).toHaveStyle({ transform: [{ scale: 1 }] });

    await fireEvent(card(), 'pressIn');

    expect(Animated.spring).toHaveBeenLastCalledWith(expect.any(Animated.Value), expect.objectContaining({ toValue: motion.pressScale }));
    expect(cardFace()).toHaveStyle({ transform: [{ scale: motion.pressScale }] });

    await fireEvent(card(), 'pressOut');

    expect(Animated.spring).toHaveBeenLastCalledWith(expect.any(Animated.Value), expect.objectContaining({ toValue: 1 }));
    expect(cardFace()).toHaveStyle({ transform: [{ scale: 1 }] });
  });

  it('keeps the card at full size, with no spring, when Reduce Motion is on', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await render(<ClubCard />);
    await settle();

    await fireEvent(card(), 'pressIn');

    expect(Animated.spring).not.toHaveBeenCalled();
    expect(cardFace()).toHaveStyle({ transform: [{ scale: 1 }] });

    await fireEvent(card(), 'pressOut');

    expect(Animated.spring).not.toHaveBeenCalled();
    expect(cardFace()).toHaveStyle({ transform: [{ scale: 1 }] });
  });

  it('puts a held card back to full size at once when Reduce Motion is switched on', async () => {
    await render(<ClubCard />);
    await settle();
    await fireEvent(card(), 'pressIn');
    expect(cardFace()).toHaveStyle({ transform: [{ scale: motion.pressScale }] });

    await changeReduceMotion(true);

    expect(cardFace()).toHaveStyle({ transform: [{ scale: 1 }] });

    // Letting go no longer springs
    jest.mocked(Animated.spring).mockClear();
    await fireEvent(card(), 'pressOut');

    expect(Animated.spring).not.toHaveBeenCalled();
    expect(cardFace()).toHaveStyle({ transform: [{ scale: 1 }] });
  });
});

describe('FadeIn', () => {
  const NEWS = 'Robotics Club meets on Friday';
  const LATER_NEWS = 'Chess Club opens its spring tournament';

  // The view FadeIn draws around its content
  function fadeAround(text: string): TestInstance {
    const wrapper = screen.getByText(text).parent;
    if (!wrapper) throw new Error(`Nothing is drawn around "${text}"`);
    return wrapper;
  }

  // A feed whose posts fade in as they arrive, as on the Home tab
  function Feed({ posts }: { posts: string[] }) {
    return (
      <View>
        {posts.map((post) => (
          <FadeIn key={post}>
            <Text>{post}</Text>
          </FadeIn>
        ))}
      </View>
    );
  }

  it('starts its content invisible and fades it in to full opacity', async () => {
    await render(
      <FadeIn style={{ padding: 16 }}>
        <Text>{NEWS}</Text>
      </FadeIn>,
    );
    await settle();

    expect(screen.getByText(NEWS)).not.toBeVisible();
    expect(fadeAround(NEWS)).toHaveStyle({ opacity: 0, padding: 16 });
    expect(Animated.timing).toHaveBeenCalledTimes(1);
    expect(Animated.timing).toHaveBeenCalledWith(
      expect.any(Animated.Value),
      expect.objectContaining({ toValue: 1, duration: motion.fadeInMs }),
    );

    await finishFades();

    expect(screen.getByText(NEWS)).toBeVisible();
    expect(fadeAround(NEWS)).toHaveStyle({ opacity: 1, padding: 16 });
  });

  it('stops its fade when it goes away before the fade ends', async () => {
    const { unmount } = await render(
      <FadeIn>
        <Text>{NEWS}</Text>
      </FadeIn>,
    );
    expect(runningFades.size).toBe(1);

    await unmount();

    expect(runningFades.size).toBe(0);
  });

  it('snaps to full opacity when Reduce Motion is switched on part-way through the fade', async () => {
    await render(
      <FadeIn>
        <Text>{NEWS}</Text>
      </FadeIn>,
    );
    await settle();
    expect(fadeAround(NEWS)).toHaveStyle({ opacity: 0 });

    // The fade is never finished: Reduce Motion alone brings the content in
    await changeReduceMotion(true);

    expect(screen.getByText(NEWS)).toBeVisible();
    expect(fadeAround(NEWS)).toHaveStyle({ opacity: 1 });
  });

  it('shows content at full opacity at once, without waiting for a fade, when Reduce Motion is on', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);

    const { rerender } = await render(<Feed posts={[NEWS]} />);
    await settle();

    // The first post was on screen before the system answered...
    expect(screen.getByText(NEWS)).toBeVisible();
    expect(fadeAround(NEWS)).toHaveStyle({ opacity: 1 });

    // ...a later one appears once the setting is known
    await rerender(<Feed posts={[NEWS, LATER_NEWS]} />);

    expect(screen.getByText(LATER_NEWS)).toBeVisible();
    expect(fadeAround(LATER_NEWS)).toHaveStyle({ opacity: 1 });
  });
});
