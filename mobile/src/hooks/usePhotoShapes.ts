import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, type ImageLoadEvent } from 'react-native';

// Posts do not say how large their photos are, so the shape (width / height) is read when a
// photo loads. Until then it is drawn as a 3:4 poster, the shape of most club photos, so most
// cards keep their height once the photo arrives.
export const POSTER_SHAPE = 3 / 4;

// Kept while the app runs: a photo seen once has its frame right from the start the next time
const knownShapes = new Map<string, number>();

export function usePhotoShapes() {
  const [, redraw] = useState(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const shapeOf = useCallback((url: string) => knownShapes.get(url) ?? POSTER_SHAPE, []);

  const onPhotoLoad = useCallback((url: string, event: ImageLoadEvent) => {
    const learn = (width: number, height: number) => {
      if (!(width > 0 && height > 0) || knownShapes.get(url) === width / height) return;
      knownShapes.set(url, width / height);
      if (mounted.current) redraw((count) => count + 1);
    };
    const source = event.nativeEvent?.source as ImageLoadEvent['nativeEvent']['source'] | undefined;
    if (source) learn(source.width, source.height);
    // react-native-web does not send the size with the event
    else Image.getSize(url, learn, () => {});
  }, []);

  return { shapeOf, onPhotoLoad };
}
