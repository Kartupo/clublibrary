import { useEffect, useRef, useState } from 'react';
import { Animated, Image, ScrollView, StyleSheet, Text, View, type ScrollEvent, type ScrollViewInstance } from 'react-native';

import type { PostMedia } from '../api/posts';
import { usePhotoShapes } from '../hooks/usePhotoShapes';
import { colors, fontSize, fontWeight, radii, scene } from '../theme';
import PostVideo, { VIDEO_SHAPE } from './PostVideo';

// From a phone screenshot (9:16) to a panorama (3:1) a photo fills the width in its own shape.
// Beyond that its frame stops and the photo is drawn whole inside it.
const TALLEST = 9 / 16;
const WIDEST = 3;

// The photos and videos of an open post (FR-67), as wide as the post's card. Several are side
// by side: swipe to the next, with dots and a "1 / 2" counter. The gallery is as tall as the
// photo in view and changes smoothly on the way to the next one, so a square beside a tall
// poster has no empty bars and nothing is cut off.
export default function PostGallery({ media }: { media: PostMedia[] }) {
  const { shapeOf, onPhotoLoad } = usePhotoShapes();
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const scrollX = useRef(new Animated.Value(0)).current;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const several = media.length > 1;

  const frames = media.map((item) =>
    item.media_type === 'image' ? Math.min(WIDEST, Math.max(TALLEST, shapeOf(item.url))) : VIDEO_SHAPE,
  );

  // A new width (the phone was turned) moves every page: stay on the one in view
  const pageInView = useRef(0);
  useEffect(() => {
    if (width === 0 || pageInView.current === 0) return;
    scrollRef.current?.scrollTo({ x: pageInView.current * width, animated: false });
  }, [width]);

  function handleScroll(event: ScrollEvent) {
    const { x } = event.nativeEvent.contentOffset;
    // From here and not natively: the height follows it, and the native driver cannot animate layout
    scrollX.setValue(x);
    if (width === 0) return;
    const next = Math.min(media.length - 1, Math.max(0, Math.round(x / width)));
    pageInView.current = next;
    setPage(next);
  }

  if (media.length === 0) return null;

  const items = media.map((item, index) => {
    const label = `${item.media_type === 'image' ? 'Photo' : 'Video'} ${index + 1} of ${media.length}`;
    return (
      <View key={item.id} style={width > 0 ? { width } : styles.fullWidth}>
        {item.media_type === 'image' ? (
          <Image
            source={{ uri: item.url }}
            style={[styles.photo, { aspectRatio: frames[index] }]}
            resizeMode="contain"
            onLoad={(event) => onPhotoLoad(item.url, event)}
            accessibilityLabel={label}
          />
        ) : (
          // A video swiped away stops, so it is not heard behind the next photo
          <PostVideo url={item.url} label={label} active={page === index} />
        )}
      </View>
    );
  });

  if (!several) return <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>{items}</View>;

  const height =
    width > 0
      ? scrollX.interpolate({
          inputRange: frames.map((_, index) => index * width),
          outputRange: frames.map((shape) => width / shape),
          extrapolate: 'clamp',
        })
      : undefined;

  return (
    <View style={styles.gallery}>
      <Animated.View
        style={[styles.frame, height ? { height } : { aspectRatio: frames[0] }]}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          // The pages are as tall as their photos, not as the gallery
          contentContainerStyle={styles.pages}
          scrollEventThrottle={16}
          onScroll={handleScroll}
        >
          {items}
        </ScrollView>
        {/* Screen readers hear "Photo 1 of 2" from the photo itself */}
        <Text style={styles.counter} aria-hidden accessible={false}>
          {page + 1} / {media.length}
        </Text>
      </Animated.View>
      <View style={styles.dots} aria-hidden accessible={false}>
        {media.map((item, index) => (
          <View key={item.id} style={[styles.dot, index === page && styles.dotOn]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gallery: { gap: 10 },
  frame: { width: '100%', overflow: 'hidden' },
  pages: { alignItems: 'flex-start' },
  fullWidth: { width: '100%' },
  photo: { width: '100%', backgroundColor: colors.wash },
  counter: {
    position: 'absolute',
    top: 10,
    right: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: 'rgba(15, 42, 40, 0.8)',
    color: scene.text,
    fontSize: fontSize.small,
    fontWeight: fontWeight.bold,
    pointerEvents: 'none',
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: radii.pill, backgroundColor: colors.sand },
  dotOn: { width: 20, backgroundColor: colors.primary },
});
