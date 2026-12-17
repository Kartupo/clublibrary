import { act, renderHook } from '@testing-library/react-native';
import { router, useFocusEffect } from 'expo-router';

import { goBackOr, numericParam, useFocusRefreshKey } from '../src/hooks/useRouteHelpers';

// The router is replaced so the helpers can be tested without a navigator: useFocusEffect
// keeps the callback it gets, and the test plays the screen coming into view
jest.mock('expo-router', () => ({
  router: { canGoBack: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useFocusEffect: jest.fn(),
}));

let focusCallback: (() => void) | null;

beforeEach(() => {
  jest.clearAllMocks();
  focusCallback = null;
  jest.mocked(useFocusEffect).mockImplementation((callback) => {
    focusCallback = callback as () => void;
  });
});

function focus() {
  if (!focusCallback) throw new Error('useFocusEffect was not used');
  focusCallback();
}

describe('numericParam', () => {
  it.each<[string | string[] | undefined, number]>([
    ['12', 12],
    [['5', '6'], 5],
    ['007', 7],
  ])('reads %j as %d', (value, id) => {
    expect(numericParam(value)).toBe(id);
  });

  it.each<[string | string[] | undefined]>([[undefined], [''], ['0'], ['-3'], ['1.5'], ['12abc'], [' 12'], [[]]])(
    'reads %j as no id (NaN)',
    (value) => {
      expect(numericParam(value)).toBeNaN();
    },
  );
});

describe('goBackOr', () => {
  it('goes back when there is a screen to go back to', () => {
    jest.mocked(router.canGoBack).mockReturnValue(true);

    goBackOr('/clubs');

    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('opens the fallback in place of a screen opened from a link', () => {
    jest.mocked(router.canGoBack).mockReturnValue(false);

    goBackOr('/clubs/5?tab=members');

    expect(router.replace).toHaveBeenCalledWith('/clubs/5?tab=members');
    expect(router.back).not.toHaveBeenCalled();
  });
});

describe('useFocusRefreshKey', () => {
  it('stays the same the first time the screen is shown, and changes each time it comes back', async () => {
    const { result } = await renderHook(() => useFocusRefreshKey());

    await act(async () => focus());
    expect(result.current).toBe(0);

    await act(async () => focus());
    expect(result.current).toBe(1);

    await act(async () => focus());
    expect(result.current).toBe(2);
  });
});
