import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { colors, radii, scene } from '../theme';
import { DecorativeIcon } from './ui';

// The frame of every video, as width / height
export const VIDEO_SHAPE = 16 / 9;

// Post videos are stored on Cloudinary, which serves a still of a video when its address
// ends in .jpg instead of the video's own extension. Other addresses have no still.
export function videoPosterUrl(url: string): string | null {
  const [path] = url.split(/[?#]/);
  if (!/^https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\//.test(path)) return null;
  return /\.[A-Za-z0-9]+$/.test(path) ? path.replace(/\.[A-Za-z0-9]+$/, '.jpg') : `${path}.jpg`;
}

// A still of the video with a play sign, or the play sign on the dark frame when there is no
// still. It loads nothing but the picture, so a feed full of videos stays light.
export function VideoPoster({ url }: { url: string }) {
  const poster = videoPosterUrl(url);
  const [failed, setFailed] = useState(false);
  return (
    <View style={styles.frame}>
      {poster && !failed ? (
        <Image
          source={{ uri: poster }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          onError={() => setFailed(true)}
          accessible={false}
        />
      ) : null}
      <View style={styles.playSign}>
        <DecorativeIcon name="play" size={28} color={colors.onPrimary} />
      </View>
    </View>
  );
}

// A post's video (FR-67). It shows the still first and starts the player only when tapped,
// so a post with several videos does not load them all at once.
export default function PostVideo({
  url,
  label,
  active = true,
}: {
  url: string;
  label: string;
  // false while another photo of the gallery is in view: the video stops and shows its still again
  active?: boolean;
}) {
  const [started, setStarted] = useState(false);
  useEffect(() => {
    if (!active) setStarted(false);
  }, [active]);
  if (started) return <PlayingVideo url={url} label={label} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Play ${label.charAt(0).toLowerCase()}${label.slice(1)}`}
      onPress={() => setStarted(true)}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <VideoPoster url={url} />
    </Pressable>
  );
}

function PlayingVideo({ url, label }: { url: string; label: string }) {
  // The tap that showed the player also starts it; the platform's controls take over from there
  const player = useVideoPlayer(url, (created) => created.play());
  return <VideoView player={player} nativeControls contentFit="contain" style={styles.frame} accessibilityLabel={label} />;
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    aspectRatio: VIDEO_SHAPE,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: scene.background,
  },
  // A dark disc keeps the white sign visible over a bright still
  playSign: {
    width: 64,
    height: 64,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 4,
    backgroundColor: 'rgba(15, 42, 40, 0.72)',
  },
  pressed: { opacity: 0.85 },
});
