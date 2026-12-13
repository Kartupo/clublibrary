import Feather from '@expo/vector-icons/Feather';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { ProfileCardSkeleton, ProfileHeaderCard, type ProfilePerson } from '../src/components/ProfileHeaderCard';
import { categoryColors, colors, tagColors } from '../src/theme';

// The top card of a profile: avatar, name, details, interest tags and the club counts. Counts
// with an icon and a colour get a round tinted badge and a coloured number.

const PERSON: ProfilePerson = {
  name: 'Elif Yılmaz',
  department: 'Computer Engineering',
  study_year: 3,
  interests: 'AI, robotics, music',
  photo_url: null,
};

const style = (node: TestInstance) => StyleSheet.flatten(node.props.style) ?? {};
// Feather icons, as the Jest preset draws them: a Text in the icon font holding the glyph
const iconsIn = (element: TestInstance) =>
  element.queryAll((node) => node.type === 'Text' && style(node).fontFamily === 'feather');
const glyph = (name: keyof typeof Feather.glyphMap) => {
  const code = Feather.glyphMap[name];
  return typeof code === 'number' ? String.fromCodePoint(code) : code;
};

describe('ProfileHeaderCard', () => {
  it('shows the interests as coloured tags in one element named "Interests: …"', async () => {
    await render(<ProfileHeaderCard person={PERSON} />);

    const row = screen.getByLabelText('Interests: AI, robotics, music');
    expect(row.props.accessible).toBe(true);
    ['AI', 'robotics', 'music'].forEach((interest, index) =>
      expect(within(row).getByText(interest).parent).toHaveStyle({ borderColor: tagColors[index] }),
    );
  });

  it('draws no interest row when the person has none', async () => {
    await render(<ProfileHeaderCard person={{ ...PERSON, interests: null }} />);

    expect(screen.getByRole('header', { name: 'Elif Yılmaz' })).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^Interests:/)).toBeNull();
  });

  it('draws each count as a tile in a pale shade of its colour, which goes to its list', async () => {
    const toClubs = jest.fn();
    await render(
      <ProfileHeaderCard
        person={PERSON}
        stats={[
          { value: 4, label: 'clubs', icon: 'users', color: categoryColors.tech, onPress: toClubs },
          { value: 12, label: 'following', icon: 'heart', color: categoryColors.arts, onPress: jest.fn() },
        ]}
      />,
    );

    const clubs = screen.getByRole('button', { name: '4 clubs' });
    expect(style(clubs)).toMatchObject({ backgroundColor: `${categoryColors.tech}14`, minHeight: 56, flex: 1 });
    expect(within(clubs).getByText('4')).toHaveStyle({ color: categoryColors.tech });
    expect(within(clubs).getByText('clubs')).toHaveStyle({ color: colors.text });
    const [icon] = iconsIn(clubs);
    expect(icon.children[0]).toBe(glyph('users'));
    expect(icon).toHaveStyle({ color: categoryColors.tech });

    await fireEvent.press(clubs);
    expect(toClubs).toHaveBeenCalledTimes(1);
  });

  it('draws a count without a list in grey, and not as a button', async () => {
    await render(<ProfileHeaderCard person={PERSON} stats={[{ value: 0, label: 'waiting', icon: 'clock', color: categoryColors.arts }]} />);

    const waiting = screen.getByLabelText('0 waiting');
    expect(waiting.props.accessible).toBe(true);
    expect(within(waiting).getByText('0')).toHaveStyle({ color: colors.text });
    expect(style(waiting).backgroundColor).toBe(colors.background);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('has no action buttons of its own: Edit profile lives in the screen header', async () => {
    await render(<ProfileHeaderCard person={PERSON} />);

    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});

describe('ProfileCardSkeleton', () => {
  it('draws a tile for each count while loading, and none when counts are left out', async () => {
    const tiles = () =>
      screen.container.queryAll(
        (node) => node.type === 'View' && style(node).flex === 1 && style(node).height === 62,
      );

    await render(<ProfileCardSkeleton />);
    expect(screen.getByLabelText('Loading your profile')).toBeBusy();
    expect(tiles()).toHaveLength(3);

    await render(<ProfileCardSkeleton label="Loading profile" showStats={false} />);
    expect(screen.getByLabelText('Loading profile')).toBeBusy();
    expect(tiles()).toHaveLength(0);
  });
});
