import Feather from '@expo/vector-icons/Feather';
import { render, screen, within } from '@testing-library/react-native';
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

  it('gives a count with an icon and a colour a tinted badge and a number in that colour', async () => {
    await render(
      <ProfileHeaderCard
        person={PERSON}
        stats={[
          { value: 4, label: 'clubs', icon: 'users', color: categoryColors.tech },
          { value: 12, label: 'following', icon: 'heart', color: categoryColors.arts },
        ]}
      />,
    );

    const clubs = screen.getByLabelText('4 clubs');
    expect(clubs.props.accessible).toBe(true);
    expect(within(clubs).getByText('4')).toHaveStyle({ color: categoryColors.tech });
    expect(within(clubs).getByText('clubs')).toHaveStyle({ color: colors.muted });
    const [icon] = iconsIn(clubs);
    expect(icon.children[0]).toBe(glyph('users'));
    expect(icon).toHaveStyle({ color: categoryColors.tech, fontSize: 16 });
    // The badge: a 30px circle in the colour at 12% (1F)
    expect(style(icon.parent as TestInstance)).toMatchObject({
      width: 30,
      height: 30,
      backgroundColor: `${categoryColors.tech}1F`,
    });

    const following = screen.getByLabelText('12 following');
    expect(within(following).getByText('12')).toHaveStyle({ color: categoryColors.arts });
  });

  it('keeps a count without an icon plain: no badge and the number in the text colour', async () => {
    await render(
      <ProfileHeaderCard
        person={PERSON}
        stats={[
          { value: 2, label: 'waiting' },
          // A colour without an icon is not enough for a badge
          { value: 3, label: 'clubs', color: categoryColors.tech },
        ]}
      />,
    );

    const waiting = screen.getByLabelText('2 waiting');
    expect(within(waiting).getByText('2')).toHaveStyle({ color: colors.text });
    expect(within(waiting).getByText('waiting')).toBeOnTheScreen();
    expect(iconsIn(waiting)).toHaveLength(0);

    const clubs = screen.getByLabelText('3 clubs');
    expect(within(clubs).getByText('3')).toHaveStyle({ color: colors.text });
    expect(iconsIn(clubs)).toHaveLength(0);
  });

  it('spreads the counts across the card, wrapping on narrow screens', async () => {
    await render(
      <ProfileHeaderCard
        person={PERSON}
        stats={[
          { value: 1, label: 'clubs', icon: 'users', color: categoryColors.tech },
          { value: 2, label: 'following', icon: 'heart', color: categoryColors.arts },
          { value: 0, label: 'waiting', icon: 'clock', color: categoryColors.career },
        ]}
      />,
    );

    const row = screen.getByLabelText('1 clubs').parent as TestInstance;
    expect(style(row)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' });
    expect(screen.getByLabelText('0 waiting')).toBeOnTheScreen();
  });

  it('has no action buttons of its own: Edit profile lives in the screen header', async () => {
    await render(<ProfileHeaderCard person={PERSON} stats={[{ value: 1, label: 'clubs' }]} />);

    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});

describe('ProfileCardSkeleton', () => {
  it('draws a badge shape for each count while loading, and none when counts are left out', async () => {
    const circlesOf30 = () =>
      screen.container.queryAll(
        (node) => node.type === 'View' && style(node).width === 30 && style(node).height === 30,
      );

    await render(<ProfileCardSkeleton />);
    expect(screen.getByLabelText('Loading your profile')).toBeBusy();
    expect(circlesOf30()).toHaveLength(3);

    await render(<ProfileCardSkeleton label="Loading profile" showStats={false} />);
    expect(screen.getByLabelText('Loading profile')).toBeBusy();
    expect(circlesOf30()).toHaveLength(0);
  });
});
