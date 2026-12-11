import { fireEvent, render, screen } from '@testing-library/react-native';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';

import PostVideo, { VideoPoster, videoPosterUrl } from '../src/components/PostVideo';

// A post's video (FR-67): a still from Cloudinary with a play sign first, and the player only
// once the video is tapped, so a post with several videos does not load them all.

// The native player does not exist in Jest. useVideoPlayer runs its setup callback once with
// the player it creates, as the real hook does; VideoView is a plain view with the same props.
jest.mock('expo-video', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    useVideoPlayer: jest.fn((_source: unknown, setup?: (player: { play: jest.Mock }) => void) => {
      const [player] = React.useState(() => {
        const created = { play: jest.fn() };
        setup?.(created);
        return created;
      });
      return player;
    }),
    VideoView: jest.fn((props: Record<string, unknown>) => React.createElement(View, { testID: 'video-view', ...props })),
  };
});

const VIDEO_URL = 'https://res.cloudinary.com/clublibrary/video/upload/v1765357200/clublibrary/posts/launch.mp4';
const POSTER_URL = 'https://res.cloudinary.com/clublibrary/video/upload/v1765357200/clublibrary/posts/launch.jpg';

const images = () => screen.container.queryAll((node) => node.type === 'Image');

beforeEach(() => {
  jest.mocked(useVideoPlayer).mockClear();
  jest.mocked(VideoView).mockClear();
});

describe('videoPosterUrl', () => {
  it.each([
    ['an .mp4 video', VIDEO_URL, POSTER_URL],
    [
      'a .MOV video',
      'https://res.cloudinary.com/clublibrary/video/upload/v1/clublibrary/posts/launch.MOV',
      'https://res.cloudinary.com/clublibrary/video/upload/v1/clublibrary/posts/launch.jpg',
    ],
    ['a video with a query string, which is dropped', `${VIDEO_URL}?_a=BAMAK+ZW0`, POSTER_URL],
    ['a video with a fragment, which is dropped', `${VIDEO_URL}#t=5`, POSTER_URL],
    [
      'a video with transformations in its address',
      'https://res.cloudinary.com/clublibrary/video/upload/q_auto,w_640/v1/posts/launch.mp4',
      'https://res.cloudinary.com/clublibrary/video/upload/q_auto,w_640/v1/posts/launch.jpg',
    ],
    [
      'a video address without an extension',
      'https://res.cloudinary.com/clublibrary/video/upload/v1/my.folder/launch',
      'https://res.cloudinary.com/clublibrary/video/upload/v1/my.folder/launch.jpg',
    ],
  ])('gives the Cloudinary still of %s', (_case, url, poster) => {
    expect(videoPosterUrl(url)).toBe(poster);
  });

  it.each([
    ['a video stored elsewhere', 'https://videos.example.com/clublibrary/launch.mp4'],
    ['a Cloudinary image, not a video', 'https://res.cloudinary.com/clublibrary/image/upload/v1/posts/rover.jpg'],
    ['an address over plain http', 'http://res.cloudinary.com/clublibrary/video/upload/v1/posts/launch.mp4'],
    ['a host that only starts like Cloudinary', 'https://res.cloudinary.com.example.net/clublibrary/video/upload/v1/launch.mp4'],
    ['a file on the phone', 'file:///cache/launch.mp4'],
    ['an empty address', ''],
  ])('has no still for %s', (_case, url) => {
    expect(videoPosterUrl(url)).toBeNull();
  });
});

describe('VideoPoster', () => {
  it('draws the still of a Cloudinary video', async () => {
    await render(<VideoPoster url={`${VIDEO_URL}?_a=1`} />);

    expect(images()).toHaveLength(1);
    expect(images()[0].props.source).toEqual({ uri: POSTER_URL });
  });

  it('draws only the play sign when the video has no still', async () => {
    await render(<VideoPoster url="https://videos.example.com/launch.mp4" />);

    expect(images()).toHaveLength(0);
  });

  it('drops a still that fails to load and keeps the play sign', async () => {
    await render(<VideoPoster url={VIDEO_URL} />);

    await fireEvent(images()[0], 'error');

    expect(images()).toHaveLength(0);
  });
});

describe('PostVideo (FR-67)', () => {
  it('shows a "Play video ..." button over the still, without loading the player', async () => {
    await render(<PostVideo url={VIDEO_URL} label="Video 1 of 2" />);

    expect(screen.getByRole('button', { name: 'Play video 1 of 2' })).toBeOnTheScreen();
    expect(images()[0].props.source).toEqual({ uri: POSTER_URL });
    expect(useVideoPlayer).not.toHaveBeenCalled();
    expect(screen.queryByTestId('video-view')).toBeNull();
  });

  it('mounts the player after the tap and starts it from the setup callback', async () => {
    await render(<PostVideo url={VIDEO_URL} label="Video 1 of 2" />);

    await fireEvent.press(screen.getByRole('button', { name: 'Play video 1 of 2' }));

    expect(screen.queryByRole('button', { name: 'Play video 1 of 2' })).toBeNull();
    expect(useVideoPlayer).toHaveBeenCalledWith(VIDEO_URL, expect.any(Function));
    const player = jest.mocked(useVideoPlayer).mock.results[0].value as VideoPlayer & { play: jest.Mock };
    expect(player.play).toHaveBeenCalledTimes(1);

    const view = screen.getByTestId('video-view');
    expect(view.props.player).toBe(player);
    expect(view.props.nativeControls).toBe(true);
    expect(view.props.contentFit).toBe('contain');
    expect(screen.getByLabelText('Video 1 of 2')).toBe(view);
  });

  it('starts the player only once, also when the video is drawn again', async () => {
    const view = await render(<PostVideo url={VIDEO_URL} label="Video" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Play video' }));

    await view.rerender(<PostVideo url={VIDEO_URL} label="Video" />);

    const player = jest.mocked(useVideoPlayer).mock.results[0].value as { play: jest.Mock };
    expect(player.play).toHaveBeenCalledTimes(1);
  });
});
