import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import TabHeader, { HeaderButton, TabPage } from '../src/components/TabHeader';
import { colors } from '../src/theme';

// The teal header of the tabs, the club page and other people's profiles

const styleOf = (element: { props: { style?: unknown } }) => StyleSheet.flatten(element.props.style as never) ?? {};

describe('TabHeader', () => {
  it('shows the title as a header, the subtitle, and the actions on the right', async () => {
    const onToday = jest.fn();
    await render(
      <TabHeader
        title="Calendar"
        subtitle="Your upcoming events"
        right={<HeaderButton title="Today" label="Go to today" onPress={onToday} />}
      />,
    );

    expect(screen.getByRole('header', { name: 'Calendar' })).toBeOnTheScreen();
    expect(screen.getByText('Your upcoming events')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Go to today' }));
    expect(onToday).toHaveBeenCalledTimes(1);
    // No Back button on a tab
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('draws a given title node instead of the title text (the logo on Home)', async () => {
    await render(<TabHeader title="Home" titleNode={<Text accessibilityRole="header">Clublibrary</Text>} />);

    expect(screen.getByRole('header', { name: 'Clublibrary' })).toBeOnTheScreen();
    expect(screen.queryByText('Home')).toBeNull();
  });

  it('keeps clear of the status bar and the notch', async () => {
    await render(
      <SafeAreaInsetsContext.Provider value={{ top: 47, bottom: 34, left: 0, right: 0 }}>
        <TabHeader title="Clubs" />
      </SafeAreaInsetsContext.Provider>,
    );

    // The band is the header's ancestor with the inset as top padding (inset + 6)
    let node = screen.getByRole('header', { name: 'Clubs' }).parent;
    let paddings: unknown[] = [];
    for (; node; node = node.parent) paddings = [...paddings, styleOf(node).paddingTop];
    expect(paddings).toContain(53);
  });

  it('gives a screen opened on top a 48 px Back button and a smaller title', async () => {
    const onBack = jest.fn();
    await render(<TabHeader title="ITU Robotics Team" subtitle="Project team · Engineering" onBack={onBack} />);

    const back = screen.getByRole('button', { name: 'Back' });
    expect(styleOf(back).width).toBeGreaterThanOrEqual(48);
    expect(styleOf(back).height).toBeGreaterThanOrEqual(48);
    await fireEvent.press(back);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('header', { name: 'ITU Robotics Team' })).toHaveStyle({ fontSize: 24 });
  });

  it('names the Back button as asked', async () => {
    await render(<TabHeader title="Profile" onBack={jest.fn()} backLabel="Back to the club" />);
    expect(screen.getByRole('button', { name: 'Back to the club' })).toBeOnTheScreen();
  });

  it('places the bottom element after the band (Discover’s tabs on its edge)', async () => {
    await render(<TabHeader title="Discover" bottom={<Text>Tabs here</Text>} />);
    expect(screen.getByText('Tabs here')).toBeOnTheScreen();
  });
});

describe('HeaderButton', () => {
  it('is a 48 px button named by its label, with a count only when there is one', async () => {
    const view = await render(<HeaderButton icon="sliders" label="Filters" badge={0} onPress={jest.fn()} />);
    const button = screen.getByRole('button', { name: 'Filters' });
    expect(styleOf(button).minHeight).toBeGreaterThanOrEqual(48);
    expect(styleOf(button).minWidth).toBeGreaterThanOrEqual(48);
    expect(within(button).queryByText('0')).toBeNull();

    await view.rerender(<HeaderButton icon="sliders" label="Filters, 2 selected" badge={2} onPress={jest.fn()} />);
    expect(within(screen.getByRole('button', { name: 'Filters, 2 selected' })).getByText('2')).toBeOnTheScreen();
  });

  it('says whether the panel it opens is open, and fills when it is', async () => {
    const view = await render(<HeaderButton icon="sliders" label="Filters" expanded={false} onPress={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Filters' })).toBeCollapsed();

    await view.rerender(<HeaderButton icon="sliders" label="Filters" expanded onPress={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Filters' })).toBeExpanded();
    // Teal instead of terracotta, so an open panel also shows on the button
    expect(styleOf(screen.getByRole('button', { name: 'Filters' })).backgroundColor).toBe(colors.primary);
  });

  it('shows visible text when it has a title', async () => {
    await render(<HeaderButton title="Today" label="Go to today" onPress={jest.fn()} />);
    expect(within(screen.getByRole('button', { name: 'Go to today' })).getByText('Today')).toBeOnTheScreen();
  });

  it('draws several symbols side by side in a pill, named only by its label (Home\'s New post)', async () => {
    const onPress = jest.fn();
    await render(<HeaderButton icon={['plus', 'edit-3']} label="New post" onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'New post' });

    // Two symbols are drawn, but screen readers hear only the label
    expect(within(button).getAllByText(/./, { includeHiddenElements: true })).toHaveLength(2);
    expect(within(button).queryAllByText(/./)).toHaveLength(0);
    expect(styleOf(button).paddingHorizontal).toBeGreaterThan(0);

    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is terracotta with white symbols and text on every tab: accent is never a text colour', async () => {
    await render(<HeaderButton icon="calendar" title="Today" label="Go to today" onPress={jest.fn()} />);
    const button = screen.getByRole('button', { name: 'Go to today' });

    expect(styleOf(button).backgroundColor).toBe(colors.accent);
    const drawn = within(button).getAllByText(/./, { includeHiddenElements: true });
    expect(drawn).toHaveLength(2);
    drawn.forEach((part) => expect(part).toHaveStyle({ color: colors.onPrimary }));
  });

  it('keeps its count readable on the terracotta: dark on white', async () => {
    await render(<HeaderButton icon="sliders" label="Filters, 2 selected" badge={2} expanded={false} onPress={jest.fn()} />);
    const count = screen.getByText('2');

    expect(count).toHaveStyle({ color: colors.text });
    expect(count.parent).toHaveStyle({ backgroundColor: colors.surface });
  });
});

describe('TabPage', () => {
  it('draws the header above the screen', async () => {
    await render(
      <TabPage header={<TabHeader title="Clubs" />}>
        <Text>The list</Text>
      </TabPage>,
    );
    expect(screen.getByRole('header', { name: 'Clubs' })).toBeOnTheScreen();
    expect(screen.getByText('The list')).toBeOnTheScreen();
  });
});
