import { fireEvent, render, screen } from '@testing-library/react-native';
import { Image, ScrollView, StyleSheet } from 'react-native';

import type { PostMedia } from '../src/api/posts';
import PostGallery from '../src/components/PostGallery';

// The photos and videos of an open post (FR-67): each in its own shape, side by side to swipe

jest.mock('expo-video', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    useVideoPlayer: () => ({}),
    VideoView: (props: Record<string, unknown>) => React.createElement(View, { testID: 'video-view', ...props }),
  };
});

let nextId = 0;
// A new address each time: shapes are remembered by address while the app runs
const photo = (): PostMedia => {
  const id = ++nextId;
  return { id, media_type: 'image', url: `https://img.test/gallery-${id}.jpg`, position: id };
};
const video = (): PostMedia => {
  const id = ++nextId;
  return { id, media_type: 'video', url: `https://img.test/gallery-${id}.mp4`, position: id };
};

const styleOf = (element: { props: { style?: unknown } }) =>
  StyleSheet.flatten(element.props.style as Parameters<typeof StyleSheet.flatten>[0]) as Record<string, unknown>;
const shapeOf = (name: string) => styleOf(screen.getByLabelText(name)).aspectRatio;
const loaded = (name: string, width: number, height: number) =>
  fireEvent(screen.getByLabelText(name), 'load', { nativeEvent: { source: { width, height, uri: '' } } });

const counter = () => screen.getByText(/^\d+ \/ \d+$/, { includeHiddenElements: true });
const frame = () => counter().parent!;
const scroller = () => screen.container.queryAll((node) => node.type === 'RCTScrollView')[0];

const WIDTH = 400;
async function swipeTo(x: number) {
  await fireEvent.scroll(scroller(), {
    nativeEvent: {
      contentOffset: { x, y: 0 },
      contentSize: { width: WIDTH * 2, height: 500 },
      layoutMeasurement: { width: WIDTH, height: 500 },
    },
  });
}

describe('PostGallery', () => {
  it('draws nothing for a post without photos', async () => {
    await render(<PostGallery media={[]} />);
    expect(screen.toJSON()).toBeNull();
  });

  it('shows one photo in its own shape, as a 3:4 poster until it has loaded, without dots or a counter', async () => {
    await render(<PostGallery media={[photo()]} />);
    expect(shapeOf('Photo 1 of 1')).toBe(3 / 4);

    await loaded('Photo 1 of 1', 1600, 900);
    expect(shapeOf('Photo 1 of 1')).toBeCloseTo(16 / 9);
    expect(screen.queryByText(/ \/ /, { includeHiddenElements: true })).toBeNull();
  });

  it('never trims a photo: one that is extremely tall or wide is drawn whole inside its frame', async () => {
    await render(<PostGallery media={[photo()]} />);
    await loaded('Photo 1 of 1', 300, 3000);
    expect(shapeOf('Photo 1 of 1')).toBe(9 / 16);
    expect(screen.getByLabelText('Photo 1 of 1')).toHaveProp('resizeMode', 'contain');
    await loaded('Photo 1 of 1', 9000, 1000);
    expect(shapeOf('Photo 1 of 1')).toBe(3);
  });

  it('remembers the shape of a photo it has shown before', async () => {
    const seen = photo();
    const view = await render(<PostGallery media={[seen]} />);
    await loaded('Photo 1 of 1', 1000, 1000);
    await view.unmount();

    await render(<PostGallery media={[seen]} />);
    expect(shapeOf('Photo 1 of 1')).toBe(1);
  });

  it('asks for the size when the event does not have it, as on the web', async () => {
    const getSize = jest.spyOn(Image, 'getSize').mockImplementation(((_url: string, done: (w: number, h: number) => void) => done(200, 100)) as typeof Image.getSize);
    await render(<PostGallery media={[photo()]} />);
    await fireEvent(screen.getByLabelText('Photo 1 of 1'), 'load', { nativeEvent: {} });
    expect(shapeOf('Photo 1 of 1')).toBe(2);
    getSize.mockRestore();
  });

  it('puts several side by side, and is as tall as the photo in view on the way from one to the next', async () => {
    await render(<PostGallery media={[photo(), photo()]} />);
    await loaded('Photo 1 of 2', 750, 1000);
    await loaded('Photo 2 of 2', 1000, 1000);
    await fireEvent.layout(frame(), { width: WIDTH, height: 500 });

    expect(scroller()).toHaveProp('pagingEnabled', true);
    expect(counter()).toHaveTextContent('1 / 2');
    expect(styleOf(frame()).height).toBeCloseTo(WIDTH / 0.75);

    await swipeTo(WIDTH / 4);
    expect(counter()).toHaveTextContent('1 / 2');
    expect(styleOf(frame()).height).toBeCloseTo(500);

    await swipeTo(WIDTH);
    expect(counter()).toHaveTextContent('2 / 2');
    expect(styleOf(frame()).height).toBeCloseTo(WIDTH);
    // Screen readers get "Photo 2 of 2" from the photo and not the counter as well
    expect(screen.queryByText('2 / 2')).toBeNull();
  });

  it('stays on the photo in view when the phone is turned', async () => {
    const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
    await render(<PostGallery media={[photo(), photo()]} />);
    await fireEvent.layout(frame(), { width: WIDTH, height: 500 });
    await swipeTo(WIDTH);
    scrollTo.mockClear();

    await fireEvent.layout(frame(), { width: 600, height: 500 });
    expect(scrollTo).toHaveBeenCalledWith({ x: 600, animated: false });
  });

  it('stops a video when it is swiped away', async () => {
    await render(<PostGallery media={[video(), photo()]} />);
    await fireEvent.layout(frame(), { width: WIDTH, height: 225 });
    await fireEvent.press(screen.getByRole('button', { name: 'Play video 1 of 2' }));
    expect(screen.getByTestId('video-view')).toBeOnTheScreen();

    await swipeTo(WIDTH);
    expect(screen.queryByTestId('video-view')).toBeNull();
    expect(screen.getByRole('button', { name: 'Play video 1 of 2' })).toBeOnTheScreen();
  });
});
