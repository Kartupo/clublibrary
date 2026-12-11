import { act, render, renderHook, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import type { TestInstance } from 'test-renderer';

import {
  Bone,
  ClubCardSkeleton,
  ClubPageSkeleton,
  EventCardSkeleton,
  EventPageSkeleton,
  PostCardSkeleton,
  RowSkeleton,
  Skeleton,
} from '../src/components/Skeleton';
import { useReducedMotion } from '../src/hooks/useReducedMotion';
import { colors, motion } from '../src/theme';

// What screen readers announce while the feed loads
const LABEL = 'Loading your feed';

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

// The pulse loops on the native animation driver, which Jest only mocks. Animated.loop is
// replaced by this stand-in so a test can see the pulse start and stop; the two fades inside it
// are React Native's own (watched, created, never started), so the pulse value only moves when a
// test sets it.
let pulseLoop: Animated.CompositeAnimation;

// The one value the opacity of every shape follows: the value both fades of the pulse animate
function pulseValue(): Animated.Value {
  const value = jest.mocked(Animated.timing).mock.calls[0]?.[0];
  if (!(value instanceof Animated.Value)) throw new Error('The skeleton has not started a pulse');
  return value;
}

const skeleton = () => screen.getByLabelText(LABEL);

// The shapes (Bone) of a skeleton: views filled with the wash colour
const shapesIn = (element: TestInstance) =>
  element.queryAll((node) => node.type === 'View' && StyleSheet.flatten(node.props.style)?.backgroundColor === colors.wash);

// What a screen reader could stop on inside `element`: elements marked accessible, texts, and
// anything with a name or a role of its own
const announcedInside = (element: TestInstance) =>
  element.queryAll(
    (node) =>
      node.props.accessible === true ||
      node.type === 'Text' ||
      node.props.accessibilityLabel != null ||
      node.props['aria-label'] != null ||
      (node.props.role ?? node.props.accessibilityRole) != null,
  );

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

  pulseLoop = { start: jest.fn(), stop: jest.fn(), reset: jest.fn() };
  jest.spyOn(Animated, 'loop').mockImplementation(() => pulseLoop);
  jest.spyOn(Animated, 'timing');

  // useReducedMotion keeps the setting in its module for the whole file, as it does for the
  // whole app. Each test starts from "off": a component asks, the system says "off", and the
  // component goes away.
  const { unmount } = await renderHook(() => useReducedMotion());
  await changeReduceMotion(false);
  await unmount();
  jest.clearAllMocks();
});

afterEach(() => {
  // Puts Animated.loop and Animated.timing back. The AccessibilityInfo methods are React Native's
  // jest mocks, which jest.spyOn returns as they are, so beforeEach sets their answers again.
  jest.restoreAllMocks();
});

describe('Skeleton for screen readers', () => {
  it('is one busy element named by its label, with nothing inside announced on its own', async () => {
    await render(
      <Skeleton label={LABEL}>
        <PostCardSkeleton />
      </Skeleton>,
    );

    expect(screen.getAllByLabelText(LABEL)).toHaveLength(1);
    const group = skeleton();
    expect(group).toBeBusy();
    // Grouped: a screen reader stops on the skeleton once, not on each shape
    expect(group).toHaveProp('accessible', true);
    expect(announcedInside(group)).toHaveLength(0);
    // The shapes draw no text, not even hidden text
    expect(screen.queryAllByText(/./, { includeHiddenElements: true })).toHaveLength(0);
  });

  it.each<{ name: string; preset: ReactElement }>([
    { name: 'PostCardSkeleton', preset: <PostCardSkeleton /> },
    { name: 'PostCardSkeleton without its club', preset: <PostCardSkeleton showClub={false} /> },
    { name: 'ClubCardSkeleton', preset: <ClubCardSkeleton /> },
    { name: 'EventCardSkeleton', preset: <EventCardSkeleton /> },
    { name: 'RowSkeleton with a club badge', preset: <RowSkeleton /> },
    { name: 'RowSkeleton with a date box', preset: <RowSkeleton leading="date" /> },
    { name: 'ClubPageSkeleton', preset: <ClubPageSkeleton /> },
    { name: 'EventPageSkeleton', preset: <EventPageSkeleton /> },
  ])('draws the shapes of $name inside the one busy element, none of them announced', async ({ preset }) => {
    await render(<Skeleton label={LABEL}>{preset}</Skeleton>);

    const group = skeleton();
    expect(group).toBeBusy();
    const shapes = shapesIn(group);
    expect(shapes.length).toBeGreaterThan(0);
    // Every shape on the screen is inside the busy element
    expect(shapesIn(screen.container)).toHaveLength(shapes.length);
    expect(announcedInside(group)).toHaveLength(0);
  });
});

