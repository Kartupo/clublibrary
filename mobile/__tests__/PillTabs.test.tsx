import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, useWindowDimensions } from 'react-native';

import PillTabs, { type PillTab } from '../src/components/PillTabs';
import { colors, sectionColors } from '../src/theme';

// Tabs as coloured pills: Clubs / Events / Posts on Discover, Posts / Events / Members on a club

// The size of the phone and of its text
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: jest.fn() }));
beforeEach(() => jest.mocked(useWindowDimensions).mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 }));

type Tab = 'posts' | 'members';
const tabs = (waiting?: number): PillTab<Tab>[] => [
  { value: 'posts', label: 'Posts', icon: 'image', color: sectionColors.posts },
  { value: 'members', label: 'Members', icon: 'users', color: sectionColors.clubs, count: 48, waiting, accessibilityLabel: 'Members (48)' },
];
const tab = (name: string) => screen.getByRole('tab', { name });

describe('PillTabs', () => {
  it('fills the chosen pill with its own colour, and hands over the pressed one', async () => {
    const onSelect = jest.fn();
    await render(<PillTabs tabs={tabs()} selected="posts" onSelect={onSelect} />);

    expect(tab('Posts')).toBeSelected();
    expect(StyleSheet.flatten(tab('Posts').props.style).backgroundImage).toContain(sectionColors.posts.to);
    expect(screen.getByText('Posts')).toHaveStyle({ color: colors.onPrimary });
    expect(tab('Members (48)')).not.toBeSelected();
    expect(tab('Members (48)')).toHaveStyle({ backgroundColor: colors.surface, minHeight: 48 });

    await fireEvent.press(tab('Members (48)'));
    expect(onSelect).toHaveBeenCalledWith('members');
  });

  it.each([
    [3, '3'],
    [99, '99'],
    [100, '99+'],
  ])('shows %i waiting as a terracotta number in the place of the count', async (waiting, text) => {
    await render(<PillTabs tabs={tabs(waiting)} selected="posts" onSelect={jest.fn()} />);

    const number = within(tab('Members (48)')).getByText(text);
    expect(number).toHaveStyle({ color: colors.onPrimary });
    expect(number.parent).toHaveStyle({ backgroundColor: colors.accent });
    expect(screen.queryByText('48')).toBeNull();
  });

  // `flex: 1` beside an 'auto' basis means a basis of 0 on iOS and Android: "Members" was cut
  it('gives a longer label more room with fitLabels, without flex in the way', async () => {
    const view = await render(<PillTabs tabs={tabs()} selected="posts" onSelect={jest.fn()} fitLabels />);
    expect(tab('Posts')).toHaveStyle({ flexGrow: 1, flexShrink: 1, flexBasis: 'auto' });
    expect(StyleSheet.flatten(tab('Posts').props.style).flex).toBeUndefined();

    await view.rerender(<PillTabs tabs={tabs()} selected="posts" onSelect={jest.fn()} />);
    expect(tab('Posts')).toHaveStyle({ flex: 1 });
  });

  it.each([[0], [undefined]])('shows the count when nothing waits (%s)', async (waiting) => {
    await render(<PillTabs tabs={tabs(waiting)} selected="posts" onSelect={jest.fn()} />);

    expect(within(tab('Members (48)')).getByText('48')).toHaveStyle({ color: colors.muted });
    // A tab without a count shows only its label
    expect(within(tab('Posts')).getAllByText(/./)).toHaveLength(1);
  });

  it.each([
    [390, 1, true],
    [320, 1, false],
    [390, 1.3, false],
  ])('on a %i px screen with text at %fx, draws the icons: %s', async (width, fontScale, icons) => {
    jest.mocked(useWindowDimensions).mockReturnValue({ width, height: 800, scale: 2, fontScale });
    await render(<PillTabs tabs={tabs()} selected="posts" onSelect={jest.fn()} fitLabels />);

    const drawn = within(tab('Posts')).getAllByText(/./, { includeHiddenElements: true });
    expect(drawn).toHaveLength(icons ? 2 : 1);
  });
});
