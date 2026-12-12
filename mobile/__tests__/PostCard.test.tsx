import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { Post } from '../src/api/posts';
import PostCard from '../src/components/PostCard';
import { spacing } from '../src/theme';

// The photo of a post in a feed (FR-67) keeps its own shape, as wide as the card

let nextId = 0;
function post(photos = 1): Post {
  const id = ++nextId;
  return {
    id,
    club_id: 2,
    body: 'Rover passed its outdoor test!',
    media: Array.from({ length: photos }, (_, position) => ({
      id: id * 100 + position,
      media_type: 'image' as const,
      url: `https://img.test/card-${id}-${position}.jpg`,
      position,
    })),
    like_count: 3,
    comment_count: 1,
    liked: false,
    created_at: '2026-12-06T12:00:00Z',
    updated_at: '2026-12-06T12:00:00Z',
    club: { id: 2, name: 'ITU Robotics Team', logo_url: null, kind: 'project_team', category: 'engineering' },
  };
}

const styleOf = (element: { props: { style?: unknown } }) =>
  StyleSheet.flatten(element.props.style as Parameters<typeof StyleSheet.flatten>[0]) as Record<string, unknown>;
const photo = () => screen.getByLabelText('Photo of the post');

describe('PostCard photo', () => {
  it.each([
    ['a 3:4 poster whole', 864, 1152, 3 / 4],
    ['a square whole', 1024, 1024, 1],
    ['a landscape photo whole', 1600, 900, 16 / 9],
    ['a phone screenshot trimmed to 3:4', 1080, 2400, 3 / 4],
    ['a panorama trimmed to 1.91:1', 4000, 1000, 1.91],
  ])('shows %s', async (_case, width, height, shape) => {
    await render(<PostCard post={post()} onOpen={jest.fn()} onSessionEnded={jest.fn()} />);
    // Until it has loaded: the shape of most club photos
    expect(styleOf(photo()).aspectRatio).toBe(3 / 4);

    await fireEvent(photo(), 'load', { nativeEvent: { source: { width, height, uri: '' } } });
    expect(styleOf(photo()).aspectRatio).toBeCloseTo(shape);
  });

  it('reaches both sides of the card, and says how many more photos the post has', async () => {
    await render(<PostCard post={post(3)} onOpen={jest.fn()} onSessionEnded={jest.fn()} />);

    expect(styleOf(photo().parent!).marginHorizontal).toBe(-spacing.md);
    expect(screen.getByLabelText('2 more files')).toBeOnTheScreen();
  });
});