describe('Skeleton shapes', () => {
  it('draws a Bone as a line of text by default, or at the size it is given', async () => {
    await render(
      <Skeleton label={LABEL}>
        <Bone />
        <Bone width={160} height={18} radius={4} />
      </Skeleton>,
    );

    const [line, heading] = shapesIn(skeleton());
    expect(line).toHaveStyle({ width: '100%', height: 12 });
    expect(heading).toHaveStyle({ width: 160, height: 18, borderRadius: 4 });
  });

  it('leaves out the club row of PostCardSkeleton when showClub is false', async () => {
    const { rerender } = await render(
      <Skeleton label={LABEL}>
        <PostCardSkeleton />
      </Skeleton>,
    );
    const withClub = shapesIn(skeleton()).length;

    await rerender(
      <Skeleton label={LABEL}>
        <PostCardSkeleton showClub={false} />
      </Skeleton>,
    );

    expect(shapesIn(skeleton()).length).toBeLessThan(withClub);
  });
});

describe('Skeleton pulse (Reduce Motion)', () => {
  it('pulses all its shapes together, from full to half opacity and back, while motion is allowed', async () => {
    await render(
      <Skeleton label={LABEL}>
        <PostCardSkeleton />
      </Skeleton>,
    );
    await settle();

    // One repeating pulse for the whole skeleton: down to half opacity, then back to full
    expect(Animated.loop).toHaveBeenCalledTimes(1);
    expect(pulseLoop.start).toHaveBeenCalledTimes(1);
    const pulse = pulseValue();
    expect(Animated.timing).toHaveBeenCalledTimes(2);
    expect(Animated.timing).toHaveBeenNthCalledWith(
      1,
      pulse,
      expect.objectContaining({ toValue: motion.pulseLowOpacity, duration: motion.pulseMs }),
    );
    expect(Animated.timing).toHaveBeenNthCalledWith(2, pulse, expect.objectContaining({ toValue: 1, duration: motion.pulseMs }));

    // Half-way through the pulse every shape is equally faded
    await act(async () => pulse.setValue(motion.pulseLowOpacity));

    const shapes = shapesIn(skeleton());
    expect(shapes.length).toBeGreaterThan(1);
    shapes.forEach((shape) => expect(shape).toHaveStyle({ opacity: motion.pulseLowOpacity }));
  });

  it('stops pulsing when it goes away (the content has arrived)', async () => {
    const { unmount } = await render(
      <Skeleton label={LABEL}>
        <RowSkeleton />
      </Skeleton>,
    );
    expect(pulseLoop.stop).not.toHaveBeenCalled();

    await unmount();

    expect(pulseLoop.stop).toHaveBeenCalledTimes(1);
  });

  it('keeps its shapes still and fully drawn when Reduce Motion is on', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    // Something else on the screen has already asked, so the setting is known when the
    // skeleton appears
    await renderHook(() => useReducedMotion());
    await settle();

    await render(
      <Skeleton label={LABEL}>
        <ClubCardSkeleton />
      </Skeleton>,
    );
    await settle();

    expect(Animated.loop).not.toHaveBeenCalled();
    const shapes = shapesIn(skeleton());
    expect(shapes.length).toBeGreaterThan(0);
    shapes.forEach((shape) => expect(shape).toHaveStyle({ opacity: 1 }));
  });

  it('stops pulsing and draws its shapes at full opacity when Reduce Motion is switched on', async () => {
    await render(
      <Skeleton label={LABEL}>
        <ClubCardSkeleton />
      </Skeleton>,
    );
    await settle();
    // Caught half-way through the pulse
    await act(async () => pulseValue().setValue(motion.pulseLowOpacity));

    await changeReduceMotion(true);

    expect(pulseLoop.stop).toHaveBeenCalledTimes(1);
    // ...and it does not start again
    expect(Animated.loop).toHaveBeenCalledTimes(1);
    shapesIn(skeleton()).forEach((shape) => expect(shape).toHaveStyle({ opacity: 1 }));
  });
});
